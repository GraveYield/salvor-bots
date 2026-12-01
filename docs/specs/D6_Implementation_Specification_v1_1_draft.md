# D6 Salvor No-Claim Monitoring — Implementation Specification

**Document ID:** GY-D6-SPEC-002 **v1.1-draft**
**Supersedes:** GY-D6-SPEC-002 v1.0-draft (2026-11-30) — revised to resolve independent-review findings F1–F10
**Still open:** review findings F11–F14 (see Appendix D — approval blockers, not resolved by this revision)
**Status:** DRAFT — awaiting owner approval. No code has been changed; no PRs exist.
**Classification:** internal — specification and planning only
**Date:** 2026-11-30 (UTC+8)
**Governing references:** DR-003 (GY-M1-OWNER-DECISIONS-001, owner-approved 2026-11-19); GY-M1-SPEC-001 v1.0.0; GraveYield Revised Engineering and M1 Execution Roadmap v1.4 (owner-provided; D5 operational acceptance recorded as **pending**); D4 claims-artifact design; D5 independent-revalidation design.

> **Evidence discipline.** Factual claims are tagged **Confirmed** (read directly from repository source at the pinned commits in §2), **Partial**, **Missing**, or **Not verifiable**. Runtime behavior was not executed, no tests were re-run, and no production transaction was observed. Nothing in this document claims production or operational validation.

---

## Revision control

| Version | Change |
| --- | --- |
| v1.0-draft | Initial conversion of the audit report into a specification |
| v1.1-draft | Resolves independent-review findings **F1–F10** (two-dimension evidence model, single consistent provider policy, exact RPC method contract, schema redesign, retention/foreign-key reconciliation, actionability release gate, verifiable inventory approval, D5 operational-acceptance dependency, zero-amount ClaimRecord, GraveVault-vs-AMM program identity). F11–F14 remain open (Appendix D). Full change log: Appendix B; traceability matrix: Appendix C. |

---

## 1. Executive summary and scope

### 1.1 Purpose

This specification defines the bounded, implementation-ready design for the Salvor no-claim monitoring and watchlist workstream (D6). D6's objective: identify and monitor Salvor-controlled wallets and their LP-holder claim status against the sealed GraveVault distribution, and establish a traceable path from authoritative on-chain claim state through the claims-artifact infrastructure to Console display and operator alerting.

### 1.2 Scope

**In scope:**

- Owner-governed, verifiably approved inventory of Salvor-controlled wallets and sub-wallets (D6-F02; F7).
- Route-level repair of the stable-pointer wiring defect, gated so it cannot activate claim preparation for inventory wallets before suppression exists (D6-F01; F6).
- An authoritative claim-observation service with finalized, batch-context RPC semantics and a single consistent dual-provider policy (D6-F13; F2, F3).
- **Two independent evidence dimensions**: claim evidence (ClaimRecord existence) and artifact reconciliation — positive claim evidence is never suppressed by artifact failure (F1).
- Durable claim-state history with a schema that represents missing artifacts, rejected inventories, provider-level evidence, provisional vs. authoritative observations, and multi-provider disagreement (D6-F04, D6-F15; F4, F5).
- Alerts, audit history, operator visibility, and server-side suppression of claim-preparation actions for inventory wallets (D6-F03).
- Cluster, pool, LP-mint, and **both program identities** (GraveVault and AMM) controls (D6-F14; F10).
- An explicit, fail-closed dependency on the D5 operational-acceptance gate for sink-bearing artifacts (F8).

**Out of scope** (§21): changes to GraveVault/GraveScanner programs, entitlements, Merkle allocation, the 40/40/20 split; redistribution of the unclaimed Salvor allocation; on-chain P2 enforcement; Salvor bot deployment; SOL protocol-fee collection; new tokens or fees.

### 1.3 The enforcement boundary

Per DR-003 §5.2: *current claim code does not prohibit the Salvor from claiming its LP-holder leaf. P2 is therefore an operational policy with monitoring, not an on-chain restriction.* D6 **detects** a claim and **alerts** operators; it **cannot prevent** a Salvor-controlled wallet from claiming directly through the on-chain program. Console suppression (§14) hides *prepared claim instructions served by our own Console*; it is not claim prevention. No D6 document, UI text, or alert may describe suppression as on-chain enforcement. **Confirmed** (DR-003 §5.2; `claim_lp_proceeds.rs` header items 1–5).

### 1.4 Headline design decisions in v1.1

1. **Claim evidence is independent of artifact reconciliation.** A valid, finalized, correctly owned and decoded ClaimRecord is positive claim evidence on its own; artifact failure degrades *reconciliation* (unclaimed classification, leaf math, coverage), never the detection or alerting of a confirmed claim (§8, F1).
2. **Authoritative no-claim requires dual-provider finalized agreement in the same run.** Primary-only reads are provisional forever (§9.1, F2).
3. **One RPC method carries the consistency contract**: `getMultipleAccounts` with both PDAs in a single request at `finalized`, returning one shared `context.slot`; separate calls are non-authoritative (§9.2, F3).
4. **The schema represents evidence absence honestly**: nullable evidence fields, per-provider observation rows, provisional/authoritative classes, unique run keys that cannot collide, and retention that never orphans a transition (§13, F4, F5).
5. **The route-wiring fix ships behind an actionability gate** that fails closed; the gate opens only after server-side suppression is deployed (§14.5, §18, F6).
6. **Inventory approval is verifiable**: an owner-signed, allowlisted, completeness-attested commit — a digest proves byte identity, a verified owner commit proves authorization (§7, F7).
7. **Sink-bearing artifacts fail closed until D5 operational acceptance is owner-recorded** (§11.5, F8).
8. **A zero-amount ClaimRecord is valid claim evidence** (§8.4, F9), and **GraveVault and AMM program identities are distinct** with separate authoritative sources (§10, F10).

---

## 2. Source repository baselines and exact inspected SHAs

Re-fetched at revision time (**2026-11-30, UTC+8**, authenticated GitHub API). **All four remain current on `main`.**

| Repository | Branch | Head commit SHA (verified current) | Merged via |
| --- | --- | --- | --- |
| GraveYield/salvor-bots | main | `5c407391ecfea2650f67adccabc02ed340db96be` | PR #9, 2026-11-28 |
| GraveYield/grave-indexer | main | `690c47a5ea2339db5ccfbaad19d0d9e4a76bd805` | PR #12, 2026-11-29 |
| GraveYield/graveyield-console | main | `8bba0dbc8dfb16a98ad6cb178175ea08413ea7bd` | PR #18, 2026-11-28 |
| GraveYield/graveyield-protocol | main | `0de209f576b55b5952232272fc7c337820e2d07a` | PR #130, 2026-11-29 |

Behaviors affected by F1–F10 were **re-verified against these heads in this revision**, not carried from the audit or v1.0. Specifically re-verified: the ClaimRecord initialization sequence and zero-amount path (`claim_lp_proceeds.rs`, "Init ClaimRecord" block and the `if amount_u64 > 0` transfer guard); the PDA derivation program (`pdas.ts` — every PDA under `vaultProgramId`); the PoolRegistry `ammProgramId` field as decoded data (`accountDecoders.ts`); the route env-forwarding defect (`route.ts`); the `confirmed` commitment and read structure (`claimsOnchain.ts`); the state vocabulary (`claimsContract.ts:705-711`); the devnet cluster constant (`data.ts:19`).

**Governing-reference note (F8 input):** the owner has now provided the *GraveYield Revised Engineering and M1 Execution Roadmap v1.4*, which records **D5 operational acceptance as pending** and requires sink-bearing artifacts to fail closed until genuine-producer, independent-RPC-revalidation, reconciliation, and exact-byte-publication evidence has been demonstrated operationally. This revision integrates that dependency (§11.5). The v1.4 roadmap text is treated as governing for this dependency; where v1.4 and in-repo documents appear to conflict, the conflict is raised to the owner (D6-OD-11).

---

## 3. Original audit findings with updated verification status

Carried from GY-D6-SPEC-002 v1.0 §3 (all re-verified unchanged at the current heads on 2026-11-30). Condensed register:

| ID | Severity | Status | Finding (condensed) | Closure |
| --- | --- | --- | --- | --- |
| D6-F01 | High | Confirmed | Route never forwards `GY_CLAIMS_GITHUB_REPO` into `resolveClaimsSource` | §11.1 + D6-1 with F6 gate (§14.5, §18) |
| D6-F02 | High | Missing | No Salvor wallet inventory or watchlist anywhere | §7 + D6-0 |
| D6-F03 | Medium | Confirmed | `claimable` conflates "eligible and unclaimed" with "may act"; no suppression hook | §8 + §14 + D6-5 |
| D6-F04 | Medium | Confirmed | No persistence or transition log | §13 + D6-3 (redesigned per F4) |
| D6-F05 | Medium | Confirmed | P2 renunciation unenforced on-chain (standing risk by design) | §21 (out of scope) |
| D6-F06 | Medium | Partial | Fleet observer reads only `salvageReceiptPda`; no claim function | §15.3 (no reuse) |
| D6-F07 | Medium | Confirmed | Claim status never enters the indexer (by design) | §15.2 (no change) |
| D6-F08 | Low | Confirmed | Claims RPC defaults devnet; no cluster guard | folded into D6-F14/§10 |
| D6-F09 | Low | Confirmed | SDK carries `buildClaimLpProceedsIx`; unwired; monitoring must stay free of it | §16 |
| D6-F10 | Low | Confirmed | `PoolRegistry.salvor` displayed but not consumed | §7 + §14 |
| D6-F11 | Info | Confirmed | CI green at merged PR heads — historical evidence only | carried |
| D6-F12 | Info | Not verifiable | v1.4 roadmap (now owner-provided; see §2 note and §11.5) | partially resolved via F8 |

**Binding positive properties (re-confirmed, preserved by this design):** fail-closed artifact transport with distinct reason codes; the privacy projection; monotonic freshness degradation; claimed state anchored to a re-readable chain fact.

---

## 4. Independent review findings F1–F10 — resolutions in this revision

Each finding is resolved in the section shown; every resolution has at least one acceptance test (§17 and Appendix C). F11–F14 are **not** addressed here and remain open (Appendix D).

| Review finding | Resolution summary | Section(s) | Acceptance tests |
| --- | --- | --- | --- |
| **F1** (Critical): positive ClaimRecord detection must not depend on artifact validity | Two-dimension evidence model: `claim_evidence` and `artifact_reconciliation` are recorded and evaluated independently; `claimed` requires only valid claim evidence; artifact failure maps to reconciliation degradation + reason, never suppression of claim detection or its critical alert | §8.1–§8.3, §8.5, §14.3 | D6-A-3.1–3.4 |
| **F2** (High): secondary-provider contradiction | One policy: authoritative `confirmed-unclaimed` requires both providers to agree at `finalized` in the same run; primary-only observations are `provisional` by construction and can never become authoritative; disagreement/timeout/lag/recovery/escalation fully specified | §9.1, §9.4, §9.5 | D6-A-3.5–3.9 |
| **F3** (High): evidence-grade RPC consistency | Exact method contract: `getMultipleAccounts` (both PDAs, one request) at `finalized` with `minContextSlot`; shared `context.slot` recorded; separate calls and `getSlot`-derived reference slots are exactly characterized — no atomic-snapshot claim; batch unavailable ⇒ non-authoritative downgrade | §9.2, §9.3, §9.7 | D6-A-3.10–3.13 |
| **F4** (High): SQL schema cannot represent required evidence | Full schema redesign: per-provider observation rows with nullable evidence, `evidence_class` (provisional/authoritative), non-colliding run keys, artifact/inventory status columns, idempotent write constraints, disagreement evidence; every principal table's purpose and lifecycle documented | §13 | D6-A-4.1–4.8 |
| **F5** (High): retention vs. foreign-key conflict | Tiered retention with `ON DELETE RESTRICT` integrity: transitions + their pinned evidence ≥ 3 y; unpinned raw observations 180 d; deletion job deletes only unreferenced rows in batches after archival | §13.4 | D6-A-4.9–4.11 |
| **F6** (High): D6-1 could activate claim preparation before suppression | `GY_CLAIMS_ACTIONABILITY_GATE` release gate (default `off`, fail-closed); exact production-activation conditions; regression tests for the intermediate deployment state | §14.5, §18.2 | D6-A-6.1–6.4 |
| **F7** (High): inventory approval not verifiable | Approval = owner-signed, allowlisted, completeness-attested commit on `main`; independent verification procedure; digest/authorization distinction stated; unverifiable approval fails closed | §7.2–§7.5 | D6-A-1.1–1.6 |
| **F8** (High): D5 operational-acceptance dependency | Sink-bearing artifacts fail closed until the owner-recorded D5 acceptance reference exists and artifact publication evidence verifies; merged PRs/green CI/mocked runs explicitly ≠ acceptance | §11.5, §12.7, §17.2 | D6-A-2.7–2.10 |
| **F9** (Medium): zero-amount ClaimRecord must stay valid evidence | `amount_lamports > 0` requirement removed (source-verified: 0 is reachable and the transfer is a no-op); record validation = PDA derivation + owner + discriminator + field integrity; anomalies recorded as reconciliation concerns, never erasing existence evidence | §8.4 | D6-A-3.14–3.15 |
| **F10** (Medium): GraveVault vs. AMM program identity conflation | Identities separated with distinct authoritative sources, distinct inventory/config fields, distinct validation steps; adversarial identity tests added | §10, §7.3 | D6-A-5.1–5.4 |

---

## 5. Current architecture and verified behavior

### 5.1 Verified component map (all Confirmed at the pinned SHAs)

```
 graveyield-protocol (no changes; ground truth)
   programs/grave-vault: claim_lp_proceeds → ClaimRecord PDA ["claim_record", pool, lp_holder]
                          PoolRegistry PDA ["pool_registry", pool] (sealed root, pinned supply,
                          40/40/20 legs, amm_program_id DATA FIELD, salvor public key)
        │
        ▼
 grave-indexer (no D6 changes; publication plane only)
   claimsPublication / claimsRevalidation / claimsGitHubStore / claimsArtifact / claimsPublishCli
   publishes sealed artifact v2 + manifest + checksum; immutable tag refs/tags/claims-artifact-prod
        │  (stable pointer: strict pointer v1 in annotated tag message → versioned release assets)
        ▼
 graveyield-console (ALL D6 changes land here)
   claimsStablePointerResolver → claimsSource (resolveClaimsSource + enforceActionableClaimsSourcePolicy)
   claimsOnchain (readClaimsOnchain, "confirmed", 5 independent reads, no shared slot)   ← replaced by §9 design
   claimsContract (walletClaimView fail-closed state machine; preparedInstruction)
   /api/gy/claims route (force-dynamic, no-store, stateless) → UI (claims.tsx / page.tsx, manual refresh)
        │
        ▼ (NEW in D6)
   d6/ observation service → durable store → scheduler → alerts → Console watchlist + suppression
```

### 5.2 Verified behavior facts this specification builds on

1. **ClaimRecord PDA existence is the canonical claimed fact.** The instruction verifies the sorted-pair SHA-256 Merkle proof against the sealed root, computes pro-rata `amount = lp_holder_pool_total_lamports * lp_balance_at_snapshot / lp_total_supply_at_snapshot` (u128 intermediate), applies the conservation check, transfers lamports, and initializes the init-once ClaimRecord; `LpClaimProcessed` is emitted. **Confirmed** (`claim_lp_proceeds.rs`).
2. **A zero amount is reachable and valid.** Integer division can produce `amount_u64 == 0` even with a non-zero leaf balance; the source explicitly guards `if amount_u64 > 0` for the transfer ("a no-op if amount_u64 == 0") while **still initializing the ClaimRecord and emitting the event**. Therefore ClaimRecord existence is claim evidence regardless of the recorded amount (basis for F9's resolution). **Confirmed** (`claim_lp_proceeds.rs`, "Init ClaimRecord" block).
3. **PDA derivation is under the GraveVault program for every account.** `poolRegistryPda`, `salvageReceiptPda`, `lpHolderPoolVaultPda`, `claimRecordPda` all take `vaultProgramId` as derivation root. **Confirmed** (`pdas.ts`).
4. **`ammProgramId` is data stored inside PoolRegistry** (and mirrored in the artifact), not the derivation root — a distinct identity from the GraveVault program id (basis for F10's resolution). **Confirmed** (`accountDecoders.ts`; artifact schema `amm_program_id`).
5. **Unclaimed is derivable, never stored.** No ClaimRecord + existing PoolRegistry + wallet leaf + verified proof ⇒ unclaimed; the existing machine renders it as `claimable` with a prepared instruction. **Confirmed** (`claimsContract.ts:819-826`).
6. **The fail-closed step order is normative in source** (claimed first; unreadable record never reads as unclaimed; registry-absent ≠ unclaimed; mismatches ⇒ `snapshot-unavailable`). **Confirmed** (`claimsContract.ts:819-826`, implementation 828–1053).
7. **The resolver is strict and staged** (stable ref → annotated tag → strict pointer → source-commit check → versioned-release assets → byte length + SHA-256 + checksum; per-stage `missing|corrupt` mapping). **Confirmed** (`claimsStablePointerResolver.ts`).
8. **The source gate enforces exactly-one-source and stable-pointer actionability** (`claimsSource.ts:164` consumes `GY_CLAIMS_GITHUB_REPO`; line 169 refuses multi-source; line 365 area strips actionability for non-stable-pointer sources). **Confirmed.**
9. **The route loses the stable-pointer configuration** (D6-F01) and **uses `"confirmed"` commitment with five sequential reads and no shared context slot** (D6-F13), and **`CLUSTER = "devnet"` is a hardcoded constant** (D6-F14). **Confirmed** (`route.ts`; `claimsOnchain.ts:127`; `data.ts:19`).
10. **Existing tests cover the machinery, not the composition** — no test exercises the HTTP route's env forwarding. **Confirmed** (test sources inspected; not re-run).

---

## 6. Proposed target architecture

### 6.1 Shape

A **narrowly scoped Salvor No-Claim Monitor** implemented as a module inside `graveyield-console`, plus a durable store, plus a scheduled trigger. All observation logic is library code (`src/lib/gy/d6/*`) shared by exactly two entry points: the monitor runner (scheduled) and the claims API route (on-demand / display). No new repository, no fork of the artifact infrastructure, no indexer changes, no changes to `salvor-bots`.

```
 owner-approved + owner-signed
 inventory (v1 commit, digest-pinned) ──────┐
                                            ▼
                    ┌──────────────────────────── graveyield-console ────────────────────────────┐
 GitHub stable ────▶│  stable-pointer resolver (existing, unchanged) ── artifact validation       │
 pointer ──────────▶│        │  (existing claimsSource/claimsContract gates, unchanged)          │
                    │        │  + D5 sink-acceptance gate (§11.5, fail closed while pending)     │
                    │        ▼                                                                   │
                    │  artifact_reconciliation dimension  ──────────┐                             │
                    │        │                                      │                             │
 Solana RPC ───────▶│  claim-observation service (NEW, §9):          │  TWO INDEPENDENT            │
 (primary +         │  getMultipleAccounts @ finalized, shared       │  EVIDENCE DIMENSIONS (§8)   │
 secondary) ───────▶│  context.slot, dual-provider agreement         │                             │
                    │        │                                       │                             │
                    │  claim_evidence dimension ─────────────────────┤                             │
                    │        │            append-only                ▼                            │
                    │  durable store (§13): observations → classifications → transitions ───┐    │
                    │        │                                         │                    │    │
                    │        ▼                                         ▼                    │    │
                    │  scheduler runner (NEW, §12)            /api/gy/claims (§14)          │    │
                    │  (cron → run → observe → classify →     inventory-aware suppression   │    │
                    │   persist → transitions → alerts)       actionability gate (§14.5)    │    │
                    │                                         watchlist display             │    │
                    └───────────────────────────────────────────────────────────────────────┼────┘
                                                                             operator alerts ▼
```

### 6.2 Why this shape

- **The existing claims stack is the right foundation and must not be forked.** The artifact transport, resolver, exact-integer parsing, SDK Merkle re-derivation, and fail-closed machine are source-verified and tested; D6 reuses them verbatim.
- **The monitor is a service, not a route feature** (D6-F15): a refresh-only route cannot detect anything between operator page loads. The runner and the route invoke the same library, one evidence contract.
- **All changes stay in `graveyield-console`.** The indexer's role ends at publishing the pre-salvage artifact; Salvor-bots' fleet monitor has no claim function and reusing it would couple fleet operations to claim monitoring (§15).
- **Two evidence dimensions, one store.** The claim-evidence dimension (ClaimRecord existence at finalized commitment) and the artifact-reconciliation dimension (leaf, proof, identity, D5 gate) are computed and persisted independently, then composed into classifications (§8) — so artifact failure can never suppress claim detection (F1).
- **Read-only by construction.** No signer, no instruction-builder import, no transaction construction, no write-RPC calls (§16).

### 6.3 Non-goals of the architecture

No on-chain writes; no new program; no artifact regeneration; no token; no fee logic; no Salvor bot redeployment; no change to the 40/40/20 accounting; no treatment of suppression as prevention.

---

## 7. Inventory governance specification

### 7.1 Source of truth

The inventory is an **owner-approved, versioned JSON document**, `gy.d6-salvor-inventory.v1` (strict schema: exact keys, no extras, every address validated as base58 decoding to exactly 32 bytes), proposed to live at `graveyield-console/config/d6/salvor-inventory.v1.json` (owner decision D6-OD-1). The monitor and route pin the **inventory digest** (SHA-256 of canonical bytes) and the **approving commit SHA** into every observation (§13).

### 7.2 Verifiable approval (F7 — replacing v1.0's prose approval fields)

**A digest proves the identity of bytes; it does not prove who authorized those bytes.** Approval is therefore evidenced by a **cryptographically verifiable commit**, not by document fields alone:

1. **Authorized approver:** the project owner, identified by a GitHub-login allowlist carried in configuration (`GY_D6_APPROVER_ALLOWLIST`), itself established and amended only by owner decision (D6-OD-14). Engineering accounts must not appear on the allowlist.
2. **Approval mechanism:** each inventory version is committed to `main` **by the owner account** as a **cryptographically verified commit** (GitHub web-flow signing or GPG — `commit.verification.verified == true` via the GitHub API), or approved by an allowlisted owner's approving review on the PR that carries it. The document carries `approval_reference` pointing at an owner decision record that must exist and name the inventory version.
3. **Independent verification procedure (executed by the loader at every load, and by the acceptance tests):**
   - fetch the commit that introduced the current inventory blob on `main`;
   - require `verification.verified == true` **and** author-or-committer (or, for PR-mediated approval, the approving reviewer) ∈ allowlist;
   - require the commit to touch only `config/d6/` inventory files;
   - require `approval_reference` to resolve to an existing owner decision record;
   - recompute the digest and compare against the pinned digest in configuration;
   - record `approver_login`, `commit_sha`, `signature_verified`, and `digest` in `d6_inventory_versions` (§13.2).
   Any step failing ⇒ **approval not verifiable** ⇒ fail closed (§7.5).
4. **Completeness attestation (mandatory schema field):** the document carries an `attestation` object with fixed text: the owner attests that the enumerated set is the **complete set of Salvor-controlled wallets and sub-wallets relevant to the named pool and cluster as of `effective_date`**, per DR-003 §5.2. An inventory lacking the attestation is rejected whole. **The system never claims completeness beyond this attestation and never invents addresses** — engineering cannot expand, "fix", or supplement the list; a suspected missing wallet goes back to the owner as a new version.
5. **Controlled changes:** additions, removals, and rotations happen only as a new version via a new owner-verified commit + new `approval_reference`; a rotation (removal + addition) is a single version change with rotation notes. Old versions remain in repository history and in `d6_inventory_versions` for auditability.

### 7.3 Wallet entries and scope binding

Each entry: `wallet`, `label`, `role` (`executor` | `subwallet` | `other`), `added_in_version`, optional `notes`. Duplicate rejection: after base58 canonicalization, two entries resolving to the same 32 bytes reject the whole document (never partial-load).

Scope fields (all mandatory): `cluster`, `pool_address`, `lp_mint`, **`gravevault_program_id`** (§10.1 — identity of the program owning/deriving the PDAs), **`expected_amm_program_id`** (§10.2 — optional cross-check pin for the AMM identity whose authoritative source is the on-chain registry field). These are **distinct identities with distinct sources** (F10); the loader rejects a document that conflates or omits either.

### 7.4 Fail-closed behavior

| Inventory condition | Monitor behavior | Console behavior |
| --- | --- | --- |
| Approval not verifiable (unsigned commit, non-allowlisted author, missing decision reference, digest mismatch) | Refuse to run; run outcome `inventory-rejected`; **no observations accepted as authoritative**; monitoring-halted alert | No watchlist states shown; never report complete coverage; suppression per §14.5 fail-closed default |
| Attestation missing or altered | Reject whole document; as above | As above |
| Empty wallet list | Valid but coverage zero; run proceeds recording `coverage: 0`; standing warning | Never claim complete coverage |
| Duplicate / malformed / ambiguous entries | Reject whole document; alert | As above |
| Scope fields ≠ configured environment (§10.3) | Refuse to run; identity-mismatch alert | Refuse watchlist states |
| Stale approval (older than freshness budget; proposed 30 days, D6-OD-3) | Observations flagged `inventory-stale: true` + warning (halt-or-warn owner-selectable) | Staleness badge; states never shown as authoritative while stale |

**Hard rule:** without a verifiably approved inventory the system must not report complete coverage, must not classify any wallet `confirmed-unclaimed`, and must not claim the Salvor allocation is "fully monitored".

---

## 8. Claim-state model and evidence requirements

### 8.1 Two independent evidence dimensions (F1)

Every wallet observation records **two separately evaluated dimensions**. Neither can overwrite, suppress, or hide the other:

**Dimension 1 — `claim_evidence`** (chain fact: was this leaf claimed?)

| Value | Required evidence |
| --- | --- |
| `record-present` | ClaimRecord PDA **exists** at a `finalized` read; derivation, account owner, discriminator, and field integrity all validate (§8.4); identity checks (§10) pass |
| `record-absent` | The same read class (`finalized`, validated identity) shows the PDA does not exist — **an absence, never an error, never a stale response** |
| `record-unavailable` | The read failed, timed out, was stale, was single-provider-when-authoritative-required, or could not be validated — **no conclusion of any kind** |

**Dimension 2 — `artifact_reconciliation`** (does the sealed distribution ground this wallet's leaf?)

| Value | Required evidence |
| --- | --- |
| `verified` | Valid artifact (§11.1–§11.4); wallet leaf present; proof verified against the on-chain sealed root; identity bindings (§10.3) hold; D5 gate satisfied for sink-bearing artifacts (§11.5) |
| `unavailable` / `stale` / `corrupt` / `mismatch` | The named artifact condition — with the §8.5 reason code |
| `d5-gated` | Sink-bearing artifact and the D5 acceptance gate is unsatisfied (§11.5) |
| `not-applicable` | Claim evidence is `record-present` and the operator-facing question ("was it claimed?") is already answered — reconciliation may still run for audit completeness, but its failure does not affect the classification below |

### 8.2 Classification = composition of the two dimensions

| D6 state | Claim evidence | Artifact reconciliation | Additional conditions |
| --- | --- | --- | --- |
| `claimed` | `record-present` (authoritative class, §9.1) | **any value** — including `unavailable`, `stale`, `corrupt`, `mismatch`, `d5-gated` | Identity checks (§10) pass |
| `confirmed-unclaimed` | `record-absent` (authoritative class: finalized, dual-provider agreement) | `verified` | Inventory approved; cluster/pool/program identity verified |
| `wallet-without-leaf` | `record-absent` (authoritative class) | `verified`, wallet not in leaf set | Inventory approved |
| `unverified` | anything else | anything else | — including `record-present` + anomaly handling (§8.4), disagreement, provisional-only evidence |

**The decisive rule (F1): `claimed` is reachable from claim evidence alone.** Artifact failure, absence, staleness, mismatch, or D5 gating degrade *reconciliation* (blocking `confirmed-unclaimed` and `wallet-without-leaf`) — they never suppress `claimed`, its transition, or its critical alert.

**Anti-inference rule (unchanged and absolute):** absence of a ClaimRecord alone is never `confirmed-unclaimed`; it requires the full §8.2 row evidence. `record-unavailable` is never any positive state.

### 8.3 Mapping from the existing `WalletClaimState`

| Existing state | D6 mapping |
| --- | --- |
| `claimed` | `claimed` (claim evidence validated per §8.4) |
| `claimable` | `confirmed-unclaimed` only if every §8.2 condition holds; otherwise `unverified` |
| `wallet-not-eligible` | `wallet-without-leaf` (artifact `verified`) / `unverified` (artifact unusable) |
| `proof-unavailable` | `unverified` (`proof-failed`) |
| `no-claim-record` | `unverified` (`registry-absent-no-settled-distribution`) — never `confirmed-unclaimed` |
| `snapshot-unavailable` | `unverified` (specific reason carried through); **unless claim evidence independently yielded `record-present`, in which case `claimed`** |

### 8.4 ClaimRecord validation (F9) — what makes a record "valid"

A ClaimRecord is **valid positive claim evidence** when ALL of the following hold; none of them references the artifact or the amount:

1. **PDA derivation**: the read address equals `claimRecordPda(graveVaultProgramId, pool, lp_holder)` for the configured/verified identities.
2. **Account owner**: the account's on-chain `owner` field equals the configured GraveVault program id.
3. **Discriminator/layout**: the account data carries the expected Anchor discriminator and decodes under the ClaimRecord layout without error.
4. **Field integrity**: decoded fields parse in-domain; `pool_address` and `lp_holder` fields equal the expected values.

**`amount_lamports == 0` is explicitly valid** (source-verified: `claim_lp_proceeds.rs` initializes the record even when the pro-rata division yields 0 and skips only the transfer). The v1.0 "amount_lamports > 0 expected" condition is **removed**.

**Anomalies vs. evidence:** implausible but decodable fields (e.g., `amount_lamports > registry.lp_holder_pool_total_lamports`, `claimed_at_slot < registry.salvaged_at_slot`) are recorded as `reconciliation_anomaly` flags with a warning alert for operator review. They **never** erase `record-present` evidence or downgrade a `claimed` classification; they are reconciliation concerns, not existence concerns. (The deeper question of conflicting membership/evidence semantics is F14, **open** — Appendix D.)

### 8.5 Machine-readable reason vocabulary

Closed vocabulary (extensible only by spec amendment): `artifact-missing`, `artifact-stale`, `artifact-corrupt`, `artifact-mismatch`, `d5-gate-unsatisfied`, `registry-absent`, `registry-error`, `registry-mismatch`, `claim-record-error`, `no-leaf`, `proof-failed`, `rpc-timeout`, `rpc-unavailable`, `rpc-stale-context`, `rpc-provider-disagreement`, `rpc-batch-unavailable`, `cluster-mismatch`, `program-mismatch` (either program), `inventory-rejected`, `inventory-stale`, `inventory-missing`, `decode-failure`, `record-without-leaf-anomaly`. Free-text `reason_detail` is additive; the code is the contract the acceptance matrix tests.

---

## 9. RPC finality and consistency design

### 9.1 Commitment and authority policy (owner decision D6-OD-4)

| Classification | Evidence class | Requirements |
| --- | --- | --- |
| `claimed` (record-present) | **authoritative** | `finalized` read; validated record (§8.4); identity checks (§10); provider agreement rules of §9.4 |
| `confirmed-unclaimed` (record-absent) | **authoritative** | `finalized`; **both providers agree in the same run** (§9.4); artifact reconciliation `verified`; identity checks; approved inventory |
| Any state from primary-only or `confirmed`-commitment reads | **provisional** | May trigger early-warning alerting; **can never become authoritative, never produce a transition, never satisfy any §8.2 authoritative row** |

**One consistent policy (F2): no single-provider absence observation may qualify as authoritative `confirmed-unclaimed`.** Every authoritative no-claim classification requires both configured providers to return agreeing `record-absent` results at `finalized`, within the same monitoring run, each validated on its own context. Primary-only results are recorded with `evidence_class = "provisional"` and are structurally incapable of becoming authoritative: the classification composer (§8.2) accepts authoritative inputs only for authoritative rows, and the schema enforces the class on every observation row (§13.2). A provisional observation may trigger a **provisional** alert ("possible unclaimed/claim — awaiting authoritative confirmation") but never an authoritative one.

### 9.2 The RPC method contract (F3)

**The consistency-bearing method is `getMultipleAccounts`.**

- **One request carries both required PDAs** — the wallet's ClaimRecord PDA and the PoolRegistry PDA — at commitment `"finalized"`, with `minContextSlot` set to the reference slot captured in §9.3.
- The response returns **a single `context.slot` for the entire batch**: both accounts are served at one point of the provider's ledger view. That context slot is recorded per provider and is the observation's slot (§13.2).
- SalvageReceipt / vault / epoch reads, where wanted for diagnostics, are either included in the same batch or explicitly marked diagnostic-only and excluded from any consistency claim.

**What this method actually guarantees — stated exactly:**

1. **Per-request batch consistency**: within one `getMultipleAccounts` response, all accounts are read at the response's `context.slot`. This is a per-request service property of the RPC method, not a ledger-level transaction.
2. **`minContextSlot`**: the provider rejects (errors) a response that would be served below the given slot; the client re-checks `context.slot ≥ min_context_slot` on every response regardless.
3. **`finalized` commitment**: the provider serves accounts from its finalized (rooted) ledger view — the strongest standard commitment against reorganization.
4. **What is NOT guaranteed, and never claimed:** there is **no cross-request atomicity** — the pre-flight `getSlot` reference and the account batch are separate requests, and their slots may differ; `context.slot` is the provider's serving point (advisory metadata), not a cryptographic proof; a malicious or misbehaving provider can fabricate any response. The design therefore treats consistency as a **practical policy** (validated slots, dual-provider agreement, staleness bounds) and **explicitly not as an atomic-snapshot or cryptographic guarantee**.

**Fallback:** if a provider cannot serve both PDAs in one `getMultipleAccounts` request, the observation falls back to two separate `getAccountInfo` calls and is **downgraded to non-authoritative** (`reason_code = rpc-batch-unavailable`, `evidence_class = provisional`). Separate calls are never part of one atomic account snapshot and never claimed to be.

### 9.3 Reference slots, finality, provider lag

- **Pre-flight reference slot**: each provider answers `getSlot` at `"finalized"` before the account batch. This yields that provider's finalized head at that moment. It is a **lag probe and a minimum-context anchor only** — it is never described as part of one atomic snapshot (F3).
- `min_context_slot` for the batch = the pre-flight reference slot. A response below it errors or is rejected (`rpc-stale-context`).
- **Provider lag check**: the batch `context.slot` must satisfy `reference_slot − context_slot ≤ lag_tolerance` (proposed: 32 slots, D6-OD-5). Exceeding it ⇒ the observation is `unverified` (`rpc-stale-context`) — a slow response must never read as a fact.
- Cross-run monotonicity: a provider whose finalized head moves backwards across runs is flagged for operator review.
- Wall-clock timestamps are metadata; **slots are the only ordering authority**.

### 9.4 Provider agreement (authoritative observations)

- **Authoritative `confirmed-unclaimed`**: both providers must return `record-absent` at `finalized`, each validated on its own shared-batch context, within the same run. **Any** of: timeout, staleness, batch-unavailable, disagreement ⇒ not authoritative (provisional at best, `unverified` as a classification).
- **Authoritative `claimed`**: requires the primary's validated `record-present` at `finalized`. If the secondary is also observed in the run and **disagrees** (reports `record-absent` at `finalized`), the observation set is marked `rpc-provider-disagreement`: the transition is **withheld**, a high-priority disagreement alert fires, and the next run re-observes. (A present-record is init-once; one provider claiming absence at finalized is a provider fault or identity fault — resolve before classifying.)
- **Disagreement persistence**: ≥ 3 consecutive runs in disagreement ⇒ critical escalation alert; classification remains `unverified` throughout.
- Provider identity (URL minus credentials) is recorded on every observation row.

### 9.5 Transient failures, timeouts, recovery

Any failure ⇒ `record-unavailable` ⇒ `unverified` with the specific reason (`rpc-timeout`, `rpc-unavailable`, `rpc-stale-context`); no transition recorded; no prior state invalidated by failure. Retry per §12.2. Recovery is the next successful run re-observing from scratch — no backfill, gap visible in `monitor_runs`. Consecutive-failure thresholds escalate per §12.5. History is append-only; failures never delete or downgrade stored evidence.

### 9.6 Conflicts with previously confirmed state

- `confirmed-unclaimed` → later `record-present`: record the transition with **both** observations' full context (slots, providers, digests); critical alert. This is the intended detection path.
- `claimed` → later `record-absent`: impossible for the same program generation (init-once PDA). Policy: classify `unverified` (`rpc-stale-context` / `cluster-mismatch` / `program-mismatch`), high-priority alert, **never** record a downgrade transition, never overwrite the `claimed` fact.

### 9.7 Assurance level — exact statement

This design provides: claim detection anchored to an init-once chain fact, read at finalized commitment via one batched request per provider with a shared context slot, `minContextSlot` rejection, lag bounds, and dual-provider agreement for no-claim classifications; a full append-only audit trail naming every input to every classification.

It does **not** provide, and must never claim: cryptographic proof that no claim exists; protection against a claim mined between observations (detection latency is cadence-bounded, §12.1); defense against two colluding/misbehaving providers (mitigated by provider diversity and slot-monotonicity review, not eliminated); any cross-request atomic snapshot (the reference slot and the batch are separate requests by definition); or protection against a compromised provider fabricating consistent responses. **D6 observations are evidence-grade audit records of what named RPC providers reported at named slots — the strongest practically-available off-chain evidence — not on-chain guarantees.**

---

## 10. Cluster, pool, and program identity controls (F10)

### 10.1 Identity 1 — the GraveVault program id

- **What it is:** the identity of the GraveVault on-chain program — the derivation root of **all** D6-relevant PDAs (`pool_registry`, `salvage_receipt`, `lp_holder_pool`, `claim_record`; source-verified in `pdas.ts`) and the `owner` field of every account D6 reads.
- **Authoritative source:** owner-approved configuration and the inventory scope (`gravevault_program_id` in §7.3); verified on-chain at observation time by checking every read account's `owner` field.
- **Configuration:** `GY_D6_GRAVEVAULT_PROGRAM_ID`. Validation: must equal the inventory scope's `gravevault_program_id`; must not be a member of `RETIRED_PROGRAM_IDS` (retired devnet generations, `data.ts`).
- **Where it is required:** PDA derivation; account-owner validation of PoolRegistry, ClaimRecord, and vault reads; cluster-generation pinning.

### 10.2 Identity 2 — the AMM program id

- **What it is:** a **data field recorded inside PoolRegistry** (`amm_program_id`, decoded in `accountDecoders.ts`) identifying the AMM whose LP was snapshotted; mirrored in the artifact (`amm_program_id`). It is **not** a derivation root and **not** the owner of any D6-read account.
- **Authoritative source:** **the on-chain PoolRegistry field**. The artifact's `amm_program_id` must equal the chain-read value (the existing machine's binding step). The chain, not configuration, is the authority for this binding.
- **Configuration (optional cross-check only):** `GY_D6_EXPECTED_AMM_PROGRAM_ID`, sourced from the inventory scope's `expected_amm_program_id`. If set, the chain-read value must equal it; mismatch ⇒ `program-mismatch` ⇒ fail closed. If unset, the artifact↔chain binding still applies. **This variable exists only as a cross-check pin; it is never used for PDA derivation or owner checks.**

### 10.3 Cluster, pool, and LP-mint configuration

| Variable | Meaning | Validation |
| --- | --- | --- |
| `GY_D6_CLUSTER` | Expected cluster (`devnet` / `mainnet-beta`) | Must match a checked-in genesis-hash table entry; unset ⇒ fail closed |
| `GY_D6_GRAVEVAULT_PROGRAM_ID` | GraveVault program id (§10.1) | Equals inventory scope; not retired |
| `GY_D6_EXPECTED_AMM_PROGRAM_ID` | Optional AMM cross-check pin (§10.2) | If set, must equal chain-read registry value |
| `GY_D6_POOL_ADDRESS` | Monitored pool | Equals inventory scope and artifact `pool_address` |
| `GY_D6_LP_MINT` | Expected LP mint | Equals inventory scope and artifact `lp_mint` |
| `GY_D6_RPC_PRIMARY_URL` / `GY_D6_RPC_SECONDARY_URL` | Providers | Absolute HTTPS URLs; **no devnet public default for the monitor** — unset primary fails closed |

The Console's existing `CLUSTER`/`PROGRAM_IDS` devnet constants remain the devnet Console defaults; the D6 monitor never reads them as implicit configuration.

### 10.4 Binding rules (reconciled)

Before any classification: inventory scope `gravevault_program_id` = configured `GY_D6_GRAVEVAULT_PROGRAM_ID` = **on-chain `owner` of every read account** (GraveVault identity). Artifact `amm_program_id` = **chain-read `PoolRegistry.ammProgramId`** = `GY_D6_EXPECTED_AMM_PROGRAM_ID` if set (AMM identity). Artifact `pool_address`/`lp_mint` = configured/inventory values. Genesis hash = table entry for `GY_D6_CLUSTER`. **Any ambiguity or mismatch ⇒ `unverified` / run abort; no observation accepted.**

### 10.5 Endpoint-to-cluster verification

At every run start: `getGenesisHash` on the primary (and secondary on cross-check runs) must equal the table entry for `GY_D6_CLUSTER`; mismatch ⇒ run aborted, `cluster-mismatch` recorded, critical alert, zero observations accepted. Per-account owner checks (§10.4) protect against wrong-generation programs even when genesis matched.

### 10.6 Artifact identity gap

The artifact schema carries no cluster and no GraveVault program id; D6 does not modify the artifact format (§21) — identity is completed by configuration (GraveVault) plus the chain-read registry field (AMM). An artifact-schema extension remains an optional indexer-side follow-up outside D6 (§21).

---

## 11. Artifact validation, stable-pointer flow, and the D5 gate

### 11.1 Full validation sequence (for every monitoring run and every route-level artifact use)

1. **Resolve the configured stable pointer** — `resolveClaimsSource` with `GY_CLAIMS_GITHUB_REPO` correctly forwarded (F01 repair, gated per §14.5): stable ref → annotated tag → strict pointer parse → source-commit check → versioned-release asset fetch → byte length + SHA-256 + checksum sidecar; per-stage `missing|corrupt` mapping.
2. **Validate source and manifest provenance** — pointer identity vs. fetched manifest (existing `verifyClaimsPointerMatchesBytes` / `parseClaimsManifest`).
3. **Validate digest and byte length** — exact.
4. **Validate artifact schema and version** — v2 gate, exact-shape keys, u64 domain enforcement.
5. **Validate pool, LP mint, and AMM identity** — artifact `pool_address`/`lp_mint` vs. configured/inventory values; artifact `amm_program_id` vs. chain-read registry value (§10.2).
6. **Validate sealed root and distribution metadata** — snapshot slot, supply, root, reconciliation totals, governed provenance.
7. **Identify the inventory wallets' leaves.**
8. **Verify leaf/proof integrity against the sealed root** — full SDK Merkle re-derivation against the on-chain root read at the observation's context.
9. **Read the ClaimRecord PDA** — under the §9 protocol (note: this is the **claim-evidence dimension** and proceeds **independently** of steps 1–8; F1).
10. **Bind every result** to the exact artifact digest, pointer tag, inventory digest, context slot(s), provider, and software version (§13).

### 11.2 Failure rule

Artifact stale, missing, malformed, inconsistent, or failing any step 1–8 ⇒ the **artifact_reconciliation dimension** is degraded with the step-specific reason. Consequence, per §8.2: `confirmed-unclaimed` and `wallet-without-leaf` are unreachable; **`claimed` is unaffected** if claim evidence stands. D6 never regenerates, replaces, or mutates sealed artifacts.

### 11.3 Independence in practice

The observation service evaluates claim evidence **first and separately**: the ClaimRecord/PoolRegistry batch read does not require the artifact to exist, parse, or reconcile. Artifact-reconciliation failures are recorded on the same observation row as `artifact_status` (§13.2) without nulling claim-evidence fields.

### 11.4 What the claims contract consumes

The existing `walletClaimView` continues to power the Console's per-wallet *claims view* (which needs the artifact for leaf math). The D6 classification composer (§8.2) is a **separate composition step** over the two dimensions — the claims view's `snapshot-unavailable` never suppresses a D6 `claimed` classification (§8.3 last row).

### 11.5 The D5 operational-acceptance gate (F8)

**Dependency (from owner-provided Roadmap v1.4): D5 operational acceptance is pending. Sink-bearing artifacts must fail closed until the required genuine-producer, independent-RPC-revalidation, reconciliation, and exact-byte-publication evidence has been demonstrated operationally.**

- **Rule:** a **sink-bearing artifact** (one carrying exclusions / a governed sink ledger) is treated as authoritative for `confirmed-unclaimed`/`wallet-without-leaf` **only when both**: (a) configuration carries `GY_D6_D5_ACCEPTANCE_REF` — an **owner-recorded D5 operational-acceptance decision reference** that the loader verifies exists; and (b) the artifact's own publication evidence verifies (pointer source-commit, manifest, revalidation provenance — steps 1–6 above). Otherwise `artifact_reconciliation = "d5-gated"` ⇒ affected classifications `unverified`; claim detection (F1) unaffected.
- **What does NOT satisfy the gate:** merged PRs (#12, #130), green CI, mocked workflows, synthetic or rehearsal runs. D5 acceptance is an **owner-recorded operational determination**, nothing else. D6 consumes the reference; it never certifies D5.
- **Non-sink artifacts** (no exclusions/sink ledger) are unaffected by this gate.
- **Fail-closed while pending:** with the gate unsatisfied, sink-bearing-artifact coverage is honestly reported as `d5-gated`/`unverified`; no `confirmed-unclaimed` may be recorded for leaves governed by that artifact; alerts surface the coverage limitation. Claims consumption continues to use the exact validated immutable producer artifact — never a regenerated or substituted one.
- **Determining gate satisfaction:** the loader checks `GY_D6_D5_ACCEPTANCE_REF` against the owner-maintained decision record (existence + reference match). Maintenance of that record is an owner responsibility (D6-OD-15).

---

## 12. Scheduler and monitoring operations

### 12.1 Cadence and detection latency (proposed, owner decisions D6-OD-2/3)

| Parameter | Proposed initial value | Notes |
| --- | --- | --- |
| Polling cadence | Every 5 minutes | Yields bounded detection latency at negligible cost |
| Maximum acceptable claim-detection delay | ≤ 10 minutes under nominal conditions (2 cadence periods, allowing one missed run) | **Nominal bound only** — outage behavior is a separate commitment; F11 (open, Appendix D) requires a measurable latency-and-outage SLA before approval |
| Mode | Both: scheduled (primary) + on-demand (route-triggered single observation, rate-limited) | On-demand observations follow the identical evidence rules; on-demand **provisional** results never become authoritative |
| Artifact freshness | Existing 7-day default unchanged | Degrades reconciliation, not claim evidence |
| Inventory freshness | Proposed 30 days (D6-OD-3) | §7.4 |

### 12.2 Retry policy and backoff

Per run: RPC failures retry with exponential backoff 1m → 2m → 4m → 8m, max 5 attempts; each attempt is its own observation row (§13.2 supports multiple observations per wallet per run). An exhausted run records outcome `retry-exhausted`; affected wallets `unverified`; attempts count toward escalation. **A retry attempt can upgrade evidence class only by re-satisfying the full authoritative requirements (finalized, batch, dual-provider where required) — a provisional result never becomes authoritative by repetition (F2).**

### 12.3 RPC outage, recovery, missed runs, restarts

- **Outage:** consecutive failures escalate (§12.5); observations pause; no state changes; recovery resumes at the next tick; the gap is visible in `monitor_runs` plus a `resumed-at` marker; a coverage-gap alert fires on recovery if the gap exceeded the detection-latency budget.
- **Missed runs:** the runner is idempotent per run key; missed ticks produce visible gaps, no backfill.
- **Restart:** all state in the store; the runner is stateless; duplicate-scheduled-run and concurrent-worker safety come from the run-key uniqueness constraint (§13.2).

### 12.4 Run identity without collisions (F4)

`run_key = "{run_kind}:{UTC minute bucket}:{scope}"` where `run_kind ∈ {scheduled, on_demand}`. A scheduled run and an on-demand run in the same minute therefore cannot collide; two workers attempting the same logical run no-op on the unique constraint. On-demand runs also carry the triggering context (wallet, request id) in `run_scope`.

### 12.5 Alerts, acknowledgement, escalation

| Event | Priority | Delivery (proposed, D6-OD-7) | Dedup |
| --- | --- | --- | --- |
| Inventory wallet `claimed` (authoritative: validated record-present at finalized, per §8.4) | **Critical — fires regardless of artifact_reconciliation value** (F1) | Immediate: ops channel + email | One alert per (wallet, ClaimRecord slot); re-alert on ack timeout |
| Provisional claim signal (confirmed-commitment or primary-only record-present) | Warning ("awaiting authoritative confirmation") | Ops channel | Per (wallet, provider, day) |
| Persistent `unverified` (≥3 consecutive runs, same reason) | High | Ops channel | Per (wallet, reason) |
| Provider disagreement | High (critical at ≥3 runs) | Ops channel | Per window |
| Monitoring halted (inventory rejected / identity mismatch) | Critical (coverage lost) | Immediate | Persistent until resolved |
| Scheduler heartbeat missed | High | Ops channel | Per outage window |
| D5-gated coverage limitation | High (once per artifact version) | Ops channel | Per artifact digest |
| Alert delivery failure | High | Fallback channel | Persistent |

Operators acknowledge alerts in the store; a Critical alert unacknowledged for (proposed) 30 minutes re-notifies and marks `escalated=true`. **Coverage rule:** when the inventory or artifact is unavailable (including D5-gated), monitoring does not silently continue at reduced coverage — it halts or marks all states `unverified` and alerts.

**Database-outage alerting is a known gap: F12 (open — Appendix D).** Alerts live in the store; if the store itself is unavailable, in-store alerting cannot fire. Closure requires an out-of-band delivery path; not resolved by this revision.

### 12.6 What this section must never be reduced to

Without a durable scheduler (or an equivalent production mechanism with its own health evidence), D6 is **not** continuous monitoring, and no document, alert text, or register entry may claim it. The route's on-demand path alone is explicitly insufficient (D6-F15).

### 12.7 Monitoring under the pending D5 gate

While D5 acceptance is pending (§11.5), scheduled monitoring **continues running claim-evidence observation** (F1: detection never stops) and records sink-bearing-artifact reconciliation as `d5-gated`; operators receive one high-priority notice per artifact digest that coverage is limited. The scheduler never silently skips the gate.

---

## 13. Durable storage design and data model (F4, F5)

### 13.1 Storage selection (unchanged from v1.0)

Managed **PostgreSQL** (owner decision D6-OD-8). Rejected: local JSONL (not durable/shared — D6-F04's trap), SQLite on instance disk (topology-fragile), Redis/KV (wrong tool for audit-grade relational history), dedicated microservice + DB (unnecessary deploy unit). Existing infrastructure demonstrably cannot provide durability + concurrency + auditability.

### 13.2 Data model

Design principles: **(a)** evidence may be absent — any field whose truth is unknown is `NULL`, never a falsifying default; **(b)** every RPC provider's evidence is its own row; **(c)** provisional and authoritative observations coexist; **(d)** multiple observations per wallet per run are expected (retries, both providers); **(e)** scheduled and on-demand runs never collide; **(f)** writes are idempotent under retries and concurrent workers; **(g)** disagreement and incomplete observations are durable evidence, not transient log lines.

```sql
-- ─── Monitor runs ────────────────────────────────────────────────────────
-- Purpose: one row per logical monitoring execution (scheduled or on-demand).
-- Lifecycle: inserted at run start (outcome = 'running'), updated at completion.
CREATE TABLE d6_monitor_runs (
  run_id           UUID PRIMARY KEY,
  run_kind         TEXT NOT NULL CHECK (run_kind IN ('scheduled','on_demand')),
  run_key          TEXT NOT NULL UNIQUE,        -- "{kind}:{minute_bucket}:{scope}" — kinds cannot collide (F4)
  trigger_context  JSONB,                       -- on-demand: wallet/request id; scheduled: scheduler instance
  started_at       TIMESTAMPTZ NOT NULL,
  finished_at      TIMESTAMPTZ,
  outcome          TEXT NOT NULL DEFAULT 'running',
                   -- running | completed | retry-exhausted | inventory-rejected | cluster-mismatch
                   -- | artifact-unavailable | d5-gate-unsatisfied | aborted
  software_version TEXT NOT NULL,
  cluster          TEXT,
  genesis_hash     TEXT,
  inventory_id     TEXT,                        -- nullable: run may abort before inventory load
  inventory_status TEXT,                        -- approved | rejected | stale | missing | unverifiable
  artifact_sha256  TEXT,                        -- nullable: artifact may be missing/invalid (F4)
  artifact_status  TEXT,                        -- verified | missing | stale | corrupt | mismatch | d5-gated | not-loaded
  d5_acceptance_ref TEXT,                       -- nullable; recorded when the gate was evaluated
  error_summary    TEXT
);

-- ─── Observations ────────────────────────────────────────────────────────
-- Purpose: ONE row per (wallet × provider × attempt) within a run. This is the
-- atomic evidence unit; every provider's evidence is its own row.
-- Lifecycle: append-only; never updated; retained per §13.4 tiers.
CREATE TABLE d6_observations (
  obs_id            BIGSERIAL PRIMARY KEY,
  run_id            UUID NOT NULL REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  wallet            TEXT NOT NULL,              -- base58
  provider_id       TEXT NOT NULL,              -- URL minus credentials
  provider_role     TEXT NOT NULL CHECK (provider_role IN ('primary','secondary')),
  attempt_no        INT  NOT NULL DEFAULT 1,
  purpose           TEXT NOT NULL CHECK (purpose IN ('scheduled','on_demand')),
  evidence_class    TEXT NOT NULL CHECK (evidence_class IN ('authoritative','provisional')),
       -- provisional = confirmed-commitment OR single-provider OR batch-unavailable OR any failed/stale read.
       -- The classification composer may only consume 'authoritative' rows for authoritative states (F2).
  commitment        TEXT NOT NULL,              -- finalized | confirmed
  rpc_method        TEXT NOT NULL,              -- get_multiple_accounts | get_account_info
  batch_shared_context BOOLEAN NOT NULL DEFAULT TRUE,
       -- FALSE ⇒ separate calls ⇒ automatically provisional (F3)
  reference_slot    BIGINT,                     -- pre-flight getSlot(finalized) — lag anchor only
  min_context_slot  BIGINT,
  context_slot      BIGINT,                     -- the shared batch context.slot; NULL when the call failed
  response_status   TEXT NOT NULL CHECK (response_status IN
                     ('ok','timeout','error','stale','below_min_context','batch_unavailable')),
  error_code        TEXT,                       -- nullable: NULL when response_status = 'ok'
  error_detail      TEXT,
  -- Claim-evidence fields (NULL = unknown — never falsified):
  claim_record_pda       TEXT,
  claim_record_present   BOOLEAN,             -- NULL = unknown
  claim_record_owner_valid BOOLEAN,           -- account owner == configured GraveVault program id
  claim_record_discriminator_valid BOOLEAN,
  claim_record_data      JSONB,               -- decoded fields; anomalies flagged not nulled (F9)
  record_anomaly         BOOLEAN NOT NULL DEFAULT FALSE,
  record_anomaly_detail  TEXT,
  pool_registry_present  BOOLEAN,
  pool_registry_amm_program_id TEXT,          -- chain-read AMM identity (F10 authoritative source)
  -- Artifact-reconciliation fields (NULL = unknown/not applicable — F4):
  artifact_sha256   TEXT,
  artifact_status   TEXT,                      -- verified | missing | stale | corrupt | mismatch | d5-gated | not-evaluated
  leaf_present      BOOLEAN,
  proof_verified    BOOLEAN,
  -- Identity bindings recorded per provider:
  genesis_hash      TEXT,
  gravevault_program_id TEXT,                  -- configured value used for derivation/owner checks
  expected_amm_program_id TEXT,                -- optional cross-check pin used, if any
  identity_ok       BOOLEAN,                   -- overall §10.4 binding result
  inventory_id      TEXT,                      -- nullable: inventory may be rejected/missing
  inventory_status  TEXT,
  observed_at       TIMESTAMPTZ NOT NULL,
  UNIQUE (run_id, wallet, provider_id, attempt_no)   -- idempotent retries; concurrent workers no-op on violation
);
CREATE INDEX idx_obs_wallet_time ON d6_observations(wallet, observed_at DESC);
CREATE INDEX idx_obs_run         ON d6_observations(run_id);

-- ─── Classifications ─────────────────────────────────────────────────────
-- Purpose: the composed per-wallet result of a run — the two dimensions plus
-- the classification they yield (§8.2). One per wallet per run.
-- Lifecycle: append-only; inserted transactionally with its observations.
CREATE TABLE d6_classifications (
  cls_id             BIGSERIAL PRIMARY KEY,
  run_id             UUID NOT NULL REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  wallet             TEXT NOT NULL,
  classification     TEXT NOT NULL CHECK (classification IN
                      ('claimed','confirmed-unclaimed','wallet-without-leaf','unverified')),
  claim_evidence     TEXT NOT NULL CHECK (claim_evidence IN
                      ('record-present','record-absent','record-unavailable')),
  artifact_reconciliation TEXT NOT NULL CHECK (artifact_reconciliation IN
                      ('verified','unavailable','stale','corrupt','mismatch','d5-gated','not-applicable')),
  authoritative      BOOLEAN NOT NULL,         -- FALSE = provisional-only composition (no transitions allowed from it)
  reason_code        TEXT,                     -- §8.5; required when unverified
  reason_detail      TEXT,
  claim_obs_id       BIGINT REFERENCES d6_observations(obs_id) ON DELETE RESTRICT,   -- governing claim-evidence row
  recon_obs_id       BIGINT REFERENCES d6_observations(obs_id) ON DELETE RESTRICT,   -- governing reconciliation row (nullable)
  disagreement       BOOLEAN NOT NULL DEFAULT FALSE,  -- durable evidence of provider disagreement (F4)
  disagreement_detail JSONB,
  composed_at        TIMESTAMPTZ NOT NULL,
  UNIQUE (run_id, wallet)                      -- one composition per wallet per run
);

-- ─── State transitions ───────────────────────────────────────────────────
-- Purpose: the auditable change history of authoritative classifications.
-- Lifecycle: append-only; inserted transactionally with the new classification;
-- retained ≥ 3 years with its pinned evidence (§13.4).
CREATE TABLE d6_state_transitions (
  transition_id      BIGSERIAL PRIMARY KEY,
  wallet             TEXT NOT NULL,
  pool_address       TEXT NOT NULL,
  cluster            TEXT NOT NULL,
  inventory_id       TEXT NOT NULL,
  prev_cls_id        BIGINT REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,  -- NULL = first observation
  new_cls_id         BIGINT NOT NULL REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,
  prev_classification TEXT,                    -- denormalized for archive readability; NULL = first
  new_classification TEXT NOT NULL,
  prev_reason_code   TEXT,
  new_reason_code    TEXT,
  claimed_record_slot BIGINT,                 -- when new_classification = 'claimed'
  occurred_at        TIMESTAMPTZ NOT NULL,
  recorded_from      TEXT NOT NULL CHECK (recorded_from IN ('scheduled','on_demand'))
);
-- Only authoritative classifications may source a transition:
-- enforced in the writer (composer refuses provisional → transition) and by test (D6-A-4.6).

-- ─── Alerts ──────────────────────────────────────────────────────────────
-- Purpose: operator-facing events with dedup, ack, and escalation.
-- Lifecycle: inserted on trigger; updated only for delivery/ack/escalation fields.
CREATE TABLE d6_alerts (
  alert_id       BIGSERIAL PRIMARY KEY,
  alert_key      TEXT NOT NULL UNIQUE,         -- dedup key per §12.5
  priority       TEXT NOT NULL CHECK (priority IN ('info','warning','high','critical')),
  kind           TEXT NOT NULL,                -- claimed-detection | provisional-signal | unverified-persistent |
                                                -- disagreement | monitoring-halted | heartbeat-missed | d5-gated | delivery-failure
  wallet         TEXT,
  run_id         UUID REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  cls_id         BIGINT REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,   -- nullable: some alerts have no classification
  message        TEXT NOT NULL,
  payload        JSONB,
  created_at     TIMESTAMPTZ NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'pending',  -- pending | delivered | failed
  acknowledged_by TEXT, acknowledged_at TIMESTAMPTZ, escalated BOOLEAN NOT NULL DEFAULT FALSE
);

-- ─── Inventory versions ──────────────────────────────────────────────────
-- Purpose: registry of approved inventory versions with verifiable approval
-- evidence (F7). The document bytes live in repo history; this table records
-- the verification result and binds digests to observations.
-- Lifecycle: insert-only at first load of each version.
CREATE TABLE d6_inventory_versions (
  inventory_id     TEXT PRIMARY KEY,            -- SHA-256 of canonical bytes
  version          INT  NOT NULL,
  commit_sha       TEXT NOT NULL,               -- the introducing commit on main
  approver_login   TEXT NOT NULL,               -- allowlisted owner account (F7)
  signature_verified BOOLEAN NOT NULL,          -- commit verification result
  approval_reference TEXT NOT NULL,             -- owner decision record id
  completeness_attested BOOLEAN NOT NULL,      -- §7.2 attestation present
  effective_date   DATE NOT NULL,
  wallet_count     INT  NOT NULL,
  superseded_by    TEXT,
  verified_at      TIMESTAMPTZ NOT NULL
);
```

**Constraint review against the state model (F4):** every field that can be unknown is nullable (`claim_record_present`, `context_slot`, `artifact_sha256`, `inventory_id`, …) — a failed read is never stored as a false value; `UNIQUE (run_id, wallet, provider_id, attempt_no)` gives idempotent retries and concurrent-worker safety without blocking legitimate multi-provider/multi-attempt rows; `UNIQUE (run_key)` with kind-prefixed keys removes scheduled/on-demand collisions; `UNIQUE (run_id, wallet)` on classifications matches the composer's one-output-per-wallet contract; all FKs are `ON DELETE RESTRICT` so retention can never orphan evidence (F5); transitions may reference a `NULL` first classification; alerts may exist without a classification (halt/heartbeat events).

### 13.3 Write semantics

Per wallet per run: observations + classification (+ transition + alert) are **one transaction**. Concurrent workers and duplicate scheduled runs no-op on the unique constraints (constraint violation ⇒ logged no-op). Ordering: append order = id order; slots are the semantic ordering key; cross-provider out-of-order slots are legal and surfaced, never suppressed.

### 13.4 Retention, archival, referential integrity (F5)

**Tiered model — the v1.0 conflict (180-day raw observations vs. FK-referenced transitions) is resolved by pinning:**

| Tier | Content | Retention |
| --- | --- | --- |
| 1 — permanent register | `d6_state_transitions`, `d6_alerts`, `d6_inventory_versions` | ≥ 3 years (D6-OD-9), then archival export; never deleted while referenced |
| 2 — pinned evidence | `d6_classifications` and `d6_observations` rows referenced (directly or via the classification) by any Tier-1 row | Same as the referencing Tier-1 row (≥ 3 y) — the evidence needed to audit a historical transition survives with it |
| 3 — unpinned raw | Observations/classifications referenced by **no** transition and **no** alert | 180 days, then archive + delete |

**Deletion procedure:** the retention job deletes only rows satisfying `NOT EXISTS` against every referencing table (`d6_state_transitions.prev_cls_id/new_cls_id`, `d6_classifications.claim_obs_id/recon_obs_id`, `d6_alerts.cls_id/run_id`), oldest-first, in bounded batches, inside transactions — **it never disables or defers foreign keys** (`ON DELETE RESTRICT` makes an accidental orphan a hard error, not silent corruption). Before any deletion, Tier-3 rows are exported to cold-storage archives (snapshot including their run context) so historical audit remains possible after expiry. Deletion-job failures alert; partial-batch failure leaves earlier batches committed (progress is monotonic, resumable).

**Result:** retention jobs cannot fail on foreign-key violations, transitions keep their evidence for the full retention period, and raw noise still expires.

---

## 14. Console behavior and API enforcement

### 14.1 Server-side enforcement boundary

**UI-only hiding is insufficient.** Enforcement lives server-side in the route handler, after the claims view is computed:

1. The route loads the approved inventory by digest with the §7.4 fail-closed rules.
2. **Inventory-controlled wallet:** `preparedClaim` is stripped (`null`) with an explicit honest note: *"wallet is a governed Salvor watchlist wallet; claim preparation is disabled by P2 monitoring policy. This is a Console-side control, not on-chain enforcement."* This composes with the existing source-kind strip (both apply).
3. **A detected claim is never hidden.** When claim evidence is `record-present`, the watchlist shows `claimed` prominently with the ClaimRecord's own fields (slot, timestamp, amount) as evidence — even when artifact reconciliation is `unavailable`/`stale`/`corrupt`/`mismatch`/`d5-gated` (F1). In that degraded case the display additionally states: *"claim evidence confirmed from chain; artifact reconciliation unavailable (reason: …)"* — the claim is never downgraded, muted, or postponed because the artifact failed.
4. **Fail closed:** inventory status undeterminable ⇒ watchlist status `unverified`, suppression **on** for wallets matched by the last known-good inventory digest (D6-OD-10), reason surfaced; a prepared instruction is never served for an ambiguous wallet.
5. Non-inventory wallets behave exactly as today.

### 14.2 Console display for inventory wallets

D6 state; the two evidence dimensions separately (claim evidence with its commitment/slot/provider; artifact reconciliation with the artifact digest, pointer tag, and D5-gate status); the inventory version/digest; and for `unverified`, the machine-readable reason. Stale cached state is never shown as current authoritative state — the existing degrade-only display discipline is preserved and extended with an explicit "as of" stamp.

### 14.3 Presenting a confirmed claim when reconciliation is unavailable (F1)

Route and scheduler share the rule: a `claimed` classification from validated claim evidence is presented at full critical styling with the record fields, plus a reconciliation-degraded banner naming the artifact reason. It is never rendered as "unverified", "unknown", or held back pending artifact recovery.

### 14.4 What does not change

Non-inventory wallet behavior, artifact transport, privacy projection, the 200-envelope diagnostic convention, `force-dynamic`/`no-store` for the display payload (the store is the durable record).

### 14.5 The actionability release gate (F6)

**Problem:** the F01 route fix (forwarding `GY_CLAIMS_GITHUB_REPO`) makes the stable-pointer source reachable — and the stable-pointer source is exactly the one permitted to attach prepared claim instructions. If it ships before server-side Salvor suppression, an inventory-controlled wallet could receive a prepared claim instruction from a production deployment.

**Gate:** a new server-side flag `GY_CLAIMS_ACTIONABILITY_GATE ∈ {off, on}`, **default `off`, fail-closed**. `enforceActionableClaimsSourcePolicy` is extended: when the source kind is `stable-pointer` **and** the gate is `off`, the source is treated as **non-actionable** — the artifact is fully resolved, verified, and displayed (grounding, watchlist data, and informational views all work), but `preparedClaim` is stripped with the note *"stable-pointer actionability is gated off pending Salvor suppression deployment"*.

**Exact conditions for stable-pointer actionability in production (all must hold):**
1. `GY_CLAIMS_ACTIONABILITY_GATE = on` — set only via a deliberate, owner-approved configuration change **after D6-5 (server-side suppression) is deployed and its acceptance tests pass** (D6-OD-13);
2. a verifiably approved inventory is loaded (§7.2 verification passes);
3. artifact identity and D5-gate checks pass for the resolved artifact (§10.4, §11.5);
4. the queried wallet is not inventory-controlled (if it is, §14.1 suppression strips the instruction regardless of the gate).

Any condition failing ⇒ actionability off (fail closed); the artifact itself still resolves and displays.

**Intermediate-state regression tests (required before the D6-1 PR merges — §18.2):** with the route fix merged and `GY_CLAIMS_GITHUB_REPO` configured but the gate `off`: payload `valid` and artifact-grounded; `preparedClaim = null` for **all** wallets with the gate note; watchlist data flows. With the gate `on`: non-inventory wallets receive prepared instructions, inventory wallets do not, and gate-on-with-invalid-inventory fails closed.

---

## 15. Repository-by-repository change scope

### 15.1 graveyield-console — ALL D6 changes land here

Every gap (F01 wiring, F02 inventory, F03 states/suppression, F04/F15 persistence+scheduling, F13 RPC, F14 identity) lives in or directly serves the Console's claims path; the Console owns the artifact-consumption contract, the vendored SDK, the state machine, and the operator surface. A separate monitor repository would fork the SDK/state machine (drift risk the D4 golden-vector test exists to prevent).

**Expected files/modules to change or add (planning only — not modified by this document):**

| Path (proposed) | Change | PR |
| --- | --- | --- |
| `src/app/api/gy/claims/route.ts` | Forward `GY_CLAIMS_GITHUB_REPO` (behind §14.5 gate for actionability); inventory-aware suppression + two-dimension watchlist projection | D6-1, D6-5 |
| `src/lib/gy/claimsSource.ts` | Extend `enforceActionableClaimsSourcePolicy` with the actionability gate (§14.5) | D6-1 |
| `.env.example` | Add `GY_CLAIMS_GITHUB_REPO`, `GY_CLAIMS_ACTIONABILITY_GATE`, all `GY_D6_*` variables incl. both program ids, allowlist, D5 ref | D6-0 |
| `docs/claims-integration.md` + new `docs/d6-monitoring.md` | Config tables, example configs, monitoring runbook, gate-activation runbook | D6-0, D6-3 |
| `config/d6/salvor-inventory.v1.json` (new) | Owner-approved inventory — populated **only** by the owner's verified commit (D6-OD-1) | D6-0 |
| `src/lib/gy/d6/inventory.ts` (new) | Schema validation, digesting, **owner-commit verification** (§7.2), fail-closed loader | D6-0 |
| `src/lib/gy/d6/identity.ts` (new) | Genesis table, endpoint verification, **both program-identity checks** (§10) | D6-2 |
| `src/lib/gy/d6/observation.ts` (new) | Finalized batched observation service, dual-provider agreement, two-dimension evidence (§8, §9) | D6-2 |
| `src/lib/gy/d6/classify.ts` (new) | §8.2 composer + reason vocabulary | D6-2 |
| `src/lib/gy/d6/store.ts` (new) | §13 schema/migrations, transactional writes | D6-3 |
| `src/lib/gy/d6/runner.ts` (new) | Scheduler runner: backoff, run keys, heartbeat (§12) | D6-3 |
| `src/lib/gy/d6/alerts.ts` (new) | Alert creation, dedup, delivery, ack, escalation | D6-4 |
| `src/components/gy/claims.tsx` + new watchlist component | Watchlist display, degraded-reconciliation claim banner, suppression copy | D6-4/D6-5 |
| `__tests__/d6-*.test.ts` (new) + route-level regression tests | §17 matrix | every PR |
| DB migration file (new) | §13 tables | D6-3 |

### 15.2 grave-indexer — no changes for D6

The indexer's role ends at publishing and revalidating the sealed pre-salvage artifact (D3/D5); claim status deliberately never enters it. The optional artifact-schema extension (cluster/program fields) remains outside D6 (§21). The D5 acceptance gate (§11.5) is a **consumer-side** check in the Console; the indexer's publication logic is unchanged.

### 15.3 salvor-bots — no changes for D6

The fleet monitor demonstrates the right safety pattern but has no claim function (F06); reusing it would couple fleet operations to claim monitoring and put D6 code one import from `buildClaimLpProceedsIx` (F09). The D6 module re-implements the read-only pattern inside the Console with the already-pinned vendored SDK. Workstreams stay decoupled.

### 15.4 graveyield-protocol — no changes

Ground truth and governance only. On-chain P2 enforcement is a separate specification per DR-003 §5.2 (§21).

---

## 16. Security and failure-mode analysis

### 16.1 Read-only guarantees (by construction)

The D6 module imports **no** instruction builder; holds **no** keypair/signer; constructs **no** transactions; performs only read-RPC calls (`getMultipleAccounts`, `getAccountInfo`, `getSlot`, `getGenesisHash`); holds **no** GitHub write credential. CI lint rule (D6-2): `src/lib/gy/d6/` must not import vendored `claimsInstructions`/`tx*` modules — enforced by test.

### 16.2 Threat/failure modes and responses

| # | Failure mode | Response |
| --- | --- | --- |
| 1 | Wrong cluster / wrong program generation | §10 genesis + owner checks; fail closed, alert |
| 2 | Unclaimed artifact → false "no claim" | §8.2: `confirmed-unclaimed` unreachable without reconciliation `verified`; `unverified` otherwise |
| 3 | Stale/lagging/forked RPC read → false no-claim | §9 finalized batch + minContextSlot + lag bound + dual-provider agreement |
| 4 | Both providers wrong in agreement | Declared limitation (§9.7); provider diversity + slot-monotonicity review |
| 5 | Claim lands between runs | Detection latency cadence-bounded (§12.1); next run's transition records it; SLA bounds = F11 (open) |
| 6 | Inventory invented or "completed" by engineering | §7: owner-verified commit, attestation, duplicate/malformed rejection; engineering cannot amend |
| 7 | Approval forgery (digest replay) | §7.2: verification binds digest **and** verified owner commit **and** decision reference; unverifiable ⇒ fail closed |
| 8 | Sink-bearing artifact treated as authoritative pre-D5-acceptance | §11.5 gate: `d5-gated` ⇒ `unverified`; claim detection unaffected (F1) |
| 9 | Suppression treated as prevention | §1.3/§14 copy contract |
| 10 | Route fix activates claim preparation pre-suppression | §14.5 actionability gate; intermediate-state tests (D6-A-6.1–6.4) |
| 11 | Zero-amount claim misread as "not really claimed" | §8.4: amount is never an existence condition; anomalies are separate |
| 12 | DB outage during monitoring | Runs fail `retry-exhausted`; alerts escalate; reads pause (no state without persistence); **reporting the outage itself = F12 (open)** |
| 13 | Alert channel down | Fallback channel + heartbeat; delivery failure alerted (§12.5) |
| 14 | Observation history tampering | Append-only + RESTRICT FKs + least-privilege roles; acked alerts immutable |
| 15 | GitHub stable pointer unavailable | Resolver failure ⇒ reconciliation degraded; **claim evidence unaffected** (F1); alert per policy |
| 16 | RPC provider disagreement | Durable disagreement evidence + withheld transitions + escalation (§9.4) |

---

## 17. Acceptance test matrix

Every row is a required automated test before its PR merges; (u) = unit/mock, (i) = integration fixture (local validator or recorded-RPC replay), (o) = ops drill. Test IDs are referenced by the traceability matrix (Appendix C).

### 17.1 Inventory (F7)

| ID | Case | Expected state | Persist | Alert | FC |
| --- | --- | --- | --- | --- | --- |
| D6-A-1.1 | Approval not verifiable (unsigned commit) | run aborted `inventory-rejected`; all wallets unverified | run row | monitoring-halted (critical) | yes |
| D6-A-1.2 | Commit author not in allowlist | same as 1.1 | run row | monitoring-halted | yes |
| D6-A-1.3 | `approval_reference` resolves to no decision record | same as 1.1 | run row | monitoring-halted | yes |
| D6-A-1.4 | Completeness attestation missing/altered | document rejected whole | run row | monitoring-halted | yes |
| D6-A-1.5 | Digest mismatch (bytes ≠ pinned digest) | reject; run aborted | run row | monitoring-halted | yes |
| D6-A-1.6 | Verified owner commit + attestation + matching digest | inventory approved; digest + commit_sha recorded | inventory_versions row | info | — |
| D6-A-1.7 | Empty inventory | coverage 0; run proceeds | run row (wallet_count 0) | standing warning | yes (no coverage claim) |
| D6-A-1.8 | Duplicate wallets (same 32B) / malformed address | document rejected whole | run row | monitoring-halted | yes |
| D6-A-1.9 | Scope cluster/pool/program ≠ configured | run aborted `identity-mismatch` | run row | critical | yes |
| D6-A-1.10 | Version change / rotation / removal (i) | new digest+commit pinned; reclassification flows | inventory_versions + obs + tr | info | — |
| D6-A-1.11 | Stale approval (> budget) | observations flagged `inventory-stale`; states not authoritative | obs flags | staleness warning | policy |

### 17.2 Artifact and D5 gate (F1, F8)

| ID | Case | Expected state | Persist | Alert | FC |
| --- | --- | --- | --- | --- | --- |
| D6-A-2.1 | Valid artifact + stable pointer | reconciliation `verified`; per-wallet classification proceeds | obs (digest bound) | — | — |
| D6-A-2.2 | Missing pointer / resolver stage failure | reconciliation `unavailable`; **claim evidence unaffected** | obs both dimensions | degraded-coverage | yes (for no-claim states) |
| D6-A-2.3 | Digest mismatch / invalid manifest / wrong version | reconciliation `corrupt`/`unavailable` | obs | high after threshold | yes |
| D6-A-2.4 | Wrong pool or LP mint | reconciliation `mismatch` | obs | identity-mismatch | yes |
| D6-A-2.5 | Missing leaf (artifact verified) | wallet-without-leaf | obs + tr on change | info | — |
| D6-A-2.6 | Invalid Merkle proof / stale artifact | `unverified` (`proof-failed` / `artifact-stale`) | obs | high / degraded | yes |
| D6-A-2.7 | Sink-bearing artifact, D5 acceptance ref absent | reconciliation `d5-gated`; `confirmed-unclaimed` unreachable | obs `artifact_status=d5-gated`; run records ref evaluation | high (once per digest) | yes |
| D6-A-2.8 | Sink-bearing artifact + owner-recorded D5 ref (verified) | gate satisfied; classification proceeds | obs | — | — |
| D6-A-2.9 | CI/PR-merge evidence presented as D5 acceptance (negative test) | loader rejects; gate stays closed | — | — | yes |
| D6-A-2.10 | **Artifact fails while ClaimRecord present** | classification `claimed`; critical alert fires; reconciliation degraded separately | obs (both dimensions) + tr + critical alert | critical | no suppression |

### 17.3 Chain observations and RPC policy (F1, F2, F3, F9)

| ID | Case | Expected state | Persist | Alert | FC |
| --- | --- | --- | --- | --- | --- |
| D6-A-3.1 | Valid ClaimRecord present at finalized (batch, identity OK) | claim evidence `record-present`; classification `claimed` | obs + tr + critical alert | critical | — |
| D6-A-3.2 | ClaimRecord present + artifact `unavailable` | **`claimed` preserved**; reconciliation degraded | obs + tr + alert | critical | — |
| D6-A-3.3 | ClaimRecord present + artifact mismatched/D5-gated | **`claimed` preserved** | obs + tr + alert | critical | — |
| D6-A-3.4 | ClaimRecord absent, both providers agree at finalized, artifact verified, leaf+proof OK | `confirmed-unclaimed` | obs ×2 + cls | per config | — |
| D6-A-3.5 | ClaimRecord absent, **primary-only** (secondary down) | `unverified` (`rpc-unavailable`); **never authoritative**; provisional row only | obs (provisional) | warning | yes |
| D6-A-3.6 | Providers disagree on record absence | `unverified` (`rpc-provider-disagreement`); **no transition**; disagreement flagged | obs ×2 + cls(disagreement) | high | yes |
| D6-A-3.7 | Provider disagreement ≥3 consecutive runs | escalation; still `unverified` | cls rows + alert escalation | critical | yes |
| D6-A-3.8 | RPC timeout / provider unavailable | `record-unavailable` → `unverified` | obs (attempt rows) | after threshold | yes |
| D6-A-3.9 | Confirmed-commitment read only | `evidence_class=provisional`; never authoritative; provisional alert only | obs (provisional) | warning | yes |
| D6-A-3.10 | Batch context below `min_context_slot` | rejected `below_min_context` → `unverified` | obs | high if persistent | yes |
| D6-A-3.11 | Provider lag beyond tolerance (`context.slot` vs reference) | `unverified` (`rpc-stale-context`) | obs with slots | high if persistent | yes |
| D6-A-3.12 | Provider lacks batched reads (separate calls) | `batch_shared_context=false`; evidence **provisional**; `rpc-batch-unavailable` reason | obs | degraded | yes |
| D6-A-3.13 | Cross-request atomicity not implied (negative test) | docs/tests assert reference slot and batch are separate requests; no code path treats them as one snapshot | — | — | — |
| D6-A-3.14 | Valid ClaimRecord with `amount_lamports = 0` | **`record-present` ⇒ `claimed`**; no anomaly | obs + tr + critical alert | critical | — |
| D6-A-3.15 | Anomalous record fields (e.g., amount > registry total) | `claimed` preserved + `record_anomaly=true` + warning alert for review | obs (anomaly flags) | warning | — |
| D6-A-3.16 | ClaimRecord absent, registry absent (`no-claim-record`) | `unverified` (`registry-absent`) — never unclaimed | obs | high | yes |
| D6-A-3.17 | Wrong cluster endpoint / account owner ≠ GraveVault program | run abort / `program-mismatch` | run + obs | critical | yes |
| D6-A-3.18 | Wrong AMM identity (artifact ≠ chain-read registry field) | reconciliation `mismatch` (`program-mismatch`) | obs | identity | yes |
| D6-A-3.19 | Observation changes between runs | transition with both observations' full context | tr + alert on →claimed | critical | — |
| D6-A-3.20 | claimed → record-absent (impossible; identity fault) | `unverified`; **no downgrade transition**; claimed preserved | obs + run | critical | yes |

### 17.4 Persistence and scheduler (F4, F5)

| ID | Case | Expected | Alert | FC |
| --- | --- | --- | --- | --- |
| D6-A-4.1 | Duplicate scheduled run (same run_key) | second worker no-ops on unique constraint | — | — |
| D6-A-4.2 | Scheduled and on-demand run in same minute | **no collision** (kind-prefixed keys); both recorded | — | — |
| D6-A-4.3 | Multiple observations per wallet per run (2 providers × retries) | all rows persist; composer selects governing evidence | — | — |
| D6-A-4.4 | Concurrent workers | constraint-serialized; no duplicate/conflicting transitions | — | yes |
| D6-A-4.5 | Failed read stored honestly | `response_status`/`error_code` recorded; no falsified NULLs-as-values | — | yes |
| D6-A-4.6 | Provisional classification cannot source a transition | writer refuses; test asserts no transition row exists from provisional cls | — | yes |
| D6-A-4.7 | Disagreement evidence durable | `disagreement=true` + detail retained | high | yes |
| D6-A-4.8 | Partial write (crash mid-transaction) | rollback; no orphan obs/cls/tr/alert | — | yes |
| D6-A-4.9 | Retention of unreferenced rows (past 180 d) | archived then deleted (Tier 3); FKs intact | — | — |
| D6-A-4.10 | Retention with referenced rows (transition evidence) | **pinned rows survive**; deletion skipped; job does not fail | — | yes |
| D6-A-4.11 | Retention job FK-safety (negative test) | any orphan-producing path is impossible (`RESTRICT`); job completes on a transition-heavy dataset | — | yes |
| D6-A-4.12 | Database outage | runs fail `retry-exhausted`; no silent monitoring | escalation + heartbeat | yes |
| D6-A-4.13 | Recovery after outage | resume marker; coverage-gap alert if budget exceeded | yes | — |
| D6-A-4.14 | Retry exhaustion | outcome recorded; states unverified | yes | yes |
| D6-A-4.15 | Duplicate claim event | alert dedup by `alert_key` | one alert | — |
| D6-A-4.16 | Scheduler heartbeat missed | high alert | yes | yes |

### 17.5 Identity (F10)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-5.1 | Missing `GY_D6_GRAVEVAULT_PROGRAM_ID` | fail closed at startup | yes |
| D6-A-5.2 | GraveVault id ≠ inventory scope / retired generation | fail closed; alert | yes |
| D6-A-5.3 | Account owner ≠ GraveVault program id | `program-mismatch`; `unverified`; never decoded | yes |
| D6-A-5.4 | AMM cross-check pin set and chain value differs | `program-mismatch`; fail closed | yes |
| D6-A-5.5 | AMM pin unset | artifact↔chain binding still enforced; no derivation/owner use of AMM id | — |

### 17.6 Console and release gate (F1, F6)

| ID | Case | Expected | Persist | FC |
| --- | --- | --- | --- | --- |
| D6-A-6.1 | Route fix merged, repo configured, **gate off** (intermediate state) | payload `valid`, artifact-grounded; `preparedClaim = null` for **all** wallets with gate note; watchlist data flows | — | yes |
| D6-A-6.2 | Gate on, non-inventory wallet | prepared instruction served (normal behavior) | — | — |
| D6-A-6.3 | Gate on, inventory wallet | `preparedClaim = null` + suppression note; watchlist state shown | — | yes |
| D6-A-6.4 | Gate on, inventory invalid/unapproved | actionability off (fail closed) despite gate | — | yes |
| D6-A-6.5 | Inventory wallet claimed (authoritative) | `claimed` shown + banner + critical alert; **never hidden** | tr/al | — |
| D6-A-6.6 | Inventory wallet claimed + reconciliation unavailable | claim shown at full styling + degraded-reconciliation banner with reason (F1) | obs/tr/al | — |
| D6-A-6.7 | Inventory wallet confirmed-unclaimed | shown with full evidence stamp; **no prepared instruction** | obs | yes |
| D6-A-6.8 | Inventory wallet unverified / no leaf | shown with machine reason / `wallet-without-leaf` | obs | yes |
| D6-A-6.9 | Inventory unavailable / artifact unavailable / stale cache | unverified + honest envelope; labeled "as of"; suppression per last-known-good | obs | yes |
| D6-A-6.10 | Direct on-chain claim despite suppression (local-fork drill) | detected + critical alert; suppression never claims prevention | tr/al | — |

---

## 18. Proposed implementation sequence and minimal PR breakdown (F6)

Dependency-aware; each PR independently reviewable; **no PR is created by this document.**

### 18.1 Sequence

| Step | PR | Contents | Depends on | Closes |
| --- | --- | --- | --- | --- |
| D6-0 | PR 1: config + verifiable inventory contract | `GY_D6_*` env schema (both program ids §10); inventory v1 schema incl. attestation; **owner-commit verification loader** (§7.2); `.env.example`, docs. Inventory **content left empty pending owner's verified commit**. | D6-OD-1/3/14 | F02 mechanism, F7 |
| D6-1 | PR 2: route wiring fix **behind the actionability gate** | Forward `GY_CLAIMS_GITHUB_REPO`; extend `enforceActionableClaimsSourcePolicy` with `GY_CLAIMS_ACTIONABILITY_GATE` (default off); **intermediate-state regression tests (D6-A-6.1)**; route-level tests proving the HTTP composition reaches the resolver and fails closed on missing/malformed config | none (merge-first safe **because the gate defaults off**) | F01, F6 (gate) |
| D6-2 | PR 3: observation service | `identity.ts` (genesis + both program checks), `observation.ts` (finalized batched `getMultipleAccounts`, minContextSlot, lag bound, dual-provider), `classify.ts` (two-dimension composer, zero-amount validity, anomaly flags); read-only lint guard; tests D6-A-3.*, 5.* | D6-0 | F13, F14, F03 (states), F1, F2, F3, F9, F10 |
| D6-3 | PR 4: persistence + scheduler | `store.ts` (§13 schema), `runner.ts` (run keys, backoff, heartbeat); retention job with pinning; tests D6-A-4.* | D6-2 | F04, F15, F4, F5 |
| D6-4 | PR 5: alerts + audit visibility | `alerts.ts`, delivery/ack/escalation; watchlist data API; tests (alert rows) | D6-3 | alert/audit rows |
| D6-5 | PR 6: Console suppression + end-to-end | Route-level inventory suppression + two-dimension watchlist projection + UI; **full acceptance matrix**; local-fork drill D6-A-6.10 | D6-1..4 + owner decisions | F03 (suppression), D6 acceptance |

### 18.2 Release-safety rules (F6)

1. **D6-1 is merge-first safe only because the actionability gate defaults to `off`.** The PR ships the env forwarding and the gate together; neither PR nor config may set the gate `on`.
2. **The gate turns `on` only via a deliberate, owner-approved production configuration change after D6-5 is deployed and D6-A-6.1–6.10 pass** (D6-OD-13). The activation runbook records the change as an auditable ops event.
3. **No intermediate deployment may set `GY_CLAIMS_GITHUB_REPO` with the gate `on`**; configuration review and the D6-A-6.1 regression test enforce the intermediate state.
4. If D6-1 must be reverted, the gate reverts with it (same module); the claims view degrades to today's honest `missing` envelope.

### 18.3 Note on ordering

If implementation shows the store PR is heavier than the observation PR, D6-2/D6-3 may swap; dependency edges (0 → 2 → 3 → 4 → 5) otherwise hold. D6-1 stays first and independent.

---

## 19. Operational cost and dependencies

| Item | Cost/requirement |
| --- | --- |
| Managed PostgreSQL | One small instance; PITR backup; retention per §13.4 |
| RPC providers | Primary + secondary; **cost figures deliberately omitted here — the v1.0 estimate was unverified arithmetic (F13, open, Appendix D); a verified per-run call-count breakdown is required before approval** |
| Scheduled compute | One hosted scheduled invocation per tick; no always-on process |
| Secrets | `GY_D6_*` config, DB connection string, GitHub read token — server-side env only |
| Maintenance | Inventory re-approval on wallet changes (owner-verified commits); alert on-call; quarterly restore drill; provider slot-monotonicity review; D5-gate reference maintenance (owner) |
| Dependencies added | Postgres client lib only |

---

## 20. Owner decisions and approvals required before implementation

Updated register; **no decision is made on the owner's behalf.**

| ID | Decision | Default proposed (not decided) |
| --- | --- | --- |
| D6-OD-1 | Inventory storage location and the approved inventory **content** (owner data) | Repo file; owner's verified commit; digest-referenced |
| D6-OD-2 | Polling cadence and detection-latency target | 5 min; ≤ 10 min nominal (SLA bounds = F11, open) |
| D6-OD-3 | Inventory freshness budget and stale policy | 30 days; warn+flag (halt configurable) |
| D6-OD-4 | Finalized required for all authoritative classifications | Yes (§9.1) |
| D6-OD-5 | Secondary provider: required for authoritative no-claim; lag tolerance | Required (§9.4); 32 slots |
| D6-OD-6 | "Still unclaimed" heartbeat alerting | Optional, off by default |
| D6-OD-7 | Alert channels and escalation timeout | Ops channel + email; 30 min |
| D6-OD-8 | Storage selection | Managed PostgreSQL |
| D6-OD-9 | Retention periods (tiers per §13.4) | Tier 1/2 ≥ 3 y; Tier 3 180 d |
| D6-OD-10 | Suppression when inventory status undeterminable | Fail closed: suppression per last-known-good digest |
| D6-OD-11 | Reconcile v1.4 roadmap details vs. in-repo documents if conflicts emerge | Anchor to v1.4 + DR-003; raise conflicts |
| D6-OD-12 | Acceptance of the exact assurance-level statement (§9.7) in all D6-facing documentation | As written |
| D6-OD-13 | **Actionability-gate activation** (§14.5): conditions and authorization for turning `GY_CLAIMS_ACTIONABILITY_GATE = on` | Owner-authorized ops change after D6-5 acceptance |
| D6-OD-14 | **Approver allowlist** for inventory commits (F7): owner GitHub account(s), amendment procedure | Owner account(s) only; engineering excluded |
| D6-OD-15 | **D5 acceptance reference** (F8): who records it, where, and how D6 should verify it | `GY_D6_D5_ACCEPTANCE_REF` → owner-maintained decision record |
| D6-OD-16 | Provisional early-warning alerting policy (§9.1/§12.5) — enable, channel, volume limits | On, warning priority, per-wallet-per-day dedup |
| D6-OD-17 | Anomaly-review workflow (§8.4): who reviews `record_anomaly` warnings | Owner + reviewer |

**Still blocked on open findings:** F11 (latency/outage SLA), F12 (DB-outage alerting), F13 (verified RPC cost arithmetic), F14 (membership vs. claim-evidence separation) — see Appendix D. These are approval blockers independent of the decisions above.

---

## 21. Explicit out-of-scope items and implementation checklist

### 21.1 Out of scope

1. Any change to GraveVault or GraveScanner on-chain programs (claim authorization, PDA layouts, init-once constraint).
2. Any change to LP-holder entitlements, Merkle allocation, leaf format, or the sealed root.
3. Any change to the 40/40/20 distribution or its accounting.
4. Redistribution, redirection, reassignment, sweeping, or "recovery" of the unclaimed Salvor allocation (remains stranded per DR-003 §5.2).
5. On-chain enforcement of P2 renunciation (separate spec + owner approval).
6. Salvor bot deployment or any Salvor execution pipeline change.
7. SOL protocol-fee collection or any fee logic; any new token or token-denominated fee.
8. Regenerating, replacing, or mutating sealed distribution artifacts or the stable-pointer publication lifecycle.
9. Changes to the grave-indexer publication stack (including the optional artifact-schema extension).
10. Changes to salvor-bots, including its fleet monitor and SDK.
11. Treating Console suppression as claim prevention, in code or copy.
12. Expanding D6 into D5 operational acceptance, Salvor Bots production deployment/fee workstream, or register tooling (the register consumes D6 outputs; it is a separate deliverable).
13. Monitoring non-Salvor LP holders beyond the inventory class.
14. Any implementation action: no code, branches, PRs, deployments, or transactions are authorized by this document.

### 21.2 Implementation checklist (for the implementing engineer, after approval)

- [ ] All owner decisions D6-OD-1…17 recorded with answers.
- [ ] F11–F14 independently resolved and their closure requirements met (Appendix D).
- [ ] PR sequence §18 executed with gate-safety rules §18.2 enforced.
- [ ] Every acceptance test D6-A-* passing at merge time; (o) drills executed and recorded.
- [ ] No code, config, or transaction created before approval.

---

## Appendix A — Files/modules expected to change (summary; not modified by this document)

All in `graveyield-console`: `src/app/api/gy/claims/route.ts`; `src/lib/gy/claimsSource.ts` (gate extension); `.env.example`; `docs/claims-integration.md` + new `docs/d6-monitoring.md`; new `config/d6/salvor-inventory.v1.json`; new `src/lib/gy/d6/{inventory,identity,observation,classify,store,runner,alerts}.ts`; new DB migration; `src/components/gy/claims.tsx` + new watchlist component; new `__tests__/d6-*.test.ts` suite. No changes in `grave-indexer`, `salvor-bots`, or `graveyield-protocol`.

*End of specification — awaiting owner approval. No code changes or implementation PRs were created in producing this document.*

---

## Appendix B — Change log (v1.0-draft → v1.1-draft, findings F1–F10)

| Finding | Affected sections | Exact change | Rationale |
| --- | --- | --- | --- |
| **F1** (Critical) | §1.4, §6.1, §8.1–§8.3, §9.2 (step order), §11.1–§11.4, §12.5, §14.1/§14.3, §16.2, §17.2/§17.3/§17.6, §18.1 | Introduced the **two-dimension evidence model**: `claim_evidence` (`record-present`/`record-absent`/`record-unavailable`) and `artifact_reconciliation` (`verified`/`unavailable`/`stale`/`corrupt`/`mismatch`/`d5-gated`/`not-applicable`) are evaluated and persisted independently; the classification composer (§8.2) makes `claimed` reachable from claim evidence **alone**, with artifact conditions gating only `confirmed-unclaimed`/`wallet-without-leaf`; Console presents a confirmed claim with a degraded-reconciliation banner (§14.3); alert table marks the claim alert as firing regardless of reconciliation (§12.5); the observation service evaluates claim evidence first and separately (§11.3); observation row carries both dimension field groups (§13.2) | v1.0 forced both dimensions into one state, letting artifact failure mask a confirmed claim — the highest-severity review finding |
| **F2** (High) | §9.1, §9.4, §9.5, §12.2, §13.2 (`evidence_class`), §17.3 | Replaced the periodic-secondary-check policy with **one consistent rule**: every authoritative `confirmed-unclaimed` requires **both providers agreeing at `finalized` within the same run**; primary-only and confirmed-commitment observations are `provisional` by schema and by composer rule and can never become authoritative; defined disagreement (withheld transition + alert + escalation), timeout, lag, recovery behavior; retries can upgrade evidence only by re-satisfying full authoritative requirements | v1.0 contained a direct contradiction (single-provider absence invalid, yet secondary checked only periodically) |
| **F3** (High) | §9.2, §9.3, §9.7, §13.2 (`rpc_method`, `batch_shared_context`, slot fields), §17.3 D6-A-3.10–3.13 | Replaced "separate reads + max slot-spread heuristic" with the **exact method contract**: `getMultipleAccounts` carrying both PDAs in one request at `finalized` with `minContextSlot`, whose single shared `context.slot` is recorded; pre-flight `getSlot` characterized strictly as a lag anchor, never part of an atomic snapshot; batch-unavailable ⇒ separate calls ⇒ automatic non-authoritative downgrade (`rpc-batch-unavailable`); §9.7 restates exactly what the method guarantees (per-request batch consistency) and does not (no cross-request atomicity, advisory context.slot, no protection against misbehaving providers) | v1.0 overstated consistency and relied on a heuristic spread across separate calls |
| **F4** (High) | §12.4, §13.2, §13.3, §17.4 | **Full schema redesign**: per-provider observation rows (`provider_id`, `provider_role`, `attempt_no`) supporting multiple observations per wallet per run; `evidence_class` check constraint separating provisional/authoritative; kind-prefixed `run_key` removing scheduled/on-demand collisions; `response_status`/`error_code`/nullable evidence columns representing missing artifacts (`artifact_status`), rejected inventories (`inventory_status`), failed reads, and durable disagreement (`disagreement` + detail); `UNIQUE` constraints reviewed against the state model and documented; purpose and lifecycle documented per principal table | v1.0 schema could not represent evidence absence, multi-provider evidence, provisional vs. authoritative observations, or run-kind collisions |
| **F5** (High) | §13.4, §17.4 D6-A-4.9–4.11 | Replaced the conflicting flat retention with a **tiered model**: Tier 1 transitions/alerts/inventory-versions ≥ 3 y; Tier 2 classifications+observations **pinned** by any Tier-1 reference retained with them; Tier 3 unpinned rows 180 d then archive+delete; deletion job deletes only `NOT EXISTS`-unreferenced rows in batches, never disabling `ON DELETE RESTRICT` FKs; archival export precedes deletion | v1.0's 180-day observation deletion would violate the FK from transitions and destroy transition evidence |
| **F6** (High) | §14.5, §15.1, §16.2 row 10, §17.6 D6-A-6.1–6.4, §18.1, §18.2, §20 (D6-OD-13) | Added the **`GY_CLAIMS_ACTIONABILITY_GATE`** release gate (default `off`, fail-closed) to `enforceActionableClaimsSourcePolicy`; defined the exact four production-activation conditions; required **intermediate-deployment-state regression tests** (gate off ⇒ artifact-grounded but non-actionable for all wallets); made D6-1 merge-first-safe only under the gate; added release-safety rules and the revert path | v1.0's PR sequence could expose prepared claim instructions for inventory wallets between D6-1 and D6-5 |
| **F7** (High) | §7.2, §7.3, §7.4, §13.2 (`d6_inventory_versions`), §16.2 row 7, §17.1, §18.1, §20 (D6-OD-14) | Replaced prose approval fields with **verifiable approval**: owner-only allowlist (`GY_D6_APPROVER_ALLOWLIST`, owner decision), cryptographically verified owner commit on `main` (or allowlisted approving review), mandatory **completeness attestation** in the schema, independent loader verification procedure (six checks), explicit digest-vs-authorization distinction, fail-closed on unverifiable approval; verification results recorded in `d6_inventory_versions` | v1.0's fields recorded an assertion of approval without any verification mechanism |
| **F8** (High) | §1.4, §2 (note), §6.1, §11.5, §12.7, §15.2, §16.2 row 8, §17.2 D6-A-2.7–2.9, §19, §20 (D6-OD-15), §21 | Added the **D5 operational-acceptance gate**: sink-bearing artifacts yield `artifact_reconciliation = d5-gated` unless an owner-recorded D5 acceptance reference exists and publication evidence verifies; explicit non-evidence list (merged PRs, green CI, mocked workflows, synthetic runs); fail-closed coverage reporting while pending; claim detection unaffected; scheduler behavior under the gate specified (§12.7) | v1.0 omitted the owner-provided roadmap's D5-pending dependency entirely |
| **F9** (Medium) | §5.2 item 2, §8.4, §17.3 D6-A-3.14–3.15 | **Removed the `amount_lamports > 0` condition** (re-verified in source: `claim_lp_proceeds.rs` initializes the record even when the pro-rata division yields 0 and skips only the transfer); defined record validity as PDA derivation + account owner + discriminator/layout + field integrity; anomalous fields recorded as `record_anomaly` reconciliation flags with warning alerts, never erasing existence evidence | v1.0 would have suppressed valid zero-amount claim evidence |
| **F10** (Medium) | §1.4, §5.2 items 3–4, §7.3, §10 (rewritten), §13.2 (`gravevault_program_id`, `expected_amm_program_id`, `pool_registry_amm_program_id`), §17.5, §18.1, §20 | **Separated GraveVault vs. AMM program identities**: GraveVault id = PDA derivation root + account-owner authority, sourced from owner config/inventory; AMM id = data field inside PoolRegistry, sourced from the on-chain registry value with the artifact matching it, optional cross-check pin only; distinct inventory fields, distinct env variables with defined purpose and source; binding rules §10.4 rewritten; adversarial identity tests added | v1.0 conflated the two identities across inventory, configuration, and binding rules |

**Terminology changes applied document-wide:** "authoritative" vs. "provisional" (evidence class); "claim evidence" vs. "artifact reconciliation" (dimensions); `claimed`/`confirmed-unclaimed`/`wallet-without-leaf`/`unverified` (classifications); "program id" always qualified as GraveVault or AMM; "D5-gated" as a reconciliation value.

---

## Appendix C — Traceability matrix (finding → section → requirement → acceptance test)

| Finding | Resolution section | Core requirement | Acceptance test(s) |
| --- | --- | --- | --- |
| F1 | §8.1–§8.3, §8.5, §11.3, §12.5, §14.3 | `claimed` requires only validated claim evidence; artifact failure never suppresses detection/alert; dimensions persisted independently | D6-A-2.10, D6-A-3.1–3.3, D6-A-6.5, D6-A-6.6 |
| F2 | §9.1, §9.4, §9.5, §12.2 | Authoritative no-claim = dual-provider finalized agreement in one run; provisional never authoritative | D6-A-3.4–3.9, D6-A-4.6 |
| F3 | §9.2, §9.3, §9.7 | Consistency via one batched `getMultipleAccounts` @ finalized with shared `context.slot`; separate calls non-authoritative; no atomic-snapshot claims | D6-A-3.10–3.13 |
| F4 | §12.4, §13.2, §13.3 | Schema represents absent evidence, per-provider rows, provisional/authoritative, multi-obs-per-run, collision-free run keys, durable disagreement, idempotent writes | D6-A-4.1–4.8 |
| F5 | §13.4 | Tiered retention; transitions pin their evidence; FK-safe deletion; archival before expiry | D6-A-4.9–4.11 |
| F6 | §14.5, §18.2 | Gate default off, fail-closed; exact activation conditions; intermediate-state regression coverage | D6-A-6.1–6.4 |
| F7 | §7.2–§7.5 | Owner-signed allowlisted commit + attestation; independent verification; fail closed when unverifiable | D6-A-1.1–1.6 |
| F8 | §11.5, §12.7 | Sink-bearing artifacts `d5-gated` until owner-recorded acceptance; CI/PRs ≠ acceptance | D6-A-2.7–2.9 |
| F9 | §8.4 | Zero-amount record = valid evidence; validity = derivation+owner+discriminator+fields; anomalies separate | D6-A-3.14, D6-A-3.15 |
| F10 | §7.3, §10 | Distinct GraveVault/AMM identities, sources, and validation steps | D6-A-3.17–3.18, D6-A-5.1–5.5 |

---

## Appendix D — Outstanding findings register (F11–F14 — OPEN approval blockers)

**These four findings are intentionally not resolved by this revision and remain blockers for implementation approval.** Each entry states the affected sections and what must change to close it.

### F11 — Detection-latency promise and outage bounds (open)

- **Problem:** §12.1 promises "≤ 10 minutes" detection latency but does not bound it across RPC outage, provider degradation, retry exhaustion, scheduler downtime, or store unavailability; a promise that silently fails during outages is overclaimed.
- **Affected sections:** §12.1, §12.3, §12.5, §17.4, §19, §20 (D6-OD-2).
- **What must change to close:** define a measurable SLA separating nominal latency from degraded-mode latency; per-failure-mode maximum detection-delay bounds (or an explicit "unbounded during outage, alerted" statement); an SLA-breach alert; acceptance tests demonstrating each bound (or the honest unbounded case) under fixture-driven outage scenarios.

### F12 — Database-outage reporting when the database itself is unavailable (open)

- **Problem:** alerts are persisted in the store (§13) and delivered from it; when the store is down, the "monitoring halted / store unreachable" condition cannot use that same path to reach operators — the §12.5 delivery-failure row presumes a working store.
- **Affected sections:** §12.5, §13.1/§13.2, §16.2 row 12, §17.4, §19.
- **What must change to close:** specify an out-of-band alert path (e.g., direct webhook from the runner to the ops channel, independent of the store) with its own failure handling and dedup; define store-unavailable detection and behavior (runner continues reads? halts? per §13.3 no state without persistence — make the choice explicit); add acceptance tests including a store-down drill.

### F13 — RPC request-cost estimate and arithmetic (open)

- **Problem:** v1.0 §19 quoted "≈ 8.6k requests/day/wallet" without verified arithmetic, and the v1.1 method contract (batched calls, dual provider, pre-flight slots, retries) changes the call pattern; the estimate must be recomputed and shown.
- **Affected sections:** §9.2/§9.3 (call pattern), §12.2 (retries), §19, §20 (D6-OD-5 inputs).
- **What must change to close:** a per-run call-count breakdown (pre-flight slots, account batches, secondary cross-checks, retries at max backoff) × cadence × wallets × providers, computed with code and cross-checked against provider rate-limit tiers; update §19 and any owner decisions that depend on cost.

### F14 — Separation of inventory membership from claim evidence, including ClaimRecord/artifact-membership conflicts (open)

- **Problem:** v1.1's F1 resolution separates claim evidence from artifact reconciliation, but the deeper semantic conflicts remain unspecified: a wallet in the inventory whose leaf is absent while a ClaimRecord exists; an inventory wallet with no leaf and no record; a non-inventory wallet holding a leaf with a ClaimRecord (claim detected outside the watchlist); and how membership transitions (rotation) interact with in-flight evidence.
- **Affected sections:** §7 (membership), §8 (evidence/classification), §14 (display/suppression), §17 (tests), §20.
- **What must change to close:** define per-combination semantics (membership × leaf-presence × record-presence), including which combinations are anomalies, which alert, which appear on the watchlist, and whether a non-inventory wallet's claim is ever monitored or alerted; define rotation-edge behavior (evidence observed under an older inventory version); add acceptance tests for every combination.

**Status:** all four are approval blockers. They do not invalidate the F1–F10 resolutions above, but implementation approval requires their independent resolution.
