// SPDX-License-Identifier: Apache-2.0
//
// Owner-commit verification loader (spec §7.2, §7.4, §7.5, §18.1 D6-0).
//
// A digest proves the identity of bytes; it does NOT prove who authorized
// those bytes. Approval is evidenced by a cryptographically verifiable
// commit authored/approved by an allowlisted OWNER account (D6-OD-14),
// plus a resolvable `approval_reference`, plus the digest pin — never by
// document fields alone, never by mere existence in the repository, and
// never by prior PR authorship or commit history of engineering accounts.
//
// ANY failing step ⇒ approval not verifiable ⇒ fail closed (§7.2/§7.4).
// A rejected verification NEVER exposes wallet addresses, never reports
// complete coverage, and must never be interpreted as an empty-but-valid
// approved inventory (§7.5).
//
// D6-0 state: the inventory FILE itself is left absent pending the
// owner's verified commit; the loader fails closed on `inventory-absent`
// until the owner supplies the inventory, the allowlist (D6-OD-14), the
// digest pin, and the GitHub repo coordinates.

import { parseInventoryDocument, type D6InventoryParseResult } from "./inventory.js";
import type { D6Config } from "./config.js";

// ─── Failure taxonomy (maps to §17.1 acceptance cases D6-A-1.1–1.13) ─────

export type InventoryRejectionCode =
  | "inventory-absent" // no inventory file yet — the D6-0 handover state
  | "inventory-invalid" // whole-document schema rejection (see detail)
  | "allowlist-absent" // D6-OD-14 allowlist missing/empty ⇒ fail closed
  | "commit-not-found" // no commit introducing the current blob on main
  | "touches-outside-config-d6" // commit touches files outside config/d6/
  | "commit-unsigned" // verification.verified != true
  | "approver-not-allowlisted" // author/committer/reviewer not in allowlist
  | "approval-reference-unresolved" // no existing owner decision record naming this version
  | "digest-mismatch" // recomputed digest != pinned digest
  | "identity-mismatch" // scope != configured environment (§7.4/§10.4)
  | "inventory-stale-halt" // stale approval AND policy = halt
  | "commit-timestamp-invalid" // commit/verification timestamp missing, unparseable, or in the future
  | "verification-unavailable"; // commit source itself failed (network/API)

export interface InventoryRejection {
  status: "rejected";
  reasonCode: InventoryRejectionCode;
  message: string;
  /** For `inventory-invalid`: the underlying whole-document schema rejection. */
  schemaRejection?: Extract<D6InventoryParseResult, { ok: false }>;
}

// ─── Commit / review / decision-record source abstraction ────────────────

export interface D6CommitVerification {
  /** GitHub commit verification: web-flow or GPG signing. */
  verified: boolean;
  reason: string | null;
}

export interface D6CommitInfo {
  sha: string;
  authorLogin: string | null;
  committerLogin: string | null;
  /** Commit (author) date, ISO 8601 — used for the freshness budget. */
  date: string;
  message: string;
  verification: D6CommitVerification;
  /** Files touched by the commit (`filename` + status). */
  files: ReadonlyArray<{ filename: string; status: string }>;
}

export interface D6ApprovingReview {
  /** Reviewer GitHub login (as returned by the API). */
  login: string;
  state: "APPROVED";
  /**
   * The commit SHA this review was actually submitted on (GitHub review
   * `commit_id`). NULL when the API did not bind the review to a commit —
   * such a review can never authorize a specific blob. The loader accepts
   * an owner review only when this EXACTLY matches the inventory-
   * introducing commit SHA; an approval made against an earlier commit
   * does not authorize later, different inventory content. Sources
   * return ONLY the reviewer's latest EFFECTIVE decision (an approval
   * superseded by that reviewer's later CHANGES_REQUESTED or DISMISSED
   * review is not an approval); this interface shape therefore cannot
   * carry a stale, overridden approval.
   */
  commitSha: string | null;
}

export interface D6DecisionRecordResolution {
  exists: boolean;
  /** The record's text, when it exists (used to check it names the version). */
  text: string | null;
}

/**
 * The pluggable source of the three external facts the verification
 * needs. The default implementation talks to the GitHub REST API (read-
 * only GETs, no RPC, no chain access); tests inject fakes. No method may
 * "trust" local git history: verification is against the remote `main`.
 */
export interface D6OwnerCommitSource {
  /** The newest commit on `main` that touches the inventory path. */
  getIntroducingCommit(inventoryPath: string): Promise<D6CommitInfo | null>;
  /**
   * Approving reviews associated with this exact commit SHA (PR-mediated
   * approval, §7.2 item 2). May return [] when the commit is not part of
   * a PR or the source cannot resolve reviews.
   */
  getApprovingReviews(commitSha: string): Promise<ReadonlyArray<D6ApprovingReview>>;
  /** Resolve an approval_reference to an owner decision record. */
  resolveDecisionRecord(reference: string): Promise<D6DecisionRecordResolution>;
}

export class VerificationUnavailableError extends Error {
  constructor(cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`commit verification source unavailable (${detail})`);
    this.cause = cause;
  }
}

/**
 * Default source: GitHub REST API over `main` of the configured repo.
 * Read-only GETs only. Authentication token is OPTIONAL (public repos
 * verify unauthenticated; a token only raises rate limits and must never
 * be placed in .env.example).
 */
export function createGitHubOwnerCommitSource(options: {
  repo: string;
  apiBase?: string;
  token?: string | undefined;
  /** Paths searched for the approval_reference decision record. */
  decisionRecordPaths?: ReadonlyArray<string>;
  /**
   * Page size for paginated list endpoints (GitHub allows 1..100; the
   * default is 100). Completeness checks use this value: a full page
   * with no `Link` rel="next" is an unresolvable completeness state.
   */
  perPage?: number;
  fetchImpl?: typeof fetch;
}): D6OwnerCommitSource {
  const api = (options.apiBase ?? "https://api.github.com").replace(/\/$/, "");
  const doFetch = options.fetchImpl ?? fetch;
  const perPage = options.perPage ?? 100;
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
    throw new Error(`perPage must be an integer in 1..100 (got ${perPage})`);
  }
  const recordPaths = options.decisionRecordPaths ?? ["docs/specs/D6_Owner_Decision_Record.md"];
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (options.token !== undefined && options.token !== "")
    headers.Authorization = `Bearer ${options.token}`;

  async function getJsonWithRes<T>(
    urlOrPath: string,
  ): Promise<{ data: T; linkHeader: string | null }> {
    // Accepts either a path (joined onto the API base) or an absolute URL
    // (used when following GitHub pagination `Link` headers, which point
    // back at the API host).
    const url = /^https?:\/\//.test(urlOrPath) ? urlOrPath : `${api}${urlOrPath}`;
    let res: Response;
    try {
      res = await doFetch(url, { headers });
    } catch (err) {
      throw new VerificationUnavailableError(err);
    }
    if (!res.ok)
      throw new VerificationUnavailableError(new Error(`GET ${urlOrPath} -> HTTP ${res.status}`));
    const linkHeader = res.headers.get("link");
    const data = (await res.json()) as T;
    return { data, linkHeader };
  }

  async function getJson<T>(path: string): Promise<T> {
    const { data } = await getJsonWithRes<T>(path);
    return data;
  }

  /**
   * Extract the `rel="next"` target from a GitHub `Link` header. FAIL
   * CLOSED on a MALFORMED header: one that is present but cannot be
   * parsed reliably (no entry in the strict `<url>; rel="type"` form,
   * content outside that form besides the commas/whitespace joining
   * entries, an unquoted rel value, an empty target, or MORE THAN ONE
   * `rel="next"` entry) throws `VerificationUnavailableError` — it must
   * never be silently read as "no next page" or follow an ambiguous
   * continuation, which would let a page below the per-page cap be
   * mistaken for a genuinely final page or skip a continuation page and
   * leave the retrieved history truncated. A structurally VALID header
   * that carries exactly zero `rel="next"` entries is not malformed and
   * yields null (final page); exactly one yields its target.
   */
  function nextPageUrl(linkHeader: string | null, what: string): string | null {
    if (linkHeader === null) return null;
    const entryRe = /<([^>]+)>;\s*rel="([a-z0-9-]+)"/g;
    const entryStripRe = /<[^>]+>;\s*rel="[a-z0-9-]+"/g;
    let matched = false;
    let nextCount = 0;
    let next: string | null = null;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(linkHeader)) !== null) {
      matched = true;
      if (m[2] === "next") {
        nextCount++;
        next = m[1] as string;
      }
    }
    const residual = linkHeader.replace(entryStripRe, "").replace(/[\s,]/g, "");
    if (!matched || residual !== "" || nextCount > 1) {
      throw new VerificationUnavailableError(
        new Error(
          nextCount > 1
            ? `${what}: Link header carries ${nextCount} rel="next" entries — the pagination continuation is ambiguous, result completeness cannot be established; fail closed`
            : `${what}: malformed Link header ("${linkHeader}") — pagination continuation cannot be established; fail closed`,
        ),
      );
    }
    return next;
  }

  /**
   * GET a paginated list endpoint and follow EVERY `Link` rel="next"
   * page, returning the complete concatenated array. FAIL CLOSED ON
   * COMPLETENESS: a page at the per-page cap with no next link (header
   * missing/stripped), a MALFORMED Link header (present but not reliably
   * parseable — never silently treated as a final page, even below the
   * cap), a non-array payload, or pagination exceeding 50 pages all
   * throw `VerificationUnavailableError` — a truncated list is never
   * returned to the verification procedure.
   */
  async function getJsonAllPages(urlOrPath: string): Promise<Array<Record<string, unknown>>> {
    let url = urlOrPath;
    const out: Array<Record<string, unknown>> = [];
    let pages = 0;
    for (;;) {
      pages++;
      if (pages > 50) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: pagination exceeded 50 pages — result completeness cannot be established; fail closed`,
          ),
        );
      }
      const { data, linkHeader } = await getJsonWithRes<unknown>(url);
      if (!Array.isArray(data)) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: expected a JSON array payload — result completeness cannot be established; fail closed`,
          ),
        );
      }
      const pageItems = data as Array<Record<string, unknown>>;
      out.push(...pageItems);
      const next = nextPageUrl(linkHeader, `GET ${urlOrPath}`);
      if (next !== null) {
        url = next;
        continue;
      }
      if (pageItems.length >= perPage) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: a full ${perPage}-item page arrived with no pagination link — result completeness cannot be established; fail closed`,
          ),
        );
      }
      return out;
    }
  }

  return {
    async getIntroducingCommit(inventoryPath) {
      // The newest commit on main touching the inventory path introduces
      // the current blob (no reverts assumed; a revert is itself a
      // touching commit). per_page=1 + sort default = newest first.
      //
      // IMPORTANT: the list-commits response does NOT include the
      // changed-file list. The file list is fetched from the commit-
      // detail endpoint (`GET /repos/{repo}/commits/{sha}`), which is
      // the authoritative source for `files`. A missing/incomplete file
      // list yields `files: []` and the loader fails closed on an empty
      // list — never an assumed-complete list.
      const commits = await getJson<Array<Record<string, unknown>>>(
        `/repos/${options.repo}/commits?sha=main&path=${encodeURIComponent(inventoryPath)}&per_page=1`,
      );
      const summary = commits[0];
      if (summary === undefined) return null;
      const sha = summary.sha as string;
      // The commit-detail endpoint returns at most 300 changed files per
      // page, with `Link` header pagination up to 3,000 files. FAIL CLOSED
      // ON COMPLETENESS: every page is followed; if a page arrives at the
      // documented 300-file cap WITHOUT a next link (header missing or
      // stripped), completeness cannot be established and verification
      // aborts rather than validating a truncated list. Otherwise a
      // missing `files` field yields `files: []` and the loader fails
      // closed on the empty list — never an assumed-complete list.
      const detail = await getJsonWithRes<Record<string, unknown>>(
        `/repos/${options.repo}/commits/${sha}`,
      );
      const commit = detail.data.commit as Record<string, unknown>;
      const author = detail.data.author as Record<string, unknown> | null;
      const committer = detail.data.committer as Record<string, unknown> | null;
      const verification = (commit.verification ?? {}) as Record<string, unknown>;
      const files: Array<{ filename: string; status: string }> = [];
      let page: Record<string, unknown> = detail.data;
      let link: string | null = detail.linkHeader;
      let pages = 0;
      for (;;) {
        pages++;
        if (pages > 50) {
          throw new VerificationUnavailableError(
            new Error(
              "commit detail pagination exceeded 50 pages — changed-file list completeness cannot be established; fail closed",
            ),
          );
        }
        const pageFiles = page.files;
        if (Array.isArray(pageFiles)) {
          for (const f of pageFiles as Array<{ filename: string; status: string }>) {
            files.push({ filename: f.filename, status: f.status });
          }
        }
        const atPageCap = Array.isArray(pageFiles) && pageFiles.length >= 300;
        const next = nextPageUrl(link, "commit detail");
        if (next !== null) {
          const nextPage = await getJsonWithRes<Record<string, unknown>>(next);
          page = nextPage.data;
          link = nextPage.linkHeader;
          continue;
        }
        if (atPageCap) {
          throw new VerificationUnavailableError(
            new Error(
              "commit detail returned a full 300-file page with no pagination link — changed-file list completeness cannot be established; fail closed",
            ),
          );
        }
        break;
      }
      return {
        sha,
        authorLogin: (author?.login as string | undefined) ?? null,
        committerLogin: (committer?.login as string | undefined) ?? null,
        date: (commit.author as Record<string, unknown>).date as string,
        message: commit.message as string,
        verification: {
          verified: verification.verified === true,
          reason: (verification.reason as string | undefined) ?? null,
        },
        files,
      };
    },

    async getApprovingReviews(commitSha) {
      // PRs associated with this exact commit, then their reviews. The
      // binding to the exact SHA is NOT the lookup: each review carries
      // its own `commit_id` (the commit it was submitted on), and that
      // is what the loader requires to equal the inventory-introducing
      // commit. An approval of an earlier commit is returned with that
      // earlier SHA and cannot authorize newer content.
      //
      // LATEST EFFECTIVE DECISION: GitHub review history is a sequence
      // per reviewer. An approval is superseded by that same reviewer's
      // later CHANGES_REQUESTED or DISMISSED review; COMMENTED does not
      // change the effective decision. For each reviewer, the latest
      // decision-bearing review (ordered by submitted_at, tie-broken by
      // id — never by assuming API ordering) must be APPROVED; a stale
      // approval followed by a change request is NOT an approval. Only
      // such effective approvals are returned here.
      //
      // PAGINATION: both the associated-PR lookup and each PR's review
      // list are paginated endpoints (default 30, max 100 per page).
      // EVERY page of both is followed via the Link header
      // (getJsonAllPages); otherwise an owner's later CHANGES_REQUESTED
      // on a subsequent page could be missed and a stale page-1 approval
      // would still authorize the commit. Completeness is fail-closed
      // (see getJsonAllPages).
      const DECISION_STATES = new Set(["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]);
      const pulls = await getJsonAllPages(
        `/repos/${options.repo}/commits/${commitSha}/pulls?per_page=${perPage}`,
      );
      const out: Array<D6ApprovingReview> = [];
      for (const pr of pulls) {
        const reviews = await getJsonAllPages(
          `/repos/${options.repo}/pulls/${pr.number as number}/reviews?per_page=${perPage}`,
        );
        interface LatestReview {
          state: string;
          commitId: string | null;
          login: string;
          submittedAt: string;
          id: number;
        }
        const latest = new Map<string, LatestReview>();
        for (const r of reviews) {
          const state = r.state as string;
          if (!DECISION_STATES.has(state)) continue;
          const login = (r.user as Record<string, unknown> | null | undefined)?.login as
            string | undefined;
          if (login === undefined) continue;
          const key = login.toLowerCase();
          const submittedAt = (r.submitted_at as string | undefined) ?? "";
          const id = typeof r.id === "number" ? r.id : 0;
          const prev = latest.get(key);
          if (
            prev === undefined ||
            submittedAt > prev.submittedAt ||
            (submittedAt === prev.submittedAt && id > prev.id)
          ) {
            latest.set(key, {
              state,
              commitId: (r.commit_id as string | null | undefined) ?? null,
              login,
              submittedAt,
              id,
            });
          }
        }
        for (const v of latest.values()) {
          if (v.state === "APPROVED") {
            out.push({ login: v.login, state: "APPROVED", commitSha: v.commitId });
          }
        }
      }
      return out;
    },

    async resolveDecisionRecord(reference) {
      for (const p of recordPaths) {
        try {
          const res = await getJson<Record<string, unknown>>(
            `/repos/${options.repo}/contents/${p}?ref=main`,
          );
          const text = Buffer.from(res.content as string, "base64").toString("utf8");
          if (text.includes(reference)) return { exists: true, text };
        } catch (err) {
          if (!(err instanceof VerificationUnavailableError)) throw err;
          // 404 for this path: try the next candidate record location.
        }
      }
      return { exists: false, text: null };
    },
  };
}

// ─── The verification procedure (§7.2 item 3, executed at every load) ────

export interface D6InventoryVersionRecord {
  /** SHA-256 of canonical bytes (§13.2 `inventory_id`). */
  inventoryId: string;
  version: number;
  /** The introducing commit on main. */
  commitSha: string;
  /** The allowlisted owner account that approved it. */
  approverLogin: string;
  /** commit.verification.verified result. */
  signatureVerified: boolean;
  approvalReference: string;
  completenessAttested: boolean;
  effectiveDate: string;
  walletCount: number;
  /** ISO timestamp of when this verification ran. */
  verifiedAt: string;
}

export interface InventoryApproved {
  status: "approved";
  /** §13.2-shaped record — persistence itself is D6-3 scope, not D6-0. */
  record: D6InventoryVersionRecord;
  /** Wallet addresses — present ONLY on the approved variant. */
  wallets: ReadonlyArray<{ wallet: string; label: string; role: string }>;
  /** §7.4: older than the freshness budget. */
  stale: boolean;
  /** §7.4: empty wallet list ⇒ valid, coverage 0, standing warning. */
  emptyWalletList: boolean;
  /** Whether observations may proceed under the configured stale policy. */
  usableForObservation: boolean;
}

export type InventoryVerification = InventoryApproved | InventoryRejection;

/** Local-system clock "now" (ISO) — injectable in tests via `nowIso`. */
function defaultNowIso(): string {
  return new Date().toISOString();
}

function loginMatches(login: string | null | undefined, allowlist: readonly string[]): boolean {
  if (login === null || login === undefined) return false;
  return allowlist.some((a) => a.toLowerCase() === login.toLowerCase());
}

/**
 * Run the full §7.2 verification procedure. Order is fail-closed: the
 * first failing step rejects with a specific reason code; nothing
 * partial is ever exposed. Pure with respect to the chain: no RPC calls,
 * no wallet reads — the wallet list is returned only after approval.
 */
export async function verifyInventoryApproval(input: {
  config: D6Config;
  /** Reads the inventory document bytes from the configured location. */
  readInventoryFile: () => Promise<string | Buffer | null>;
  source: D6OwnerCommitSource;
  nowIso?: () => string;
}): Promise<InventoryVerification> {
  const { config, source } = input;
  const nowIso = input.nowIso ?? defaultNowIso;

  // 0. Defense in depth: the allowlist must exist and be non-empty
  // (D6-OD-14). Config load already fails closed on this; re-check so the
  // loader is safe even with a hand-built config object.
  if (config.approverAllowlist.length === 0) {
    return {
      status: "rejected",
      reasonCode: "allowlist-absent",
      message:
        "owner approver allowlist (D6-OD-14) is absent or empty — fail closed; the owner must supply the allowlist before inventory verification can run",
    };
  }
  if (config.inventoryDigest === null || config.inventoryGithubRepo === null) {
    return {
      status: "rejected",
      reasonCode: "allowlist-absent",
      message:
        "owner-supplied verification inputs are missing (pinned digest and/or GitHub repo coordinates) — fail closed; these cannot be invented by engineering",
    };
  }

  // 1. The inventory document itself. D6-0 handover state: absent.
  const raw = await input.readInventoryFile();
  if (raw === null) {
    return {
      status: "rejected",
      reasonCode: "inventory-absent",
      message:
        "no inventory document exists yet — D6-0 ships with NO inventory pending the owner's verified commit; this is not an empty approved inventory and must never be reported as coverage",
    };
  }

  // 2. Strict schema validation (whole-document; never partial-load).
  const parsed = parseInventoryDocument(raw);
  if (!parsed.ok) {
    return {
      status: "rejected",
      reasonCode: "inventory-invalid",
      message: `inventory rejected whole: ${parsed.code} — ${parsed.message}`,
      schemaRejection: parsed,
    };
  }
  const doc = parsed.doc;

  // 3. Scope binding vs configured environment (§7.4 row 5 / §10.4).
  const scopeMismatches: string[] = [];
  if (doc.scope.cluster !== config.cluster) scopeMismatches.push("cluster");
  if (doc.scope.pool_address !== config.poolAddress) scopeMismatches.push("pool_address");
  if (doc.scope.lp_mint !== config.lpMint) scopeMismatches.push("lp_mint");
  if (doc.scope.gravevault_program_id !== config.gravevaultProgramId)
    scopeMismatches.push("gravevault_program_id");
  if (
    doc.scope.expected_amm_program_id !== config.expectedAmmProgramId &&
    config.expectedAmmProgramId !== null
  ) {
    scopeMismatches.push("expected_amm_program_id");
  }
  if (scopeMismatches.length > 0) {
    return {
      status: "rejected",
      reasonCode: "identity-mismatch",
      message: `inventory scope differs from configured environment for: ${scopeMismatches.join(", ")} — refuse to run (§7.4, §10.4)`,
    };
  }

  // 4. The introducing commit on main (§7.2 item 3).
  let commit: Awaited<ReturnType<D6OwnerCommitSource["getIntroducingCommit"]>>;
  try {
    commit = await source.getIntroducingCommit(config.inventoryPath);
  } catch (err) {
    return {
      status: "rejected",
      reasonCode: "verification-unavailable",
      message: `could not fetch the introducing commit from the commit source: ${(err as Error).message}`,
    };
  }
  if (commit === null) {
    return {
      status: "rejected",
      reasonCode: "commit-not-found",
      message: `no commit on main introduces ${config.inventoryPath} — the current blob is unattributed; fail closed`,
    };
  }

  // 5. Commit touches only config/d6/ inventory files.
  const outside = commit.files.filter((f) => !f.filename.startsWith("config/d6/"));
  if (commit.files.length === 0 || outside.length > 0) {
    return {
      status: "rejected",
      reasonCode: "touches-outside-config-d6",
      message: `the introducing commit touches files outside config/d6/: ${outside.map((f) => f.filename).join(", ") || "(no file list available)"} — fail closed`,
    };
  }

  // 6. Authorization (§7.2 item 2, two mechanisms):
  //    path a — a cryptographically verified commit (web-flow/GPG,
  //    verification.verified == true) whose author or committer is on the
  //    allowlist; or
  //    path b — an allowlisted owner's approving review bound to this
  //    exact commit SHA on the PR that carries it.
  //    A signature alone proves identity, never authorization (§7.5);
  //    repository presence or prior PR authorship proves nothing.
  let approverLogin: string | null = null;
  const authorAllowlisted = loginMatches(commit.authorLogin, config.approverAllowlist);
  const committerAllowlisted = loginMatches(commit.committerLogin, config.approverAllowlist);
  if (!authorAllowlisted && !committerAllowlisted) {
    try {
      const reviews = await source.getApprovingReviews(commit.sha);
      // Exact-commit binding (§7.2 item 2): a review authorizes this blob
      // only if the review was submitted on THIS commit — its own
      // `commit_id` (review.commitSha) must equal the introducing SHA. A
      // review bound to an earlier commit does not approve later,
      // different inventory content; a review with no commit binding
      // (`null`) can never authorize a specific blob.
      const ownerReview = reviews.find(
        (r) =>
          loginMatches(r.login, config.approverAllowlist) &&
          r.commitSha !== null &&
          r.commitSha.toLowerCase() === commit.sha.toLowerCase(),
      );
      if (ownerReview !== undefined) {
        approverLogin = ownerReview.login;
      }
    } catch (err) {
      return {
        status: "rejected",
        reasonCode: "verification-unavailable",
        message: `could not fetch approving reviews: ${(err as Error).message}`,
      };
    }
    if (approverLogin === null) {
      return {
        status: "rejected",
        reasonCode: "approver-not-allowlisted",
        message: `commit ${commit.sha.slice(0, 12)} is not approved by an allowlisted owner account (author ${commit.authorLogin ?? "?"}, committer ${
          commit.committerLogin ?? "?"
        }; no allowlisted approving review) — repository presence and engineering authorship do not authorize inventory (§7.2, D6-OD-14)`,
      };
    }
  } else if (!commit.verification.verified) {
    return {
      status: "rejected",
      reasonCode: "commit-unsigned",
      message: `commit ${commit.sha.slice(0, 12)} carries an allowlisted owner as author/committer but is not cryptographically verified (verification.reason: ${
        commit.verification.reason ?? "unavailable"
      }) — the commit path requires verification.verified == true (§7.2 item 2, path a)`,
    };
  } else {
    approverLogin = authorAllowlisted
      ? (commit.authorLogin as string)
      : (commit.committerLogin as string);
  }

  // 7. approval_reference resolves to an existing owner decision record
  //    that names this inventory version (§7.2 items 2–3).
  let resolution: Awaited<ReturnType<D6OwnerCommitSource["resolveDecisionRecord"]>>;
  try {
    resolution = await source.resolveDecisionRecord(doc.approval_reference);
  } catch (err) {
    return {
      status: "rejected",
      reasonCode: "verification-unavailable",
      message: `could not resolve approval_reference: ${(err as Error).message}`,
    };
  }
  const namesVersion =
    resolution.exists &&
    resolution.text !== null &&
    (resolution.text.includes(parsed.digest) ||
      new RegExp(`inventory version\\s+${doc.version}\\b`, "i").test(resolution.text) ||
      new RegExp(`salvor-inventory\\.v1.*version\\s+${doc.version}\\b`, "i").test(resolution.text));
  if (!resolution.exists || !namesVersion) {
    return {
      status: "rejected",
      reasonCode: "approval-reference-unresolved",
      message: `approval_reference "${doc.approval_reference}" does not resolve to an existing owner decision record that names inventory version ${doc.version} — fail closed (§7.2 item 3)`,
    };
  }

  // 8. Digest identity: recomputed canonical digest vs the owner's pin.
  if (parsed.digest !== config.inventoryDigest) {
    return {
      status: "rejected",
      reasonCode: "digest-mismatch",
      message: `recomputed digest ${parsed.digest} does not match the pinned digest ${config.inventoryDigest} — bytes differ from what the owner approved; fail closed (§7.2 item 3, D6-A-1.5)`,
    };
  }

  // 9. Freshness (D6-OD-3: 30-day budget default; warn+flag, halt
  //    configurable). Staleness never *approves* anything; under `halt`
  //    it refuses observation outright, under `warn` it flags.
  //
  //    FAIL CLOSED ON TIMESTAMP EVIDENCE: the current time comes from the
  //    injected clock (never the ambient Date.now(), so tests and the
  //    acceptance suite are deterministic). An unparseable commit date, a
  //    commit date in the FUTURE relative to the injected clock, or an
  //    unparseable current time are all treated as INVALID freshness
  //    evidence and reject — malformed timestamps can never make an
  //    approval look fresh.
  const nowMs = Date.parse(nowIso());
  const commitTime = Date.parse(commit.date);
  if (!Number.isFinite(nowMs)) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message:
        "the verification clock returned an unparseable timestamp — freshness evidence is invalid; fail closed (D6-OD-3)",
    };
  }
  if (!Number.isFinite(commitTime)) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message: `the introducing commit's author date (${JSON.stringify(commit.date)}) is missing or unparseable — freshness evidence is invalid; fail closed (D6-OD-3)`,
    };
  }
  if (commitTime > nowMs) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message: `the introducing commit's author date is in the future relative to the verification clock — timestamp evidence is invalid (clock skew or forged metadata); fail closed (D6-OD-3)`,
    };
  }
  const stale = nowMs - commitTime > config.inventoryFreshnessDays * 24 * 60 * 60 * 1000;
  if (stale && config.stalePolicy === "halt") {
    return {
      status: "rejected",
      reasonCode: "inventory-stale-halt",
      message: `approval is older than the ${config.inventoryFreshnessDays}-day freshness budget and stale policy is "halt" (D6-OD-3) — refuse to run`,
    };
  }

  return {
    status: "approved",
    record: {
      inventoryId: parsed.digest,
      version: doc.version,
      commitSha: commit.sha,
      approverLogin,
      signatureVerified: commit.verification.verified,
      approvalReference: doc.approval_reference,
      completenessAttested: true,
      effectiveDate: doc.attestation.effective_date,
      walletCount: doc.wallets.length,
      verifiedAt: nowIso(),
    },
    wallets: doc.wallets.map((w) => ({ wallet: w.wallet, label: w.label, role: w.role })),
    stale,
    emptyWalletList: parsed.emptyWalletList,
    usableForObservation: true,
  };
}

/**
 * The single gate observation code (D6-2+) may pass to obtain wallet
 * addresses. Rejected or stale-halted verifications yield nothing — this
 * is the structural guarantee that no wallet/RPC read can be driven from
 * an unverified or non-current inventory (§7.5 scope corollary, F23).
 */
export function assertUsableForObservation(verification: InventoryVerification): InventoryApproved {
  if (verification.status === "approved" && verification.usableForObservation) {
    return verification;
  }
  const reason =
    verification.status === "rejected"
      ? `${verification.reasonCode}: ${verification.message}`
      : "stale under halt policy";
  throw new Error(`inventory not usable for observation — ${reason}`);
}
