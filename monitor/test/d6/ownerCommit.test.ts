// SPDX-License-Identifier: Apache-2.0
//
// D6-0 focused tests — the owner-commit verification loader
// (spec §7.2, §7.4, §7.5; D6-OD-14; §17.1 acceptance cases D6-A-1.1–1.13
// in their D6-0-observable subset).
//
// Central discipline under test:
//   * A commit's existence in the repo, or its authorship by an
//     engineering/automation account, NEVER approves an inventory.
//   * Any failing verification step fails closed and NEVER exposes
//     wallet addresses.
//   * An absent inventory (the D6-0 handover state) is NOT an empty
//     approved inventory.
//
// All fixture addresses are synthetic (generated locally).

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import bs58 from "bs58";
import { loadD6Config, type D6Config } from "../../src/d6/config.js";
import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  canonicalDigest,
  type D6InventoryDocument,
} from "../../src/d6/inventory.js";
import {
  assertUsableForObservation,
  createGitHubOwnerCommitSource,
  VerificationUnavailableError,
  verifyInventoryApproval,
  type D6ApprovingReview,
  type D6CommitInfo,
  type D6OwnerCommitSource,
} from "../../src/d6/ownerCommit.js";

function syntheticKey(seed: number): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = (seed * 23 + i * 11) % 256;
  return bs58.encode(bytes);
}

const GV = syntheticKey(11);
const AMM = syntheticKey(12);
const POOL = syntheticKey(13);
const MINT = syntheticKey(14);
const OWNER = "graveyield-owner";
const ENGINEER = "sethoshi18"; // explicitly treated as NOT authorized: prior PR authorship confers nothing

function doc(wallets: D6InventoryDocument["wallets"] = []): D6InventoryDocument {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: MINT,
      gravevault_program_id: GV,
      expected_amm_program_id: AMM,
    },
    wallets,
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
    approval_reference: "GY-D6-ODR-001",
  };
}

function configWith(
  docOverride: Partial<D6InventoryDocument> = {},
  wallets: D6InventoryDocument["wallets"] = [],
): { config: D6Config; digest: string; text: string } {
  const d = doc(wallets);
  Object.assign(d, docOverride);
  const text = JSON.stringify(d);
  const loaded = loadD6Config({
    GY_D6_CLUSTER: "devnet",
    GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
    GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: MINT,
    GY_D6_RPC_PRIMARY_URL: "https://primary.example.invalid",
    GY_D6_APPROVER_ALLOWLIST: OWNER,
    GY_D6_INVENTORY_DIGEST: canonicalDigest(JSON.parse(text)),
    GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
    GY_D6_STALE_POLICY: "warn",
  });
  if (!loaded.ok) throw new Error(`fixture config invalid: ${JSON.stringify(loaded.errors)}`);
  return { config: loaded.config, digest: canonicalDigest(JSON.parse(text)), text };
}

interface CommitSpec {
  sha?: string;
  authorLogin?: string | null;
  committerLogin?: string | null;
  verified?: boolean;
  verificationReason?: string;
  date?: string;
  files?: Array<{ filename: string; status: string }>;
  reviews?: D6ApprovingReview[];
  recordExists?: boolean;
  recordText?: string;
  throwOnCommit?: boolean;
}

/** A scripted fake commit source — no network, no RPC, deterministic. */
function fakeSource(spec: CommitSpec): D6OwnerCommitSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async getIntroducingCommit() {
      calls.push("getIntroducingCommit");
      if (spec.throwOnCommit) throw new Error("api down");
      if (spec.sha === undefined) return null;
      const info: D6CommitInfo = {
        sha: spec.sha,
        authorLogin: spec.authorLogin ?? null,
        committerLogin: spec.committerLogin ?? null,
        date: spec.date ?? "2026-11-20T00:00:00Z",
        message: "chore(d6): inventory v1",
        verification: {
          verified: spec.verified === true,
          reason: spec.verified === true ? null : (spec.verificationReason ?? "unsigned"),
        },
        files: spec.files ?? [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
      };
      return info;
    },
    async getApprovingReviews() {
      calls.push("getApprovingReviews");
      return spec.reviews ?? [];
    },
    async resolveDecisionRecord() {
      calls.push("resolveDecisionRecord");
      if (spec.recordExists === false) return { exists: false, text: null };
      return {
        exists: true,
        text:
          spec.recordText ?? "inventory version 1 for the Salvor no-claim monitoring workstream",
      };
    },
  };
}

async function verify(opts: {
  config: D6Config;
  text: string | null;
  source: D6OwnerCommitSource;
  nowIso?: () => string;
}) {
  return verifyInventoryApproval({
    config: opts.config,
    readInventoryFile: async () => (opts.text === null ? null : Buffer.from(opts.text, "utf8")),
    source: opts.source,
    nowIso: opts.nowIso ?? (() => "2026-12-01T00:00:00Z"),
  });
}

describe("owner-commit verification — the D6-0 handover state", () => {
  test("no inventory file at all ⇒ rejected `inventory-absent`, never an empty approved inventory", async () => {
    const { config } = configWith();
    const result = await verify({ config, text: null, source: fakeSource({ sha: "abc123" }) });
    assert.equal(result.status, "rejected");
    assert.ok(result.status === "rejected");
    assert.equal(result.reasonCode, "inventory-absent");
    assert.ok(result.message.includes("owner's verified commit"));
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — allowlist fail-closed (D6-OD-14)", () => {
  test("an empty allowlist on a hand-built config ⇒ rejected `allowlist-absent`", async () => {
    const { config, text } = configWith();
    const broken: D6Config = { ...config, approverAllowlist: [] };
    const result = await verify({ config: broken, text, source: fakeSource({ sha: "abc123" }) });
    assert.ok(result.status === "rejected" && result.reasonCode === "allowlist-absent");
  });

  test("a signed commit authored by a NON-allowlisted account is NOT approval", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "def456",
        authorLogin: ENGINEER,
        committerLogin: ENGINEER,
        verified: true,
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
    assert.ok(result.message.includes("not authorize inventory"));
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — commit mechanics (§7.2 item 3)", () => {
  test("no introducing commit on main ⇒ rejected `commit-not-found`", async () => {
    const { config, text } = configWith();
    const result = await verify({ config, text, source: fakeSource({}) });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-not-found");
  });

  test("a commit touching files outside config/d6/ is rejected", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "aaa111",
        authorLogin: OWNER,
        verified: true,
        files: [
          { filename: "config/d6/salvor-inventory.v1.json", status: "added" },
          { filename: "monitor/src/index.ts", status: "modified" },
        ],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "touches-outside-config-d6");
    assert.ok(result.message.includes("monitor/src/index.ts"));
  });

  test("an unsigned owner commit without an approving review is rejected `commit-unsigned`", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "bbb222", authorLogin: OWNER, verified: false }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-unsigned");
  });

  test("an unsigned commit approved by an allowlisted owner's review on the carrying PR IS accepted (§7.2 path b)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ccc333",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "ccc333" }],
      }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
    assert.equal(result.record.signatureVerified, false);
  });

  test("an approving review by a NON-allowlisted reviewer is not approval", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ddd444",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: "another-engineer", state: "APPROVED", commitSha: "ddd444" }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("a review bound to a DIFFERENT commit SHA does not approve this blob", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "eee555",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "old-sha-not-this-one" }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("commit-source failure fails closed as `verification-unavailable`", async () => {
    const { config, text } = configWith();
    const result = await verify({ config, text, source: fakeSource({ throwOnCommit: true }) });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
  });
});

describe("owner-commit verification — approval reference and digest", () => {
  test("an approval_reference that resolves to no record fails closed (D6-A-1.3)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "fff666",
        authorLogin: OWNER,
        verified: true,
        recordExists: false,
      }),
    });
    assert.ok(
      result.status === "rejected" && result.reasonCode === "approval-reference-unresolved",
    );
  });

  test("a record that exists but does not name this inventory version fails closed", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "aaa777",
        authorLogin: OWNER,
        verified: true,
        recordText: "an unrelated owner decision about cadence",
      }),
    });
    assert.ok(
      result.status === "rejected" && result.reasonCode === "approval-reference-unresolved",
    );
  });

  test("tampered bytes (digest mismatch vs pinned) reject even with a perfect commit (D6-A-1.5)", async () => {
    const { config, text } = configWith();
    const tampered = JSON.parse(text) as D6InventoryDocument;
    // Tamper a value that keeps the schema, scope, and version naming
    // intact so the rejection lands specifically on the digest pin.
    tampered.attestation.effective_date = "2026-11-01";
    const result = await verify({
      config,
      text: JSON.stringify(tampered),
      source: fakeSource({ sha: "bbb888", authorLogin: OWNER, verified: true }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "digest-mismatch");
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — scope binding and staleness", () => {
  test("inventory scope differing from the configured environment fails closed (D6-A-1.9)", async () => {
    const differentScope = doc();
    differentScope.scope.pool_address =
      POOL === syntheticKey(13) ? syntheticKey(999) : syntheticKey(13);
    const text = JSON.stringify(differentScope);
    const digest = canonicalDigest(JSON.parse(text));
    const loaded = loadD6Config({
      GY_D6_CLUSTER: "devnet",
      GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
      GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
      GY_D6_POOL_ADDRESS: POOL,
      GY_D6_LP_MINT: MINT,
      GY_D6_RPC_PRIMARY_URL: "https://primary.example.invalid",
      GY_D6_APPROVER_ALLOWLIST: OWNER,
      GY_D6_INVENTORY_DIGEST: digest,
      GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
    });
    if (!loaded.ok) throw new Error("fixture config invalid");
    const result = await verify({
      config: loaded.config,
      text,
      source: fakeSource({ sha: "ccc999", authorLogin: OWNER, verified: true }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "identity-mismatch");
    assert.ok(result.message.includes("pool_address"));
  });

  test("approval older than the 30-day budget flags stale and does NOT claim authoritative coverage (warn policy)", async () => {
    const { config, text } = configWith();
    const staleConfig: D6Config = { ...config, stalePolicy: "warn" };
    const result = await verify({
      config: staleConfig,
      text,
      source: fakeSource({
        sha: "ddd000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-01-01T00:00:00Z",
      }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.stale, true);
    assert.equal(result.usableForObservation, true); // run proceeds, flagged non-authoritative
  });

  test("stale approval under the halt policy fails closed (D6-OD-3 halt option)", async () => {
    const { config, text } = configWith();
    const haltConfig: D6Config = { ...config, stalePolicy: "halt" };
    const result = await verify({
      config: haltConfig,
      text,
      source: fakeSource({
        sha: "eee000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-01-01T00:00:00Z",
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "inventory-stale-halt");
  });

  test("fresh approval is not stale", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "fff000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-11-25T00:00:00Z",
      }),
    });
    assert.ok(result.status === "approved" && result.stale === false);
  });
});

describe("owner-commit verification — the approved path and exposure rules", () => {
  test("a signed, allowlisted, reference-resolved, digest-matching commit approves; record matches §13.2 shape", async () => {
    const wallets = [
      { wallet: syntheticKey(55), label: "executor-main", role: "executor", added_in_version: 1 },
    ] as D6InventoryDocument["wallets"];
    const { config, text } = configWith({}, wallets);
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "0123456789abcdef", authorLogin: OWNER, verified: true }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.deepEqual(
      { ...result.record },
      {
        inventoryId: result.record.inventoryId,
        version: 1,
        commitSha: "0123456789abcdef",
        approverLogin: OWNER,
        signatureVerified: true,
        approvalReference: "GY-D6-ODR-001",
        completenessAttested: true,
        effectiveDate: "2026-12-01",
        walletCount: 1,
        verifiedAt: "2026-12-01T00:00:00Z",
      },
    );
    assert.equal(result.wallets.length, 1);
    assert.equal(result.wallets[0].wallet, syntheticKey(55));
    assert.equal(result.emptyWalletList, false);
    assert.equal(result.stale, false);
  });

  test("an approved EMPTY wallet list is valid-with-coverage-zero, not a coverage claim (D6-A-1.7)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "111222", authorLogin: OWNER, verified: true }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.emptyWalletList, true);
    assert.equal(result.record.walletCount, 0);
    assert.equal(result.wallets.length, 0);
  });

  test("EVERY rejection variant exposes no wallet list", async () => {
    const { config, text } = configWith();
    const results = [
      await verify({ config, text: null, source: fakeSource({ sha: "s1" }) }),
      await verify({ config, text, source: fakeSource({}) }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s2", authorLogin: ENGINEER, verified: true }),
      }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s3", authorLogin: OWNER, verified: false }),
      }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s4", authorLogin: OWNER, verified: true, recordExists: false }),
      }),
      await verify({
        config,
        text: JSON.stringify({ ...JSON.parse(text), version: 9 }),
        source: fakeSource({ sha: "s5", authorLogin: OWNER, verified: true }),
      }),
    ];
    for (const r of results) {
      assert.equal(r.status, "rejected");
      assert.ok(!("wallets" in r), "rejections must never expose wallets");
    }
  });
});

describe("the observation gate — no wallet/RPC reads from unverified inventory", () => {
  test("assertUsableForObservation throws on every rejected verification", async () => {
    const { config, text } = configWith();
    const rejected = [
      await verify({ config, text: null, source: fakeSource({ sha: "g1" }) }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "g2", authorLogin: ENGINEER, verified: true }),
      }),
    ];
    for (const r of rejected) {
      assert.throws(() => assertUsableForObservation(r), /inventory not usable for observation/);
    }
  });

  test("assertUsableForObservation returns the approved verification — the ONLY route to wallet addresses", async () => {
    const wallets = [
      { wallet: syntheticKey(77), label: "sub-1", role: "subwallet", added_in_version: 1 },
    ] as D6InventoryDocument["wallets"];
    const { config, text } = configWith({}, wallets);
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "g3", authorLogin: OWNER, verified: true }),
    });
    const approved = assertUsableForObservation(result);
    assert.equal(approved.wallets.length, 1);
    assert.equal(approved.wallets[0].wallet, syntheticKey(77));
  });
});

describe("owner-commit verification — exact-commit review binding (regression)", () => {
  test("an owner approval made against an EARLIER commit does not authorize a newer inventory commit", async () => {
    // Scenario: owner approves inventory content at commit `earlier-sha`;
    // afterwards a NEWER commit changes the inventory blob on main. The
    // loader must fetch the introducing commit of the CURRENT blob and
    // require the review to be bound to THAT exact SHA.
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "newer-inventory-sha",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "earlier-sha" }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
    assert.ok(!("wallets" in result));
  });

  test("a review with NO commit binding (commit_id null) can never authorize a specific blob", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "abc999",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: null }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("an owner review bound to the exact introducing SHA authorizes (case-insensitive hex)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ABCDEF123456",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "abcdef123456" }],
      }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
  });
});

describe("owner-commit verification — freshness evidence fails closed", () => {
  test("an unparseable commit date is rejected, never treated as fresh", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ts1",
        authorLogin: OWNER,
        verified: true,
        date: "not-a-timestamp",
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-timestamp-invalid");
    assert.ok(!("wallets" in result));
  });

  test("a commit date in the FUTURE relative to the verification clock is rejected (clock skew or forged metadata)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ts2",
        authorLogin: OWNER,
        verified: true,
        date: "2026-12-02T00:00:00Z",
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-timestamp-invalid");
  });

  test("an unparseable verification-clock reading is rejected", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "ts3", authorLogin: OWNER, verified: true }),
      nowIso: () => "garbage-clock",
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-timestamp-invalid");
  });

  test("freshness is computed against the INJECTED clock (deterministic, not ambient Date.now())", async () => {
    const { config, text } = configWith();
    // The fixture commit date is 2026-11-20. Against an injected clock of
    // 2026-12-01 the approval is 11 days old — fresh. The same source with
    // a clock pushed past the 30-day budget must be stale: proves the
    // budget math uses the injected clock, not the wall clock.
    const fresh = await verify({
      config,
      text,
      source: fakeSource({ sha: "ts4", authorLogin: OWNER, verified: true }),
    });
    assert.ok(fresh.status === "approved" && fresh.stale === false);
    const stale = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ts5",
        authorLogin: OWNER,
        verified: true,
        date: "2026-01-01T00:00:00Z",
      }),
    });
    assert.ok(stale.status === "approved" && stale.stale === true);
  });

  test("freshness boundary: exactly at the budget is NOT stale; one millisecond past it is", async () => {
    const { config, text } = configWith();
    const atBoundary = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ts6",
        authorLogin: OWNER,
        verified: true,
        date: "2026-11-01T00:00:00.000Z",
      }),
    });
    assert.ok(atBoundary.status === "approved" && atBoundary.stale === false);
    const pastBoundary = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ts7",
        authorLogin: OWNER,
        verified: true,
        date: "2026-10-31T23:59:59.999Z",
      }),
    });
    assert.ok(pastBoundary.status === "approved" && pastBoundary.stale === true);
  });
});

// ─── Default GitHub REST adapter — exercised with a mocked fetch ─────────
//
// These tests exist because the loader tests above use injected fake
// sources; they cannot establish that the REAL GitHub integration parses
// the actual response shapes. The adapter is run here against scripted
// HTTP responses mirroring the GitHub REST contract: the list-commits
// response (which does NOT include a files array) and the commit-detail
// response (which does), PR reviews carrying their own commit_id, and
// non-OK HTTP responses.

interface RecordedRequest {
  url: string;
}

/** Sequential scripted responses for the adapter's GETs (optional extra headers, e.g. `Link` pagination). */
function mockFetch(
  script: Array<{ status: number; body: unknown; headers?: Record<string, string> }>,
): {
  fetchImpl: typeof fetch;
  requests: RecordedRequest[];
} {
  const requests: RecordedRequest[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    requests.push({ url });
    const next = script.shift();
    if (next === undefined) return new Response("script exhausted", { status: 500 });
    return new Response(next.status === 200 ? JSON.stringify(next.body) : "error", {
      status: next.status,
      headers: { "Content-Type": "application/json", ...(next.headers ?? {}) },
    });
  }) as typeof fetch;
  return { fetchImpl, requests };
}

const LIST_BODY = [
  {
    sha: "introducing-sha",
    // Deliberately NO `files` field: the list-commits response does not
    // carry the changed-file list.
    commit: { message: "should be superseded by the detail response" },
  },
];

function detailBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sha: "introducing-sha",
    commit: {
      message: "chore(d6): inventory v1",
      author: { name: "owner", date: "2026-11-20T00:00:00Z" },
      committer: { name: "owner", date: "2026-11-20T00:00:00Z" },
      verification: { verified: true, reason: null },
    },
    author: { login: OWNER },
    committer: { login: OWNER },
    files: [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
    ...overrides,
  };
}

describe("GitHub REST adapter — commit-detail file list (regression for the list-response defect)", () => {
  test("getIntroducingCommit fetches the commit DETAIL and takes the file list from it", async () => {
    const { fetchImpl, requests } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody() },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const info = await source.getIntroducingCommit("config/d6/salvor-inventory.v1.json");
    assert.ok(info !== null);
    assert.equal(info.sha, "introducing-sha");
    // Two GETs: the path-list to identify the SHA, then the detail fetch
    // that actually carries `files`.
    assert.equal(requests.length, 2);
    assert.ok(requests[0].url.includes("/commits?sha=main&path="));
    assert.ok(requests[1].url.endsWith("/commits/introducing-sha"));
    assert.equal(info.files.length, 1);
    assert.equal(info.files[0].filename, "config/d6/salvor-inventory.v1.json");
    assert.equal(info.verification.verified, true);
    assert.equal(info.authorLogin, OWNER);
  });

  test("a detail response with a MISSING file list yields files: [] and the loader fails closed", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody({ files: undefined }) },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const info = await source.getIntroducingCommit("config/d6/salvor-inventory.v1.json");
    assert.ok(info !== null);
    assert.equal(info.files.length, 0); // never an assumed-complete list
    // Loader integration with its OWN scripted source (fresh script),
    // replaying exactly what the adapter produced for the missing list.
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({ ...info }),
        getApprovingReviews: async () => [],
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "touches-outside-config-d6");
    assert.ok(result.message.includes("(no file list available)"));
  });

  test("a non-OK response fails closed as verification-unavailable", async () => {
    const { fetchImpl } = mockFetch([{ status: 502, body: null }]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    await assert.rejects(
      () => source.getIntroducingCommit("config/d6/salvor-inventory.v1.json"),
      VerificationUnavailableError,
    );
    const { config, text } = configWith();
    const result = await verify({ config, text, source });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
  });
});

describe("GitHub REST adapter — review commit_id binding (regression for the attribution defect)", () => {
  test("the adapter returns each review's OWN commit_id, not the queried SHA", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] }, // PRs associated with the commit
      {
        status: 200,
        body: [
          // An approval submitted on an EARLIER commit — commit_id is the
          // review's own binding, NOT the commit we asked about.
          { state: "APPROVED", user: { login: OWNER }, commit_id: "earlier-sha" },
          // A review with no commit binding.
          { state: "APPROVED", user: { login: "someone-else" }, commit_id: null },
        ],
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const reviews = await source.getApprovingReviews("introducing-sha");
    assert.equal(reviews.length, 2);
    assert.equal(reviews[0].commitSha, "earlier-sha");
    assert.equal(reviews[1].commitSha, null);
    // And the loader rejects: neither review binds to the introducing SHA.
    // (Fresh scripted reviews — the probe above consumed the first script.)
    const { config, text } = configWith();
    const { fetchImpl: reviewFetch } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      {
        status: 200,
        body: [
          { state: "APPROVED", user: { login: OWNER }, commit_id: "earlier-sha" },
          { state: "APPROVED", user: { login: "someone-else" }, commit_id: null },
        ],
      },
    ]);
    const reviewSource = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: reviewFetch,
      decisionRecordPaths: [],
    });
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({
          sha: "introducing-sha",
          authorLogin: ENGINEER,
          committerLogin: ENGINEER,
          date: "2026-11-20T00:00:00Z",
          message: "m",
          verification: { verified: false, reason: "unsigned" },
          files: [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
        }),
        getApprovingReviews: (sha) => reviewSource.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("the loader accepts a PR-mediated approval whose API commit_id equals the introducing SHA", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      {
        status: 200,
        body: [{ state: "APPROVED", user: { login: OWNER }, commit_id: "introducing-sha" }],
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({
          sha: "introducing-sha",
          authorLogin: ENGINEER,
          committerLogin: ENGINEER,
          date: "2026-11-20T00:00:00Z",
          message: "m",
          verification: { verified: false, reason: "unsigned" },
          files: [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
        }),
        getApprovingReviews: (sha) => source.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
  });
});

describe("GitHub REST adapter — changed-file pagination (fail-closed completeness)", () => {
  // GitHub returns at most 300 changed files per page on the commit-detail
  // endpoint (up to 3,000 total), with `Link` header pagination. A commit
  // whose FIRST page is entirely in-scope can hide an out-of-scope file on
  // a later page — the loader must see the COMPLETE list or fail closed.

  function page300InScope(): Array<{ filename: string; status: string }> {
    return Array.from({ length: 300 }, (_, i) => ({
      filename: `config/d6/generated-${i}.json`,
      status: "modified",
    }));
  }

  const LINK_NEXT =
    '<https://api.github.com/repos/GraveYield/salvor-bots/commits/introducing-sha?page=2>; rel="next", <https://api.github.com/repos/GraveYield/salvor-bots/commits/introducing-sha?page=2>; rel="last"';

  test("an out-of-scope file on a SECOND page is followed and rejects the commit", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody({ files: page300InScope() }), headers: { Link: LINK_NEXT } },
      {
        status: 200,
        body: detailBody({
          files: [{ filename: "docs/leaked-out-of-scope.md", status: "added" }],
        }),
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const info = await source.getIntroducingCommit("config/d6/salvor-inventory.v1.json");
    assert.ok(info !== null);
    // The adapter followed the Link header: 300 + 1 files, the out-of-scope
    // one included.
    assert.equal(info.files.length, 301);
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({ ...info }),
        getApprovingReviews: async () => [],
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "touches-outside-config-d6");
    assert.ok(result.message.includes("docs/leaked-out-of-scope.md"));
  });

  test("all pages followed and entirely in-scope ⇒ verification proceeds", async () => {
    const { fetchImpl, requests } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody({ files: page300InScope() }), headers: { Link: LINK_NEXT } },
      {
        status: 200,
        body: detailBody({ files: [{ filename: "config/d6/more.json", status: "added" }] }),
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    const info = await source.getIntroducingCommit("config/d6/salvor-inventory.v1.json");
    assert.ok(info !== null);
    assert.equal(info.files.length, 301);
    assert.equal(requests.length, 3); // list + detail page 1 + page 2
    assert.ok(requests[2].url.includes("page=2"));
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({ ...info }),
        getApprovingReviews: async () => [],
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.equal(result.status, "approved");
  });

  test("a full 300-file page with NO pagination link is an UNRESOLVABLE completeness state ⇒ fail closed", async () => {
    // A stripped/missing Link header on a cap-sized page cannot be
    // distinguished from more pages, so the adapter refuses to certify a
    // possibly-truncated list.
    const { fetchImpl } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody({ files: page300InScope() }) }, // no Link header
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    await assert.rejects(
      () => source.getIntroducingCommit("config/d6/salvor-inventory.v1.json"),
      VerificationUnavailableError,
    );
    // Loader integration with its own fresh scripted source (the probe
    // above consumed the first script).
    const { fetchImpl: loaderFetch } = mockFetch([
      { status: 200, body: LIST_BODY },
      { status: 200, body: detailBody({ files: page300InScope() }) }, // no Link header
    ]);
    const loaderSource = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: loaderFetch,
      decisionRecordPaths: [],
    });
    const { config, text } = configWith();
    const result = await verify({ config, text, source: loaderSource });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
    assert.ok(result.message.includes("completeness cannot be established"));
  });
});

describe("GitHub REST adapter — latest effective review decision (no stale approvals)", () => {
  function review(
    state: string,
    login: string,
    commitId: string | null,
    submittedAt: string,
    id: number,
  ): Record<string, unknown> {
    return { state, user: { login }, commit_id: commitId, submitted_at: submittedAt, id };
  }

  function reviewScript(sequence: Array<Record<string, unknown>>): {
    source: ReturnType<typeof createGitHubOwnerCommitSource>;
  } {
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      { status: 200, body: sequence },
    ]);
    return {
      source: createGitHubOwnerCommitSource({
        repo: "GraveYield/salvor-bots",
        fetchImpl,
        decisionRecordPaths: [],
      }),
    };
  }

  const COMMIT = "introducing-sha";
  const T0 = "2026-11-20T10:00:00Z";
  const T1 = "2026-11-21T10:00:00Z";
  const T2 = "2026-11-22T10:00:00Z";

  test("approval FOLLOWED BY a change request from the same owner on the same SHA is NOT an effective approval", async () => {
    const sequence = [
      review("APPROVED", OWNER, COMMIT, T0, 1),
      review("CHANGES_REQUESTED", OWNER, COMMIT, T1, 2),
    ];
    const probe = reviewScript(sequence);
    const reviews = await probe.source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 0); // the stale approval is not surfaced
    // Loader integration with its own fresh scripted source (the probe
    // consumed the first script).
    const loader = reviewScript(sequence);
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: async () => ({
          sha: COMMIT,
          authorLogin: ENGINEER,
          committerLogin: ENGINEER,
          date: "2026-11-20T00:00:00Z",
          message: "m",
          verification: { verified: false, reason: "unsigned" },
          files: [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
        }),
        getApprovingReviews: (sha) => loader.source.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("a DISMISSED approval is not an effective approval", async () => {
    const { source } = reviewScript([
      review("APPROVED", OWNER, COMMIT, T0, 1),
      review("DISMISSED", OWNER, COMMIT, T1, 2),
    ]);
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 0);
  });

  test("change request FOLLOWED BY approval is an effective approval bound to its commit", async () => {
    const { source } = reviewScript([
      review("CHANGES_REQUESTED", OWNER, COMMIT, T0, 1),
      review("APPROVED", OWNER, COMMIT, T1, 2),
    ]);
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].login, OWNER);
    assert.equal(reviews[0].commitSha, COMMIT);
  });

  test("COMMENTED after an approval does NOT cancel the effective approval", async () => {
    const { source } = reviewScript([
      review("APPROVED", OWNER, COMMIT, T0, 1),
      review("COMMENTED", OWNER, COMMIT, T1, 2),
    ]);
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].commitSha, COMMIT);
  });

  test("ordering is derived from submitted_at, NOT from API response order", async () => {
    // Reviews returned out of chronological order: the LATER change request
    // still supersedes the earlier approval.
    const { source } = reviewScript([
      review("CHANGES_REQUESTED", OWNER, COMMIT, T1, 2),
      review("APPROVED", OWNER, COMMIT, T0, 1),
    ]);
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 0);
  });

  test("an effective approval from a DIFFERENT reviewer survives alongside a superseded owner decision", async () => {
    const { source } = reviewScript([
      review("APPROVED", "second-owner", COMMIT, T0, 1),
      review("APPROVED", OWNER, COMMIT, T1, 2),
      review("CHANGES_REQUESTED", OWNER, COMMIT, T2, 3),
    ]);
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].login, "second-owner");
    assert.equal(reviews[0].commitSha, COMMIT);
  });
});

describe("GitHub REST adapter — review-history pagination (fail-closed completeness)", () => {
  // Both the associated-PR lookup and each PR's review list are paginated
  // endpoints (GitHub default 30, max 100 per page). The latest-effective-
  // decision logic is only sound over the COMPLETE review history: an
  // owner's later CHANGES_REQUESTED on page 2 must be able to supersede an
  // APPROVED on page 1. Tests use perPage: 2 so pages are small and the
  // cap/no-link ambiguity is deterministic.

  function review(
    state: string,
    login: string,
    commitId: string | null,
    submittedAt: string,
    id: number,
  ): Record<string, unknown> {
    return { state, user: { login }, commit_id: commitId, submitted_at: submittedAt, id };
  }

  const COMMIT = "introducing-sha";
  const T0 = "2026-11-20T10:00:00Z";
  const T1 = "2026-11-21T10:00:00Z";

  function stubCommit() {
    return async () => ({
      sha: COMMIT,
      authorLogin: ENGINEER,
      committerLogin: ENGINEER,
      date: "2026-11-20T00:00:00Z",
      message: "m",
      verification: { verified: false, reason: "unsigned" },
      files: [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
    });
  }

  test("approval on page 1 SUPERSEDED by a change request on page 2 ⇒ no effective approval, loader rejects", async () => {
    const { fetchImpl, requests } = mockFetch([
      { status: 200, body: [{ number: 13 }] }, // associated PRs (1 item < perPage, complete)
      // Reviews page 1: full (2 items = perPage) WITH a next link.
      {
        status: 200,
        body: [
          review("APPROVED", OWNER, COMMIT, T0, 1),
          review("COMMENTED", "bystander", COMMIT, T0, 2),
        ],
        headers: {
          Link: '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2>; rel="next"',
        },
      },
      // Reviews page 2: the SAME owner later requests changes.
      { status: 200, body: [review("CHANGES_REQUESTED", OWNER, COMMIT, T1, 3)] },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 0); // page 2 superseded the page-1 approval
    assert.ok(requests.some((r) => r.url.includes("pulls/13/reviews") && r.url.includes("page=2")));
    // Loader integration (fresh scripted source).
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: (() => {
        const { fetchImpl: f2 } = mockFetch([
          { status: 200, body: [{ number: 13 }] },
          {
            status: 200,
            body: [
              review("APPROVED", OWNER, COMMIT, T0, 1),
              review("COMMENTED", "bystander", COMMIT, T0, 2),
            ],
            headers: {
              Link: '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2>; rel="next"',
            },
          },
          { status: 200, body: [review("CHANGES_REQUESTED", OWNER, COMMIT, T1, 3)] },
        ]);
        return f2;
      })(),
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("a change request on page 1 SUPERSEDED by the same owner's APPROVED on page 2 ⇒ effective approval RECOGNIZED", async () => {
    // The inverse supersession direction across pages: the latest
    // effective decision (the page-2 APPROVED) must win over the earlier
    // page-1 CHANGES_REQUESTED — pagination must not lose later approvals.
    const script = () =>
      mockFetch([
        { status: 200, body: [{ number: 13 }] },
        // Reviews page 1: full (2 items = perPage) WITH a next link; the
        // owner's earlier decision here is CHANGES_REQUESTED.
        {
          status: 200,
          body: [
            review("CHANGES_REQUESTED", OWNER, COMMIT, T0, 1),
            review("COMMENTED", "bystander", COMMIT, T0, 2),
          ],
          headers: {
            Link: '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2>; rel="next"',
          },
        },
        // Reviews page 2: the SAME owner later approves — the latest
        // effective decision, so the approval MUST be surfaced.
        { status: 200, body: [review("APPROVED", OWNER, COMMIT, T1, 3)] },
      ]);
    const { fetchImpl, requests } = script();
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].login, OWNER);
    assert.equal(reviews[0].state, "APPROVED");
    assert.equal(reviews[0].commitSha, COMMIT); // the review's OWN commit_id
    assert.ok(requests.some((r) => r.url.includes("page=2")));
    // Loader integration: the later-page approval authorizes.
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: script().fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
  });

  test("a FAILED pagination response (non-OK later page) fails closed", async () => {
    const script = () =>
      mockFetch([
        { status: 200, body: [{ number: 13 }] },
        // Reviews page 1: full (2 items = perPage) WITH a next link...
        {
          status: 200,
          body: [
            review("COMMENTED", "bystander", COMMIT, T0, 1),
            review("COMMENTED", "other", COMMIT, T0, 2),
          ],
          headers: {
            Link: '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2>; rel="next"',
          },
        },
        // ...page 2 errors: the history cannot be completed → fail closed.
        { status: 502, body: null },
      ]);
    const { fetchImpl } = script();
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    await assert.rejects(() => source.getApprovingReviews(COMMIT), VerificationUnavailableError);
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: script().fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
  });

  test("associated-PR pagination is followed: a relevant PR on page 2 is NOT missed", async () => {
    const { fetchImpl, requests } = mockFetch([
      // Associated-PRs page 1: full (2 items = perPage) WITH a next link.
      {
        status: 200,
        body: [{ number: 11 }, { number: 12 }],
        headers: {
          Link: '<https://api.github.com/repos/GraveYield/salvor-bots/commits/introducing-sha/pulls?page=2>; rel="next"',
        },
      },
      // Page 2: the PR that actually carries the owner approval.
      { status: 200, body: [{ number: 13 }] },
      { status: 200, body: [] }, // reviews for PR 11
      { status: 200, body: [] }, // reviews for PR 12
      // Reviews for PR 13: an effective owner approval on the exact SHA.
      { status: 200, body: [review("APPROVED", OWNER, COMMIT, T0, 1)] },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].login, OWNER);
    assert.equal(reviews[0].commitSha, COMMIT);
    // All three PRs' review lists were fetched, and page 2 was followed.
    const reviewUrls = requests.map((r) => r.url).filter((u) => u.includes("/reviews"));
    assert.equal(reviewUrls.length, 3);
    assert.ok(
      requests.some(
        (r) => r.url.includes("commits/introducing-sha/pulls") && r.url.includes("page=2"),
      ),
      "the associated-PRs page-2 URL (from the Link header) was fetched",
    );
    // Loader accepts the PR-mediated approval.
    const loaderScript = mockFetch([
      {
        status: 200,
        body: [{ number: 11 }, { number: 12 }],
        headers: {
          Link: '<https://api.github.com/repos/GraveYield/salvor-bots/commits/introducing-sha/pulls?page=2>; rel="next"',
        },
      },
      { status: 200, body: [{ number: 13 }] },
      { status: 200, body: [] },
      { status: 200, body: [] },
      { status: 200, body: [review("APPROVED", OWNER, COMMIT, T0, 1)] },
    ]);
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: loaderScript.fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
  });

  test("a full page of reviews with NO pagination link is an UNRESOLVABLE completeness state ⇒ fail closed", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      // 2 items = perPage, no Link header: cannot be distinguished from
      // "more pages exist" → refuse to certify the truncated history.
      {
        status: 200,
        body: [
          review("APPROVED", OWNER, COMMIT, T0, 1),
          review("APPROVED", "other", COMMIT, T0, 2),
        ],
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    await assert.rejects(() => source.getApprovingReviews(COMMIT), VerificationUnavailableError);
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: (() => {
        const { fetchImpl: f2 } = mockFetch([
          { status: 200, body: [{ number: 13 }] },
          {
            status: 200,
            body: [
              review("APPROVED", OWNER, COMMIT, T0, 1),
              review("APPROVED", "other", COMMIT, T0, 2),
            ],
          },
        ]);
        return f2;
      })(),
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
    assert.ok(result.message.includes("completeness cannot be established"));
  });

  test("a non-array payload on a list endpoint fails closed", async () => {
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      { status: 200, body: { unexpected: "object" } },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    await assert.rejects(() => source.getApprovingReviews(COMMIT), VerificationUnavailableError);
  });

  test("a MALFORMED Link header on a page BELOW the cap fails closed (never read as a final page)", async () => {
    // The page is smaller than perPage AND carries a Link header whose
    // structure cannot be parsed reliably. The parser must not silently
    // equate "no parseable rel=next" with "genuinely final page" — the
    // continuation state is unresolvable, so verification aborts.
    const malformedCases: string[] = [
      "garbage", // no <url>; rel="..." structure at all
      "</pages/2>; rel=next", // unquoted rel value
      "<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2", // truncated before the rel part
      '<>; rel="next"', // empty continuation target
      '<https://api.github.com/repos/x?page=2>; rel="next" oops', // trailing content outside the entry grammar
    ];
    for (const linkValue of malformedCases) {
      const script = () =>
        mockFetch([
          { status: 200, body: [{ number: 13 }] },
          {
            status: 200,
            body: [review("APPROVED", OWNER, COMMIT, T0, 1)], // 1 item < perPage
            headers: { Link: linkValue },
          },
        ]);
      const { fetchImpl } = script();
      const source = createGitHubOwnerCommitSource({
        repo: "GraveYield/salvor-bots",
        fetchImpl,
        decisionRecordPaths: [],
        perPage: 2,
      });
      await assert.rejects(
        () => source.getApprovingReviews(COMMIT),
        VerificationUnavailableError,
        `expected fail-closed for Link header: ${String(linkValue)}`,
      );
      // Loader integration: the malformed header can never produce an
      // accepted verification from a possibly-truncated history.
      const loader = createGitHubOwnerCommitSource({
        repo: "GraveYield/salvor-bots",
        fetchImpl: script().fetchImpl,
        decisionRecordPaths: [],
        perPage: 2,
      });
      const { config, text } = configWith();
      const result = await verify({
        config,
        text,
        source: {
          getIntroducingCommit: stubCommit(),
          getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
          resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
        },
      });
      assert.ok(
        result.status === "rejected" && result.reasonCode === "verification-unavailable",
        `expected loader verification-unavailable for Link header: ${String(linkValue)}`,
      );
    }
  });

  test("a Link header with TWO rel=next entries fails closed (ambiguous continuation, adapter AND loader)", async () => {
    // Two rel="next" entries would let a naive "last match wins" parser
    // silently skip the first continuation page — the true continuation
    // is ambiguous, so the history is unresolvable and must abort.
    const dupLink =
      '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=2>; rel="next", ' +
      '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=99>; rel="next"';
    const script = () =>
      mockFetch([
        { status: 200, body: [{ number: 13 }] },
        {
          status: 200,
          // 2 items = perPage, so even the cap rule would reject — but
          // the assertion below proves the AMBIGUITY is what fired.
          body: [
            review("APPROVED", OWNER, COMMIT, T0, 1),
            review("APPROVED", "other", COMMIT, T0, 2),
          ],
          headers: { Link: dupLink },
        },
      ]);
    // Adapter: the ambiguous header is rejected outright, never followed
    // to either continuation URL.
    const { fetchImpl, requests } = script();
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    await assert.rejects(
      () => source.getApprovingReviews(COMMIT),
      (err: unknown) => {
        assert.ok(err instanceof VerificationUnavailableError);
        assert.match(err.message, /2 rel="next" entries/);
        assert.match(err.message, /ambiguous/);
        return true;
      },
    );
    assert.ok(
      !requests.some((r) => r.url.includes("?page=")),
      "neither continuation URL of the ambiguous header was fetched",
    );
    // Loader: the ambiguous pagination state can never produce an
    // accepted verification from a possibly-truncated history.
    const loader = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl: script().fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: {
        getIntroducingCommit: stubCommit(),
        getApprovingReviews: (sha) => loader.getApprovingReviews(sha),
        resolveDecisionRecord: async () => ({ exists: true, text: "inventory version 1" }),
      },
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
    assert.ok(result.message.includes('rel="next" entries'));
  });

  test("a VALID Link header carrying no rel=next on a below-cap page is a genuine final page", async () => {
    // Distinguishes the corrected parser from blanket rejection: a
    // structurally valid header that simply has no rel="next" entry
    // (e.g. only rel="prev"/"last" on the last page) is NOT malformed —
    // the single-page history is complete and the approval is surfaced.
    const { fetchImpl } = mockFetch([
      { status: 200, body: [{ number: 13 }] },
      {
        status: 200,
        body: [review("APPROVED", OWNER, COMMIT, T0, 1)], // 1 item < perPage
        headers: {
          Link: '<https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=1>; rel="prev", <https://api.github.com/repos/GraveYield/salvor-bots/pulls/13/reviews?page=3>; rel="last"',
        },
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
      perPage: 2,
    });
    const reviews = await source.getApprovingReviews(COMMIT);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].login, OWNER);
    assert.equal(reviews[0].state, "APPROVED");
  });

  test("a MALFORMED Link header on a commit-detail page fails closed (changed-file path)", async () => {
    // The same parser guards the commit-detail changed-file pagination;
    // a malformed header there aborts the verification too.
    const { fetchImpl } = mockFetch([
      { status: 200, body: LIST_BODY },
      {
        status: 200,
        body: detailBody(),
        headers: { Link: "not-a-link-header" },
      },
    ]);
    const source = createGitHubOwnerCommitSource({
      repo: "GraveYield/salvor-bots",
      fetchImpl,
      decisionRecordPaths: [],
    });
    await assert.rejects(
      () => source.getIntroducingCommit("config/d6/salvor-inventory.v1.json"),
      VerificationUnavailableError,
    );
  });

  test("an invalid perPage option fails fast at construction", () => {
    assert.throws(
      () => createGitHubOwnerCommitSource({ repo: "GraveYield/salvor-bots", perPage: 101 }),
      /perPage must be an integer in 1..100/,
    );
    assert.throws(
      () => createGitHubOwnerCommitSource({ repo: "GraveYield/salvor-bots", perPage: 0 }),
      /perPage must be an integer in 1..100/,
    );
  });
});
