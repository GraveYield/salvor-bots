# D6-0 — Configuration and Verifiable Inventory Contract

**Status:** implemented on `feat/d6-0-config-inventory-contract` (D6-0 only; the first bounded PR of the approved D6 sequence per GY-D6-SPEC-002 v1.12 §18.1 "PR 1").
**Governing sources:** GY-D6-SPEC-002 v1.12-draft (merged via PR #11, merge commit `1436df9a9a41f892abeba9960d643bd1e80c9891` on `main`) — §7 (inventory governance), §10 (identity controls), §18.1 (D6-0 scope), §20 (approved owner decisions) — and the canonical owner-decision record **GY-D6-ODR-001** (`docs/specs/D6_Owner_Decision_Record.md`).

This document describes what D6-0 implements, how it fails closed, and which owner-supplied values are still outstanding. It does **not** describe D6-1 or any later D6 step; none of those are implemented here.

---

## 1. What D6-0 is

D6-0 delivers the configuration and verifiable inventory contract and nothing else: the `GY_D6_*` environment schema (both program-id identities), the strict `gy.d6-salvor-inventory.v1` schema including the completeness attestation, the owner-commit verification loader, `.env.example` with safe placeholders, and documentation. **No inventory content is shipped** — the inventory document does not exist in this repository and must be introduced only by the owner's verified commit (§5 below). D6-0 stays read-only with respect to the chain: the new modules make no RPC calls, read no wallets, and contain no signing or execution path.

Implementation location: the `@graveyield/monitor` workspace (`monitor/src/d6/`), which is read-only by construction and already carries the no-signing boundary. Exported from `monitor/src/index.ts`.

> Placement note: specification §15.1 places all D6 changes in `graveyield-console` and §15.3 leaves `salvor-bots` unchanged for D6. The D6-0 work is implemented in this repository per the owner's explicit implementation instruction; when the D6 monitor lands in its governing repository, this contract moves with it. The retired-program-id table (`RETIRED_PROGRAM_IDS`, spec §10.1, console `data.ts`) is likewise outside this repository — see §6 (limitations).

## 2. The configuration contract (`monitor/src/d6/config.ts`)

`loadD6Config(env)` validates the environment and returns either a fully validated `D6Config` or **every** error found. It never throws for configuration problems and never substitutes an invented default for a missing required value.

| Variable | Required | Validation | Notes |
| --- | --- | --- | --- |
| `GY_D6_CLUSTER` | yes | `devnet` \| `mainnet-beta` | unset ⇒ fail closed (§10.3) |
| `GY_D6_GRAVEVAULT_PROGRAM_ID` | yes | base58 decoding to exactly 32 bytes | §10.1 derivation root; must equal inventory scope; retirement check — see §6 |
| `GY_D6_EXPECTED_AMM_PROGRAM_ID` | no | 32-byte base58 when present | §10.2 **cross-check pin only**; never used for derivation or owner checks; must be distinct from the GraveVault id (conflation rejected) |
| `GY_D6_POOL_ADDRESS`, `GY_D6_LP_MINT` | yes | 32-byte base58 | must equal inventory scope |
| `GY_D6_RPC_PRIMARY_URL` | yes | absolute HTTPS URL, no embedded credentials | unset primary fails closed; **no devnet public default** (§10.3) |
| `GY_D6_RPC_SECONDARY_URL` | no | same | dual-provider independence evidence (§10.7) is a later D6 concern, not D6-0 |
| `GY_D6_APPROVER_ALLOWLIST` | **owner-supplied** | comma-separated syntactically valid GitHub logins, non-empty | D6-OD-14; absent/empty/invalid ⇒ fail closed |
| `GY_D6_INVENTORY_PATH` | no | repo-relative path, no traversal | default `config/d6/salvor-inventory.v1.json` (OD-1 repo-file storage) |
| `GY_D6_INVENTORY_DIGEST` | **owner-supplied** | 64 hex chars | OD-1 digest-referenced storage; the owner's pinned SHA-256 of the approved canonical bytes |
| `GY_D6_INVENTORY_GITHUB_REPO` | **owner-supplied** | `owner/repo` | where commit verification runs (§7.2 item 3) |
| `GY_D6_INVENTORY_FRESHNESS_DAYS` | no | integer 1–3650 | approved default **30** (D6-OD-3) |
| `GY_D6_STALE_POLICY` | no | `warn` \| `halt` | approved default **warn** (D6-OD-3: warn+flag, halt configurable) |

Errors are classified so operators can distinguish misconfiguration from missing owner input:

- `required-missing` / `invalid` — engineering-fixable configuration errors.
- `owner-outstanding-missing` / `owner-outstanding-invalid` — the variable's **value** can only come from the owner (allowlist, digest pin, repo coordinates). These fail closed exactly like hard errors; the classification only says *who* must supply the value. **No default is invented for any of them.**

Two approved policy defaults (30-day freshness, `warn` stale policy) are owner decisions D6-OD-3, recorded verbatim — they are not invented values.

## 3. The inventory v1 contract (`monitor/src/d6/inventory.ts`)

The inventory is an owner-approved, versioned JSON document with identity `gy.d6-salvor-inventory.v1`:

- **Strict schema** — exact keys at every level (top level, `scope`, wallet entries, `attestation`); any extra or missing key rejects the whole document. Never a partial load.
- **Version and identity** — integer `version ≥ 1`; the document's identity is the SHA-256 over its **canonical bytes** (deterministic JSON: recursively sorted keys, no whitespace — `canonicalJsonBytes` / `canonicalDigest`). The canonicalization rule is fixed so that byte identity is reproducible across loaders.
- **Address validity** — every address (wallets and all scope fields) must be base58 decoding to **exactly 32 bytes**.
- **Scope binding** — all five scope fields are mandatory: `cluster`, `pool_address`, `lp_mint`, `gravevault_program_id` (§10.1 derivation root), `expected_amm_program_id` (§10.2 registry cross-check pin). The two program ids are **distinct identities with distinct sources**; a document that conflates them is rejected.
- **Wallet entries** — `wallet`, `label`, `role` (`executor` | `subwallet` | `other`), `added_in_version` (integer, 1 ≤ n ≤ document version), optional `notes`. Duplicates — two entries resolving to the same 32 bytes after base58 canonicalization — reject the whole document.
- **Completeness attestation (mandatory)** — `attestation.text` must equal the fixed attestation text (`D6_COMPLETENESS_ATTESTATION_TEXT`, §7.2 item 4, per DR-003 §5.2) verbatim, plus a valid ISO `effective_date`. Missing or altered ⇒ the document is rejected **whole** (§7.4). The system never claims completeness beyond this attestation.
- **`approval_reference`** — non-empty at the schema layer; its *resolution* is verified by the loader (§4).
- **Empty wallet list** — schema-valid (coverage zero, standing warning) but **never** an approval and never a coverage claim; approval comes only from §4.

The parser never approves anything and never exposes a route to wallets; it returns the validated document and its digest, and the digest is what the loader compares against the owner's pin (tamper detection).

## 4. Owner-commit verification (`monitor/src/d6/ownerCommit.ts`)

**A digest proves the identity of bytes; it does not prove who authorized them.** Approval is verified at every load by the §7.2 procedure, in fail-closed order:

1. The allowlist must exist and be non-empty (defense in depth; config load already fails closed).
2. The inventory document must exist. **In the D6-0 handover state it does not** ⇒ rejection `inventory-absent` — explicitly *not* an empty approved inventory.
3. Strict schema parse (whole-document rejections surface their specific code).
4. Scope vs configured environment: any mismatch (`cluster`, `pool_address`, `lp_mint`, `gravevault_program_id`, `expected_amm_program_id` when pinned) ⇒ `identity-mismatch` (§7.4/§10.4).
5. The **introducing commit on `main`** is identified from the path-filtered commit list, then fetched in full from the commit-detail endpoint (`GET /repos/{repo}/commits/{sha}`) — the list response does **not** carry the changed-file list, so the file list is always taken from the detail response. The detail response's changed-file list is paginated (300 files per page, up to 3,000), so **all pages are followed via the `Link` header** and the complete list is validated. If completeness cannot be established — a full 300-file page arrives with no pagination link (header missing/stripped), or pagination exceeds 50 pages — verification aborts with `verification-unavailable` rather than validating a possibly-truncated list. A missing file list yields an empty list and the loader fails closed (never an assumed-complete list).
6. The commit must touch **only** `config/d6/` files ⇒ otherwise `touches-outside-config-d6` (an empty file list fails closed with the same code).
7. Authorization, by exactly one of the two §7.2 item 2 mechanisms:
   - **Commit path:** the commit is cryptographically verified (`verification.verified == true`, GitHub web-flow or GPG) **and** its author or committer is on the owner allowlist. An unsigned commit with an allowlisted author ⇒ `commit-unsigned`.
   - **Review path:** an allowlisted owner's approving review whose own `commit_id` (the commit the review was submitted on, per the GitHub API) **exactly matches** the inventory-introducing commit SHA, **and** which is the reviewer's latest effective decision: GitHub review history is a sequence per reviewer, an approval is superseded by that same reviewer's later `CHANGES_REQUESTED` or `DISMISSED` review (`COMMENTED` does not change the effective decision), and only the latest decision-bearing review counts — a stale approval followed by a change request is not an approval. An approval made against an earlier commit does not authorize later, different inventory content; a review with no commit binding can never authorize a specific blob.
   - Anything else — including a signed commit authored by a non-allowlisted engineering or automation account, or a repository that merely contains the file — ⇒ `approver-not-allowlisted`. **Prior PR authorship or commit history confers no authority** (D6-OD-14; §7.5: a signature proves identity, never authorization).
8. `approval_reference` must resolve to an existing owner decision record **that names this inventory version** ⇒ otherwise `approval-reference-unresolved`.
9. The recomputed canonical digest must equal the owner's pinned digest ⇒ otherwise `digest-mismatch` (tamper detection, D6-A-1.5).
10. Freshness (D6-OD-3): computed against the injected verification clock (never the ambient wall clock, so behavior is deterministic and testable). An approval older than the budget (default 30 days) is **stale**. Under `warn` the run proceeds with the inventory flagged non-authoritative; under `halt` ⇒ `inventory-stale-halt`. Timestamp evidence that is missing, unparseable, or in the **future** relative to the verification clock ⇒ `commit-timestamp-invalid` — fail closed in either policy (malformed timestamps can never make an approval look fresh).

On success the loader returns the §13.2-shaped record — `inventory_id` (digest), `version`, `commit_sha`, `approver_login`, `signature_verified`, `approval_reference`, `completeness_attested`, `effective_date`, `wallet_count`, `verified_at` — for persistence by the later D6-3 store step, plus the wallet list. **The wallet list exists only on the approved variant of the result**; every rejection variant carries no addresses. `assertUsableForObservation` is the single gate through which observation code (D6-2+) may obtain wallets — rejected, unavailable, or stale-halted verifications throw.

The external facts come from an injectable `D6OwnerCommitSource`. The default implementation (`createGitHubOwnerCommitSource`) uses **read-only GitHub REST GETs** (path-filtered commit list, commit detail for the authoritative file list, PRs associated with the exact SHA, reviews with their `commit_id` bindings, decision-record contents). It never talks to RPC and never reads chain state. An optional read-only API token raises rate limits; it is never placed in `.env.example`. **Every paginated list endpoint is followed to completion via the `Link` header** — the associated-PR lookup and each PR's review list (like the commit-detail file list) — so the latest-effective-decision logic always sees the COMPLETE review history; an owner's later `CHANGES_REQUESTED` on a subsequent page supersedes a page-1 approval. A full page at the per-page cap with no next link, a MALFORMED `Link` header (present but not reliably parseable — never silently treated as a final page, even on a page below the cap), an AMBIGUOUS header carrying more than one `rel="next"` entry (the continuation is unresolvable; neither URL is followed), a non-array payload, a failed later page, or pagination exceeding 50 pages aborts with `verification-unavailable` rather than certifying a truncated list. A structurally valid header that carries exactly no `rel="next"` entry is a genuine final page. The adapter is exercised in tests against scripted HTTP responses mirroring the GitHub REST contract (the loader tests use injected fakes; the adapter tests cover the real response shapes, including the absent `files` field in the list response, per-review `commit_id` values, approval-on-page-1/change-request-on-page-2 review history, and associated-PR pagination).

## 5. Fail-closed conditions (summary, §7.4)

| Condition | Result |
| --- | --- |
| Allowlist absent/empty/invalid (D6-OD-14 unsupplied) | fail closed — verification cannot run |
| No inventory document (the current handover state) | `inventory-absent` — never reported as coverage |
| Schema invalid, extra keys, unsupported version, malformed address, duplicates | document rejected **whole** |
| Attestation missing or altered | document rejected **whole** |
| Scope ≠ configured environment | `identity-mismatch` — refuse to run |
| Commit not found / unsigned without owner review / non-allowlisted approver / touches outside `config/d6/` (or empty file list) | approval not verifiable — fail closed |
| Review not bound to the exact introducing commit SHA (`commit_id` mismatch or absent), or superseded by the reviewer's later `CHANGES_REQUESTED`/`DISMISSED` review | `approver-not-allowlisted` — fail closed |
| Changed-file pagination completeness unresolvable (300-file page with no next link, MALFORMED `Link` header, > 50 pages) | `verification-unavailable` — fail closed, truncated list never validated |
| Review/PR-list pagination completeness unresolvable (full page with no next link, MALFORMED `Link` header on any page — including below the cap —, AMBIGUOUS header with more than one `rel="next"` entry, non-array payload, failed later page, > 50 pages) | `verification-unavailable` — fail closed, incomplete review history never evaluated; a malformed or ambiguous header is never silently read as a final page nor followed to an arbitrary continuation |
| Commit or clock timestamp missing, unparseable, or in the future | `commit-timestamp-invalid` — fail closed under either stale policy |
| `approval_reference` unresolved or not naming the version | fail closed |
| Recomputed digest ≠ pinned digest | fail closed |
| Approval stale | `warn`: proceed flagged non-authoritative · `halt`: refuse to run |

**Hard rule preserved:** without a verifiably approved inventory the system must not report complete coverage, must not classify any wallet `confirmed-unclaimed`, and must not claim the Salvor allocation is "fully monitored" (§7.4).

## 6. Implementation limitations (explicit, no weaker substitutes)

1. **Retired-program-id check (§10.1):** the authoritative `RETIRED_PROGRAM_IDS` table (retired devnet generations, console `data.ts`) is in `graveyield-console`, outside this repository. D6-0 defines the validation hook (the config validator accepts the table and rejects configured ids that are members) but cannot wire the authoritative table here. This is a structural limitation of implementing D6-0 in this repository, not a relaxation: no retired id is hard-coded and none is assumed.
2. **`approval_reference` version-naming check:** the loader verifies the referenced record exists and names the inventory version (by containing the digest or an "inventory version N" statement). The *authoring* of the future version-naming owner decision is an owner action; the loader cannot and does not create decision records.
3. **Commit source verification against remote `main`:** the default GitHub source checks `main` of `GY_D6_INVENTORY_GITHUB_REPO`. Repo-local git history is deliberately not consulted — verification must be against the remote authority.

## 7. How the owner introduces an approved inventory (when inputs are available)

1. The owner supplies the outstanding configuration values (§8): the D6-OD-14 allowlist, the pinned digest, and the GitHub repo coordinates.
2. The owner authors `config/d6/salvor-inventory.v1.json` in the governing repository — strict schema per §3, empty wallet list or the attested wallet set, fixed attestation text, `approval_reference` pointing at an owner decision record that names the inventory version.
3. The owner commits it to `main` as a **cryptographically verified commit** (GitHub web-flow signing or GPG) touching only `config/d6/` files — or an allowlisted owner approves via review the PR that carries the commit.
4. The owner records/pins the SHA-256 of the canonical bytes in `GY_D6_INVENTORY_DIGEST`.
5. At the next load, the loader runs the §7.2 procedure end-to-end; only then does the inventory become usable for observation, with its digest and commit SHA pinned into every observation (§13) by later D6 steps.

Additions, removals, and rotations are always a **new version** via a new owner-verified commit and a new `approval_reference` (a rotation is one atomic version change with rotation notes); engineering never edits, extends, or "fixes" the wallet list.

## 8. Owner inputs still outstanding

Per v1.12 §20.1, the following are approved *policy defaults* whose concrete values remain owner-supplied. **All inventory verification fails closed until they exist:**

- **D6-OD-14 approver allowlist** — the actual owner GitHub account(s). Not presumed: no account (including any account that authored prior PRs, engineering accounts, or automation accounts) is an owner by history; the owner must supply the list and may amend it only by owner decision.
- **Pinned inventory digest** (`GY_D6_INVENTORY_DIGEST`) — the SHA-256 of the approved canonical bytes.
- **GitHub repo coordinates** (`GY_D6_INVENTORY_GITHUB_REPO`) — where the verified commit lives.
- The **inventory document itself** and the owner-verified commit introducing it.
- The **owner decision record that names the first inventory version** (for `approval_reference` resolution).

Also outstanding (later D6 steps, unaffected by D6-0): provider-independence evidence (D6-OD-21), concrete capacity inputs (D6-OD-28), the NTP source set (D6-OD-29), the spool mechanism (D6-OD-25), the coordination mechanism (D6-OD-33), and the D5 operational-acceptance reference — **D5 operational acceptance remains pending**, and the actionability gate remains off and blocked. Nothing in D6-0 marks any of these satisfied.

## 9. What D6-0 does not do

No claims-route wiring or actionability-gate change; no `GY_CLAIMS_ACTIONABILITY_GATE` change; no claims preparation/signing/submission or entitlement logic; no RPC polling, provider clients, or claim-state observation; no PostgreSQL migrations or persistence; no scheduler, alert delivery, webhook, or event-spool; no Arweave publication; no cross-instance coordination; no console UI or watchlist API; no Salvor Bot deployment changes; no SOL fee or token changes; no mainnet deployment, live-chain transaction, or production activation. The approved storage architecture (PostgreSQL operational, Arweave immutable evidence archive) is preserved untouched for the later steps that implement it.
