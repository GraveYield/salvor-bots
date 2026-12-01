# D6 Salvor No-Claim Monitoring — Implementation Specification

**Document ID:** GY-D6-SPEC-002 **v1.5-draft**
**Supersedes:** GY-D6-SPEC-002 v1.4-draft (2026-12-01) — revised to resolve the four v1.4-review findings: **F26** (timestamp interval direction and validator-clock uncertainty), **F27** (per-second capacity and concurrency definitions), **F28** (delivery replay and exactly-once semantics), and **F29** (event-state transition model)
**Still open:** none of the findings F1–F29 — every finding F1–F25 plus the corrections F12-C, F13-C, and F26–F29 carries an explicit disposition (Appendix D). Implementation approval remains gated on the owner decisions in §20 (now D6-OD-1…32) and the D5 prerequisite (§11.5).
**Status:** DRAFT — awaiting owner approval. Documentation only: this revision changes no source code, no runtime configuration, no production service, no live RPC target, and no on-chain state.
**Classification:** internal — specification and planning only
**Date:** 2026-12-01 (UTC+8)
**Governing references:** DR-003 (GY-M1-OWNER-DECISIONS-001, owner-approved 2026-11-19); GY-M1-SPEC-001 v1.0.0; GraveYield Revised Engineering and M1 Execution Roadmap v1.4 (owner-provided and located; D5 operational acceptance recorded as **pending** — §2, Clarification D); D4 claims-artifact design; D5 independent-revalidation design.

> **Evidence discipline.** Factual claims are tagged **Confirmed** (read directly from repository source at the pinned commits in §2), **Partial**, **Missing**, or **Not verifiable**. Runtime behavior was not executed, no tests were re-run, and no production transaction was observed. Nothing in this document claims production or operational validation.

---

## Revision control

| Version | Change |
| --- | --- |
| v1.0-draft | Initial conversion of the audit report into a specification |
| v1.1-draft | Resolves independent-review findings **F1–F10** (two-dimension evidence model, single consistent provider policy, exact RPC method contract, schema redesign, retention/foreign-key reconciliation, actionability release gate, verifiable inventory approval, D5 operational-acceptance dependency, zero-amount ClaimRecord, GraveVault-vs-AMM program identity). F11–F14 remain open (Appendix D). Full change log: Appendix B; traceability matrix: Appendix C. |
| v1.2-draft | Resolves the outstanding findings **F11–F19** (measurable latency budget without a false SLA promise, independent out-of-band health reporting, verified RPC cost arithmetic, full membership × leaf × record decision matrix, genuine provider-lag detection, per-wallet transactional serialization, complete retention lifecycle including monitor runs, every-run provider identity verification, and preservation of positive claim evidence under provider disagreement); reconciles all F1–F10 corrections (no regression); adds Clarifications A–E; refreshes the source baseline. Full change log: Appendix B; traceability matrix: Appendix C; dispositions: Appendix D. |
| v1.3-draft | Resolves the independent v1.2-review findings **F20–F25** (valid advisory-lock key mapping and slot-governed observation ordering; complete retention → archival → verification → deletion lifecycle; common-mode RPC staleness and evidence-based provider independence; inventory-membership vs. claim-detection scope; end-to-end detection-to-alert latency measurement with a corrected budget; symmetric positive-claim-evidence tests) plus operational clarifications **F12-C** (alert-delivery failure hierarchy when the out-of-band path itself fails) and **F13-C** (retry-inclusive cost arithmetic with per-attempt shared probes). Adds owner decisions D6-OD-21…23; refreshes the source baseline. Full change log: Appendix B.3; traceability: Appendix C; dispositions: Appendix D. |
| v1.4-draft | Resolves the three remaining v1.3-review issues: **F12-C** — event delivery and runner liveness separated into five distinct mechanisms (primary delivery, independent secondary delivery, durable external event spool with retry/replay, dead-man's-switch liveness, recovery/reconciliation), an honest spool-durability model for hosted scheduled invocations (local ephemeral disk explicitly not durable), a precise event-delivery state machine (created → persisted → attempted → acknowledged → failed → retrying → escalated → recovered/replayed → permanently undeliverable) with machine acceptance kept distinct from human acknowledgment, fail-closed delivery-independence validation, and a 14-test acceptance suite (§12.8 rewritten, §17.15, D6-OD-24…27); **F13-C** — capacity planning derived from the complete retry-inclusive operating envelope (nominal, degraded, five-attempt maximum, on-demand at cap, combined bounded demand, per-provider split) with the unsupported 2× nominal headroom rule replaced by an envelope-derived minimum-capacity rule, an explicit safe rate-limit response that can never produce an authoritative classification from incomplete evidence, and specified concurrency/burst/backpressure bounds (§19.1 extended, §19.3 new, §17.16, D6-OD-28); **F24** — seven time concepts separated, a reproducible NTP-based host clock-offset measurement with recorded uncertainty, validator-clock offset explicitly classified as an unverified assumption that the design cannot measure (the claim-to-observation interval is never used as skew evidence), M1–M5 restated under that uncertainty model, and the 9-minute objective kept as a raw-timestamp healthy-operation objective with an indeterminate state (§12.1 updated, §12.9 rewritten, §17.17, D6-OD-29). Adds owner decisions D6-OD-24…29; refreshes the source baseline; F20–F25 preserved without regression. Full change log: Appendix B.4; traceability: Appendix C; dispositions: Appendix D. |
| v1.5-draft | Resolves the four v1.4-review findings: **F26** — every latency interval given an explicit start event, end event, time source, measurement method, and unit with a seconds→milliseconds normalization before subtraction; the reversed v1.4 subtraction notation for M1 (`T1 − T3`) and M5 (`T1 − T7`) corrected to end-minus-start; a four-outcome measurement taxonomy (measured / provisional / indeterminate / unknown) replacing implicit pass/fail; host NTP explicitly scoped to host-vs-reference measurement that cannot bound validator-clock offset; cross-domain differences labeled apparent/raw under an unverified assumption; zero-imputation prohibited (§12.1, §12.9, §17.17 extended); **F27** — one coherent concurrency model with every §19.3 variable defined (`max_concurrent_runs` as a global cap across run kinds, per-kind sub-caps, wallet workers, concurrent provider requests, and the provider rate-limit window distinguished); per-provider peak request rate derived from the actual worker/retry/overlap/shared-probe behavior; the daily five-attempt figures labeled a conservative theoretical envelope (overlapping ticks are skipped); missing provider quotas recorded as owner decisions (§19.1, §19.3, §17.16 extended, D6-OD-28 updated, D6-OD-31); **F28** — an honest **at-least-once** delivery contract (Option B) chosen and documented for the default delivery path: the crash window after destination acknowledgment and before spool-completion recording is specified, replay after recovery may duplicate at the destination, duplicate events are identified and represented via stable event identity, internal spool idempotency is explicitly distinguished from destination-side idempotency, and exactly-once is claimed only if the owner approves destinations with proven idempotency-key support (Option A, D6-OD-30) (§12.8, §12.5, §13.2, §17.15 extended); **F29** — the misleading linear delivery lifecycle replaced by an explicit **branching event-state machine** (acknowledgment and failed delivery are alternative outcomes of an attempt, not sequential states) with terminal vs. recoverable states, per-channel acknowledgment semantics, spool-replay interaction, durable audit for permanently-undeliverable events, machine-vs-human acknowledgment, and permitted/prohibited transition rules (§12.8, §12.5, §13.2, new §17.18). Adds owner decisions D6-OD-30…32 (D6-OD-28 updated); refreshes the source baseline; F1–F25 and the v1.4 corrections preserved without regression. Full change log: Appendix B.5; traceability: Appendix C; dispositions: Appendix D. |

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
- A measurable detection-latency budget with explicit degraded/outage behavior — a nominal objective, never a guaranteed maximum (F11).
- Out-of-band health reporting that does not depend on the store being monitored (F12).
- Per-wallet transactional serialization of scheduled and on-demand monitoring (F16).
- A complete retention lifecycle for every persisted entity, including monitor runs (F17).
- Every-run provider cluster-identity verification (F18).
- Preservation and alerting of positive claim evidence under provider disagreement (F19).
- A technically valid advisory-lock key (64-bit) and observation ordering governed by provider context slots, never by application timestamps (F20).
- A complete retention → archival → verification → deletion lifecycle for every persisted entity, including transitions and alerts (F21).
- Honest freshness assurance: relative divergence, provider-local consistency, and evidenced provider independence are established; common-mode staleness is a declared residual risk the architecture does not eliminate (F22).
- An explicit monitoring-scope boundary distinguishing in-scope, rotated-out, and never-inventoried wallets (F23).
- End-to-end latency measured from the on-chain claim timestamp to a channel-acknowledged `delivered_at`, with a recalculated healthy-operation budget (F24).
- Symmetric positive-claim-evidence tests covering both providers and every failure direction (F25).
- An event-delivery design that separates event delivery from runner liveness, requires an evidenced-independent secondary delivery path for production, defines a durably spooled retry/replay mechanism whose persistence does not depend on local disk, and represents delivery states honestly — machine acceptance is never reported as human acknowledgment (F12-C, v1.4 correction).
- Capacity planning derived from the complete retry-inclusive operating envelope — nominal, degraded, five-attempt maximum, on-demand at cap, combined bounded demand, and per-provider split — replacing the unsupported 2× nominal headroom rule, with a rate-limit response that can never produce an authoritative classification from incomplete evidence (F13-C, v1.4 correction).
- A reproducible host clock-offset measurement with recorded uncertainty, and validator-clock offset explicitly classified as an unverified assumption; the claim-to-observation interval is never used as skew evidence (F24, v1.4 correction).
- Latency intervals with explicit direction, units, start/end events, time sources, and measurement methods; a measured/provisional/indeterminate/unknown outcome taxonomy; host NTP scoped to host-vs-reference measurement only, and no validator-clock inference from claim-to-observation differences (F26, v1.5 correction).
- One coherent concurrency and capacity model: `max_concurrent_runs` defined as a global cap across run kinds with per-kind sub-caps, wallet workers, concurrent provider requests, and the provider rate-limit window distinguished; per-provider peak request rates derived from actual worker/retry/overlap/shared-probe behavior; daily envelope figures labeled honestly (F27, v1.5 correction).
- An honest at-least-once delivery contract with a specified crash-after-acknowledgment/before-spool-completion window, replay-after-recovery duplicate disclosure, stable event identity for correlation and operator deduplication, and exactly-once claimed only against owner-approved destinations with proven idempotency (F28, v1.5 correction).
- A branching event-delivery state machine in which acknowledgment and failed delivery are alternative outcomes of an attempt, with terminal/recoverable states, per-channel acknowledgment semantics, replay interaction, durable audit for permanently-undeliverable events, and enforced permitted/prohibited transitions (F29, v1.5 correction).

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
9. **Detection latency is a budget, not a promise.** Nominal objectives are measurable and tested; every degraded mode is bounded where the architecture permits and explicitly "unbounded, alerted" where it does not (§12.1, F11).
10. **Health never depends on the store it monitors.** Store unavailability, scheduler death, and missing runs are reported through an out-of-band webhook and a dead-man's switch independent of PostgreSQL (§12.8, F12).
11. **Cost is arithmetic, not folklore.** §19 derives the request volume from the actual call pattern with code (F13).
12. **Membership, leaf, and record are three different facts.** §8.6 defines the complete decision matrix; a record is never hidden by artifact or inventory absence; a missing record is never a confirmed-unclaimed by itself (F14).
13. **Provider freshness is measured across providers**, not within one response that cannot fail the check (§9.3, F15).
14. **Same-wallet concurrency is database-serialized.** A transaction-scoped advisory lock plus post-lock state re-read makes scheduled and on-demand runs conflict-free (§13.3, F16).
15. **Retention covers every entity, including monitor runs** (§13.4, F17); **provider identity is verified every run** (§9.8, F18); **positive claim evidence survives provider disagreement** (§9.4, F19).
16. **Same-wallet serialization uses a valid 64-bit advisory-lock key** (SHA-256-derived — a 256-bit pubkey does not fit PostgreSQL's advisory-lock signatures), and observation ordering is governed by provider context slots, never by application timestamps (§13.3, F20).
17. **Every persisted entity has a complete retention → archival → verification → deletion lifecycle**, including transitions and alerts; archives are verified before deletion and a permanent audit log survives every deletion (§13.4, F21).
18. **Freshness is honest about its limits**: dual-provider agreement proves relative consistency between evidenced-independent providers, not absolute network freshness; common-mode staleness is a declared, owner-accepted residual risk (§9.3, §10.7, F22).
19. **Monitoring scope is explicit**: in-scope, rotated-out, and never-inventoried wallets are three different things; positive evidence is never hidden within scope, history survives rotation, and coverage claims never exceed the attested inventory (§8.6, §7.5, F23).
20. **Latency is measured end-to-end**, from the on-chain `claimed_at_ts` to a channel-acknowledged `delivered_at`, under a recalculated ≤ 9-minute healthy-operation budget (§12.1, §12.9, F24) — and v1.4 makes the measurement model explicit: host clock offset is measured reproducibly against an NTP reference with recorded uncertainty, validator-clock offset is an unverified assumption the design cannot measure, and M5 is reported with that uncertainty or as indeterminate, never corrected by a supposed offset (§12.9).
21. **Event delivery and runner liveness are different capabilities.** A dead-man's switch that receives heartbeats has not "delivered" any event; five mechanisms are specified separately (primary delivery, evidenced-independent secondary delivery, durable external event spool with retry/replay, dead-man's-switch liveness, recovery/reconciliation), delivery states are represented precisely, and a database insert, spool write, HTTP initiation, or heartbeat is never reported as successful delivery (§12.8, F12-C).
22. **Capacity is derived from the operating envelope, not a heuristic multiple.** The five-attempt retry-inclusive worst case plus on-demand demand at cap define the combined bounded operating demand; provider capacity must cover that envelope per provider plus an owner-approved headroom factor — 2× nominal (13,824/day at N = 10) demonstrably does not cover the five-attempt worst case (34,560/day scheduled alone at N = 10) and is discarded (§19.1, F13-C).
23. **Clock-offset measurement is reproducible or the limitation is declared.** Host offset is measured against an owner-configured NTP reference set with recorded uncertainty and outlier handling; validator-clock offset is explicitly an unverified assumption; no interval is silently corrected by a supposed skew (§12.9, F24).
24. **Every interval states its direction, units, endpoints, and time source.** M1 is `observed_at − claimed_at_ts` and M5 is `delivered_at − claimed_at_ts` (end minus start, later events yield positive values); on-chain seconds are converted to milliseconds before subtraction against host-millisecond timestamps; every cross-domain difference is an apparent/raw difference under an unverified validator-offset assumption, classified measured / provisional / indeterminate / unknown — never silently imputed, and never presented as verified elapsed time (§12.9, F26).
25. **Concurrency is one coherent model, not loose limits.** `max_concurrent_runs` is a defined global cap across run kinds (proposed default 2); the scheduled and on-demand limits are per-kind sub-caps under it; wallet workers per run, concurrent provider requests, and requests inside the provider's rate-limit window are separate quantities; per-provider peak request rate is derived from actual worker/retry/overlap/shared-probe behavior; the daily five-attempt figures are a conservative theoretical envelope because overlapping ticks are skipped (§19.1, §19.3, F27).
26. **The delivery guarantee is at-least-once until the owner proves otherwise.** A UUID event identity does not make a generic webhook receiver idempotent; a destination that acknowledged an event before a runner crash may process the replayed event again; the default contract discloses duplicates, preserves stable event identity for correlation and operator deduplication, and never claims exactly-once — which is reserved for owner-approved destinations with proven, tested idempotency-key support (D6-OD-30) (§12.8, F28).
27. **Delivery state is a branching machine, not a pipeline.** Acknowledgment and failed delivery are alternative outcomes of a delivery attempt; terminal states (`acknowledged`, `recovered-replayed`, `permanently-undeliverable`) are clearly separated from recoverable ones; acknowledgment is per-channel and terminal for the event-delivery operation once any owner-approved channel acknowledges; replay never rewinds a delivered event; permanently-undeliverable retains a durable audit record; every transition is enforced against a permitted-transition table (§12.8, F29).

---

## 2. Source repository baselines and exact inspected SHAs

Re-fetched at revision time (**2026-12-01, UTC+8**, authenticated GitHub API, for this v1.4 revision). **All four remain current on `main` at exactly the same heads as the v1.1/v1.2/v1.3 pins** — every source fact verified at those SHAs is re-confirmed current for v1.4. The v1.3-era SHAs were not assumed; they were re-fetched and re-checked as the first step of this revision (salvor-bots via the PR #10 base and branch listing; the other three via the authenticated API). Because the heads are unchanged, the file-level re-verifications performed in v1.1/v1.2/v1.3 remain valid verbatim. The v1.4 corrections (F12-C event-delivery/spool design, F13-C capacity envelope, F24 clock measurement) depend on **no new source facts**: F12-C is a design-architecture correction over the existing delivery/health requirements, F13-C is arithmetic over the already-verified call pattern, and F24's on-chain timestamp facts (`claimed_at_slot`/`claimed_at_ts`) were verified in v1.3 at the unchanged protocol head. The §13 storage design and the §12.8 delivery design remain greenfield — no persistence, health, delivery, or spool code exists in any repository to reconcile against (re-checked at the current heads).

| Repository | Branch | Head commit SHA (verified current) | Merged via |
| --- | --- | --- | --- |
| GraveYield/salvor-bots | main | `5c407391ecfea2650f67adccabc02ed340db96be` | PR #9, 2026-11-28 |
| GraveYield/grave-indexer | main | `690c47a5ea2339db5ccfbaad19d0d9e4a76bd805` | PR #12, 2026-11-29 |
| GraveYield/graveyield-console | main | `8bba0dbc8dfb16a98ad6cb178175ea08413ea7bd` | PR #18, 2026-11-28 |
| GraveYield/graveyield-protocol | main | `0de209f576b55b5952232272fc7c337820e2d07a` | PR #130, 2026-11-29 |

Behaviors affected by F1–F10 were **re-verified against these heads in this revision**, not carried from the audit or v1.0. Specifically re-verified: the ClaimRecord initialization sequence and zero-amount path (`claim_lp_proceeds.rs`, "Init ClaimRecord" block and the `if amount_u64 > 0` transfer guard); the PDA derivation program (`pdas.ts` — every PDA under `vaultProgramId`); the PoolRegistry `ammProgramId` field as decoded data (`accountDecoders.ts`); the route env-forwarding defect (`route.ts`); the `confirmed` commitment and read structure (`claimsOnchain.ts`); the state vocabulary (`claimsContract.ts:705-711`); the devnet cluster constant (`data.ts:19`).

**Governing-reference note (F8 input):** the owner has now provided the *GraveYield Revised Engineering and M1 Execution Roadmap v1.4*, which records **D5 operational acceptance as pending** and requires sink-bearing artifacts to fail closed until genuine-producer, independent-RPC-revalidation, reconciliation, and exact-byte-publication evidence has been demonstrated operationally. This revision integrates that dependency (§11.5). The v1.4 roadmap text is treated as governing for this dependency; where v1.4 and in-repo documents appear to conflict, the conflict is raised to the owner (D6-OD-11).

**Roadmap alignment (Clarification E):** the owner-provided GraveYield Revised Engineering and M1 Execution Roadmap v1.4 is **located and governing**; any earlier era in which v1.4 "could not be located" is outdated. Preserved boundaries, restated: D6 is **read-only monitoring**; **no entitlement changes**; **no Salvor allocation redistribution**; **no on-chain claim prevention**; **no claim instruction construction, signing, or submission by D6**; **no Salvor Bot production deployment or SOL-fee workstream inside D6**; **D5 operational acceptance remains a separate prerequisite for sink-bearing artifacts** (§11.5). Where v1.4 and in-repo documents appear to conflict, the conflict is raised to the owner (D6-OD-11).

**F11–F19 source recheck:** the behaviors the new findings touch — the existing read pattern's latency-relevant characteristics (`claimsOnchain.ts`), the route's stateless no-store composition, the claims contract's fail-closed ordering, the artifact manifest freshness fields, and the absence of any pre-existing D6 persistence/health/lock code (the §13 design is greenfield; nothing exists to reconcile) — were re-checked at the current heads. No source change since the v1.1 pins; no finding's factual basis has drifted.

**F20–F25 source recheck (this revision):** (a) **F24** required re-verifying the on-chain claim timestamps at the current protocol head — `programs/grave-vault/src/state/claim_record.rs` (blob `b2d345de6309ce6114fb6862574fb88fff61b887`) declares `claimed_at_slot: u64` ("Slot at which the claim was processed") and `claimed_at_ts: i64` ("Unix timestamp when claimed"), and `programs/grave-vault/src/instructions/claim_lp_proceeds.rs` (blob `fb4061e645e227854bca8985ee36daf8652aa3af`) writes `record.claimed_at_slot = clock.slot; record.claimed_at_ts = clock.unix_timestamp;` — the timestamps are written by the on-chain program from the validator clock, exactly as F24's correction requires (§12.9); (b) **F20** depends on a documented database property, not repository source: PostgreSQL's advisory-lock functions accept either two signed 32-bit integers or one signed 64-bit integer — a 256-bit Solana pubkey cannot be used directly, confirming the v1.2 mapping was invalid as written; (c) **F13-C** re-derived the retry-cost arithmetic from the §12.2 retry ladder and the §9.3/§9.8 probe requirements; (d) the §13 design remains greenfield — no persistence, health, or lock code exists in any repository to reconcile against.

**v1.5 baseline recheck (this revision):** all four heads were re-fetched live on **2026-12-01 (UTC+8)** immediately before editing — `GraveYield/salvor-bots` `main` = `5c407391ecfea2650f67adccabc02ed340db96be` (also confirmed as the live PR #10 base), `GraveYield/grave-indexer` = `690c47a5ea2339db5ccfbaad19d0d9e4a76bd805`, `GraveYield/graveyield-console` = `8bba0dbc8dfb16a98ad6cb178175ea08413ea7bd`, `GraveYield/graveyield-protocol` = `0de209f576b55b5952232272fc7c337820e2d07a`. **All four are byte-identical to the v1.1–v1.4 pins** — no intervening source change exists to reconcile, and the v1.5 corrections (F26 interval semantics, F27 concurrency model, F28 delivery guarantee, F29 state machine) are design/specification corrections that depend on no new source facts. PR #10 itself was re-fetched live before editing: still **open, draft, unmerged**, head exactly `6f4d29adfb4716bdf866775666930c0798e77a76` (the v1.4-draft commit), with the expected four changed files and five commits — the historical references in the review were confirmed against the live state, and no unrelated branch work was touched.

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

Each finding is resolved in the section shown; every resolution has at least one acceptance test (§17 and Appendix C). In v1.2 the F1–F10 resolutions were re-checked against the current heads and are preserved without regression (dispositions in Appendix D). F11–F19 are resolved in §4.2.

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

### 4.2 Independent review findings F11–F19 — resolutions in this revision

Each finding below is resolved by a concrete design correction (not wording), each with at least one acceptance test; full dispositions in Appendix D.

| Review finding | Resolution summary | Section(s) | Acceptance tests |
| --- | --- | --- | --- |
| **F11** (High): detection-latency promise without outage bounds | Detection latency restated as a **measurable budget, not a guaranteed maximum**: nominal stage-by-stage objectives (cadence 5 min; scheduler pickup ≤ 60 s; finalized-commitment lag measured, not promised; end-to-end ≤ 10 min healthy-operation objective); per-failure-mode delay decomposition (finalization, scheduler, RPC retry ladder, store outage, alert delivery); explicit unbounded-during-outage rule with guaranteed visibility; per-transition `detection_latency_seconds` metric with a budget-exceeded alarm; latency acceptance scenarios | §12.1, §12.2, §12.3, §13.2, §17.8 | D6-A-8.1–8.5 |
| **F12** (High): outage reporting must not depend on the unavailable store | **Out-of-band health mechanism** independent of PostgreSQL: store-unavailable detection with a connect-retry budget, direct runner→ops webhook (`GY_D6_HEALTH_WEBHOOK_URL`), dead-man's switch ping (`GY_D6_HEALTH_PING_URL`) emitted every tick regardless of store state, missing-run identification (heartbeat gap + run-row gap analysis + coverage-gap-on-recovery), explicit quiet-vs-failed distinction, recovery notices + retrospective event row, and honest delivery-status semantics (a created alert record ≠ a delivered alert); claim-evidence observation continues read-only during store outages with OOB claim alerts | §12.3, §12.5, §12.8, §13.2, §17.4, §17.8 | D6-A-4.20–4.24, D6-A-8.4–8.5 |
| **F13** (High): RPC cost arithmetic | Full recomputation from the actual call pattern, executed in code: 288 scheduled runs/day × (4 shared probe/identity requests + 2 batched requests per wallet) ⇒ **576 requests/day/wallet nominal** (2,880 worst case at 5 attempts), shared overhead 1,152/day, worked examples for 10/25/50 wallets, on-demand cap, 2× provider rate-limit headroom rule; the v1.0 "≈ 8.6k requests/day/wallet" figure is discarded | §9.2, §9.8, §12.2, §19 | D6-A-8.6 |
| **F14** (High): membership × leaf × record semantics unspecified | **Complete decision matrix** (§8.6) over inventory membership, leaf presence, ClaimRecord presence, artifact condition, and RPC evidence class — 11 rows covering every observable combination; positive finalized ClaimRecord evidence never hidden by artifact or inventory absence; record absence never yields `confirmed-unclaimed` alone; rotation/removal semantics keep history immutable; non-inventory wallets never observed (explicit scope, owner-confirmed) | §7.2, §8.2, §8.6, §11.3, §14.1, §17.7 | D6-A-7.1–7.8, D6-A-1.12–1.13 |
| **F15** (High): ineffective provider-lag test | The v1.1 check (`reference_slot − context_slot` under `minContextSlot = reference_slot`) is **shown to be a tautology** and is replaced by a genuine freshness design: per-provider finalized-head probes, cross-provider head-lag comparison against tolerance, same-provider min-context serving check, slot-regression (backwards-head) detection, stale-provider ⇒ provisional evidence, and a rewritten D6-A-3.11 that constructs a genuinely lagging provider | §9.3, §17.3 | D6-A-3.11 (rewritten), D6-A-3.21–3.22 |
| **F16** (High): concurrent same-wallet monitoring undefined | **Database-enforced per-wallet serialization**: transaction-scoped advisory lock per wallet, post-lock re-read of the current authoritative classification, stale-observation prevention, idempotent classification (same state ⇒ no duplicate transition), duplicate-run no-op, fixed wallet ordering, defined transaction boundaries and rollback; concurrent scheduled+on-demand acceptance test | §12.4, §13.3, §17.4 | D6-A-4.17–4.19 |
| **F17** (Medium): retention lifecycle incomplete | Retention extended to **every persisted entity** including `d6_monitor_runs` (parent of all evidence): full foreign-key graph, per-entity tiers, strict child-first deletion order (observations → classifications → runs), archive-before-delete, and the invariant that no deletion can silently remove evidence still referenced (negative test) | §13.4, §17.4 | D6-A-4.25–4.27 |
| **F18** (High): secondary-provider cluster identity unverified for authoritative evidence | **Every-run `getGenesisHash` verification for both providers** (the cache option explicitly evaluated and rejected, with rationale); fail-closed exclusion on mismatch/absence; identity-change-between-runs ⇒ critical; per-row genesis provenance persisted | §9.8, §10.5, §17.3 | D6-A-3.23–3.26 |
| **F19** (High): positive claim evidence vs. provider disagreement | **Positive evidence survives disagreement**: validated `record-present` is persisted in full; a high-priority claim-evidence alert and a separate provider-disagreement alert fire independently; classification `unverified` pending resolution; explicit evidence-validation standard (§8.4) independent of agreement; agreement/disagreement/resolution tests | §8.2, §9.4, §17.3 | D6-A-3.27–3.29 |

---

### 4.3 Independent v1.2-review findings F20–F25 — resolutions in this revision

Each finding below is resolved by a concrete design correction (not wording), each with at least one acceptance test; full dispositions in Appendix D.

| Review finding | Resolution summary | Section(s) | Acceptance tests |
| --- | --- | --- | --- |
| **F20** (High): the v1.2 advisory-lock key is invalid (a 256-bit pubkey cannot fit PostgreSQL's two-int4 / one-int8 advisory-lock signatures), and classification ordering by `composed_at` cannot stop an older observation from generating a later transition | **Valid 64-bit lock identity**: SHA-256 over the canonical decoded 32-byte pubkey, first 8 bytes as big-endian signed int64 into the one-argument `pg_advisory_xact_lock` — full mapping spec (input bytes, algorithm, width/sign, acquisition/release, transaction boundaries, collision behavior, determinism, rejected alternatives); **slot-governed observation ordering**: post-lock reload of the latest authoritative classification *and* the latest accepted authoritative `context_slot`; older-slot observations persisted but marked `context_stale` and excluded from authoritative composition and transitions forever; equal-slot retries idempotent; missing/provisional context can never create an authoritative transition; higher-slot governance with disagreement retention across providers | §13.3 (rewritten), §13.2 (`lock_key_hash`, `context_stale`, `governing_context_slot`), §17.9 | D6-A-9.1–9.8 |
| **F21** (High): retention lifecycle incomplete — transitions and alerts were archival-only with no defined database deletion, permanently pinning their referenced classifications | **Complete lifecycle for every persisted entity**: per-entity tier and duration, archive eligibility, required evidence relationships, archive format and integrity verification, post-deletion queryability, deletion eligibility, FK dependencies, dependency-aware deletion order (transitions → alerts → unpinned classifications → unpinned observations → unpinned runs), recovery/audit behavior, archival-failure behavior; explicit distinction of archiving, verifying the archive, deleting the row, and preserving the audit trail; permanent `d6_retention_log` | §13.4 (rewritten), §13.2 (`d6_retention_log`), §17.10 | D6-A-10.1–10.6 |
| **F22** (High): `head_lag = abs(probe_primary − probe_secondary)` detects relative divergence only; two providers sharing the same stale head produce lag 0; `minContextSlot` bounds a provider against its own reference, not the network; provider independence was assumed, not evidenced | **Six freshness properties separated** (relative divergence / provider-local consistency / absolute network freshness / common-mode staleness / unavailability / infrastructure independence); absolute network freshness declared **not obtainable** in this architecture — no fictional third provider introduced; common-mode staleness declared as a residual, owner-acknowledged risk; **provider-independence qualification** with owner-approved evidence (distinct administrative control, distinct upstream infrastructure where disclosed; fail-closed without it); `confirmed-unclaimed` assurance restated honestly (relative to the two evidenced-independent providers, not absolute network truth) | §9.3 (extended), §9.7 (extended), §10.7 (new), §13.2 (`freshness_assurance`, `provider_independence_ref`), §16.2 (row 20), §17.11, §20 (D6-OD-21/23) | D6-A-11.1–11.8 |
| **F23** (High): v1.2 stated both "wallets outside the inventory are never observed" and "positive ClaimRecord evidence is never hidden merely because a wallet is missing from the inventory" — contradictory for a wallet never inventoried | **Three explicit scope cases**: Case A (in-scope wallet, artifact leaf missing — detection unaffected, evidence preserved and alerted); Case B (removed by approved rotation — history immutable, monitoring stops, blind window auditable, reintroduction semantics); Case C (never in any approved inventory — outside observation scope, no detection claim); the overbroad v1.2 sentence replaced with scope-accurate language; coverage claims never exceed the attested inventory | §8.6 (scope cases + prohibition restatement), §7.5 (scope corollary), §14.1, §17.12, §20 (D6-OD-20 note) | D6-A-12.1–12.7 |
| **F24** (High): v1.2's latency metric (transition time − slot-time proxy) does not measure detection-to-delivery; no `delivered_at` existed; the "≤ 2 cadence periods + margins" derivation of the 10-minute budget was internally inconsistent | **On-chain claim timestamps verified in source** (`claimed_at_slot`, `claimed_at_ts` written by the program from the validator clock) and adopted as the claim-time component; **five separately measured intervals** (M1 claim→first observation, M2 observation→detection, M3 detection→alert creation, M4 alert creation→confirmed delivery, M5 end-to-end); `delivered_at` added to `d6_alerts` — set only on channel acknowledgment (a PostgreSQL insert or an accepted-but-unacknowledged webhook is never delivery); clock source, precision, skew, and unknown-timestamp handling specified; **budget recalculated to ≤ 9 minutes** with the v1.2 inconsistency documented, not hidden; outage behavior stays unbounded and visible | §12.1 (revised), §12.9 (new), §13.2 (`delivered_at`, `claimed_at_slot`/`claimed_at_ts`), §17.13, §20 (D6-OD-2) | D6-A-13.1–13.11 |
| **F25** (Medium): the F19 test covered only the primary-positive disagreement direction (D6-A-3.27); the reverse direction and provider-failure variants were untested | **Symmetric positive-evidence test suite** (§17.14): 11 scenarios covering both providers positive, each provider unavailable or freshness-suspect with the other positive, both positive, both absent, both unavailable, invalid artifact, in-scope leaf-absent — every scenario specifies retained evidence, alerts, classification authority, transition permission, and reconciliation separateness; the preservation principle restated direction-free (§9.4) | §9.4 (restated), §17.14 | D6-A-14.1–14.11 |

### 4.4 v1.3-review corrections F12-C, F13-C, F24 — resolutions in this revision (v1.4)

Each correction below is resolved by a concrete design change (not explanatory prose), each with its own acceptance-test suite; full dispositions in Appendix D. These corrections revise v1.3's F12-C, F13-C, and F24 resolutions in place; **F20–F25 and all earlier resolutions are preserved without regression** (the v1.3 language they replace is identified explicitly so it cannot silently return).

| Correction | What v1.3 got wrong | Resolution summary | Section(s) | Acceptance tests |
| --- | --- | --- | --- | --- |
| **F12-C** (High): event delivery, runner liveness, and spool durability conflated; local-disk spool durability undefined for hosted scheduled invocations | v1.3's delivery-failure hierarchy treated the dead-man's switch as a fallback element of event delivery and spooled undeliverable events "durably on the runner's local disk" (`GY_D6_HEALTH_SPOOL_DIR`) — but a dead-man's switch receiving heartbeats cannot have received any individual event, and hosted scheduled invocations do not guarantee local-disk survival across process termination, instance replacement, or host loss | **Five mechanisms separated** (§12.8): (1) primary event-delivery channel; (2) evidenced-**independent secondary event-delivery channel** (distinct administrative control and failure domain; shared providers, credentials, hosting, network dependencies, or failure domains undermine independence; fail-closed configuration validation; owner-approved single-path operation carries a documented reduced guarantee, D6-OD-27); (3) **durable external event spool** with retry/replay — acknowledged-write durability, event identity + idempotent replay, ordered replay, bounded retry schedule with escalation and a permanently-undeliverable terminal state, dedup across restarts, defined behavior under storage outage/full/corrupt/host replacement, retention and deletion policy, recovery reconciliation (local ephemeral disk explicitly **not** durable; platform-property + verification evidence required where a host-attached mechanism is proposed, D6-OD-25/26); (4) **dead-man's switch = runner liveness only** — a heartbeat is never delivery of an event, and heartbeats continuing during a delivery outage never falsely report the event delivered; (5) **recovery and reconciliation** of undelivered events. **Event-delivery states defined precisely**: created → persisted → delivery attempted → acknowledged (machine) → failed → retrying → escalated → recovered/replayed → permanently undeliverable; machine acceptance per protocol defined and kept strictly distinct from human acknowledgment (§12.8, §12.5, §13.2) | §12.8 (rewritten), §12.5, §13.2, §16.2, §17.15, §20 (D6-OD-24…27) | D6-A-15.1–15.14 |
| **F13-C** (High): the capacity rule (2× nominal) does not cover the specified five-attempt retry policy | v1.3's own figures at N = 10 (nominal 6,912/day; 2× nominal 13,824/day; five-attempt worst 34,560/day plus on-demand additional) are mutually inconsistent: 2× nominal covers 40% of the five-attempt scheduled worst case alone, before any on-demand demand | **Operating envelope defined** (§19.1): six separate quantities — nominal healthy-operation demand, expected degraded demand (planning estimate), maximum configured retry demand (hard scheduling bound), maximum on-demand demand (hard cap), combined bounded operating demand (hard envelope), and declared unbounded/unsupported conditions — with per-provider splits, shared-probe retry accounting, and a catch-up/recovery statement (no backfill ⇒ no unbounded recovery burst). **2× headroom rule replaced** (§19.1): minimum provider capacity = combined bounded operating demand × owner-approved headroom factor, checked per provider against plan limits (per day and per rate window); configuration validation fails closed below the envelope. **Safe rate-limit response** (§19.3): backpressure order specified — claim-evidence reads have dispatch priority and are never silently skipped; a rate-limited or otherwise incomplete evidence set can never yield an authoritative classification. **Concurrency/burst bounds** (§19.3): caps, queueing, backpressure, idempotency; the per-wallet advisory lock is explicitly not a provider-wide volume bound | §19.1 (extended), §19.3 (new), §16.2, §17.16, §20 (D6-OD-28) | D6-A-16.1–16.14 |
| **F24** (High, v1.4 correction): clock-skew measurement not reproducible; the claim-to-observation interval was implicitly used as skew evidence | v1.3 mentioned "measured host-vs-validator skew beyond 5 s on a fresh record raises a clock-skew warning" without a reproducible method — and that wording conflates detection delay with clock offset: the interval between an on-chain timestamp (validator clock) and a later host observation contains both, so it cannot independently establish validator-clock skew | **Seven time concepts separated** (§12.9): on-chain claim timestamp (`claimed_at_ts`), on-chain claim slot (`claimed_at_slot`), RPC observation time, runner host wall-clock time, runner monotonic elapsed time, alert creation time, delivery acknowledgment time. **Host clock offset: reproducible method** — offset estimated against an owner-configured NTP reference set (independence requirement, sampling per run, median-of-samples estimate, uncertainty bound from sample spread and network delay, MAD-based outlier rejection, unavailable-reference handling), recorded per run (`clock_offset_estimate_ms`, `clock_offset_uncertainty_ms`, `time_reference_status`) and auditable. **Validator-clock offset: explicitly an unverified assumption** — D6 has no access to validator clocks and cannot measure the offset; the claim-to-observation interval is never used as skew evidence (the v1.3 wording is corrected in place). **M1–M5 under uncertainty** (§12.9): which intervals use wall-clock vs. monotonic time, clock-step and restart effects, unknown-timestamp representation, and when an interval is reported unknown rather than imputed. **9-minute objective restated** (§12.1, §12.9): a healthy-operation objective (never an SLA), measured with raw timestamps, not offset-corrected, reported with the validator-offset uncertainty statement or as indeterminate when uncertainty makes the determination impossible | §12.1 (updated), §12.9 (rewritten), §13.2, §16.2, §17.17, §20 (D6-OD-29) | D6-A-17.1–17.12 |

### 4.5 v1.4-review corrections F26–F29 — resolutions in this revision (v1.5)

Each correction below is resolved by a concrete specification change (not wording), each with its own acceptance-test coverage; full dispositions in Appendix D. These corrections revise v1.4's interval, capacity, delivery-guarantee, and delivery-state definitions in place; **F1–F25 and the v1.4 corrections are preserved without regression** (the v1.4 language they replace is identified explicitly so it cannot silently return). The independent review confirmed the v1.4 daily request arithmetic as correct under its stated formula — it is **not** changed (F27).

| Correction | What v1.4 got wrong | Resolution summary | Section(s) | Acceptance tests |
| --- | --- | --- | --- | --- |
| **F26** (High): timestamp interval direction and validator-clock uncertainty | §12.9 defined M1 as `T1 − T3` and M5 as `T1 − T7` — reversed relative to §12.1's correct `observed_at − claimed_at_ts` convention (as written, both evaluate negative). On-chain `claimed_at_ts` is in seconds while host timestamps are in milliseconds, with no stated conversion before subtraction. Host NTP measurements did not establish validator-clock accuracy, yet interval outcomes carried only an implicit pass/fail framing | Every interval redefined with explicit **start event, end event, time source, and measurement method**: M1 = `observed_at − claimed_at_ts` (T3 − T1), M5 = `delivered_at − claimed_at_ts` (T7 − T1), later observation/delivery acknowledgment yielding positive values; a reversed interval (negative where positive is required) is classified anomalous and rejected from reporting; seconds→milliseconds conversion (× 1,000) is mandatory before any cross-domain subtraction; a **four-outcome taxonomy** (measured / provisional / indeterminate / unknown) replaces implicit pass/fail; host NTP is explicitly scoped to measuring **the host against its configured time references** — it cannot bound validator-clock offset; no validator-clock skew is inferred from claim-to-observation time; host NTP uncertainty is never used as a validator-clock uncertainty bound; cross-domain differences are labeled **apparent/raw timestamp differences under an unverified assumption**; the nine-minute objective is retained only as a raw-timestamp healthy-operation objective with an explicit statement of what it measures and cannot prove; missing/anomalous time data is never imputed as zero | §12.1 (measurement model note), §12.9 (rewritten interval definitions), §13.2 (`detection_latency_seconds` units note), §17.17 (extended) | D6-A-17.13–17.20 (new), D6-A-17.9–17.12 (retained) |
| **F27** (High): per-second capacity and concurrency definitions | §19.3 used `max_concurrent_runs` without defining it, while separately defining `max_concurrent_scheduled_runs = 1` and `max_concurrent_on_demand_runs = 2` — readable as three concurrent runs, contradicting D6-A-16.11's expectation of at most two; D6-A-16.10 also used the undefined variable; per-attempt request counts did not establish per-second burst capacity; the daily five-attempt arithmetic implicitly assumed every scheduled tick executes although overlapping ticks are skipped | **One coherent concurrency model**: `max_concurrent_runs` is defined as the **global cap on concurrently executing runs across both kinds** (proposed default 2, D6-OD-28 updated / D6-OD-31); the scheduled (1) and on-demand (2) limits are **per-kind sub-caps** under the global cap; configuration validation requires global ≤ sum of sub-caps and fails closed otherwise — the effective global maximum is 2, consistent with the acceptance tests. **Five quantities distinguished and defined**: concurrent runs (global cap), wallet workers per run (`max_wallet_concurrency`), concurrent provider requests per provider (derived: `max_concurrent_runs × max_wallet_concurrency` in-flight batched reads + in-flight shared probes), and requests inside the provider's rate-limit window (provider-defined unit and window, recorded as owner inputs, D6-OD-31 — the daily quota is **not** evidence of per-second capacity). **Per-provider peak request rate derived** from actual worker, retry, overlap, and shared-probe behavior including the retry ladder and repeated shared freshness/identity probes on retries; hard limits, configuration validation, backpressure, defer/refusal, and recovery defined; rate-limited/incomplete evidence still can never yield an authoritative classification; per-wallet advisory locks explicitly distinguished from provider-wide rate controls; the daily five-attempt figures labeled a **conservative theoretical envelope** (it assumes every tick executes; the achievable maximum is lower because overlapping ticks are skipped) with the basis stated; missing provider quotas and owner-approved capacity recorded as owner decisions, never invented. The v1.4 daily request arithmetic is retained unchanged (independently verified correct) | §19.1 (envelope labeling), §19.3 (rewritten), §16.2 (row 26), §17.16 (extended), §20 (D6-OD-28 updated, D6-OD-31 new) | D6-A-16.15–16.20 (new), D6-A-16.10/16.11 (revised to the defined variables), D6-A-16.1–16.14 (retained) |
| **F28** (High): delivery replay and exactly-once semantics | v1.4 required an event UUID and replay deduplication "so a destination that sees a replayed id can dedup" and tested "exactly one effective notification" — but a UUID event identity does not make a generic webhook receiver idempotent, and the crash window (destination acknowledges → runner crashes before spool completion is recorded → event replayed after recovery → destination may process it again) was unspecified | One honest delivery guarantee chosen and documented — **Option B, at-least-once**: duplicates may occur at the destination and are disclosed; stable event identity (UUID) is preserved for correlation and operator deduplication; **exactly-once notification is never claimed** for the generic webhook contract. The **crash-after-acknowledgment/before-spool-completion window is specified**: the destination may process the replayed event twice; post-recovery reconciliation compares destination acknowledgment evidence, spool state, and database delivery state, and duplicates are detected and represented (`duplicate_delivery_count`), never hidden. **Internal spool idempotency is explicitly distinguished from destination-side idempotency**: the spool guarantees at-most-once *replay per schedule and no loss*, not exactly-once *receipt*. **Option A (destination-enforced idempotency)** remains available only as an owner decision (D6-OD-30): owner-approved destinations with proven idempotency-key support, defined idempotency-record retention, safe fail-closed behavior when the capability is absent or unproven, and tests against the selected actual delivery mechanism before any duplicate-suppression claim. Durable external spool requirements unchanged (ephemeral local disk still not durable); no provider or destination capability is invented — unselected capabilities remain owner decisions or implementation prerequisites | §12.8 (delivery-guarantee statement, crash window, replay/reconciliation), §12.5 (delivery-honesty note), §13.2 (`duplicate_delivery_count`, `event_state_history`), §16.2 (row 27), §17.15 (extended), §20 (D6-OD-30 new) | D6-A-15.9 (rewritten), D6-A-15.15–15.20 (new), D6-A-15.1–15.8, 15.10–15.14 (retained) |
| **F29** (Medium): event-state transition model | v1.4 presented the misleading linear lifecycle "created → persisted → delivery-attempted → acknowledged → failed → retrying → escalated → recovered/replayed → permanently-undeliverable", in which successful acknowledgment and failed delivery appear as sequential states although they are alternative outcomes of one delivery attempt | The linear sequence is replaced by an explicit **branching state machine** (§12.8): `created → persisted → delivery-attempted →` then **either** `acknowledged` (terminal success) **or** `failed → retrying →` then **either** `acknowledged` **or** `escalated →` then **either** `recovered-replayed` (terminal success, via replay) **or** `permanently-undeliverable` (terminal failure). Defined: terminal vs. recoverable states; **acknowledgment is per-channel and terminal for the whole event-delivery operation** once any owner-approved channel acknowledges (the event is not re-attempted on other channels); secondary-channel delivery is recorded per channel and does not change the terminal-success outcome, only its audit trail; **spool replay skips events already acknowledged** (whose spool record survived) but may re-send after the F28 crash window, and the state after successful replay is `recovered-replayed` (a delivered variant preserving original timestamps); `permanently-undeliverable` retains a durable audit record (spool record through the retention window, recovery summaries, alert row with full payload, archival per §13.4); machine acknowledgment remains strictly distinct from human acknowledgment (`acknowledged_by` never inferred from HTTP 2xx); the dead-man's-switch heartbeat remains a liveness signal only; database status, spool status, alert reports, and tests are reconciled through the same transition table, and **illegal transitions are rejected** by the writer, not merely absent from prose | §12.8 (branching machine + transition table), §12.5 (machine reference corrected), §13.2 (`event_state_history`), §16.2 (row 28), **§17.18 (new suite)**, §20 (no new decision required) | D6-A-18.1–18.10 (new) |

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

### 7.5 Approval semantics hierarchy and completeness uncertainty (Clarification A)

The five evidentiary notions involved in inventory approval are distinct; conflating them is a defect:

| Notion | What it proves | What it does NOT prove | Role in D6 |
| --- | --- | --- | --- |
| Signed commit (web-flow/GPG) | The commit author controls a verified GitHub identity/key | That the author is *authorized* to approve the inventory | Necessary signal; authorization comes from the allowlist + decision reference, never the signature alone |
| Owner-approved review | An allowlisted account approved the change via PR review | That the reviewed bytes are exactly what shipped (review precedes/permits edits) | Acceptable approval mechanism only when bound to the exact merged commit SHA |
| Trusted identity | A person/account is who they claim to be | That whatever they did is approved content | Backing for the allowlist; never a substitute for content verification |
| Cryptographic digest | Byte identity of the document | **Who authorized those bytes** — a digest proves integrity, not approval | Binding/pinning mechanism; never treated as authorization evidence |
| Owner authorization | The project owner approved this wallet set as complete for this pool/cluster | Nothing else — it is the only thing that makes the inventory governance | The actual requirement; evidenced by allowlisted verified commit/review + resolvable `approval_reference` + attestation |

**Versioning, review, rotation:** per §7.2 items 4–5 — every version is an owner-verified commit carrying the attestation and a resolvable owner decision reference; additions, removals, and rotations are new versions (a rotation is one atomic version change with rotation notes); old versions remain in repository history and in `d6_inventory_versions`.

**Completeness uncertainty reporting:** the system claims exactly the attestation and nothing more. When completeness is uncertain — attestation absent/altered (document rejected whole, §7.4), inventory stale, approval unverifiable, or coverage below the attested set because scope bindings were rejected — the run outcome/alert payload carries `coverage-attestation-uncertain`, and **no** document, alert, or register entry may present monitoring as complete. Engineering must never invent wallet addresses, extend the list, or assert completeness; a suspected omission is raised to the owner as a new-version request.

**Monitoring-scope corollary (F23):** the attested set defines the entire observation boundary. A wallet outside it — never named in any approved version — is outside D6 scope (§8.6 Case C): D6 makes no detection claim about it, schedules no read for it, and no coverage statement anywhere in D6 may extend beyond the attestation. Within the boundary, history is never erased: wallets removed by rotation keep their complete evidence trail (§8.6 Case B).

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

**Membership is a third, separate fact (F14):** the classification above composes claim evidence and artifact reconciliation for a wallet the monitor is *configured to observe*. Inventory membership itself neither creates nor erases claim evidence; §8.6 defines the complete membership × leaf × record decision matrix, including rotation and removal edges, and §9.4 defines what happens to positive evidence when providers disagree (F19).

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

**Anomalies vs. evidence:** implausible but decodable fields (e.g., `amount_lamports > registry.lp_holder_pool_total_lamports`, `claimed_at_slot < registry.salvaged_at_slot`) are recorded as `reconciliation_anomaly` flags with a warning alert for operator review. They **never** erase `record-present` evidence or downgrade a `claimed` classification; they are reconciliation concerns, not existence concerns. (Membership × leaf × record combination semantics are defined in §8.6 — F14, resolved in v1.2. Positive-evidence handling under provider disagreement is defined in §9.4 — F19, resolved in v1.2.)

### 8.5 Machine-readable reason vocabulary

Closed vocabulary (extensible only by spec amendment): `artifact-missing`, `artifact-stale`, `artifact-corrupt`, `artifact-mismatch`, `d5-gate-unsatisfied`, `registry-absent`, `registry-error`, `registry-mismatch`, `claim-record-error`, `no-leaf`, `proof-failed`, `rpc-timeout`, `rpc-unavailable`, `rpc-stale-context`, `rpc-provider-disagreement`, `rpc-batch-unavailable`, `cluster-mismatch`, `program-mismatch` (either program), `inventory-rejected`, `inventory-stale`, `inventory-missing`, `decode-failure`, `record-without-leaf-anomaly`. Free-text `reason_detail` is additive; the code is the contract the acceptance matrix tests.

### 8.6 Decision matrix — inventory membership × leaf presence × ClaimRecord presence (F14)

Three facts are independent: **membership** (wallet ∈ approved inventory version V), **leaf** (wallet has a valid leaf in the validated artifact), **record** (a finalized, validated ClaimRecord exists — §8.4). The matrix defines semantics for every combination the system can actually observe. The monitor reads ClaimRecord PDAs **only for inventory wallets of the current version**; combinations marked "not observed" can therefore never be produced by the scheduled monitor, and the matrix records that honestly rather than pretending otherwise.

| # | Membership | Leaf (artifact `verified` unless noted) | ClaimRecord (finalized) | Classification | Alert | Watchlist display | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | in | present | present | **claimed** (authoritative if the §9.1 evidence rules hold) | critical claim alert | claimed + evidence | The intended detection path. |
| 2 | in | present | absent | **confirmed-unclaimed** (authoritative requires dual-provider agreement, §9.1) | per config (D6-OD-6) | confirmed-unclaimed + evidence stamp | The standing "still unclaimed" state. |
| 3 | in | absent | present | **claimed** — record evidence is independent of the leaf (F1); artifact condition recorded | critical claim alert + `record-without-leaf-anomaly` warning (possible stale artifact or pre-rotation claim) | claimed + reconciliation-degraded banner | Never hidden because the leaf is absent. |
| 4 | in | absent | absent | **wallet-without-leaf** (authoritative row: record-absent authoritative + reconciliation verified) | info | wallet-without-leaf | Wallet in inventory but not in the sealed distribution. |
| 5 | in | leaf condition unknown (artifact unavailable/stale/corrupt/mismatch/d5-gated) | present | **claimed** (F1) | critical claim alert + degraded-reconciliation notice | claimed + banner with reason | Artifact failure degrades reconciliation only. |
| 6 | in | leaf condition unknown | absent | **unverified** (reason = the artifact condition; anti-inference rule §8.2) | per §12.5 persistence policy | unverified + reason | Absence can never be confirmed without `verified` reconciliation. |
| 7 | in | present or unknown | read failed (`record-unavailable`) | **unverified** (`record-unavailable`) | after threshold | unverified + reason | Failures are never facts. |
| 8 | out (never in any version) | — | — | **not observed** — no read scheduled, no classification, no watchlist row | none | not displayed | Scope boundary (D6-OD-20). A non-inventory wallet's claim is not monitored by D6; extending scope is a new inventory version. |
| 9 | removed by rotation (was in V−1, not in V) | — | record present in historical observations | **historical `claimed` preserved**; the new version stops observing the wallet; transition history intact; rotation note recorded on the version | none new (history immutable) | history view only | Observations keep the `inventory_id` they were made under (§13.2); rotation never rewrites or deletes history. |
| 10 | removed by rotation | — | record absent at last observation | as row 9: monitoring stops; last state remains historical | none | history view only | Continued monitoring of removed wallets would be an owner decision on the next version. |
| 11 | added by rotation (new in V) | any | first observation next run | per rows 1–7 from the first run observing it | as rows 1–7 | per rows 1–7 | No retroactive states; the wallet's first classification is its first observed state. |

**Rotation semantics (rows 9–11):** membership transitions are inventory version changes (§7.2 item 5). Every observation and classification is bound to the `inventory_id` it was made under; a rotation never mutates prior rows, never deletes history, and never re-classifies the past. The transition log records the inventory version in effect at each classification, so an auditor can always see which version produced which state. Alerts deduplicate across versions by wallet and evidence (not by version), so a claim alert cannot be silenced by rotating a wallet out and back in.

**Monitoring scope — three explicit cases (F23, replacing the v1.2 contradiction):**

- **Case A — approved inventory wallet, artifact leaf missing (matrix rows 3/5).** The wallet is within monitoring scope and is observed every run. ClaimRecord detection is independent of artifact membership: a valid finalized ClaimRecord is preserved and alerted even when the artifact is missing, stale, corrupt, mismatched, D5-gated, or does not contain the wallet's leaf. Claim-detection coverage for this wallet is real; reconciliation coverage is degraded and reported as such.
- **Case B — previously monitored wallet removed by approved rotation (matrix rows 9/10).** All historical observations, classifications, transitions, and alerts remain intact and immutable. New observation stops when the new version takes effect; the wallet becomes **inactive for new observations** — it is not deleted from history. An already-detected claim is never erased or suppressed by rotation, and alerts already raised stand. Reintroduction (added again in a later version, matrix row 11) resumes observation with no retroactive states: the first run under the new version produces the first new classification. Any claim that occurred while the wallet was unmonitored surfaces only as the ClaimRecord's own on-chain record once observation resumes; the rotation notes plus the run-row gap make that blind window auditable.
- **Case C — wallet never included in any approved inventory version.** The wallet is **outside D6 observation scope**: no read is scheduled, no classification exists, and D6 cannot claim to detect its ClaimRecord. The monitor reads ClaimRecord PDAs only for wallets of the current approved inventory (§7.2); discovery beyond that set is not a D6 capability. No document, alert, or display may imply that D6 monitors all Salvor-controlled wallets unless the owner's completeness attestation (§7.2) is present and verifiable; when the attestation is absent, stale, or unverifiable, coverage is reported as `coverage-attestation-uncertain` (§7.5). The v1.2 sentence "a valid finalized ClaimRecord is never hidden merely because the wallet is missing from the current artifact **or inventory**" is corrected by this revision: the guarantee holds within monitoring scope; it does not extend to never-inventoried wallets, which are never observed.

**The two prohibitions (restated with matrix force, F23-corrected):** row 5 — a valid finalized ClaimRecord is **never** hidden merely because the wallet's leaf is missing from the current artifact (the wallet is within monitoring scope, so it is observed and its evidence preserved); row 6 — a wallet is **never** classified `confirmed-unclaimed` merely because its ClaimRecord read found nothing. **Scope boundary (F23):** both prohibitions apply to wallets **within the monitored inventory scope** (current or any prior approved version). A wallet that has never appeared in any approved inventory version is never observed (matrix row 8), so D6 can detect nothing about it and must claim nothing about it — Case C below.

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

### 9.3 Reference slots, finality, and provider-lag detection (F15 — redesigned)

**The v1.1 defect (recorded so it cannot return):** v1.1 checked `reference_slot − context_slot ≤ lag_tolerance` while setting `minContextSlot = reference_slot`. An accepted response necessarily has `context_slot ≥ reference_slot`, so the compared difference is always ≤ 0 and the check could never fire — a tautology, not a test. v1.2 replaces it with genuinely discriminating measurements:

**Measurement 1 — cross-provider finalized-head lag (the freshness check):**

1. At every run start, obtain each provider's **finalized head** with `getSlot(commitment="finalized")` — `probe_primary` and `probe_secondary`, issued back-to-back (wall-clock gap recorded; it is a few seconds at most).
2. `head_lag = |probe_primary − probe_secondary|`. `head_lag ≤ lag_tolerance` (proposed: 32 slots, D6-OD-5) ⇒ both providers are **freshness-eligible** for this run.
3. `head_lag > tolerance` ⇒ the provider with the lower head is marked **`provider-freshness-suspect`** for the run: its observations are recorded but are **provisional** — they cannot participate in any authoritative agreement (§9.1/§9.4) this run. The higher-head provider's evidence is unaffected. A high-priority alert fires (dedup per provider per window).
4. This comparison cannot be tautological: the two probes are independent responses to independent requests; nothing forces the lagging provider's head upward.

**Measurement 2 — same-provider serving check (min-context anchor, retained and now correctly characterized):**

- The batch request sets `minContextSlot` to the probe of the **same** provider. A response whose `context_slot < probe` errors or is rejected (`rpc-stale-context`) — this catches a provider *serving below the head it itself just reported*, the failure mode `minContextSlot` actually addresses.
- `context_slot ≥ probe` is **normal** (the ledger advances between probe and batch) and is never a lag signal. The inversion that made v1.1's check useless is documented and pinned by test (D6-A-3.13 asserts the tautology cannot reappear).

**Measurement 3 — slot regression (backwards-head detection):**

- The store keeps each provider's observed finalized heads (probes and batch contexts are both head observations, §13.2 `provider_freshness`). A provider whose head moves **backwards** across runs by more than the tolerance ⇒ `provider-freshness-suspect` + operator review (fork/misconfiguration signal).

**Consequences:**

| Condition | Effect |
| --- | --- |
| Secondary lagging beyond tolerance | Secondary provisional this run ⇒ no authoritative dual-provider classification this run (absence classifications need both providers, §9.1); primary-only results stay provisional (F2) |
| Primary lagging beyond tolerance | Primary evidence provisional; absence classifications still require the primary ⇒ `unverified`; freshness result recorded + alert |
| One provider unavailable | No cross-check possible ⇒ run proceeds with the available provider ⇒ **all evidence provisional this run**; warning alert |
| Stale provider recovers (head re-enters tolerance) | Marked recovered in `provider_freshness`; evidence returns to authoritative eligibility from the next run; recovery notice |
| Batch context contradicts the probe beyond tolerance | Treated as stale serving (`rpc-stale-context`) per Measurement 2 |

The freshness results (probe slots, `head_lag`, per-provider status) are persisted per run (§13.2 `provider_freshness`) so the freshness decision is auditable evidence, not a log line. Wall-clock timestamps are metadata; **slots are the only ordering authority**.

**Freshness properties — separated (F22).** The measurements above establish only some of the six properties a freshness claim could involve; v1.2 did not distinguish them, and the distinction decides what the design may claim:

| Property | What it asks | Established by D6? | Mechanism |
| --- | --- | --- | --- |
| Relative provider divergence | Do the two providers disagree with each other? | **Yes** | Measurement 1 (cross-provider `head_lag`) |
| Provider-local context consistency | Does a provider serve below the head it itself reported? | **Yes** | Measurement 2 (`minContextSlot` anchored to the same provider's probe) + Measurement 3 (slot regression) |
| Absolute network freshness | Is the reported finalized head current relative to the network? | **No — not obtainable in this architecture** | Would require an independent freshness anchor outside both providers' failure domains; none exists in the authorized design (below) |
| Common-mode staleness | Are both providers stale in agreement? | **Not excluded — declared residual risk** | Lag 0 between two stale heads is indistinguishable from lag 0 between two current heads without an absolute anchor |
| Provider unavailability | Is a provider reachable? | **Yes** | Probe failure handling (§9.5) |
| Infrastructure independence | Are the two endpoints genuinely different providers? | **Yes — by owner-approved evidence, not assumption** | §10.7 qualification |

**Common-mode staleness — the honest statement.** `head_lag = |probe_primary − probe_secondary| = 0` is consistent both with two current heads and with two stale heads reporting the same old slot. The `minContextSlot` check bounds a provider only against its own earlier reference — the reference shares the provider's clock and ledger view, so it cannot break common-mode staleness either. **The architecture cannot exclude common-mode staleness and does not claim to.** No absolute freshness anchor is introduced: the candidate anchors available to this architecture (a third RPC endpoint, a public explorer API, a locally operated full node) each either share a failure domain with the configured providers, add a new trust root and operational dependency the owner has not authorized, or contradict the single-console deployment shape (§6) — and inventing a fictional "network truth" would be a worse defect than declaring the limit. Where an absolute anchor could in principle be defended (for example a dedicated independent full node under distinct administrative control), it is out of scope for this specification (§21.1 item 15) and would require a new specification and owner decision.

**Consequence for `confirmed-unclaimed` (assurance level):** an authoritative `confirmed-unclaimed` is authoritative **relative to the two evidenced-independent providers** under the §9.1/§9.3/§9.4 rules — not an assertion of absolute network state. The residual risks (both providers stale in agreement; both providers colluding or misbehaving, §9.7) are owned risks: the owner accepts the assurance level explicitly (D6-OD-23), operational mitigations are specified (slot-monotonicity review §19.2; provider-independence evidence §10.7; recovery detection D6-A-11.8), and no D6-facing document may describe dual-provider agreement as proof of network freshness. Every run records `freshness_assurance = 'relative-only'` (§13.2) so the scoped claim is machine-visible, not just prose.

### 9.4 Provider agreement, authoritative observations, and positive evidence under disagreement (F19)

- **Authoritative `confirmed-unclaimed`**: both providers must return `record-absent` at `finalized`, each validated on its own shared-batch context and freshness-eligible (§9.3), within the same run. **Any** of: timeout, staleness, freshness-suspect, batch-unavailable, disagreement ⇒ not authoritative (provisional at best, `unverified` as a classification).
- **Authoritative `claimed`**: requires a validated `record-present` observation (§8.4) at `finalized` on the primary, freshness-eligible, **and** no unresolved secondary disagreement (below).
- **Positive evidence under disagreement (F19 — refines v1.1's transition-withholding):** when one provider supplies a validated, finalized `record-present` observation and the other reports `record-absent`, is unavailable, or is freshness-suspect:
  1. **The positive claim evidence is preserved** — the `record-present` observation rows are persisted in full with all validation fields (§8.4, §13.2); nothing is discarded, downgraded, or suppressed because of the disagreement.
  2. A **high-priority claim-evidence alert** fires ("possible claim detected — pending resolution", dedup per wallet per window).
  3. A **separate provider-disagreement alert** fires (dedup per provider pair per window) — the two alerts are independent rows with independent dedup keys, so the claim signal is never buried inside a provider-fault event.
  4. The overall classification is **`unverified`** (`rpc-provider-disagreement`) — the authoritative `claimed` transition is withheld until resolution because §9.1 requires authoritative evidence, **not** because the positive evidence is doubted.
  5. The next run re-observes. Resolution paths: the secondary confirms `record-present` (or the disagreeing provider's fault clears and the record re-validates) ⇒ authoritative `claimed` + transition + critical alert; the record cannot be re-validated ⇒ stays `unverified` with reason; disagreement persists ≥ 3 consecutive runs ⇒ critical escalation alert, classification remains `unverified` throughout.
- **Evidence required to validate a positive ClaimRecord observation** is exactly §8.4 (PDA derivation, account owner, discriminator/layout, field integrity, at `finalized` with passing identity checks) — provider agreement is a requirement for the authoritative *classification and transition*, never for the evidence to be recorded and alerted.
- Provider identity (URL minus credentials) is recorded on every observation row; provider freshness status is recorded per run (§9.3).

**Direction independence of evidence preservation (F25):** the disagreement handling above is defined for **either** provider holding the positive evidence — primary-positive with secondary-absent and secondary-positive with primary-absent are symmetric cases, as are the unavailable and freshness-suspect counterparts on either side. The v1.2 acceptance suite exercised only the primary-positive direction (D6-A-3.27); v1.3 adds the full symmetric matrix (§17.14, D6-A-14.1–14.11). The principle, restated direction-free: **a validated positive finalized ClaimRecord observation is never discarded because the other provider disagrees, is unavailable, or is freshness-suspect.** Provider agreement governs only the authoritative *classification and transition* — never whether evidence is retained or alerted.

### 9.5 Transient failures, timeouts, recovery

Any failure ⇒ `record-unavailable` ⇒ `unverified` with the specific reason (`rpc-timeout`, `rpc-unavailable`, `rpc-stale-context`); no transition recorded; no prior state invalidated by failure. Retry per §12.2. Recovery is the next successful run re-observing from scratch — no backfill, gap visible in `monitor_runs`. Consecutive-failure thresholds escalate per §12.5. History is append-only; failures never delete or downgrade stored evidence.

### 9.6 Conflicts with previously confirmed state

- `confirmed-unclaimed` → later `record-present`: record the transition with **both** observations' full context (slots, providers, digests); critical alert. This is the intended detection path.
- `claimed` → later `record-absent`: impossible for the same program generation (init-once PDA). Policy: classify `unverified` (`rpc-stale-context` / `cluster-mismatch` / `program-mismatch`), high-priority alert, **never** record a downgrade transition, never overwrite the `claimed` fact.

### 9.7 Assurance level — exact statement

This design provides: claim detection anchored to an init-once chain fact, read at finalized commitment via one batched request per provider with a shared context slot, `minContextSlot` rejection, lag bounds, and dual-provider agreement for no-claim classifications; a full append-only audit trail naming every input to every classification.

It does **not** provide, and must never claim: cryptographic proof that no claim exists; protection against a claim mined between observations (detection latency is cadence-bounded, §12.1); defense against two colluding/misbehaving providers (mitigated by provider diversity and slot-monotonicity review, not eliminated); any cross-request atomic snapshot (the reference slot and the batch are separate requests by definition); or protection against a compromised provider fabricating consistent responses. **D6 observations are evidence-grade audit records of what named RPC providers reported at named slots — the strongest practically-available off-chain evidence — not on-chain guarantees.**

**F22 extension:** among the things this design does not provide, add explicitly: **absolute network freshness** — dual-provider agreement with passing relative-freshness checks is evidence about what these two evidenced-independent providers report consistently (§10.7), not proof that their shared view is current (§9.3, common-mode staleness). The "strongest practically-available off-chain evidence" claim above is therefore scoped to the two evidenced-independent configured providers, and every freshness-related acceptance test (§17.11) asserts state and alerts consistent with this scoped claim — never with an absolute-freshness claim.

### 9.8 Provider cluster identity — verified on every run (F18)

A secondary provider must never contribute authoritative evidence without its cluster identity being verified **in the same run**. The design adopts the first option the review offered — verify on every run — and explicitly rejects an identity cache:

- **Mechanism:** `getGenesisHash` on **both** providers at every run start (scheduled and on-demand). The hash must equal the cluster-table entry for `GY_D6_CLUSTER` (§10.3). Cost: 1 request per provider per run — accounted in §19.1 and negligible next to the per-wallet batch requests.
- **Why not a cache:** a genesis hash is cluster-constant, so a bounded cache would usually work — but its failure modes (expired verification used authoritatively, revalidation racing with evidence use, cache staleness after an endpoint change) are exactly the ones the review flagged, and the cache buys one cheap request per run of savings. Fail-closed simplicity wins; there is no TTL, no revalidation window, no cache table, and therefore no "expired identity verification" state to manage.
- **Failure behavior (fail closed):**
  - primary genesis mismatch/absent ⇒ run aborted, `cluster-mismatch`, zero observations accepted (§10.5, unchanged);
  - secondary genesis mismatch/absent ⇒ the secondary is excluded from this run — its rows (if any) are provisional, no authoritative dual-provider classification is possible this run, high-priority `provider-identity-failure` alert;
  - a provider whose genesis hash **differs from its own previously recorded value** ⇒ provider fault (hijack/misconfiguration signal): excluded from authoritative use until a deliberate operator re-enable, critical alert, prior observations preserved.
- The genesis hash actually observed is stored per observation row (§13.2), so every evidence row carries the identity that was verified when it was taken — the acceptance tests can prove no authoritative classification ever lacks a same-run identity check (D6-A-3.26).
- Acceptance tests: wrong secondary genesis (D6-A-3.23), identity change between runs (D6-A-3.24), check unavailable (D6-A-3.25), negative no-authoritative-evidence-without-check (D6-A-3.26).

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

At every run start: `getGenesisHash` on **both** providers — every run, including runs whose classifications would use only primary evidence (F18, §9.8) — must equal the table entry for `GY_D6_CLUSTER`. Primary mismatch ⇒ run aborted, `cluster-mismatch` recorded, critical alert, zero observations accepted. Secondary mismatch ⇒ secondary excluded from the run (provisional at best), `provider-identity-failure` alert. Per-account owner checks (§10.4) protect against wrong-generation programs even when genesis matched.

### 10.6 Artifact identity gap

The artifact schema carries no cluster and no GraveVault program id; D6 does not modify the artifact format (§21) — identity is completed by configuration (GraveVault) plus the chain-read registry field (AMM). An artifact-schema extension remains an optional indexer-side follow-up outside D6 (§21).

### 10.7 Provider independence qualification (F22)

The dual-provider rules (§9.1, §9.4) are meaningful only if the two endpoints are genuinely independent providers. Two URLs or two API keys backed by the same operator, upstream, or backend satisfy the letter of every §9 check while adding zero fault diversity. Independence is therefore **evidenced, not assumed**:

1. **Qualification evidence (owner-approved, recorded before implementation, D6-OD-21):** for each provider the owner records — and configuration references — (a) the operating organization and its administrative control (**distinct organizations required**); (b) upstream/backing infrastructure identity where the provider discloses it (distinct RPC backends required where knowable); (c) any disclosed shared dependencies (same cloud region, same fronting load-balancer, same archival backend). Two endpoints that are different plans or different API credentials of the same provider **do not qualify**.
2. **Configuration:** `GY_D6_PROVIDER_INDEPENDENCE_REF` — a reference to the owner's recorded independence evidence, verified to exist at startup. Missing or unresolvable reference ⇒ fail closed: the secondary may not be used authoritatively; the run proceeds primary-only with all evidence provisional and a high-priority configuration alert (D6-A-11.4).
3. **Verification at load:** the loader checks that the primary and secondary qualification records name **different** organizations; if either record is missing, or both name the same organization (D6-A-11.3), the dual-provider policy degrades to primary-only-provisional and the configuration alert fires. Provider roles are recorded per observation row (§13.2), so every classification's dependence on qualified providers is auditable.
4. **Honesty constraint:** where a provider does not disclose its upstream infrastructure, the qualification record states that fact; independence is then asserted only at the administrative-control level, and the residual risk (two administratively distinct providers sharing undisclosed infrastructure) is part of the §9.3 residual-risk statement and the D6-OD-23 owner acceptance — never presented as eliminated. Engineering never invents provider identities or independence claims.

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

**Execution sequencing (Clarification B — explicit):** the ten steps above describe *validation content*, not a serial execution order that gates claim detection. The claim-evidence read (step 9) is dispatched **first and independently** of steps 1–8 in every monitoring run (§11.3): steps 1–8 may all fail — pointer missing, digest mismatch, schema invalid, D5 gate unsatisfied — and step 9 still executes, still validates its record, still yields `record-present` ⇒ `claimed` + critical alert (§8.2 row; §8.6 rows 3/5/7). Artifact validation is a prerequisite **only** for leaf membership and allocation reconciliation (`confirmed-unclaimed`, `wallet-without-leaf`), never for reporting positive finalized ClaimRecord evidence. The route-level flow composes identically (§14.3).

### 11.2 Failure rule

Artifact stale, missing, malformed, inconsistent, or failing any step 1–8 ⇒ the **artifact_reconciliation dimension** is degraded with the step-specific reason. Consequence, per §8.2: `confirmed-unclaimed` and `wallet-without-leaf` are unreachable; **`claimed` is unaffected** if claim evidence stands. D6 never regenerates, replaces, or mutates sealed artifacts.

### 11.3 Independence in practice

The observation service evaluates claim evidence **first and independently** (Clarification B): the ClaimRecord/PoolRegistry batch read does not require the artifact to exist, parse, or reconcile, and is dispatched before and alongside — never after and conditioned on — artifact steps 1–8. Artifact-reconciliation failures are recorded on the same observation row as `artifact_status` (§13.2) without nulling claim-evidence fields. §11.1's steps are validation content, not a gating order; the acceptance tests D6-A-2.10 and D6-A-3.2/3.3 demonstrate claimed-detection with every artifact step failing.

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

### 12.1 Detection latency — a measurable budget, not a guaranteed maximum (F11)

v1.1 promised "≤ 10 minutes" without bounding degraded modes. v1.2 separates **nominal objectives** (measurable, tested) from **degraded behavior** (explicit, honest — bounded where the architecture permits, "unbounded but always visible" where it does not). **No maximum detection time is promised during outages; what is guaranteed during outages is their visibility (§12.8).**

**Cadence parameters (owner decisions D6-OD-2/3):**

| Parameter | Proposed initial value | Notes |
| --- | --- | --- |
| Polling cadence | Every 5 minutes | 288 scheduled runs/day (cost: §19.1) |
| Mode | Scheduled (primary) + on-demand (rate-limited ≤ 60 runs/day, D6-OD-19) | On-demand follows identical evidence rules; on-demand provisional results never become authoritative |
| Artifact freshness | Existing 7-day default unchanged | Degrades reconciliation, not claim evidence |
| Inventory freshness | Proposed 30 days (D6-OD-3) | §7.4 |

**Healthy-operation latency budget (F24-corrected; each stage measurable; D6-A-13.10):**

| Stage | Nominal objective | Measured how |
| --- | --- | --- |
| Claim → next scheduled observation | ≤ 1 cadence period (≤ 300 s): the claim is observed at the next tick | interval M1 (§12.9): first authoritative observation `observed_at` − `claimed_at_ts` |
| Chain finalization of the claim transaction | Finalized-commitment lag is provider-dependent; **measured and recorded, not promised** (budget assumption ≤ 60 s, carried inside the observation stage; flagged `provider-freshness-suspect` if the §9.3 checks say otherwise) | probe/batch context slots vs. `claimed_at_slot` |
| Scheduler pickup | ≤ 60 s after the tick | `monitor_runs.started_at` vs. tick time |
| Observation + classification + persist | ≤ 30 s | interval M2 (§12.9) |
| Detection → alert creation | ≤ 30 s | interval M3 (§12.9) |
| Alert creation → confirmed delivery | ≤ 60 s to first channel, acknowledged via `delivered_at` (§12.9) | interval M4 (§12.9) |
| **End-to-end: on-chain claim timestamp → confirmed delivery** | **≤ 9 minutes under healthy conditions** (300 s cadence + 60 s pickup + 60 s finalization/read + 30 s compose + 30 s alert creation + 60 s delivery = 540 s) | interval M5 (§12.9): `claimed_at_ts` → `delivered_at` |

**Budget-arithmetic correction (F24 — stated, not hidden).** The v1.2 budget read "≤ 10 minutes under healthy conditions (≤ 2 cadence periods + stage margins)". Two cadence periods (2 × 5 min = 10 min) already exhaust a 10-minute budget before any stage margin is added, so the v1.2 derivation was internally inconsistent — and the v1.2 metric (`detection_latency_seconds` = transition time − slot-time proxy) did not measure delivery at all. The v1.3 arithmetic above sums one cadence period plus every stage budget to 540 s; the healthy-operation objective is therefore **≤ 9 minutes**, measured end-to-end from the on-chain `claimed_at_ts` to a channel-acknowledged `delivered_at` (§12.9), with the margin carried explicitly inside the delivery stage. Owner decision D6-OD-2 records the revised objective. Outage behavior remains explicitly unbounded — outage visibility is guaranteed (§12.8); detection and delivery speed are not.

**Measurement model (F24 v1.4 correction).** The table above is a budget of *objectives*; how each stage interval is actually measured is defined in §12.9 under the v1.4 time-concept separation: host-internal stages (pickup, observation/classification, alert creation, delivery acknowledgment) are measured with host wall-clock timestamps and, where a single process lifetime is guaranteed, monotonic elapsed time; the claim→observation stage (M1) and the end-to-end objective (M5) cross the validator-to-host clock boundary and carry validator-clock offset as an **unverified assumption** that this design cannot measure (§12.9). The 540-second arithmetic above is retained because the stage budgets are host-internal except the cadence wait, which dominates M1 and is offset-insensitive in healthy conditions. The objective is a healthy-operation objective, **not an SLA or a guaranteed maximum**: it is measured using raw timestamps (never corrected by a supposed clock offset), reported together with the recorded host-offset uncertainty (§12.9), and reported as **indeterminate** — not pass/fail — whenever the offset estimate is unavailable or the recorded uncertainty is large enough to make the 540-second determination impossible (D6-A-17.11). **F26 v1.5 correction:** every stage interval and every M1–M5 value is computed **end minus start** from explicitly named start/end events, with on-chain seconds converted to milliseconds before subtraction against host-millisecond timestamps (§12.9); a reversed or negative-where-positive interval is classified anomalous and reported unknown — never absorbed into statistics and never reported as a pass.

**Degraded-mode behavior (no SLA promise; each mode visible):**

| Mode | Effect on detection latency | Visibility guarantee |
| --- | --- | --- |
| RPC failure / retry ladder (§12.2) | +1/2/4/8 min per retry attempt; an exhausted run defers detection to the next successful run (≤ cadence + retry window; worst-case ladder ≈ 15 min per run) | attempt rows + `retry-exhausted` outcome + threshold alerts |
| Provider stale/lagging (§9.3) | Authoritative classification deferred (freshness-suspect ⇒ provisional) | freshness result per run + high alert |
| Delayed finalization (provider serving stale head) | Reads rejected `rpc-stale-context` ⇒ detection deferred, never falsified | `rpc-stale-context` rows + threshold alert |
| Scheduler down / host dead / runner hung | Detection suspended — **unbounded** | Dead-man's switch alert within ~2 cadence periods (§12.8) |
| Store unavailable | Classification suspended (§13.3: no state without persistence); claim-evidence observation continues read-only with out-of-band claim alerts (§12.8) — **unbounded for classification, visible immediately** | Store-unavailable OOB alert ≤ 1 run after detection |
| Alert channel down | Delivery delayed | Delivery-failure alert + fallback channel + OOB path |

**Budget-exceeded alarm:** every authoritative claim transition records `detection_latency_seconds` (end minus start: the classification's `composed_at` in host milliseconds minus the source-verified on-chain `claimed_at_ts` in on-chain seconds, converted × 1,000 to milliseconds before subtraction and reported in seconds — under the §12.9 direction, unit, and unknown-timestamp rules (F26); the v1.2 slot-time proxy is replaced). Exceeding the nominal budget ⇒ `latency-budget-exceeded` warning alert naming the specific interval (D6-A-8.1, D6-A-13.10). This is an observability alarm, not an SLA claim.

### 12.2 Retry policy and backoff

Per run: RPC failures retry with exponential backoff 1m → 2m → 4m → 8m, max 5 attempts; each attempt is its own observation row (§13.2 supports multiple observations per wallet per run). An exhausted run records outcome `retry-exhausted`; affected wallets `unverified`; attempts count toward escalation. **A retry attempt can upgrade evidence class only by re-satisfying the full authoritative requirements (finalized, batch, dual-provider where required) — a provisional result never becomes authoritative by repetition (F2).**

Retry/latency interaction (F11): the ladder adds at most 1+2+4+8 = 15 minutes per run before exhaustion; §12.1's degraded-mode table accounts for it. No retry pattern ever produces a false state — it only delays detection, visibly.

**Retry/capacity interaction (F13-C v1.4):** every attempt — including retries — re-issues the shared freshness and identity probes (§19.1), so the five-attempt ladder multiplies the per-run request volume by up to 5. The maximum configured retry demand is a component of the §19.1 operating envelope, and the **maximum number of attempts (5, proposed) is an owner-configurable input to that envelope** (D6-OD-28); raising it changes the envelope and must re-pass the §19.1 capacity check. Retries are serialized per wallet within a run, and a run whose ladder overlaps the next scheduled tick is bounded by the §19.3 concurrency caps — the per-wallet advisory lock (§13.3) serializes same-wallet *writers*, it does **not** bound provider-wide request volume. The daily five-attempt figures are a **conservative theoretical envelope**, labeled per §19.1 (F27): overlapping ticks are skipped, so the achievable maximum is lower.

### 12.3 RPC outage, recovery, missed runs, restarts

- **Outage:** consecutive failures escalate (§12.5); observations pause; no state changes; recovery resumes at the next tick; the gap is visible in `monitor_runs` plus a `resumed-at` marker; a coverage-gap alert fires on recovery if the gap exceeded the detection-latency budget.
- **Missed runs:** the runner is idempotent per run key; missed ticks produce visible gaps, no backfill. Missing runs are identified three ways (F12): (a) the external dead-man's switch (§12.8) fires when heartbeats stop; (b) run-row gap analysis (expected cadence vs. `monitor_runs` rows) runs on recovery and reports the gap; (c) a coverage-gap alert fires on recovery if the gap exceeded the detection-latency budget (§12.1).
- **Restart:** all state in the store; the runner is stateless; duplicate-scheduled-run and concurrent-worker safety come from the run-key uniqueness constraint (§13.2).

### 12.4 Run identity without collisions (F4)

`run_key = "{run_kind}:{UTC minute bucket}:{scope}"` where `run_kind ∈ {scheduled, on_demand}`. A scheduled run and an on-demand run in the same minute therefore cannot collide; two workers attempting the same logical run no-op on the unique constraint. On-demand runs also carry the triggering context (wallet, request id) in `run_scope`.

Run-kind uniqueness prevents run-key collisions but not same-wallet *concurrency*; the store-level per-wallet serialization of §13.3 (F16) handles the latter.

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
| Claim-evidence signal under provider disagreement (F19) | High ("possible claim — pending resolution") | Ops channel | Per (wallet, window); independent row from the disagreement alert |
| Provider freshness suspect (F15) | High | Ops channel | Per (provider, window) |
| Provider identity failure / change (F18) | High (critical on identity change) | Ops channel | Per (provider, until operator re-enable) |
| Latency budget exceeded (F11) | Warning | Ops channel | Per (wallet, day) |
| Store unavailable (F12) | Critical — **out-of-band path, independent of the store** | OOB webhook + dead-man's switch | Per outage window |

Operators acknowledge alerts in the store; a Critical alert unacknowledged for (proposed) 30 minutes re-notifies and marks `escalated=true`. **Coverage rule:** when the inventory or artifact is unavailable (including D5-gated), monitoring does not silently continue at reduced coverage — it halts or marks all states `unverified` and alerts.

**Database-outage alerting is resolved in v1.2 (F12):** alerts are no longer exclusively store-bound — §12.8 defines the out-of-band webhook and the dead-man's switch that report store unavailability, scheduler death, and missing runs without touching PostgreSQL. **Delivery-honesty rule (F24-extended; restated in v1.4 per F12-C):** an alert record with `delivery_status = 'pending'`/`'failed'` is **not** a delivered alert; delivery is confirmed only by channel acknowledgment (HTTP 2xx for webhook/ops channels, or the mail provider's accepted-for-delivery response), recorded in `delivered_at` (§12.9). A PostgreSQL insert is not delivery; a webhook request being initiated is not delivery; a webhook that accepts the request without acknowledgment is not delivery. Failures escalate through the §12.8 delivery pipeline, whose **branching event-delivery state machine** (§12.8 — acknowledgment and failed delivery are alternative outcomes of an attempt, not sequential states; the linear v1.4 sequence is corrected per F29) is authoritative during delivery outages; the `d6_alerts` delivery columns are the store-side record and are reconciled from the durable spool after recovery (§13.2). Delivery is **at-least-once** (§12.8, F28): a destination that acknowledged an event before a runner crash may process the replayed event again — duplicates are correlated by event id and disclosed, never reported as exactly-once. **Machine acceptance is never human acknowledgment:** an HTTP 2xx proves only that the destination endpoint accepted the request; it never proves a human operator read or acted on the notification. Human acknowledgment is recorded exclusively in `acknowledged_by`/`acknowledged_at` (§12.5) and is never inferred from machine-level delivery acknowledgment (tested: D6-A-15.14).

### 12.6 What this section must never be reduced to

Without a durable scheduler (or an equivalent production mechanism with its own health evidence), D6 is **not** continuous monitoring, and no document, alert text, or register entry may claim it. The route's on-demand path alone is explicitly insufficient (D6-F15).

### 12.7 Monitoring under the pending D5 gate

While D5 acceptance is pending (§11.5), scheduled monitoring **continues running claim-evidence observation** (F1: detection never stops) and records sink-bearing-artifact reconciliation as `d5-gated`; operators receive one high-priority notice per artifact digest that coverage is limited. The scheduler never silently skips the gate.

### 12.8 Event delivery, runner liveness, and spool durability (F12, rewritten by F12-C v1.4)

**Principle 1: the store's availability can never be a precondition for reporting that the store is unavailable.**
**Principle 2 (F12-C v1.4): event delivery and runner liveness are two different capabilities, specified separately.** *Event delivery* means notifying operators about a specific health or claim-evidence event. *Runner liveness* means detecting that scheduled heartbeats have stopped. A dead-man's switch that receives regular heartbeats proves only that the runner is alive; it has **not** received, relayed, or acknowledged any individual event, and it must never be described as a fallback delivery channel for an event while the runner is alive but its event webhook is failing. Conversely, heartbeats continuing while event delivery is broken prove nothing about event delivery — the system must never report an event as delivered on the strength of continued heartbeats (tested: D6-A-15.12).

**The five mechanisms (defined and distinguished; a delivered event uses mechanisms 1–3 and 5; mechanism 4 is liveness only):**

1. **Primary event-delivery channel.** The owner-approved destination for operator events (config `GY_D6_HEALTH_WEBHOOK_URL`; channel choice is owner decision D6-OD-24 — no vendor is selected by this specification). Delivery is complete only when the channel **acknowledges** (§ack semantics below). Every operator-facing event — alert rows and health events alike — enters the delivery pipeline; a `d6_alerts` row or an in-memory event creation is the pipeline's *input*, never its completion.
2. **Independent secondary event-delivery channel.** A second destination (`GY_D6_HEALTH_SECONDARY_URL`) used when the primary path fails or is unconfigured. **Independence is evidence-based, mirroring §10.7:** the secondary must be recorded (owner decision D6-OD-24, referenced by `GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF`) as operating under **distinct administrative control** and, where knowable, distinct hosting/upstream infrastructure; **shared providers, shared credentials, shared hosting, common network dependencies, or a common failure domain undermine independence** — two webhooks that front the same ops platform, or two channels authenticated by the same secret scope, do not qualify, exactly as two plans of one RPC provider do not qualify (§10.7). The loader validates at startup that both channels are configured **and** the independence reference resolves; **fail-closed behavior when the required independent path is absent:** event delivery degrades to primary-only with `delivery_visibility = 'degraded'` recorded on every event, a standing critical configuration alert fires through the primary path and the spool, and — if the owner has not explicitly accepted single-path operation (D6-OD-27) — the configuration alert is escalated at every delivery until corrected. Monitoring itself does not stop (claim detection is independent of delivery), but no D6 document, alert, or runbook may claim operator visibility for a primary-path outage in this state. **If an owner-approved deployment intentionally operates with only one event-delivery path (D6-OD-27), the register records the reduced guarantee explicitly: during that path's outage, event visibility cannot be guaranteed** — events are spooled per mechanism 3 (if the spool itself is available) and replayed on recovery, but no concurrent visibility exists. Engineering never invents providers, vendors, addresses, or credentials; only the owner decides the actual channels (D6-OD-24).
3. **Durable event spool and retry/replay.** When a delivery attempt fails — or before any attempt, when every path is unavailable — the event is written to the **durable event spool** (`GY_D6_HEALTH_SPOOL_REF`, owner decision D6-OD-25) and re-transmitted on schedule and on recovery. **Durability requirements (honest model for hosted scheduled invocations):**
   - **The spool must use durable external storage or another owner-approved persistence mechanism whose durability does not depend on the runner's local disk.** Local ephemeral disk is explicitly **not durable** and must not be called durable: hosted scheduled invocations may lose local disk on process termination, instance replacement, or host loss. If a persistence guarantee depends on the selected hosting platform (e.g., a platform-attached persistent volume), the owner must record the required platform property — survival of process termination, instance replacement, and host loss — **and the evidence needed to verify it** (platform durability documentation plus a verification drill per D6-A-15.5) in the D6-OD-25 decision record; absent that record, only external storage qualifies.
   - **Acknowledged-write semantics:** an event is state `persisted` only after the spool's own persistence acknowledgment returns; a write issued but not acknowledged leaves the event `created` and the uncertainty is surfaced, never assumed away.
   - **Event identity and delivery identity (F28, v1.5 correction):** every spooled event carries a stable event id (UUID) generated at creation, and replay includes the id in the delivery payload so a destination **can** dedup and an operator **can** correlate duplicates — but a UUID is a correlation key, not an idempotency mechanism: the generic webhook contract does **not** make the destination idempotent (see the delivery-guarantee statement below). Replay never loses the event; whether a replay produces a duplicate at the destination depends on the destination's own idempotency capability, which is an owner decision (D6-OD-30). Under the default at-least-once contract a replayed event **may be processed twice by the destination** — disclosed behavior, never reported as exactly-once (D6-A-15.16).
   - **Ordering and replay:** events are replayed in spool insertion order with their **original creation timestamps** preserved in the payload; ordering is per spool FIFO (a strict global order across channels is not claimed — only that replay order matches creation order and original timestamps are never rewritten).
   - **Retry schedule, backoff, maximum:** spooled retries follow the §12.2 ladder (1m → 2m → 4m → 8m, then a bounded hold cadence of 30 minutes — the same cadence as the store-unavailable re-alert — up to the **maximum retry count**, owner-configurable, proposed 12 additional spool attempts, D6-OD-26); a spooled event that exhausts the maximum is marked `escalated`, and after the retention window (D6-OD-26) `permanently-undeliverable` — a terminal state that is reported in the recovery summary, never a silent drop.
   - **Deduplication across process restarts:** the spool is the source of truth for undelivered events; a restarted or replacement runner resumes from the spool (keyed by event id), never from in-memory state — a delivered-then-crashed event is not re-spooled, and a spooled-then-crashed event is re-attempted exactly once per schedule.
   - **Behavior under storage outage, full storage, corruption, and host replacement:** if the spool storage is unavailable, events remain `created` (not `persisted`) and the limitation is surfaced through any remaining delivery path; if the spool is full or its quota exceeded, a distinct `spool-overflow` event is raised through whatever path remains and the oldest undelivered events are **not** silently deleted (eviction policy is an owner decision, D6-OD-26; proposed: refuse new low-priority events rather than drop critical ones — critical events are never evicted for capacity); each spool record carries an integrity checksum; a record failing verification is quarantined, alerted as `spool-corruption`, and counted in the recovery summary — never silently dropped or replayed blind; on host replacement the new instance recovers from the external spool by design (this is precisely why local disk does not qualify).
   - **Retention and deletion:** a spooled event is deleted only after confirmed delivery plus a grace window, or after reaching the `permanently-undeliverable` terminal state plus the retention window; retention limits and storage capacity are owner decisions (D6-OD-26). The spool's own retention never exceeds the owner-approved capacity.
   - **Recovery and reconciliation:** on any delivery-path recovery, undelivered events are replayed in order (mechanism 5) and a retrospective delivery summary (window, events delayed, per-event outcomes, undeliverable count) is written to `d6_alerts` and through the delivery path, so the outage's visibility gap is auditable.
4. **Dead-man's switch / runner-liveness monitor (`GY_D6_HEALTH_PING_URL`).** Unchanged from v1.2 in function: the runner pings an external uptime monitor at every completed tick regardless of store state; absence of pings for > 2 cadence periods ⇒ the external monitor alerts operators (scheduler dead, host dead, runner hung). **v1.4 scope statement (F12-C):** this mechanism detects **runner death only**. It is not an event-delivery mechanism, it is not a delivery fallback, and its continued operation — heartbeats present — must never be reported, implied, or recorded as delivery of any individual event. It stays independent of the delivery pipeline by construction: it shares no code path, no credential, and no destination with mechanisms 1–3 (independence of the external monitor is owner decision D6-OD-18).
5. **Recovery and reconciliation after delivery outages.** First healthy condition after a delivery outage ⇒ (a) spool replay in order (mechanism 3); (b) a retrospective delivery-summary row in `d6_alerts` (per §13.2's delivery columns); (c) run-row gap analysis and coverage-gap alerting per §12.3/§12.1; (d) recovery notices through the restored path(s). No undelivered event is ever silently dropped: every event ends acknowledged, replayed, escalated, or permanently-undeliverable-with-audit.

**Delivery guarantee and replay semantics (F28, v1.5 correction).** The delivery contract of the generic pipeline is **at-least-once** — duplicates at the destination are possible and disclosed; exactly-once notification is **not** claimed. This is not pessimism but the honest consequence of three facts: (a) a UUID event identity is a correlation key, not an idempotency mechanism — a generic webhook receiver may process the same id twice; (b) the **crash window**: when the destination accepts and acknowledges an event and the runner crashes before spool completion is recorded, recovery replays the event and the destination may process it a second time; (c) internal spool idempotency (at-most-once replay per schedule, no loss) is **not** destination-side idempotency. Normative consequences: every spooled event carries the stable event UUID in the payload for destination correlation and operator deduplication; duplicate deliveries are detected (destination-side evidence where available, correlation by event id otherwise) and represented in the store (`duplicate_delivery_count`, §13.2) and in every report — never hidden; no D6 document, alert, or report may state or imply exactly-once notification for a destination whose idempotency capability is absent or unproven. **Option A — destination-enforced idempotency** remains available and is recorded as an owner decision (D6-OD-30): if the owner approves destinations that demonstrably support an idempotency key (the event UUID transmitted as the key), defines idempotency-record retention, and requires tests against the selected actual delivery mechanism before any duplicate-suppression claim, exactly-once *notification* may be claimed **for those destinations only**, with fail-closed degradation to at-least-once semantics whenever the capability is absent, unproven, or its idempotency-record retention has lapsed. Until that decision is recorded and its tests pass against the actual mechanism, the at-least-once contract above governs. **Reconciliation after the crash window:** on recovery, the runner compares destination acknowledgment evidence (where the destination exposes any), the spool record's state, and the store-side `d6_alerts` delivery columns; discrepancies are resolved spool-first (the spool is authoritative for undelivered events), a duplicate delivery is recorded rather than assumed away, and the reconciliation result is part of the recovery summary (D6-A-15.20).

**Event-delivery states — a branching machine (F29, v1.5 correction; every operator-facing event passes through this machine; the state is visible in the spool record and, after store reconciliation, in `d6_alerts`):** v1.4 presented the lifecycle as one linear sequence ("created → persisted → delivery-attempted → acknowledged → failed → retrying → escalated → recovered/replayed → permanently-undeliverable"), which wrongly reads successful acknowledgment and failed delivery as sequential stages. They are **alternative outcomes of a delivery attempt**. The machine branches at every attempt:

```
 created ──▶ persisted ──▶ delivery-attempted ──┬──▶ acknowledged ...................... (terminal success)
                                                └──▶ failed ──┬──▶ retrying ──┬──▶ delivery-attempted (next attempt)
                                                              │               └──▶ escalated ──┬──▶ recovered/replayed ......... (terminal success)
                                                              │                                └──▶ permanently-undeliverable ....... (terminal failure)
                                                              └──▶ persisted (awaiting next schedule)
```

| State | Class | Meaning | What may set it |
| --- | --- | --- | --- |
| `created` | recoverable | The event exists (in memory / as a store row); nothing durable has happened | Event creation |
| `persisted` | recoverable | The event is durably in the spool (acknowledged write) — or is a durable `d6_alerts` row when the pipeline runs store-path | Spool acknowledged write |
| `delivery-attempted` | recoverable | A transport attempt was initiated; **not** a delivery | Delivery layer |
| `failed` | recoverable | An attempt failed (timeout, error, acceptance-without-ack) | Delivery layer |
| `retrying` | recoverable | Scheduled re-attempts pending per the spool retry schedule | Spool scheduler |
| `escalated` | recoverable (success still possible via replay) | Retry budget exhausted; surfaced through any remaining path + standing record | Spool scheduler |
| `acknowledged` | **terminal — success** | The destination channel acknowledged (per-protocol semantics below); **machine acceptance only** | Delivery layer, on ack |
| `recovered/replayed` | **terminal — success** | Delivered by post-outage replay, original timestamp preserved | Spool replay |
| `permanently-undeliverable` | **terminal — failure** | Maximum retries exhausted and retention elapsed; reported in recovery summaries, never silent | Spool scheduler + retention policy |

**Terminal vs. recoverable.** The terminal states are `acknowledged` and `recovered/replayed` (both success) and `permanently-undeliverable` (failure); no transition leaves a terminal state, and the writer rejects any attempt (D6-A-18.9). Every other state is recoverable: a success path remains available (delivery, retry, replay) or a durable terminal outcome will eventually be recorded — no state is a dead end without audit.

**Permitted transitions (enforced; any transition not listed here is prohibited and rejected by the writer — tested D6-A-18.10, not merely absent from prose):**

| From → To | Condition |
| --- | --- |
| created → persisted | Acknowledged durable spool write (or durable store row on the store path) |
| persisted → delivery-attempted | Delivery scheduler starts an attempt |
| delivery-attempted → acknowledged | Destination channel acknowledgment per the protocol table below |
| delivery-attempted → failed | Timeout, error, or acceptance-without-ack |
| failed → retrying | Retry scheduled per the spool retry ladder |
| failed → persisted | Event remains spooled between attempts, awaiting the next schedule |
| retrying → delivery-attempted | Next scheduled attempt starts |
| retrying → escalated | Retry budget exhausted |
| escalated → delivery-attempted | Spool replay on recovery (mechanism 5) starts a replay attempt |
| escalated → permanently-undeliverable | Retention window elapsed after retry exhaustion |
| escalated → recovered/replayed | Replay attempt is acknowledged |

**Acknowledgment scope (F29).** Machine acknowledgment is **per channel** — each destination acknowledges its own delivery — and **terminal for the whole event-delivery operation** once any **owner-approved** channel (primary or evidenced-independent secondary) acknowledges: the event is delivered, no further attempts are scheduled, and the spool record proceeds to deletion only after the confirmed-delivery grace window (mechanism 3). A non-approved or unvalidated channel's 2xx is not delivery (fail-closed independence rules above). **Secondary-channel delivery** is recorded per channel (`delivery_channel`, `delivery_ack_kind`, and the failover trail in `event_state_history`, §13.2) so the audit shows which channel acknowledged and that the primary failed; it changes the audit trail, not the terminal-success outcome. **Spool replay vs. an already-acknowledged event:** replay consults the spool record and skips events whose record shows a recorded acknowledgment — a delivered event is never re-sent merely because replay runs; the one exception is the F28 crash window, where the acknowledgment was received but spool completion was not recorded before the crash (then the replay may duplicate at the destination, disclosed per the delivery guarantee above). **State after successful replay:** `recovered/replayed` — a terminal-success state that sets `delivered_at`, preserves the original creation timestamp in the payload, and is counted as delivery in every summary; it is kept distinct from first-attempt `acknowledged` for audit and is never reported as first-attempt delivery. **Durable audit for permanent undeliverability:** a `permanently-undeliverable` event retains its spool record through the D6-OD-26 retention window, is reported by id in the recovery summary, keeps its full payload and transition history (`event_state_history`) in the alert row, and follows the §13.4 archival lifecycle — the audit record outlives every retry, and nothing is silently dropped. **Machine vs. human acknowledgment** is unchanged (protocol table below and §12.5): machine acceptance never implies human acknowledgment. **Heartbeat liveness** is unchanged: the dead-man's switch proves the runner is alive, never that an event was delivered (mechanism 4). **Consistency:** the database `delivery_state`, the spool record's state, and every alert report are reconciled views of the same transition table; after a store outage the store-side rows are reconciled from the spool (mechanism 5), `event_state_history` (§13.2) records each transition, and the acceptance tests assert permitted and prohibited transitions — not merely the existence of status strings.

**A database insert, a local spool write, an HTTP request initiation, or a heartbeat must not be represented as successful event delivery** — only `acknowledged` (machine) is delivery, and even that is machine acceptance, not human acknowledgment. `delivered_at` (§13.2) is set only at `acknowledged`/`recovered/replayed`.

**Acknowledgment semantics per supported delivery protocol (machine acceptance — never human):**

| Protocol | Acknowledged means | Acknowledged does NOT mean |
| --- | --- | --- |
| HTTP webhook | The destination endpoint returned HTTP 2xx to the delivery request | That any human read, saw, or acted on the event; that the receiving system forwarded it to a person |
| Email (accepted-for-delivery) | The mail provider accepted the message for delivery | That the message reached an inbox, was read, or was acted on |
| Dead-man's-switch ping | The liveness monitor accepted the heartbeat | **Nothing about any event** — this protocol carries no events at all |

Human acknowledgment is a separate, operator-initiated act recorded in `acknowledged_by`/`acknowledged_at` (§13.2). It is **never inferred** from machine acceptance, never back-filled, and never implied by dedup, escalation, or the passage of time (D6-A-15.14).

**Delivery-failure hierarchy (per event; the v1.3 hierarchy rewritten so that every element is honest about what it is):**

| # | Condition | Behavior |
| --- | --- | --- |
| 1 | PostgreSQL unavailable | Store-unavailable detection per v1.2 (connect/execute retry budget; the outage marker is never written into the unavailable store); the event enters the delivery pipeline at `created` and proceeds via mechanisms 2–3 |
| 2 | Primary delivery path available | Deliver; on channel acknowledgment set `acknowledged` + `delivered_at`; on acceptance-without-ack treat as failed (row 3) |
| 3 | Primary path times out, errors, or accepts without acknowledging | Retry ≤ 3 within the run; on exhaustion fail over to the **independent secondary** path (mechanism 2) if configured and validated; the event is spooled (mechanism 3) from first failure onward — spooling and failover are parallel, not sequential, so a failover crash never loses the event |
| 4 | Both delivery paths fail or are unconfigured/unvalidated | The event lives in the **durable external spool** with the retry/escalation schedule above; the dead-man's switch keeps pinging (liveness only — its silence or presence is reported as liveness information, never as event delivery); spool overflow/corruption raise distinct events through whatever path remains |
| 5 | The spool's persistence mechanism is also unavailable, full, or failing integrity | The event remains `created`; **operator visibility is then no longer guaranteed — a declared residual limitation (D6-OD-25/26/27), never a hidden one**: the runner surfaces the limitation through any remaining channel (including the dead-man's switch payload's liveness metadata where the platform supports it) and records it for the recovery summary; if no channel remains, detection of the total failure falls to ordinary operational channels outside D6 (human review, uptime/billing dashboards) — the same honest boundary as v1.3's row 5, now stated at the right layer |
| 6 | Recovery after any delivery-path outage | Spool replay in order with original timestamps; retrospective delivery summary in `d6_alerts` and through the restored path(s); undeliverable events reported by id; no spooled event silently dropped |

**Honesty rules (restated for the v1.4 mechanism set):** no D6 document, alert, or runbook may (a) claim guaranteed operator visibility under total external-delivery failure; (b) describe the dead-man's switch as delivery of an event; (c) report heartbeats as evidence that events were delivered; (d) represent a store row, spool write, HTTP initiation, or heartbeat as successful delivery. The claim D6 makes is narrower and true: *every* delivery-path failure is itself detected, recorded, retried, spooled (where the spool is available), and surfaced through any path that remains; the residual total-failure case is a named, owner-accepted limitation (D6-OD-22/24–27) with recovery-time summaries — never silence.

**What F12 forbids, restated:** no design path may require writing an outage record into the database that is down; no operator-facing claim that "an alert exists" without delivery confirmation; no silence that is indistinguishable from failure.

### 12.9 Detection-to-alert latency measurement (F24, rewritten by the v1.4 correction)

**Seven time concepts, strictly separated (never interchangeable):**

| # | Time concept | Field / source | Clock domain | Precision | Notes |
| --- | --- | --- | --- | --- | --- |
| T1 | On-chain claim timestamp | `claimed_at_ts` (ClaimRecord, i64) | **validator clock** (`Clock::unix_timestamp`, written by the program) | seconds | Source-verified (§2, v1.3 verification at the unchanged protocol head). The claim instant for M1/M5. **Stored in seconds — converted × 1,000 to milliseconds before any subtraction against host-millisecond timestamps (F26).** |
| T2 | On-chain claim slot | `claimed_at_slot` (ClaimRecord, u64) | validator ledger | slot | Slot-domain anchor; ordering authority per §13.3 — never converted to wall time for interval math. |
| T3 | RPC observation time | `observed_at` (host clock at response receipt) | runner host | ms | When the provider's response was received, not when the block was produced. |
| T4 | Runner host wall-clock time | host system clock | runner host (NTP-disciplined, offset measured per §below) | ms | Domain of T3, T6, T7 and of `composed_at`/`started_at`. |
| T5 | Runner monotonic elapsed time | `CLOCK_MONOTONIC`-class source | runner host process | ms | Valid **only within one process lifetime**; used where applicable for host-internal intervals; never persisted as a wall timestamp; never compared across restarts. |
| T6 | Alert creation time | `created_at` (host clock) | runner host | ms | When the alert pipeline created the event. |
| T7 | Delivery acknowledgment time | `delivered_at` (host clock at channel ack) | runner host | ms | Set only on channel acknowledgment (§12.8 ack semantics); machine acceptance, not human acknowledgment. |

**Host clock-offset measurement — reproducible (F24 v1.4 correction, option 1 adopted for the host domain):**

- **Reference and independence:** the offset reference is an **owner-configured set of at least two NTP sources** (`GY_D6_TIME_REF_NOTE` records the owner's chosen sources and their independence evidence — D6-OD-29; no vendor is selected by this specification). The sources must not share a failure domain with the D6 runner or with the RPC providers where knowable; a single-source configuration is permitted only with the owner's recorded acceptance that offset estimates are then provisional (uncertainty widened, see below).
- **Sampling frequency:** at every run start (scheduled and on-demand), the runner samples clock offset against the reference set using the platform's NTP discipline (the host's sync state and, where the platform exposes it, a query-style offset sample). One sample per run; the estimate uses the median of the **last 5 samples** (rolling window) to damp single-sample noise.
- **Timestamp precision:** offset estimates are recorded in milliseconds; intervals are reported in milliseconds and displayed in seconds.
- **Uncertainty / error bounds:** `clock_offset_uncertainty_ms` = max(half-spread of the windowed samples, round-trip-network-delay bound, platform-reported sync uncertainty when available, and a widened bound when only one reference source is configured). An interval whose uncertainty exceeds its own healthy budget is reported **indeterminate**, not pass/fail (D6-A-17.11).
- **Network delay and response time:** the sample's round-trip time is measured and half of it is added to the uncertainty bound; a sample whose round-trip exceeds 1 s is discarded as unusable (recorded as an invalid sample, not silently averaged).
- **Outliers:** samples beyond 3× the median absolute deviation of the window are rejected before the median is taken; the rejection is recorded in the run's `time_reference_status` detail. Persistent outliers (≥ 3 consecutive runs) raise a `time-reference-degraded` warning.
- **Unavailable reference:** when no valid sample is obtainable, `clock_offset_estimate_ms` and `clock_offset_uncertainty_ms` are NULL and `time_reference_status = 'unavailable'`; cross-domain intervals remain measurable as **raw** values but are flagged `offset-unverified` in the latency report — the estimate is never extrapolated from stale samples (D6-A-17.4).
- **Recording and audit:** every run persists `clock_offset_estimate_ms`, `clock_offset_uncertainty_ms`, `time_reference_status` (`ok` / `degraded` / `unavailable` / `non-independent`) and the raw sample statistics in `d6_monitor_runs` (§13.2) — the offset used by any reported interval is always auditable after the fact.

**Validator-clock offset — explicitly an unverified assumption (F24 v1.4 correction, option 2 for the validator domain).** D6 reads the chain through RPC providers; it has **no access to validator clocks and cannot independently measure the validator-host offset**. The interval between `claimed_at_ts` (T1) and any host timestamp (T3, T6, T7) necessarily contains detection delay **and** the unknown validator offset; **the claim-to-observation interval is therefore never used as evidence of clock skew** — this corrects v1.3's "measured host-vs-validator skew beyond 5 s … raises a clock-skew warning" wording, which conflated the two. What the design does instead:

- The validator offset is carried as a **declared, unverified assumption** in every cross-domain interval (M1, M5): reported values are raw host-side measurements of a validator-stamped instant, correct up to the unknown validator offset.
- **Claim-timestamp anomaly detection (not skew measurement):** if `claimed_at_ts` is later than the observing run's host wall clock by more than the NTP-bounded host uncertainty plus a processing floor (proposed 30 s, D6-OD-29), the observation is flagged `claim-timestamp-anomaly` (a §8.4-class reconciliation anomaly with a warning alert) and the affected cross-domain interval is recorded **unknown** — a future-dated claim timestamp indicates a faulty or hostile clock source, and no interval built on it is reportable. This is an integrity check on T1, not a measurement of the validator offset.
- **Host NTP scope (F26):** the owner-configured NTP reference set measures **the host against its time references**. A healthy measurement proves the host is synchronized to those references; it does not, and cannot, establish the accuracy of any validator clock, and it contributes nothing to bounding the validator-host offset.
- **Apparent differences (F26):** every cross-domain difference (M1, M5, `detection_latency_seconds`) is an apparent/raw timestamp difference computed under the unverified validator-offset assumption. Small host uncertainty does not make these values verified elapsed times — the validator component of the uncertainty remains unbounded by this architecture.
- No D6 document, alert, or report may state or imply that validator-clock skew has been measured, bounded beyond this assumption, or corrected.

**M1–M5 under the uncertainty model (intervals preserved; direction, units, start/end events, time sources, and measurement methods now explicit — F26, v1.5 correction).** Every interval is **end minus start**; the v1.4 notation wrote M1 as `T1 − T3` and M5 as `T1 − T7`, which reverses the convention §12.1 uses (`observed_at − claimed_at_ts`) and evaluates negative as written — corrected here in place. A later observation or a later delivery acknowledgment yields a **positive** value:

| # | Interval | Start event → End event | Direction & units | Time source (start → end) | Measurement method | Clock adjustments / restarts | Unknown/uncertain handling | Healthy budget |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | Claim → first authoritative observation | claim processed on-chain (validator ledger) → provider response received | **end − start**: `observed_at − claimed_at_ts` (T3 − T1); `claimed_at_ts` seconds × 1,000 → ms before subtraction; result ms, reported s | on-chain `claimed_at_ts` (validator clock) → host wall clock at response receipt (T3) | recorded timestamp pair, raw difference, never offset-corrected | NTP step or host restart between claim and observation does not invalidate M1 (T1 is on-chain and immutable; T3 is taken at response receipt) | validator offset unverified (value is an **apparent/raw difference** under that assumption); anomalous T1 ⇒ **unknown**; offset estimate unavailable ⇒ **provisional** flag; negative result ⇒ **anomalous** ⇒ unknown | ≤ 420 s (raw; carries validator-offset uncertainty) |
| M2 | Observation → detection | provider response received (T3) → classification composed | **end − start**: `composed_at − observed_at`; both host ms | host wall clock (T4 domain); **monotonic elapsed (T5) used when composition occurs in the same process lifetime as the observation** | recorded pair; monotonic segments where same-process | a host clock step inside the window ⇒ recompute from monotonic segments where possible, else flag `clock-step-suspected` and report provisional | missing timestamps ⇒ unknown (NULL), never imputed | ≤ 30 s |
| M3 | Detection → alert creation | classification composed → alert event created | **end − start**: `created_at − composed_at`; both host ms | host wall clock (T4); monotonic where same-process | recorded pair; monotonic where same-process | as M2 | as M2 | ≤ 30 s |
| M4 | Alert creation → confirmed delivery | alert event created (T6) → channel acknowledgment received (T7) | **end − start**: `delivered_at − created_at`; both host ms | host wall clock; monotonic unavailable across processes/channels | recorded pair; spool replay flagged `replayed` | clock step ⇒ flag; restart of the delivery layer ⇒ interval spans the spool (§12.8) and is flagged `replayed` when delivered by replay | `delivered_at` NULL ⇒ M4 **unknown**, never imputed | ≤ 60 s |
| M5 | End-to-end: claim → confirmed delivery | claim processed on-chain → channel acknowledgment received | **end − start**: `delivered_at − claimed_at_ts` (T7 − T1); seconds × 1,000 → ms; equals the sum of M1–M4 when all components exist | on-chain `claimed_at_ts` (validator clock) → host wall clock at channel acknowledgment (T7) | raw difference of recorded timestamps, never offset-corrected | as M1 + M4 | anomalous T1 ⇒ unknown; unacknowledged delivery ⇒ unknown; uncertainty beyond budget ⇒ **indeterminate**; negative result ⇒ anomalous ⇒ unknown | ≤ 540 s (9 min; healthy-operation objective) |

**Interval direction, units, and outcome classification (F26, v1.5 correction).** The following rules apply to every interval in this section and to `detection_latency_seconds`:

1. **Direction.** Every interval is **end event − start event** with both events named (M1: start = the claim processed on-chain, end = the provider response received; M5: start = the claim processed on-chain, end = the delivery channel's acknowledgment). A later observation or a later delivery acknowledgment therefore yields a positive value. An interval that computes negative where a positive value is required (for example, an observation preceding the claim timestamp) is classified **anomalous**: it is flagged, excluded from latency reporting, and the underlying observation is reviewed as a §8.4-class reconciliation anomaly — the sign error is never absorbed into percentiles or averages (D6-A-17.16).
2. **Units.** On-chain `claimed_at_ts` is **seconds**; host timestamps (T3, T6, T7) are **milliseconds**. Before any subtraction the on-chain value is converted × 1,000 to milliseconds; all intervals are computed in milliseconds and reported in seconds. The conversion is performed by one shared library function used by every consumer (the same discipline as the F20 lock-key mapping), so no consumer can apply a different conversion (D6-A-17.15).
3. **Time source and measurement method.** Each interval's table row above names its start event, end event, time source on each end (validator clock vs. host wall clock vs. monotonic), and the measurement method (recorded timestamp pair vs. sum of sub-intervals).
4. **Outcome taxonomy.** Every reported interval carries exactly one outcome: **measured** (both endpoints exist, units normalized, sign correct, relevant uncertainty inside the interval's budget); **provisional** (measured but flagged — `offset-unverified`, `clock-step-suspected`, `replayed`, or widened uncertainty); **indeterminate** (the recorded uncertainty makes the budget determination impossible — no pass/fail verdict is issued); **unknown** (a required endpoint is missing, undecodable, or anomalous — reported NULL, never imputed). v1.4's implicit pass/fail framing is replaced by this taxonomy; no interval is reported as a verified pass when the taxonomy says provisional, indeterminate, or unknown (D6-A-17.18/17.20).
5. **Apparent/raw differences.** M1 and M5 cross the validator→host clock boundary. Because the validator-clock offset is an unverified assumption (below), these values are **apparent/raw timestamp differences under that unverified assumption** — correct as host-side measurements of a validator-stamped instant, not verified elapsed times. No report may label M1 or M5 a "verified elapsed time" unless the validator offset were independently bounded, which this architecture cannot do (D6-A-17.17/17.19).
6. **What host NTP does and does not measure.** The NTP discipline above measures **the runner host against its configured time references**. It establishes the host's offset and uncertainty relative to those references; it does not observe any validator clock. Host NTP uncertainty is therefore **never used as a bound on validator-clock uncertainty** (D6-A-17.19).
7. **No validator-clock inference.** The claim-to-observation interval contains detection delay and the unknown validator offset; it is never used as evidence of validator-clock skew (the F24 v1.4 rule, restated here so it cannot regress).
8. **No imputation.** Missing or anomalous time data is never imputed as zero or substituted with a default value; the interval is `unknown`, with its reason carried alongside.

**How clock uncertainty affects the 9-minute objective.** The objective is measured with **raw timestamps** (option: measured, not offset-corrected): M5 is never adjusted by subtracting a host-offset estimate or a supposed validator offset — the host-offset estimate is *reported alongside* M5, and the only correction the design performs is refusing to report (unknown/indeterminate) intervals built on anomalous inputs. Because the host-internal stages (M2–M4) carry NTP-bounded uncertainty far below their budgets, and M1's cadence wait (≤ 300 s of the 420 s budget) is offset-insensitive, the raw-timestamp measurement supports the 540-second arithmetic in healthy conditions; the residual validator offset remains an unverified assumption that widens M1/M5 by an unknowable amount and is disclosed in every latency report. When the host-offset estimate is unavailable, or `clock_offset_uncertainty_ms` exceeds the smallest stage budget (30 s), or a `claim-timestamp-anomaly` was flagged, M5 is reported **indeterminate** for the affected window — never as a fabricated pass. **What the objective measures and cannot prove (F26):** the nine-minute pass measures the raw host-side elapsed time between a validator-stamped claim instant and a channel acknowledgment, computed end minus start with seconds→milliseconds normalization, under the unverified validator-offset assumption; it cannot prove true elapsed time, and it cannot prove the correctness of the validator clock. A "verified nine-minute pass" is never claimed while the validator offset is unbounded — the honest report is a raw-measured pass, a provisional value with flags, an indeterminate verdict, or unknown, per the outcome taxonomy above.

**Delivery semantics (F24 correction B, retained).** `delivered_at TIMESTAMPTZ` is set **only** when the delivery channel acknowledges per §12.8's protocol table (2xx, or the mail provider's accepted-for-delivery response). A PostgreSQL insert is not delivery; an initiated webhook request is not delivery; a webhook acceptance without acknowledgment is not delivery (`delivery_status` stays `pending`/`failed`, escalating per the §12.8 pipeline). `delivered_at` is NULL until confirmed; M4/M5 for an unconfirmed alert are unknown, never imputed.

**Operational reporting:** every authoritative claim transition records M1–M3 and its claim alert records M4; M5 is computed whenever all components exist and reported with its status (`raw-measured` / `unknown` / `indeterminate`) and the run's offset estimate + uncertainty. The scheduler emits a daily latency report per interval (M1–M5 percentiles, each with measurement status and offset context); persistent budget exceedance on any interval raises the §12.1 `latency-budget-exceeded` alarm naming the specific interval; persistent offset-estimate absence raises `time-reference-degraded`. **What this fixes from v1.2:** the v1.2 metric ended at transition-recording, used a slot-time proxy for the claim instant, and was structurally blind to alert-creation delay, delivery delay, and delivery failure. **What the v1.4 correction adds to v1.3:** a reproducible host-offset measurement with recorded uncertainty, an explicit unverified-assumption classification for the validator offset, removal of the claim-to-observation interval as (invalid) skew evidence, and honest indeterminate/unknown reporting for every interval the measurement model cannot support.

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
  provider_freshness JSONB,                    -- §9.3: per-provider head probes, head_lag, freshness status (F15)
  freshness_assurance TEXT NOT NULL DEFAULT 'relative-only',
                              -- F22: documented freshness assurance level; no absolute anchor exists (§9.3)
  provider_independence_ref TEXT,              -- F22: owner-recorded provider-independence evidence reference (§10.7)
  clock_offset_estimate_ms BIGINT,             -- F24 (v1.4): median-of-window host NTP offset estimate; NULL when unavailable
  clock_offset_uncertainty_ms BIGINT,          -- F24 (v1.4): recorded uncertainty bound for the estimate; NULL when unavailable
  time_reference_status TEXT,                  -- F24 (v1.4): ok | degraded | unavailable | non-independent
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
  context_stale     BOOLEAN NOT NULL DEFAULT FALSE,
       -- F20: TRUE when context_slot is older than the latest accepted authoritative context_slot for
       -- this wallet at composition time; stale rows never feed authoritative composition (§13.3)
  lock_key_hash     BIGINT,
       -- F20: the 64-bit advisory-lock key this wallet serialized on (audit of the §13.3 mapping)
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
  claimed_at_slot       BIGINT,               -- on-chain claim slot decoded from the record (F24; NULL if undecoded)
  claimed_at_ts         BIGINT,               -- on-chain claim Unix timestamp decoded from the record (F24)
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
  governing_context_slot BIGINT,              -- F20: highest valid provider context slot governing this composition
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
  detection_latency_seconds INT,               -- F11/F24/F26: composed_at − claimed_at_ts (end − start; on-chain seconds × 1000 → ms → s),
                                               -- §12.9 direction/units/outcome rules; budget-alarm input (the v1.2 slot-time proxy is discarded)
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
  delivery_status TEXT NOT NULL DEFAULT 'pending',  -- pending | delivered | failed | retrying | escalated | replayed | undeliverable
                                                -- 'delivered'/'replayed' require channel acknowledgment (F12/F12-C); see delivery_state semantics (§12.8)
  delivery_channel TEXT NOT NULL DEFAULT 'store-path', -- store-path | out-of-band (F12: retrospective OOB rows)
  delivered_at   TIMESTAMPTZ,                 -- F24: channel-acknowledged delivery time; NULL until confirmed (never imputed)
  delivery_state TEXT,                        -- F12-C (v1.4) / F29 (v1.5): branching §12.8 machine — recoverable: created | persisted |
                                              -- delivery-attempted | failed | retrying | escalated; terminal: acknowledged | recovered-replayed (success),
                                              -- permanently-undeliverable (failure); acknowledgment and failure are alternative attempt outcomes (§12.8)
  delivery_attempts INT NOT NULL DEFAULT 0,   -- F12-C (v1.4): transport attempts made (in-run + spool retries)
  last_delivery_attempt_at TIMESTAMPTZ,       -- F12-C (v1.4): initiation time of the most recent attempt (never a delivery time)
  delivery_ack_kind TEXT,                     -- F12-C (v1.4): http-2xx | mail-accepted | NULL — machine acceptance kind (§12.8)
  spool_event_id  TEXT,                       -- F12-C (v1.4): spool event id when the event was (or must be) durably spooled;
                                              -- reconciled from the external spool after store recovery
  duplicate_delivery_count INT NOT NULL DEFAULT 0,
                                              -- F28 (v1.5): count of observed duplicate deliveries of this event at the destination
                                              -- (crash window replays etc.) — evidence recorded, never hidden; 0 under normal delivery
  event_state_history JSONB NOT NULL DEFAULT '[]',
                                              -- F29 (v1.5): ordered §12.8 transition log [{from,to,at,actor,note}] — every state change of the
                                              -- event-delivery machine; the writer rejects transitions outside the §12.8 permitted table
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

-- ─── Retention audit log (F21, new in v1.3) ──────────────────────────────
-- Purpose: permanent audit of every retention action (archive, verify,
-- delete, failure). Never deleted; the durable answer to "what happened
-- to row X after deletion". No incoming FKs; pins nothing.
CREATE TABLE d6_retention_log (
  log_id        BIGSERIAL PRIMARY KEY,
  batch_id      UUID NOT NULL,
  action        TEXT NOT NULL CHECK (action IN ('archive','verify','delete','fail')),
  entity        TEXT NOT NULL,                 -- table affected by the action
  row_count     INT,
  archive_ref   TEXT,                          -- cold-storage location + manifest digest
  error_detail  TEXT,
  logged_at     TIMESTAMPTZ NOT NULL
);
```

**Constraint review against the state model (F4):** every field that can be unknown is nullable (`claim_record_present`, `context_slot`, `artifact_sha256`, `inventory_id`, …) — a failed read is never stored as a false value; `UNIQUE (run_id, wallet, provider_id, attempt_no)` gives idempotent retries and concurrent-worker safety without blocking legitimate multi-provider/multi-attempt rows; `UNIQUE (run_key)` with kind-prefixed keys removes scheduled/on-demand collisions; `UNIQUE (run_id, wallet)` on classifications matches the composer's one-output-per-wallet contract; all FKs are `ON DELETE RESTRICT` so retention can never orphan evidence (F5); transitions may reference a `NULL` first classification; alerts may exist without a classification (halt/heartbeat events).

**v1.2 additions (F11, F12, F15, F16, F17, F18):** `provider_freshness` on runs persists the §9.3 freshness decision as auditable evidence (F15); per-wallet serialization uses transaction-scoped advisory locks — no extra table — and is specified in §13.3 (F16); `d6_monitor_runs` participates in the retention lifecycle as a parent entity with child-first deletion (§13.4, F17); provider genesis hashes are stored per observation row and per run, making every-run identity verification auditable (F18, §9.8); `detection_latency_seconds` on transitions makes the latency budget measurable (F11); `delivery_channel` distinguishes store-path and out-of-band alerts (F12).

**v1.3 additions (F20, F21, F22, F24):** `lock_key_hash` and `context_stale` on observations make the advisory-lock mapping and the stale-observation ordering auditable (§13.3, F20); `governing_context_slot` on classifications records which provider context governed a composition (F20); `claimed_at_slot`/`claimed_at_ts` on observations carry the source-verified on-chain claim timestamps for the §12.9 latency intervals (F24); `delivered_at` on alerts makes delivery acknowledgment measurable — a PostgreSQL insert or an accepted-but-unacknowledged webhook is never recorded as delivery (F24); `freshness_assurance` and `provider_independence_ref` on runs record the scoped freshness assurance and the verified independence evidence (F22); the new `d6_retention_log` is the permanent audit trail of every retention action (F21) and is itself never deleted.

**v1.4 additions (F12-C, F13-C, F24 correction):** `delivery_state` on alerts carries the §12.8 event-delivery state machine — corrected in v1.5 (F29) to the **branching** machine whose terminal states (`acknowledged`, `recovered-replayed`, `permanently-undeliverable`) are distinct from the recoverable ones; the linear v1.4 presentation is superseded by §12.8; `delivery_attempts`, `last_delivery_attempt_at`, `delivery_ack_kind`, and `spool_event_id` make the delivery pipeline auditable from the store side — with the explicit caveat that during a store outage these columns are unavailable **by design** and the authoritative delivery state lives in the durable external spool (§12.8), the store-side rows being reconciled from the spool after recovery; `delivery_status` gains the `retrying`/`escalated`/`replayed`/`undeliverable` values mapping onto that machine. `clock_offset_estimate_ms`, `clock_offset_uncertainty_ms`, and `time_reference_status` on runs record the §12.9 host-offset measurement and its uncertainty per run, so every reported latency interval's time-basis is auditable. **No spool table is added to the §13 schema on purpose:** the spool is deliberately independent of the D6 store (a spool that dies with PostgreSQL cannot spool during a PostgreSQL outage — the exact defect F12 forbids); its mechanism is an owner decision (D6-OD-25) and its records carry their own integrity and retention policy (§12.8).

**v1.5 additions (F26, F28, F29):** `duplicate_delivery_count` and `event_state_history` on alerts make the F28/F29 corrections auditable: the former records observed destination-side duplicate deliveries (the F28 crash-window consequence of the at-least-once contract) instead of hiding them, the latter persists every §12.8 state transition (from → to, timestamp, actor) so database status, spool status, and alert reports are reconcilable views of one transition table and illegal transitions are provably rejected (D6-A-18.9/18.10). For F26, the `detection_latency_seconds` comment on `d6_state_transitions` is corrected to state the actual metric — `composed_at − claimed_at_ts` (the v1.4 comment still described the discarded v1.2 "slot-time proxy" wording, a leftover inconsistency this revision repairs) — with the seconds→milliseconds conversion and the §12.9 outcome taxonomy applying.

### 13.3 Write semantics, advisory-lock key, and observation ordering (F16, F20)

Scheduled and on-demand runs may process the same wallet concurrently (a scheduled tick and an operator-triggered observation), and duplicate scheduled runs are possible. The store enforces **database-serialized per-wallet processing** with a **technically valid lock key** (F20 correction A) and **slot-based observation ordering** (F20 correction B).

**1. Advisory-lock key — the valid mapping (F20).** A Solana public key is 256 bits; PostgreSQL's two-argument `pg_advisory_xact_lock(key1 int4, key2 int4)` and one-argument `pg_advisory_xact_lock(key bigint)` accept 32- and 64-bit signed integers respectively. The v1.2 text ("the wallet's pubkey interpreted as an unsigned integer") was **invalid as written** — a 256-bit value fits neither signature. v1.3 specifies the one-argument form with a deterministic 64-bit mapping:

- **Input bytes (requirement 1):** the canonical **32-byte decoded pubkey**. The wallet is validated as base58 decoding to exactly 32 bytes at inventory load (§7.1); the lock input is those raw 32 bytes in network-byte order — never the base58 string, never a truncated or hex-encoded address.
- **Algorithm (requirement 2):** `SHA-256(decoded_32_bytes)`; take the **first 8 bytes** of the digest.
- **Integer width and sign (requirement 3):** interpret those 8 bytes as a **big-endian two's-complement signed 64-bit integer** (PostgreSQL `bigint`) and pass it to the one-argument `pg_advisory_xact_lock(key bigint)`.
- **Acquisition and release (requirements 4–5):** `SELECT pg_advisory_xact_lock($1)` with the derived key is the transaction's first statement after `BEGIN`. The lock is **transaction-scoped**: held until COMMIT or ROLLBACK, released automatically by the server. No manual unlock exists, no application-level lock service is trusted, and a crashed or rolled-back writer releases the lock as part of transaction teardown — no orphaned locks after a crash. All writes for one wallet in one run — observations, classification, conditionally a transition, alerts — form **one transaction** that begins with the lock acquisition and ends with COMMIT; any error rolls back the whole wallet unit (D6-A-4.8) and the run continues with other wallets.
- **Determinism (requirement 7):** SHA-256 is a pure function of the input bytes; the same wallet therefore always yields the same 64-bit key, in every run, in every process, on every host. The mapping is computed in one shared library function used by every writer — there is no code path that can derive a different key for the same wallet (tested: D6-A-9.1).
- **Collision behavior (requirement 6 and 8):** two distinct wallets collide only if their SHA-256 digests agree on the first 64 bits (birthday bound ≈ 2³² wallets for 50% probability — astronomically beyond an inventory of tens of wallets, and the wallet set is owner-pinned anyway). A collision can only cause an unrelated wallet to **wait** for the other's transaction to commit — extra serialization, which is the safe direction. It can **never** allow the same wallet to obtain two different locks (the mapping is deterministic), nor allow two writers on the same wallet to proceed concurrently (same wallet ⇒ same key always). A collision therefore at most adds latency between unrelated wallets; correctness is unaffected (tested: D6-A-9.2).
- **Rejected alternatives (documented so they stay rejected):** the two-int4 form (an arbitrary class/split convention with no benefit over the int8 form); a dedicated lock table keyed by the full wallet address (adds a table, garbage collection, and a second serialization mechanism the advisory lock already provides; its only advantage — zero theoretical collision — is irrelevant given collisions are safe).
- The derived key is recorded on the observation rows (`lock_key_hash`, §13.2) so the serialization decision is auditable.

**2. Post-lock state and context re-read (F20 correction B).** After acquiring the lock, the composer re-reads, in the same transaction: (a) the wallet's **latest authoritative classification** (latest by `composed_at` — display ordering only); (b) the wallet's **latest accepted authoritative RPC context**: the maximum `context_slot` across the authoritative observations that feed the current authoritative classification. Both values govern what follows.

**3. Stale-observation ordering — slots govern, not timestamps (F20 correction B).** The semantic ordering key for observations is the provider `context_slot`; application timestamps (`observed_at`, `composed_at`) are metadata for humans and reports, never the authority for state ordering:

- An incoming observation candidate with `context_slot` **older than** the wallet's latest accepted authoritative `context_slot` is persisted (append-only history is never rewritten) but marked **`context_stale = true`**: it is excluded from authoritative composition, can never source a transition, and a warning alert fires if it would otherwise have changed the classification (D6-A-9.4, D6-A-9.8). An older RPC context can therefore never generate a later authoritative transition merely because it acquired the lock later.
- **Equal context slots:** retries and duplicate observations at the same slot are idempotent — composing the same evidence at the same slot yields the same classification and **no duplicate transition** (D6-A-9.5); the unique constraint `(run_id, wallet, provider_id, attempt_no)` keeps rows distinct without allowing conflicting state.
- **Missing or provisional context:** an observation with `context_slot IS NULL` (failed read) or `evidence_class = 'provisional'` can never create an authoritative transition — the composer refuses provisional inputs (v1.1 rule, D6-A-4.6) and NULL-context rows are not authoritative candidates by construction (D6-A-9.6).
- **Two providers at different slots:** when the two providers return valid observations at different `context_slot`s, the composition's **governing context is the higher slot** (`governing_context_slot`, §13.2) — the more recent ledger view governs. Both rows persist. If the evidence conflicts across slots (e.g., `record-present` at the lower slot, `record-absent` at the higher), the classification is `unverified` with `disagreement = true` (§9.4) and the high-priority disagreement alert fires — with the §9.6 caveat that the lower-slot positive observation is fully preserved even though the higher-slot absence governs the classification (init-once semantics: a record that existed at slot S still existed; the disagreement path, not a downgrade, handles it).
- **Cross-run ordering:** a run started later but reading an older context than the wallet's accepted authoritative context produces stale-marked rows only — the accepted history never moves backwards (D6-A-9.8).

**4–8. Unchanged v1.1/F16 rules.** Stale-observation prevention via the post-lock re-read (now item 2 above, strengthened); provisional classifications never transition (D6-A-4.6); a second worker on the same `run_key` no-ops on the unique constraint (D6-A-4.1); overlapping scheduled + on-demand runs on the same wallet serialize on the wallet lock and proceed idempotently (D6-A-4.17/4.18); **deadlock avoidance:** wallets within a run are processed in fixed canonical-base58 order and no single wallet transaction ever takes two wallet locks; **rollback:** any error inside the wallet transaction rolls back the whole unit and the transaction-scoped lock is released by teardown (D6-A-9.7). Append order = id order; **slots are the semantic ordering key**; cross-provider out-of-order slots are legal, surfaced, and governed by the rule above — never suppressed.

### 13.4 Retention, archival, verification, and deletion — complete lifecycle (F5, F17, F21)

v1.2 defined retention tiers and pinned deletion, but gave `d6_state_transitions` and `d6_alerts` no eventual database deletion: archiving them while their FK references remain would pin `d6_classifications` (and through them the observations and runs) forever — an incomplete lifecycle, exactly as the review found. v1.3 defines the **complete lifecycle for every persisted entity**: archive → verify archive → delete row → preserve audit trail, with a dependency-aware deletion order.

**Terminology (kept strictly distinct, per review):**

- **Archiving** — exporting the record, with its evidence context, to cold storage. The database row still exists.
- **Verifying an archive** — confirming the exported bytes re-read correctly and match their manifest checksums. Deletion is permitted only after verification.
- **Deleting the row** — removing it from PostgreSQL. Happens only after archive verification, in dependency order, in bounded batches.
- **Preserving the audit trail** — evidence outlives rows: every deleted batch is permanently recorded (archive + `d6_retention_log`), and no deletion is permitted while any surviving row still references the target.

**The foreign-key graph (all `ON DELETE RESTRICT`):**

```
d6_inventory_versions                                  (no incoming FK; referenced by TEXT columns only)
d6_retention_log                                       (no incoming FK; permanent audit)
d6_monitor_runs ──< d6_observations                    (run_id)
                ──< d6_classifications                 (run_id; claim_obs_id/recon_obs_id → d6_observations)
                ──< d6_alerts                          (run_id, cls_id)
d6_state_transitions ──> d6_classifications            (prev_cls_id / new_cls_id)
```

**Per-entity lifecycle table** — tier/duration, archive eligibility, evidence relationships, archive format/verification, post-deletion queryability, deletion eligibility, FK dependencies, deletion-order position, failure behavior:

| Entity | DB retention | Archive eligibility | Required evidence relationships | Archive format & verification | Queryable after deletion? | Deletion eligibility | FK dependencies (must be resolved/gone first) | Deletion order | If archival fails |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `d6_inventory_versions` | Permanent in DB | N/A — permanent register | Every observation records the `inventory_id` it was made under (TEXT, no FK — pins nothing) | Version bytes live in repo history; DB row permanent | Yes (DB + repo history) | **Never deleted** | None | — | N/A |
| `d6_retention_log` | Permanent in DB | N/A — permanent audit | Every archival/verify/delete/fail event | N/A (it *is* the audit) | Yes (DB) | **Never deleted** | None | — | N/A |
| `d6_state_transitions` | ≥ 3 y (D6-OD-9), then archive+delete | After the Tier-1 period elapses | Each transition exports its full evidence chain: prev/new classification ids + their governing observations + run context | NDJSON batch, SHA-256 per line, signed batch manifest; full re-read + checksum match **before** any deletion | Via cold-storage archive (standard query tooling); re-importable to a side namespace | After ≥ 3 y **and** archive verified | Its `prev_cls_id`/`new_cls_id` must resolve at export; deleting the transition unpins those classifications | **1st deletable** | Deletion of the affected batch is skipped; rows stay pinned; `retention-archival-failure` alert; retry next cycle |
| `d6_alerts` | ≥ 3 y, then archive+delete | After the Tier-1 period elapses | Each alert exports payload, run/cls context, and the delivery timeline (`created_at`, `delivered_at`, escalation trail) | Same | Via cold-storage archive | After ≥ 3 y **and** archive verified | Its `run_id`/`cls_id` references must resolve at export; deleting alerts unpins their referenced classifications/runs | **2nd deletable** | As above |
| `d6_classifications` | Pinned: with referencing Tier-1 rows; unpinned: 180 d | After unpinned expiry, or after all pinning transitions/alerts are deleted | Governing observations (`claim_obs_id`/`recon_obs_id`) exported with it | Same | Via cold-storage archive | When referenced by **no** surviving transition or alert (`prev_cls_id`/`new_cls_id`, `cls_id` all checked) **and** archive verified | Its run row and governing observation rows | **3rd deletable** | As above |
| `d6_observations` (per-provider evidence) | Pinned: with their classification; unpinned: 180 d | Same conditionality as classifications | Export includes provider, slots, genesis, identity bindings, decoded record fields | Same | Via cold-storage archive | When referenced by **no** surviving classification (`claim_obs_id`/`recon_obs_id` checked) and its run is deletable | Its run row | **4th deletable** | As above |
| `d6_monitor_runs` | Pinned: with any surviving descendant; unpinned: 180 d | After all descendants are gone | Run context (freshness, identity, inventory/artifact status) exported with every batch that cites it | Same | Via cold-storage archive | When **no** observation, classification, or alert references its `run_id` | None (leaf of its subtree once descendants are gone) | **5th deletable** | As above |

**Deletion sequence (strictly dependency-aware).** Within each retention cycle: (1) archive+verify+delete expired **transitions**; (2) archive+verify+delete expired **alerts**; (3) re-evaluate **classifications** — previously pinned ones whose transitions/alerts were just archived-and-deleted become unpinned, and those past the unpinned period are archived+verified+deleted; (4) same for **observations**; (5) finally **monitor runs** whose descendants are all gone. Every deletion batch runs inside a transaction; `ON DELETE RESTRICT` makes any missed reference a hard error that aborts the batch (fail-safe, never silent corruption). `d6_inventory_versions` and `d6_retention_log` rows are never deleted; inventory references are TEXT columns (not FKs), so they pin nothing — the audit requirement is met by the permanent registers themselves.

**Archival integrity and recovery.** Archives are NDJSON, one line per record, each line carrying the record's full evidence context (rows pre-joined at export); per-file SHA-256 and a signed batch manifest; verification re-reads every byte and matches checksums **before** the corresponding rows are deleted. Recovery: an operator tool re-imports an archive batch into a side-table namespace for audit queries; re-import is append-only and never mutates live tables. An interrupted retention job resumes from the last `d6_retention_log` batch entry — no double-deletion (log-checked), no double-archive conflict (D6-A-10.5).

**Audit trail after deletion.** The archive *is* the audit trail: retention deletes database rows, never evidence. The durable audit requirement is met by the ≥ 3-year DB window plus the permanent archive plus the permanent `d6_retention_log`; every archive/verify/delete/fail event is logged there forever, so "what happened to row X after deletion" always has an answer.

**Invariant (tested, D6-A-10.1–10.6):** no retention pass can delete a row that any surviving row references; no record is deleted before its archive verifies; no evidence silently disappears because its nominal retention period elapsed (archival failure pins the rows and alerts); and the deletion order always removes references before the referenced — transitions and alerts first, then classifications, then observations, then runs.

## 14. Console behavior and API enforcement

### 14.1 Server-side enforcement boundary

**UI-only hiding is insufficient.** Enforcement lives server-side in the route handler, after the claims view is computed:

1. The route loads the approved inventory by digest with the §7.4 fail-closed rules.
2. **Inventory-controlled wallet:** `preparedClaim` is stripped (`null`) with an explicit honest note: *"wallet is a governed Salvor watchlist wallet; claim preparation is disabled by P2 monitoring policy. This is a Console-side control, not on-chain enforcement."* This composes with the existing source-kind strip (both apply).
3. **A detected claim is never hidden.** When claim evidence is `record-present`, the watchlist shows `claimed` prominently with the ClaimRecord's own fields (slot, timestamp, amount) as evidence — even when artifact reconciliation is `unavailable`/`stale`/`corrupt`/`mismatch`/`d5-gated` (F1). In that degraded case the display additionally states: *"claim evidence confirmed from chain; artifact reconciliation unavailable (reason: …)"* — the claim is never downgraded, muted, or postponed because the artifact failed.
 **Scope note (F23):** the route's watchlist and suppression cover inventory wallets — the monitored scope. The never-hidden guarantee applies to wallets within monitoring scope (current or any prior approved version, §8.6 Cases A/B); wallets never included in any approved inventory are outside D6's observation and display scope entirely (§8.6 Case C).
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

**Global impact while the gate is `off` (Clarification C — explicit):** the gate conditions the *stable-pointer source kind*, not the wallet. While `GY_CLAIMS_ACTIONABILITY_GATE = off`, **every** wallet using the stable-pointer source — ordinary LP holders included, not only Salvor watchlist wallets — receives `preparedClaim = null` with the gate note. **Who is affected:** all users whose claim flow runs through the Console's stable-pointer path; users of other source kinds are unaffected (their actionability rules are unchanged). **Why necessary:** the same wiring repair that makes the stable-pointer source reachable makes it capable of serving a prepared claim instruction to an inventory wallet; server-side suppression (D6-5) does not exist yet at that point, so the only fail-closed ordering is to make the source temporarily non-actionable for everyone (§18.2). **Owner authorization:** this temporary global degradation is part of owner decision D6-OD-13 — the owner approves the release sequence *knowing* ordinary-user claim preparation is suspended between D6-1 and gate activation; it is never slipped in silently. **Communication:** release notes and the in-product gate note name the affected flow explicitly; the Console banner states that stable-pointer claim preparation is temporarily disabled pending the Salvor-suppression deployment. **Release sequencing:** D6-1 (gate off) → D6-2…D6-4 → D6-5 (suppression live, acceptance tests pass) → owner-authorized gate activation (D6-OD-13) restores ordinary-user claims. **Rollback:** reverting D6-1 returns the system to today's honest `missing` envelope (v1.1 rule); a post-activation rollback of the gate re-suspends stable-pointer actionability — always safe, never unsafe. **Restoration safety:** ordinary-user claims resume only under the four §14.5 activation conditions, verified by the D6-A-6.2 path before the owner authorizes the flip.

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
| `src/lib/gy/d6/health.ts` (new) | Out-of-band webhook, dead-man's-switch ping, store-unavailable detection, recovery notices (§12.8) | D6-3/D6-4 |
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
| 5 | Claim lands between runs | Detection latency is a measured budget, not a promise (§12.1, F11); per-transition latency recorded; budget-exceeded alarm; outage behavior explicit and visible (§12.8) |
| 6 | Inventory invented or "completed" by engineering | §7: owner-verified commit, attestation, duplicate/malformed rejection; engineering cannot amend |
| 7 | Approval forgery (digest replay) | §7.2: verification binds digest **and** verified owner commit **and** decision reference; unverifiable ⇒ fail closed |
| 8 | Sink-bearing artifact treated as authoritative pre-D5-acceptance | §11.5 gate: `d5-gated` ⇒ `unverified`; claim detection unaffected (F1) |
| 9 | Suppression treated as prevention | §1.3/§14 copy contract |
| 10 | Route fix activates claim preparation pre-suppression | §14.5 actionability gate; intermediate-state tests (D6-A-6.1–6.4) |
| 11 | Zero-amount claim misread as "not really claimed" | §8.4: amount is never an existence condition; anomalies are separate |
| 12 | DB outage during monitoring | Store-unavailable detection + OOB webhook + dead-man's switch (§12.8, F12); claim-evidence observation continues read-only with OOB claim alerts; retrospective event row on recovery |
| 13 | Alert channel down | Fallback channel + heartbeat; delivery failure alerted (§12.5) |
| 14 | Observation history tampering | Append-only + RESTRICT FKs + least-privilege roles; acked alerts immutable |
| 15 | GitHub stable pointer unavailable | Resolver failure ⇒ reconciliation degraded; **claim evidence unaffected** (F1); alert per policy |
| 16 | RPC provider disagreement | Durable disagreement evidence + positive claim evidence preserved + independent claim-evidence and disagreement alerts (§9.4, F19) |
| 17 | Concurrent scheduled + on-demand run on the same wallet | Per-wallet advisory-lock serialization + post-lock re-read (§13.3, F16); no conflicting transitions |
| 18 | Retention deletes needed evidence | Child-first deletion with the full `NOT EXISTS` FK graph (§13.4, F17); negative test proves impossibility |
| 19 | Secondary provider on wrong cluster / identity change | Every-run genesis verification (§9.8, F18); fail-closed exclusion + alert |
| 20 | Both providers stale in agreement (common-mode staleness, F22) | Declared residual risk — not excluded by this architecture (§9.3); owner-accepted assurance level (D6-OD-23); mitigated operationally by provider-independence evidence (§10.7), slot-monotonicity review, and scoped language in every D6-facing document |
| 21 | All external alert-delivery paths down (both delivery channels unavailable, F12-C) | §12.8 delivery-failure hierarchy: retry → failover to the evidenced-independent secondary → durable **external** spool with scheduled retry/escalation → recovery replay + summaries; total-failure visibility is a declared, owner-accepted limitation (D6-OD-22/24–27), never a claimed guarantee; heartbeats are liveness only and never reported as delivery |
| 22 | Event spool unavailable, full, or corrupt (F12-C v1.4) | Events stay `created` (never assumed persisted); `spool-overflow`/`spool-corruption` events surface through any remaining path; corrupt records quarantined and counted in recovery summaries; eviction policy owner-approved — critical events never evicted for capacity; residual invisibility declared, not hidden (D6-OD-25/26) |
| 23 | Provider rate limits / capacity exceeded (F13-C v1.4) | §19.3 backpressure order: wallet concurrency reduced first, artifact-reconciliation requests deferred second, claim-evidence reads never silently skipped; rate-limited evidence is incomplete evidence ⇒ `unverified`, never authoritative; configuration validation fails closed below the §19.1 envelope |
| 24 | Clock domains conflated (host offset / validator offset, F24 v1.4) | §12.9: host offset measured reproducibly against NTP with recorded uncertainty; validator offset declared unverified assumption; claim-to-observation interval never used as skew evidence; anomalous `claimed_at_ts` ⇒ interval unknown + anomaly alert; indeterminate reporting instead of fabricated pass/fail |
| 25 | Interval direction/unit errors; a cross-domain difference reported as verified elapsed time (F26 v1.5) | §12.9: end-minus-start definitions with named start/end events and time sources; on-chain seconds → milliseconds via one shared library function before subtraction; measured/provisional/indeterminate/unknown outcome taxonomy; reversed intervals classified anomalous and excluded from reporting; host NTP explicitly scoped to host-vs-reference measurement and never used as a validator-clock bound; missing/anomalous time data never imputed as zero |
| 26 | Concurrent-run limits misread as independent caps; undefined §19.3 variables (F27 v1.5) | §19.3: `max_concurrent_runs` defined as the global cap across run kinds (proposed 2) with per-kind sub-caps (scheduled 1, on-demand 2); configuration validation requires global ≤ sum of sub-caps and fails closed; per-provider peak request rate derived from workers, retries, overlap, and shared probes; the provider rate-limit unit/window recorded as an owner input (D6-OD-31); daily quota never treated as per-second capacity evidence |
| 27 | Delivery replay after a crash re-processed by the destination; exactly-once overclaim (F28 v1.5) | §12.8: at-least-once contract chosen for the generic pipeline; crash-after-acknowledgment/before-spool-completion window specified; duplicates detected and represented (`duplicate_delivery_count`); exactly-once claimed only for owner-approved destinations with proven, tested idempotency-key support (D6-OD-30), fail-closed degradation otherwise; internal spool idempotency never presented as destination-side idempotency |
| 28 | An illegal event-state transition recorded or reported (F29 v1.5) | §12.8 permitted-transition table enforced by the writer (prohibited transitions rejected, not merely undocumented); `event_state_history` persists the audit trail; terminal states are immutable; tests assert prohibited transitions are rejected, not merely that status strings exist |

---

## 17. Acceptance test matrix

Every row is a required automated test before its PR merges; (u) = unit/mock, (i) = integration fixture (local validator or recorded-RPC replay), (o) = ops drill. Test IDs are referenced by the traceability matrix (Appendix C).

**Execution-status rule (v1.4):** every acceptance test in this matrix — including every row added before v1.4 — carries exactly one of three statuses: **proposed** (specified here, not yet implemented), **implemented** (exists in the test suite, not yet executed against the target), or **executed** (run with recorded evidence referenced by id). As of this revision **every row is `proposed`**: no implementation exists and no test has been executed. No row may be reported as passing, and no finding may be marked operationally resolved, until its rows reach `executed` with recorded evidence. The four suites (§17.15–§17.18) carry the status explicitly in a `Status` column; all earlier rows are `proposed` by the blanket statement above and their status must be tracked in the implementing repository's test manifest from D6-0 onward.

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
| D6-A-1.12 | Rotation removes a wallet that has historical claim evidence (F14 matrix row 9) | history preserved; new version stops observing; no reclassification of the past; rotation note on the version | inv + obs + tr | info | — |
| D6-A-1.13 | Non-inventory wallet (never in any inventory version) is not observed (F14 row 8) | no read scheduled; no classification; no watchlist row | — | — | yes (scope boundary) |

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
| D6-A-3.11 (rewritten, F15) | **Genuinely lagging provider**: secondary's finalized-head probe is > tolerance behind the primary's probe while its own batch passes `minContextSlot` (the scenario v1.1's tautological check could not detect) | secondary marked `provider-freshness-suspect`; its observations **provisional**; no authoritative dual-provider classification; `head_lag` persisted in run `provider_freshness` | run row + obs (provisional) | high | yes |
| D6-A-3.12 | Provider lacks batched reads (separate calls) | `batch_shared_context=false`; evidence **provisional**; `rpc-batch-unavailable` reason | obs | degraded | yes |
| D6-A-3.13 | Cross-request atomicity not implied (negative test) | docs/tests assert reference slot and batch are separate requests; no code path treats them as one snapshot | — | — | — |
| D6-A-3.14 | Valid ClaimRecord with `amount_lamports = 0` | **`record-present` ⇒ `claimed`**; no anomaly | obs + tr + critical alert | critical | — |
| D6-A-3.15 | Anomalous record fields (e.g., amount > registry total) | `claimed` preserved + `record_anomaly=true` + warning alert for review | obs (anomaly flags) | warning | — |
| D6-A-3.16 | ClaimRecord absent, registry absent (`no-claim-record`) | `unverified` (`registry-absent`) — never unclaimed | obs | high | yes |
| D6-A-3.17 | Wrong cluster endpoint / account owner ≠ GraveVault program | run abort / `program-mismatch` | run + obs | critical | yes |
| D6-A-3.18 | Wrong AMM identity (artifact ≠ chain-read registry field) | reconciliation `mismatch` (`program-mismatch`) | obs | identity | yes |
| D6-A-3.19 | Observation changes between runs | transition with both observations' full context | tr + alert on →claimed | critical | — |
| D6-A-3.20 | claimed → record-absent (impossible; identity fault) | `unverified`; **no downgrade transition**; claimed preserved | obs + run | critical | yes |
| D6-A-3.21 | Secondary head lag within tolerance (negative of 3.11) | both providers freshness-eligible; authoritative agreement possible | run row | — | — |
| D6-A-3.22 | Provider head moves backwards across runs (slot regression, F15) | `provider-freshness-suspect` + operator review | run `provider_freshness` | high | yes |
| D6-A-3.23 | Secondary `getGenesisHash` ≠ cluster-table entry (F18) | secondary excluded; its rows provisional; no authoritative classification this run | run + obs | `provider-identity-failure` (high) | yes |
| D6-A-3.24 | Secondary genesis differs from its own previously recorded value (F18) | critical; excluded from authoritative use until operator re-enable; prior observations preserved | run + obs | critical | yes |
| D6-A-3.25 | Secondary genesis check unavailable at run start (F18) | secondary provisional this run | run row | warning | yes |
| D6-A-3.26 | Negative: an authoritative classification composed from a provider's evidence without that provider's same-run genesis check | impossible by construction; composer refuses; test asserts no authoritative row lacks the check | — | — | yes |
| D6-A-3.27 | Primary validated `record-present` + secondary `record-absent` at finalized (F19) | positive evidence **persisted in full**; claim-evidence alert (high) **and** disagreement alert (separate rows); classification `unverified`; no transition yet | obs ×2 + cls + 2 alerts | high ×2 | no suppression |
| D6-A-3.28 | Both providers agree `record-present` at finalized (F19) | authoritative `claimed` + transition + critical alert | obs ×2 + tr + alert | critical | — |
| D6-A-3.29 | Disagreement resolves to record-present on the next run (F19) | `claimed` authoritative; transition recorded with resolution context; earlier `unverified` rows intact | tr + alert | critical | — |

### 17.4 Persistence and scheduler (F4, F5)

| ID | Case | Expected | Persist | Alert | FC |
| --- | --- | --- | --- | --- | --- |
| D6-A-4.1 | Duplicate scheduled run (same run_key) | second worker no-ops on unique constraint | — | — | — |
| D6-A-4.2 | Scheduled and on-demand run in same minute | **no collision** (kind-prefixed keys); both recorded | — | — | — |
| D6-A-4.3 | Multiple observations per wallet per run (2 providers × retries) | all rows persist; composer selects governing evidence | — | — | — |
| D6-A-4.4 | Concurrent workers | constraint-serialized; no duplicate/conflicting transitions | — | — | yes |
| D6-A-4.5 | Failed read stored honestly | `response_status`/`error_code` recorded; no falsified NULLs-as-values | — | — | yes |
| D6-A-4.6 | Provisional classification cannot source a transition | writer refuses; test asserts no transition row exists from provisional cls | — | — | yes |
| D6-A-4.7 | Disagreement evidence durable | `disagreement=true` + detail retained | — | high | yes |
| D6-A-4.8 | Partial write (crash mid-transaction) | rollback; no orphan obs/cls/tr/alert | — | — | yes |
| D6-A-4.9 | Retention of unreferenced rows (past 180 d) | archived then deleted (Tier 3); FKs intact | — | — | — |
| D6-A-4.10 | Retention with referenced rows (transition evidence) | **pinned rows survive**; deletion skipped; job does not fail | — | — | yes |
| D6-A-4.11 | Retention job FK-safety (negative test) | any orphan-producing path is impossible (`RESTRICT`); job completes on a transition-heavy dataset | — | — | yes |
| D6-A-4.12 | Database outage | runs fail `retry-exhausted`; no silent monitoring | — | escalation + heartbeat | yes |
| D6-A-4.13 | Recovery after outage | resume marker; coverage-gap alert if budget exceeded | — | yes | — |
| D6-A-4.14 | Retry exhaustion | outcome recorded; states unverified | — | yes | yes |
| D6-A-4.15 | Duplicate claim event | alert dedup by `alert_key` | — | one alert | — |
| D6-A-4.16 | Scheduler heartbeat missed | high alert | — | yes | yes |
| D6-A-4.17 | Scheduled and on-demand runs process the same wallet concurrently (F16) | serialized by the wallet lock; post-lock re-read; history consistent; **no conflicting transitions** | obs ×2 + cls ×2 + ≤ 1 transition | — | yes |
| D6-A-4.18 | Overlapping duplicate on-demand requests for the same wallet (F16) | idempotent: same classification ⇒ no duplicate transition; duplicate run keys no-op | obs + cls | — | yes |
| D6-A-4.19 | Crash between lock acquisition and commit (F16) | transaction-scoped lock released on rollback; no orphaned locks; no partial wallet state | — | — | yes |
| D6-A-4.20 | Store unavailable: OOB drill (F12) | `store-unavailable` webhook fires without any DB write; claim-evidence observation continues read-only; OOB claim alert if a validated record is present | OOB event (no DB row) | critical via OOB | yes |
| D6-A-4.21 | Recovery after store outage (F12) | OOB recovery notice + retrospective `store-unavailable` alert row + gap analysis | alert row + run rows | — | — |
| D6-A-4.22 | Runner dead/hung: dead-man's-switch drill (F12) | external monitor alerts within ~2 cadence periods of missing pings | external | high | yes |
| D6-A-4.23 | Quiet system vs failed monitor (F12) | quiet: heartbeats present, no events; failed: heartbeat gap alerts; operators can always distinguish the two | external + store | — | — |
| D6-A-4.24 | Alert record created but delivery fails (F12) | `delivery_status` stays `failed` until channel acknowledgment; fallback + OOB escalation; a created record is never reported as delivered | alert row | delivery-failure | yes |
| D6-A-4.25 | Retention deletes unpinned monitor runs child-first (F17) | observations → classifications → run; archive export precedes deletion; FKs intact | archive + deletion log | — | — |
| D6-A-4.26 | Retention vs. referenced evidence (negative, F17) | a run/observation/classification still referenced by a transition or alert **survives**; deletion skipped; job completes | — | — | yes |
| D6-A-4.27 | Full-lifecycle retention drill on a transition-heavy dataset (F17) | no orphan-producing path reachable (`RESTRICT`); the §13.4 invariant holds end-to-end | — | — | yes |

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

### 17.7 Membership × leaf × record decision matrix (F14)

| ID | Case (§8.6 row) | Expected | FC |
| --- | --- | --- | --- |
| D6-A-7.1 | Row 1: in + leaf + record | `claimed` authoritative; critical alert | — |
| D6-A-7.2 | Row 2: in + leaf + no record, dual agreement | `confirmed-unclaimed` | — |
| D6-A-7.3 | Row 3: in + **no leaf** + record | **`claimed` preserved** + `record-without-leaf-anomaly` warning; never hidden | yes |
| D6-A-7.4 | Row 4: in + no leaf + no record | `wallet-without-leaf` | — |
| D6-A-7.5 | Row 5: in + artifact degraded + record | **`claimed` preserved** + degraded banner (F1 × F14 joint) | yes |
| D6-A-7.6 | Row 6: in + artifact degraded + no record | `unverified` (artifact reason); never `confirmed-unclaimed` | yes |
| D6-A-7.7 | Rows 9–10: rotation edges | history immutable; `inventory_id` preserved per observation; no retroactive states | yes |
| D6-A-7.8 | Row 8: non-inventory wallet | never observed, never classified (negative test) | yes |

### 17.8 Detection latency, health, and cost (F11, F12, F13)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-8.1 | Normal-operation latency (u/i) | end-to-end M5 (`claimed_at_ts` → `delivered_at`, §12.9) within the 9-minute healthy-operation objective on fixtures; per-interval metrics M1–M4 recorded; no budget alarm | — |
| D6-A-8.2 | Delayed finalization (provider serves a stale head) | reads rejected `rpc-stale-context`; detection deferred, never falsified; alert on persistence | yes |
| D6-A-8.3 | Scheduler delay (tick → start > 60 s) | measured in run rows; sustained delay ⇒ `latency-budget-exceeded` warning | — |
| D6-A-8.4 | RPC failure + recovery (u/i) | retry ladder recorded; exhausted run defers detection visibly; coverage-gap alert on recovery | yes |
| D6-A-8.5 | Full outage (store + RPC + scheduler, o-drill) | no detection guarantee — but the store-unavailable OOB alert, the dead-man's switch, and the recovery notices all fire; **the outage is visible, never silent** (F11+F12 joint) | yes |
| D6-A-8.6 | Cost-arithmetic regression (F13, u) | request-count instrumentation matches the §19.1 formulas (per-attempt, per-run, per-day, per-wallet, per-provider, retry-inclusive); drift ⇒ build failure. The full operating-envelope test set is §17.16 (D6-A-16.1–16.14) | — |
### 17.9 Advisory-lock key and observation ordering (F20)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-9.1 | Lock-key mapping determinism (u) | for a fixed wallet, the SHA-256 / first-8-bytes / signed-int64 derivation returns the same key on every call, in every process; the input is the decoded 32 bytes, never the base58 string | — |
| D6-A-9.2 | Hash-collision safety (u) | two distinct wallets forced to the same 64-bit key serialize (one waits); both complete; no correctness violation — a collision at most adds latency between unrelated wallets | — |
| D6-A-9.3 | Concurrent scheduled + on-demand runs on the same wallet (i) | serialized by the wallet lock; post-lock re-read sees the committed classification; history consistent; no conflicting transitions | yes |
| D6-A-9.4 | Older-slot observation arriving after a newer accepted one (i) | persisted but `context_stale = true`; excluded from composition; no transition; warning alert if it would have changed the state | yes |
| D6-A-9.5 | Equal-slot retries (i) | idempotent: same evidence at the same slot ⇒ same classification, no duplicate transition | — |
| D6-A-9.6 | Missing or provisional context (i) | NULL `context_slot` or provisional evidence class can never source an authoritative transition | yes |
| D6-A-9.7 | Transaction failure under lock (i) | rollback releases the transaction-scoped lock; no partial wallet state; a concurrent writer proceeds | yes |
| D6-A-9.8 | Delayed run reading an older context (i) | accepted authoritative history never moves backwards across runs; only stale-marked rows are added | yes |

### 17.10 Retention lifecycle end-to-end (F21)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-10.1 | Full-lifecycle drill on a transition-heavy dataset (i) | expired transitions and alerts archive → verify → delete; previously pinned classifications become unpinned and are then archived/deleted; observations and runs follow; inventory-version references (TEXT, non-pinning) verified intact; every step logged in `d6_retention_log`; no orphaned rows, no evidence loss | — |
| D6-A-10.2 | Archive verification failure (negative) | corrupted archive ⇒ deletion skipped; rows stay pinned; `retention-archival-failure` alert; retry next cycle | yes |
| D6-A-10.3 | Partial archival failure mid-batch | batch transaction aborted atomically; no half-deleted batch; failure recorded; job resumable and monotonic | yes |
| D6-A-10.4 | Referenced evidence survives (negative) | classifications/observations/runs still referenced by surviving (unexpired) transitions/alerts are never deleted, even past their nominal period; policy documented in §13.4 | yes |
| D6-A-10.5 | Recovery after an interrupted retention job | restart resumes from the last `d6_retention_log` batch entry; no double-deletion (log-checked); no archive conflict | — |
| D6-A-10.6 | Post-deletion audit trail | every deleted batch is queryable from the archive (manifest + checksums) and `d6_retention_log`; "what happened to row X" is always answerable | — |

### 17.11 Freshness properties, common-mode staleness, provider independence (F22)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-11.1 | Both providers report the same stale finalized head (i) | `head_lag = 0`; no relative-divergence alert; **no absolute-freshness claim is possible or made**; classification authority stays scoped per §9.3; the test asserts no code path claims network freshness | — |
| D6-A-11.2 | Providers report divergent heads beyond tolerance (i) | lagging provider freshness-suspect ⇒ provisional; §9.3 behavior (D6-A-3.11) | yes |
| D6-A-11.3 | Two endpoint configurations backed by the same provider infrastructure (i) | loader detects via independence records naming the same organization ⇒ dual-provider policy degrades to primary-only-provisional; high-priority configuration alert | yes |
| D6-A-11.4 | Provider-independence evidence missing (i) | `GY_D6_PROVIDER_INDEPENDENCE_REF` absent/unresolvable ⇒ fail closed: secondary not authoritative; all evidence provisional | yes |
| D6-A-11.5 | Independent freshness anchor unavailable (i) | documented steady state: the design fabricates no anchor; `freshness_assurance = 'relative-only'` recorded on every run row | — |
| D6-A-11.6 | Freshness anchor stale (i) | N/A by design (no anchor is introduced); negative test asserts no anchor-dependent code path exists (guards against future drift) | — |
| D6-A-11.7 | One provider healthy, one stale (i) | stale provider provisional; the healthy provider's positive evidence still preserved/alerted (§9.4); no authoritative absence classification | yes |
| D6-A-11.8 | Both providers recover after a common-mode stale period (i) | heads re-enter tolerance; evidence returns to authoritative eligibility; recovery notice; run rows record the stale window | — |

### 17.12 Inventory membership and claim-detection scope (F23)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-12.1 | In-scope wallet, artifact leaf missing, positive ClaimRecord (Case A) | observed; `claimed` preserved + critical alert; reconciliation degraded separately (matrix rows 3/5) | yes (no suppression) |
| D6-A-12.2 | In-scope wallet, artifact leaf missing, no ClaimRecord (Case A) | `unverified` (anti-inference rule); never `confirmed-unclaimed` | yes |
| D6-A-12.3 | Wallet removed by rotation after a prior positive claim (Case B) | history immutable; monitoring stops; claim and alerts intact; rotation note recorded | — |
| D6-A-12.4 | Wallet removed by rotation while still unclaimed (Case B) | last state remains historical; no new observations; no retroactive reclassification | — |
| D6-A-12.5 | Wallet reintroduced in a later inventory version (Case B) | observation resumes; no retroactive states; the blind window (unmonitored period) is auditable from rotation notes + run gaps | — |
| D6-A-12.6 | Wallet never in any approved inventory (Case C) | never observed; no classification; no watchlist row; no coverage claim about it | yes (scope boundary) |
| D6-A-12.7 | Completeness attestation missing/withdrawn (Case C guard) | coverage reported `coverage-attestation-uncertain`; no "all Salvor wallets monitored" claim anywhere | yes |

### 17.13 Detection-to-alert latency measurement (F24)

| ID | Case | Expected | FC |
| --- | --- | --- | --- |
| D6-A-13.1 | M1 claim → first observation calculation (u/i) | uses the on-chain `claimed_at_ts` decoded from the record; interval recorded; anomalous timestamp ⇒ unknown (NULL), never imputed | — |
| D6-A-13.2 | M2 observation → detection (u) | `composed_at` − governing `observed_at` within budget on fixtures | — |
| D6-A-13.3 | M3 detection → alert creation (u) | `created_at` − `composed_at` recorded on the claim alert | — |
| D6-A-13.4 | M4 delivery acknowledgment (u/i) | `delivered_at` set only on channel 2xx; a PostgreSQL insert or an initiated-but-unacknowledged webhook never sets it | yes |
| D6-A-13.5 | Delayed finalization (i) | reads rejected `rpc-stale-context`; detection deferred, never falsified; latency report shows the delay | yes |
| D6-A-13.6 | Delayed scheduler execution (u) | pickup delay measured; sustained delay ⇒ budget alarm naming the interval | — |
| D6-A-13.7 | RPC retry ladder (i) | retry time appears in M1/M2; exhausted run defers detection visibly | yes |
| D6-A-13.8 | Alert-channel delay / delivery failure (i) | M4 grows or `delivered_at` stays NULL with `delivery_status = 'failed'`; fallback + OOB escalation per the §12.8 hierarchy; never reported as delivered | yes |
| D6-A-13.9 | Claim-timestamp anomaly / clock integrity (u) | `claimed_at_ts` later than host wall clock beyond the NTP-bounded uncertainty + processing floor ⇒ `claim-timestamp-anomaly` flag + warning; affected interval **unknown**; **not** reported as a skew measurement (the v1.3 wording corrected per F24 v1.4; the full clock-measurement suite is §17.17) | — |
| D6-A-13.10 | End-to-end healthy-operation budget (i) | M5 (`claimed_at_ts` → `delivered_at`) within the 9-minute objective on fixtures; the metric demonstrably covers detection-to-delivery (the v1.2 metric's blind spot) | — |
| D6-A-13.11 | Outage condition (o-drill) | no end-to-end guarantee; outage visible via the §12.8 mechanisms; latency report marks the window unbounded | yes |

### 17.14 Symmetric positive-claim-evidence matrix (F25)

Expected columns: E = evidence retained; A(c) = claim-evidence alert; A(d) = disagreement/fault alert; C = classification; T = transition permitted; R = reconciliation handled separately.

| ID | Scenario | E | A(c) | A(d) | C | T | R |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D6-A-14.1 | Primary record-present; secondary record-absent (the v1.2 D6-A-3.27 case) | positive persisted in full | yes (high) | yes | unverified | no | separate |
| D6-A-14.2 | Secondary record-present; primary record-absent | positive persisted in full | yes (high) | yes | unverified | no | separate |
| D6-A-14.3 | Primary record-present; secondary unavailable | positive persisted in full | yes (high) | yes (provider fault) | unverified | no | separate |
| D6-A-14.4 | Secondary record-present; primary unavailable | positive persisted in full | yes (high) | yes (provider fault) | unverified | no | separate |
| D6-A-14.5 | Primary record-present; secondary freshness-suspect | positive persisted in full | yes (high) | yes (freshness) | unverified | no | separate |
| D6-A-14.6 | Secondary record-present; primary freshness-suspect | positive persisted in full | yes (high) | yes (freshness) | unverified | no | separate |
| D6-A-14.7 | Both providers record-present at finalized | both persisted | critical (authoritative) | no | **claimed (authoritative)** | yes | separate |
| D6-A-14.8 | Both record-absent, agreeing, artifact verified | both persisted | per config | no | confirmed-unclaimed (authoritative) | yes | separate |
| D6-A-14.9 | Both providers unavailable | none (failure rows only) | no | yes (provider fault) | unverified | no | separate |
| D6-A-14.10 | Positive evidence + invalid artifact | positive persisted in full | yes | no | claimed (F1: artifact failure never suppresses) | yes | degraded with reason |
| D6-A-14.11 | Positive evidence + wallet in scope but leaf absent from artifact (F23 Case A × F25) | positive persisted in full | yes | no | claimed + `record-without-leaf-anomaly` | yes | degraded with reason |

Every row asserts the direction-independent principle (§9.4): retention and alerting of validated positive evidence do not depend on which provider holds it or on the other provider's state; agreement governs only classification authority and transition permission.

### 17.15 Event delivery, independence, and spool durability (F12-C, v1.4)

Columns: Setup = fixture/drill preconditions; State = expected event-delivery state machine outcome; Alert = expected alerting; Fail = failure behavior if the system deviates. Every row is **proposed (not implemented)**; expected values are requirements, not results.

| ID | Case | Setup | Expected state | Expected alerting | Failure behavior | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D6-A-15.1 | Primary event channel unavailable; secondary succeeds | Primary webhook returns timeouts; secondary configured, validated independent, healthy | Event state `delivery-attempted` (primary) → `failed` → spool write → failover attempt on secondary → `acknowledged` on secondary with `delivery_ack_kind = 'http-2xx'` and `delivered_at` set only at secondary ack; `delivery_attempts` ≥ 2 | Delivery-failure notice (informational) naming the primary failure; **no** claim that the primary delivered | If the secondary is wrongly skipped, or `delivered_at` set at primary initiation, the test fails | proposed (not implemented) |
| D6-A-15.2 | Primary and secondary both unavailable | Both channels fail (timeout/error/no-ack) | Event `persisted` in the durable external spool; state `retrying` per the §12.8 schedule; dead-man's-switch pings continue (liveness only, reported as liveness) | Escalation per the retry schedule; recovery summary on restoration; **no** delivered claim while unacknowledged | Any silent drop, or a "delivered" status without channel acknowledgment, fails the test | proposed (not implemented) |
| D6-A-15.3 | Primary and secondary share a provider or failure domain | Configure two webhook URLs fronting the same ops platform (same organization, same credential scope); independence evidence names one organization | Configuration validation **rejects** the independence claim at startup: secondary marked non-qualified, delivery degrades primary-only with `delivery_visibility = 'degraded'`, standing critical configuration alert; behavior then follows D6-A-15.2 semantics for primary failures | Critical configuration alert; persists until re-configured or owner-accepted single-path (D6-OD-27) | Loader accepting same-organization independence evidence fails the test | proposed (not implemented) |
| D6-A-15.4 | Runner restart after an event is durably spooled | Spool an event (`persisted`), terminate the runner process, start a new instance | New instance resumes from the spool keyed by event id; event re-attempted per schedule exactly once per slot; no duplicate spool entry; no lost event | Unchanged for the event; recovery notice at startup | Re-spawning a duplicate event id, skipping the event, or rebuilding delivery state from in-memory data fails the test | proposed (not implemented) |
| D6-A-15.5 | Host replacement after an event is durably spooled | Spool an event; simulate host/instance loss (stateful volume detached) and provision a replacement runner | Replacement runner recovers the event from the **external** spool and delivers it with original timestamp preserved; delivery timeline shows the host gap | Recovery notice + retrospective summary naming the host-replacement window | If the event is lost with the host, the test proves the spool mechanism violates §12.8 durability and fails | proposed (not implemented) |
| D6-A-15.6 | Spool persistence unavailable | Spool storage unreachable at event creation | Event remains `created` (**not** `persisted` — acknowledged-write semantics); limitation surfaced through any remaining delivery path; recorded for the recovery summary | Spool-unavailable warning/critical through any path that remains; declared visibility limitation, never hidden | Any code path marking the event `persisted` without an acknowledged write fails the test | proposed (not implemented) |
| D6-A-15.7 | Spool full or quota exceeded | Fill the spool to its owner-approved capacity; create a new event | `spool-overflow` event raised through whatever path remains; **critical** events never evicted; eviction of low-priority events only per the owner-approved policy (D6-OD-26); overflow counted in the recovery summary | `spool-overflow` alert | Silent eviction of critical events, silent refusal without an overflow event, or unbounded growth past capacity fails the test | proposed (not implemented) |
| D6-A-15.8 | Spool corruption or failed integrity verification | Corrupt one spool record's payload/checksum | Record quarantined on read; `spool-corruption` alert; event excluded from replay until operator action; remaining records replay normally; corruption counted in the recovery summary | `spool-corruption` alert with record id | Corrupt payload replayed blind, silently dropped, or counted delivered fails the test | proposed (not implemented) |
| D6-A-15.9 | Replay does not lose the event; duplicates are disclosed, not assumed away (F28-rewritten) | Deliver the same event id twice (replay after a crash between channel ack and spool deletion) against a **generic** destination with no proven idempotency capability | The event id travels in the payload for correlation; spool deletion occurs only after confirmed delivery + grace window; no lost event; the destination **may** process the event twice — the store records `duplicate_delivery_count ≥ 1` and reports disclose the duplicate honestly; exactly-once is **not** asserted for this destination | Delivery-correlation notice naming the event id | Deletion before confirmed delivery, a lost event, or any report claiming exactly-once for a generic destination fails the test | proposed (not implemented) |
| D6-A-15.10 | Recovery replays undelivered events in the defined order | Spool events E1 (t0), E2 (t1), E3 (t2); restore the delivery path | Replay order E1 → E2 → E3 with **original timestamps** preserved in payloads; retrospective summary lists all three with per-event outcomes | Recovery summary row in `d6_alerts` + replayed events delivered with `recovered-replayed` state | Out-of-order replay, rewritten timestamps, or a missing summary fails the test | proposed (not implemented) |
| D6-A-15.11 | Dead-man's switch detects runner death independently of event delivery | Kill the runner while an event sits undelivered in the spool (delivery paths intentionally down) | External monitor fires on the heartbeat gap (> 2 cadence periods) **independently** of any event delivery; the spooled event remains `retrying`/`escalated` — the liveness alert is not counted as its delivery | Dead-man's-switch alert (external infra); no event-delivery claim | Any code path marking the spooled event delivered because the liveness monitor fired fails the test | proposed (not implemented) |
| D6-A-15.12 | Heartbeats continue while event delivery is broken; the event is never falsely reported delivered | Runner alive and pinging every tick; both delivery paths failing; one event undelivered | Heartbeat stream uninterrupted **and** the event remains `retrying`/`escalated` with `delivered_at` NULL; every status surface reports the event undelivered; the two facts are never conflated | Escalation alerts per schedule | Any report, field, or log representing the event as delivered on the strength of continued heartbeats fails the test | proposed (not implemented) |
| D6-A-15.13 | All configured delivery paths fail; the visibility limitation is reported honestly | Both channels down and the spool persistence mechanism also unavailable | Event remains `created`; the limitation (`delivery_visibility` limitation state) is surfaced through any remaining channel and, if none remains, recorded for the recovery summary; the honest-visibility statement of §12.8 row 5 applies — declared residual limitation, never claimed otherwise | Limitation surfacing per §12.8; recovery summary after restoration | Any claim of guaranteed visibility, or a silently swallowed event, fails the test | proposed (not implemented) |
| D6-A-15.14 | Human acknowledgment is not inferred from machine-level delivery acknowledgment | Deliver an event with HTTP 2xx; do not acknowledge it in the operator UI | `delivery_ack_kind = 'http-2xx'`, `delivered_at` set; `acknowledged_by`/`acknowledged_at` remain NULL; no report, dedup suppression, or escalation cancel treats the 2xx as human acknowledgment | Escalation still applies per §12.5's unacknowledged-critical rule | Any code path or report populating/inferring human acknowledgment from machine acceptance fails the test | proposed (not implemented) |
| D6-A-15.15 | Destination accepts and acknowledges; runner crashes before spool completion is recorded (F28) | Destination returns 2xx; kill the runner between the acknowledgment and the spool-completion write; recover | The event is replayed after recovery (at-least-once); the destination **may** process it a second time; the duplicate is detected and represented (`duplicate_delivery_count ≥ 1`), the event is not lost, and the recovery summary names the window and the replay | Recovery notice + reconciliation summary naming the crash window | A lost event, an unreported duplicate, or a "delivered exactly once" claim for this scenario fails the test | proposed (not implemented) |
| D6-A-15.16 | Replay after acknowledgment against a generic destination (F28) | Replay an event whose original attempt was acknowledged, where the destination exposes no idempotency capability | Behavior is at-least-once: the replay may duplicate at the destination; every status surface represents the event per the §12.8 state machine; no surface claims exactly-once notification for a generic webhook | Duplicate-correlation record by event id | Any code path asserting exactly-once from the UUID alone, or suppressing the duplicate record, fails the test | proposed (not implemented) |
| D6-A-15.17 | Destination supports and honors an idempotency key (Option A, D6-OD-30) | Owner decision recorded approving this destination with **proven** idempotency-key capability (capability verified by tests against the selected actual delivery mechanism, not assumed); the event UUID is transmitted as the idempotency key | Replayed event is suppressed by the destination; exactly-once **notification** is claimable for this destination only; the claim is scoped to destinations with recorded, tested capability | None beyond the original event | Claiming exactly-once without a recorded D6-OD-30 decision and passed capability tests fails | proposed (not implemented) |
| D6-A-15.18 | Destination lacks idempotency while Option A semantics are expected (negative) | Owner has not recorded an approved idempotency-capable destination (or the capability test fails) for this channel | System degrades fail-closed to at-least-once semantics: duplicates possible and disclosed; exactly-once never claimed for this channel; configuration surfaces the capability gap | Configuration notice naming the channel and the missing capability | Any exactly-once claim for this channel, or silent assumption of destination dedup, fails | proposed (not implemented) |
| D6-A-15.19 | Destination idempotency-record retention expires (Option A degradation) | Approved idempotency-capable destination whose idempotency-record retention lapses (retention shorter than the spool replay horizon) | The duplicate-suppression guarantee is no longer claimed across the retention boundary; behavior degrades to at-least-once for replays outside the retention window; the D6-OD-30 record must state the retention and the replay horizon, and the mismatch is surfaced | Configuration warning: retention < replay horizon | An exactly-once claim spanning the expired retention, or an unsurfaced retention/replay-horizon mismatch, fails | proposed (not implemented) |
| D6-A-15.20 | Reconciliation after a crash between destination acknowledgment and spool/store update (F28) | Reproduce the crash window (15.15), then recover; destination exposes an acknowledgment query (or operator evidence); compare destination evidence, spool state, and `d6_alerts` delivery columns | Reconciliation resolves spool-first (the spool is authoritative for undelivered events); discrepancies are recorded, duplicates counted in `duplicate_delivery_count`, and the store-side rows are reconciled from the spool; the reconciliation result appears in the recovery summary | Recovery summary row including the reconciliation outcome | Store rows silently overriding spool state, an unrecorded discrepancy, or an assumed-away duplicate fails the test | proposed (not implemented) |

### 17.16 Arithmetic, capacity envelope, and backpressure (F13-C, v1.4)

Every expected value in this suite is **derived from the §19.1 formulas** (R = 1440/cadence, N = inventory size, A = attempts, C = on-demand cap; per attempt: 4 shared + 2·N per-wallet), never duplicated as unexplained constants; the tests recompute the expected value from the formula in the fixture. Every row is **proposed (not implemented)**.

| ID | Case | Setup | Expected (derived, all providers; per-provider = ÷2 unless noted) | Failure behavior | Status |
| --- | --- | --- | --- | --- | --- |
| D6-A-16.1 | Per-attempt request counts (u) | Instrument the request layer; one run attempt at inventory N | Exactly `4 + 2·N` requests: 2 finalized-head probes + 2 genesis checks (shared) + N batched `getMultipleAccounts` × 2 providers; per provider `2 + N`. No other request types | Any unaccounted request type (diagnostic reads, retries of the probe itself) makes the count assertion fail | proposed (not implemented) |
| D6-A-16.2 | Per-run request counts (u) | One run with A attempts | Exactly `A × (4 + 2·N)` — shared probes re-issued on **every** attempt (D6-A-16.8 isolates the shared accounting) | A run whose attempt 2+ omits probes fails | proposed (not implemented) |
| D6-A-16.3 | Per-day nominal counts (u) | R = 288 (5-min cadence), A = 1, N = 10 | Scheduled/day = `R × (4 + 2·N)` = 6,912; per-wallet/day = `R × 2·A` = 576; shared/day = `R × 4·A` = 1,152 | Drift between instrumentation and formula ⇒ build failure | proposed (not implemented) |
| D6-A-16.4 | Five-attempt retry-inclusive counts (u) | Same fixture, A = 5 forced on every run | Scheduled/day = `5 × R × (4 + 2·N)` = 34,560 (N = 10); shared/day = `R × 4 × 5` = 5,760; per-wallet/day = `R × 2 × 5` = 2,880 — the v1.3 corrected figures re-derived from formulas | Any test value hard-coded without formula derivation fails review | proposed (not implemented) |
| D6-A-16.5 | On-demand cap calculations (u) | C = 60 on-demand runs/day (cap), single wallet, A ∈ {1, 5} | On-demand/day = `C × A × (4 + 2·1)` = 360 (A = 1) / 1,800 (A = 5); on-demand demand is **additional** to scheduled demand | Cap enforcement failing (run 61 succeeds) or miscount fails | proposed (not implemented) |
| D6-A-16.6 | Combined operating-envelope calculations (u) | N = 10, A = 5 scheduled worst + on-demand at cap A = 5 | Combined bounded demand = `5·R·(4+2N) + C·5·6` = 34,560 + 1,800 = 36,360/day; per-provider = 18,180/day. The envelope table (§19.1) is regenerated from formulas and compared | Mismatch between the documented table and recomputed values fails | proposed (not implemented) |
| D6-A-16.7 | Separate primary/secondary provider totals (u) | Same fixture, counters tagged per provider | Each provider carries exactly half: `R × A × (2 + N)` per attempt-day (N = 10, A = 1 ⇒ 3,456/day each nominal; 17,280/day each at A = 5 scheduled worst + 900 on-demand worst = 18,180/day each) | Asymmetric or untagged counting fails | proposed (not implemented) |
| D6-A-16.8 | Shared-probe retry accounting (u) | Force attempt 2 on a run | Attempt 2 re-issues both providers' head probes and genesis checks before evidence is taken; attempt-2 evidence rows carry fresh probe/context values (never attempt 1's probes) | Reuse of attempt-1 probe values for attempt-2 evidence fails (probes stale by retry time, §12.2) | proposed (not implemented) |
| D6-A-16.9 | Rate-limit/backpressure behavior (i) | Provider returns HTTP 429 / rate-limit errors mid-run | §19.3 backpressure order applies (concurrency reduction → artifact-request deferral → claim-evidence priority preserved); affected evidence recorded `rpc-unavailable`/`rate-limited` ⇒ classification `unverified`; **never** authoritative; capacity-insufficient alert at threshold | Any authoritative classification composed from rate-limited/incomplete evidence fails | proposed (not implemented) |
| D6-A-16.10 | Scheduled/on-demand overlap (i, F27-revised) | Trigger an on-demand run during a scheduled run | Both proceed; same-wallet work serializes on the advisory lock (§13.3); provider demand stays within the §19.3 **global** cap `max_concurrent_runs` — a defined variable (proposed 2, global across run kinds; per-kind sub-caps scheduled 1 / on-demand 2) — and the total of concurrently executing runs never exceeds it; run keys never collide (§12.4) | Unbounded parallel request issuance, a colliding run key, or observed concurrency above `max_concurrent_runs` fails | proposed (not implemented) |
| D6-A-16.11 | Retry overlap with the next scheduled tick (i, F27-revised) | Run exhausts its ladder (≈ 15 min) while the next tick fires | Next tick's run starts (new run key); same-wallet processing serializes on the wallet lock; the overlapping demand is bounded by the §19.3 concurrency caps — the **global** cap `max_concurrent_runs` (proposed 2) with per-kind sub-caps (scheduled 1, on-demand 2) — so at most `max_concurrent_runs` runs execute concurrently (2 under the proposed defaults, consistent with the v1.4 expectation now grounded in a defined variable) and the overlap is counted in the envelope check | Unbounded accumulation of concurrent runs, or observed concurrency above `max_concurrent_runs`, fails | proposed (not implemented) |
| D6-A-16.12 | Recovery bursts (i) | Restore a provider after an outage; multiple wallets had pending in-run retries | In-run retries resume sequentially per wallet within the ladder; **no cross-run catch-up exists** (no backfill, §12.3) ⇒ recovery adds no unbounded request burst; the only replay traffic after outages is spooled-event delivery (not RPC) | Any catch-up/backfill RPC behavior fails | proposed (not implemented) |
| D6-A-16.13 | Capacity below the approved envelope fails configuration validation (u) | Configure a capacity limit below the computed combined bounded demand for the approved N and A | Startup validation computes the envelope from formulas and **fails closed**: monitoring halts with a critical configuration alert (per §7.4 semantics); nothing proceeds on under-capacity assumptions | A runner starting on an under-capacity envelope fails | proposed (not implemented) |
| D6-A-16.14 | No authoritative classification from a rate-limited or incomplete evidence set (i, negative) | Any combination of 429s, skipped (deferred) artifact requests, or missing probes in a run | Composition refuses authoritative output: missing probes ⇒ freshness-eligible checks fail (§9.3); rate-limited reads ⇒ `record-unavailable`; result `unverified` with the specific reason; alerts per §12.5 | Any authoritative row produced from incomplete evidence fails | proposed (not implemented) |
| D6-A-16.15 | Combined scheduled/on-demand concurrency under the global cap (i, F27) | One scheduled run executing; on-demand requests arrive up to and beyond the on-demand sub-cap | Admission honors both layers: per-kind sub-caps (scheduled ≤ 1, on-demand ≤ 2, proposed) **and** the global cap `max_concurrent_runs` (proposed 2) — with one scheduled and one on-demand run executing, a second on-demand run is refused/deferred with an explicit rate-limit response (never silently degraded); total concurrent runs never reaches the v1.4-misread 3 | Any state with `max_concurrent_runs + 1` concurrently executing runs, or a silent queue instead of the explicit refusal, fails | proposed (not implemented) |
| D6-A-16.16 | Actual global concurrent-run maximum under stress (i, F27) | Sustained mix of overlapping retry ladders and on-demand requests over multiple ticks | Instrumented concurrency stays ≤ `max_concurrent_runs` at every instant; skipped ticks surface as visible run gaps (never unbounded queues); configuration validation rejects any setting where `max_concurrent_runs` > sum of sub-caps (fail closed) | Observed concurrency exceeding the global cap, or validation accepting an inconsistent configuration, fails | proposed (not implemented) |
| D6-A-16.17 | Maximum concurrent requests per provider at the global cap (u/i, F27) | Global cap reached (2 runs × `max_wallet_concurrency` = 4 workers each, proposed) | Per provider, in-flight requests ≤ derived bound: `max_concurrent_runs × max_wallet_concurrency` in-flight batched reads + in-flight shared probes (≤ 2 per provider per attempt start); the expected value is **computed from the formula** in the fixture, not hard-coded | Observed in-flight requests above the derived bound, or an unexplained hard-coded expectation, fails | proposed (not implemented) |
| D6-A-16.18 | Per-provider requests-per-second at maximum wallet concurrency, inside the provider rate-limit window (u/i, F27) | Maximum wallet concurrency and global run concurrency; provider rate-limit unit/window recorded per D6-OD-31 (e.g., requests per N-second window) | Window demand is derived: per attempt per provider `2 + N` batched reads + 2 shared (probe + genesis); attempts started within the window × concurrent runs; compared against the provider-plan limit recorded in D6-OD-31; the **daily quota is never used as per-second capacity evidence** | An expectation not derived from the formula/window, or a plan check passing on daily-quota evidence alone, fails | proposed (not implemented) |
| D6-A-16.19 | Retry bursts and repeated shared probes inside the rate-limit window (u/i, F27) | A run re-attempts under the ladder (attempt 2, 3) while other runs are active | Each retry re-issues the shared freshness/identity probes (§12.2, D6-A-16.8); the window demand counts `A × (2 + N)` per provider for the retrying run plus the other runs' demand; the burst stays inside the §19.3 backpressure bounds and the §19.1 envelope | A retry omitting shared probes, or window accounting that ignores repeated probes, fails | proposed (not implemented) |
| D6-A-16.20 | Provider rate-limit response and backpressure, with recovery (i, F27) | Provider returns 429 / rate-limit errors inside its window mid-run | §19.3 backpressure order applies (`max_wallet_concurrency` reduced first → artifact requests deferred second → claim-evidence reads fail explicitly as `record-unavailable`/rate-limited, never silently skipped); deferred/refused work is recorded on run rows; recovery resumes at the next tick with no catch-up burst; affected classifications remain `unverified` | An authoritative classification from rate-limited evidence, a silent skip, or an unrecorded deferral fails | proposed (not implemented) |

### 17.17 Clock-offset measurement and latency under uncertainty (F24, v1.4)

Every row states the expected metric and whether a conformant result is **authoritative** (measured with recorded uncertainty inside bounds), **provisional** (measured, flagged, e.g., offset-unverified or clock-step-suspected), or **unknown** (not reportable — never imputed). Every row is **proposed (not implemented)**.

| ID | Case | Setup | Expected metric / result | Status |
| --- | --- | --- | --- | --- |
| D6-A-17.1 | Known positive host clock offset | Fixture host advanced +90 s against the NTP reference set | `clock_offset_estimate_ms ≈ +90,000` (median-of-window, tolerance = recorded uncertainty); `time_reference_status = 'ok'`; host-internal intervals (M2–M4) unaffected in *measurement method*; cross-domain M1/M5 reported raw with the offset context — **authoritative** measurement of the host offset | proposed (not implemented) |
| D6-A-17.2 | Known negative host clock offset | Fixture host behind −90 s | Estimate ≈ −90,000 ms within the recorded bound; same reporting rules as 17.1 — **authoritative** | proposed (not implemented) |
| D6-A-17.3 | Offset estimate within the configured uncertainty bound | Normal host, healthy NTP | `abs(estimate) ≤ clock_offset_uncertainty_ms` and uncertainty ≤ the configured bound (D6-OD-29); M5 reported `raw-measured` — **authoritative**; no budget alarm | proposed (not implemented) |
| D6-A-17.4 | Independent time reference unavailable | All NTP sources unreachable for a run | `clock_offset_estimate_ms` NULL, `time_reference_status = 'unavailable'`; cross-domain intervals flagged `offset-unverified` and reported **provisional** (raw, with flag) — never corrected from stale samples; persistent absence ⇒ `time-reference-degraded` warning | proposed (not implemented) |
| D6-A-17.5 | Time reference shares a failure domain or is not independent | Configure a "reference" that is the runner itself / a source on the same host or failure domain | Startup/independence check marks `time_reference_status = 'non-independent'`; estimates treated as provisional with widened uncertainty; owner single-source acceptance recorded per D6-OD-29 or configuration alert fires — **provisional** at best | proposed (not implemented) |
| D6-A-17.6 | Network delay and response-time uncertainty | Inject symmetric/asymmetric round-trip delay into reference samples | Round-trip/2 added to `clock_offset_uncertainty_ms`; samples with round-trip > 1 s discarded and recorded invalid; asymmetric delay visible in the widened bound — **authoritative** with enlarged uncertainty | proposed (not implemented) |
| D6-A-17.7 | Host clock adjustment during a run | NTP step applied mid-run between observation and composition | M2/M3 recomputed from monotonic segments where possible; otherwise flagged `clock-step-suspected` and reported **provisional**; cross-domain intervals spanning the step flagged; nothing silently mixed | proposed (not implemented) |
| D6-A-17.8 | Host restart between observation and alert delivery | Restart the runner between `observed_at` and `created_at`/`delivered_at` | Monotonic sources reset (never compared across restarts); intervals spanning the restart use wall-clock and are flagged **provisional**; delivery via spool replay carries `recovered-replayed` (§12.8) — never imputed to look continuous | proposed (not implemented) |
| D6-A-17.9 | Missing or anomalous `claimed_at_ts` | Record with undecodable `claimed_at_ts`; separate fixture with future-dated `claimed_at_ts` beyond the anomaly floor | Undecodable ⇒ dependent intervals **unknown** (NULL); future-dated beyond NTP-bounded uncertainty + processing floor ⇒ `claim-timestamp-anomaly` flag + warning, intervals **unknown** — the anomaly is integrity flagging, not skew measurement — **unknown**, never imputed | proposed (not implemented) |
| D6-A-17.10 | Outlier time samples | Inject samples far outside the window median (beyond 3× MAD) | Outliers rejected before the median; rejection recorded in `time_reference_status` detail; estimate stays within bound — **authoritative**; persistent outliers (≥ 3 runs) ⇒ `time-reference-degraded` warning | proposed (not implemented) |
| D6-A-17.11 | Uncertainty large enough to make the 9-minute objective indeterminate | `clock_offset_uncertainty_ms` > smallest stage budget (30 s) or estimate unavailable with an anomaly flagged | M5 reported **indeterminate** for the affected window — no pass/fail verdict, no imputation; the report states which inputs were missing — **unknown** (indeterminate), never a fabricated pass | proposed (not implemented) |
| D6-A-17.12 | Correct reporting of unknown or uncertain latency without fabricated values | Sweep every unknown/uncertain branch (17.4, 17.7–17.9, 17.11) and inspect every latency surface (reports, alerts, `detection_latency_seconds`, `d6_retention_log` archives) | Every surface shows `unknown`/`indeterminate`/`provisional` per the §12.9 model with its reason; no NULL ever replaced by 0 or a guess; every reported M1–M5 value traceable to its run's recorded time-basis fields — **unknown** stays unknown — **authoritative** reporting behavior | proposed (not implemented) |
| D6-A-17.13 | Later observation yields positive M1 (F26) | Fixture: `claimed_at_ts` at t0; first observation at t0 + 300 s | M1 = `observed_at − claimed_at_ts` (end − start) ≈ +300,000 ms within the recorded uncertainty; outcome `measured`; a positive sign is produced by the direction rule, not by sign-flipping — deviation ⇒ test failure: Any negative or zero result for a strictly later observation fails | proposed (not implemented) |
| D6-A-17.14 | Later delivery acknowledgment yields positive M5 (F26) | Fixture: acknowledgment at t0 + 540 s of a claim stamped t0 | M5 = `delivered_at − claimed_at_ts` ≈ +540,000 ms, outcome `measured` (or `provisional` with the offset-unverified flag where applicable); reported as a raw/apparent difference with the unverified-assumption disclosure — deviation ⇒ test failure: A negative, zero, or offset-"corrected" M5 fails | proposed (not implemented) |
| D6-A-17.15 | Seconds-to-milliseconds conversion before subtraction (F26) | Fixture: `claimed_at_ts = 1,700,000,000` (seconds, i64); `observed_at` in epoch ms; both a correct and a deliberately mixed-unit path exercised | The shared conversion function is the only path; correct result ≈ the true interval; the mixed-unit path (subtracting seconds directly from ms) is proven to produce an error of ~999 × claimed_at_ts and is rejected by the writer — the conversion cannot be skipped by any consumer — deviation ⇒ test failure: Any interval computed from mixed units fails | proposed (not implemented) |
| D6-A-17.16 | Reversed interval rejected or classified anomalous (F26) | Fixture: observation recorded before `claimed_at_ts` (stale/context anomaly) | M1 computes negative ⇒ classified `anomalous`: flagged, excluded from latency reports/percentiles, review warning per §8.4-class anomaly handling; never reported as pass/fail and never averaged in — deviation ⇒ test failure: A negative interval entering statistics, or silently sign-flipped, fails | proposed (not implemented) |
| D6-A-17.17 | Raw difference is not represented as verified elapsed time without clock bounds (F26) | Healthy host NTP (small host uncertainty) with the validator offset unverified, as in every real run | M1/M5 surfaces label the value an **apparent/raw timestamp difference under an unverified assumption**; no surface prints "verified elapsed time"; the disclosure accompanies every cross-domain figure — deviation ⇒ test failure: Any cross-domain value reported as verified elapsed time while the validator offset is unbounded fails | proposed (not implemented) |
| D6-A-17.18 | Healthy host NTP with unknown validator-clock offset (F26) | `time_reference_status = 'ok'`, `clock_offset_uncertainty_ms` small; validator offset unknown (always) | M1/M5 outcomes are at best `provisional` (raw, assumption-disclosed); the taxonomy never upgrades them to a verified pass on the strength of host NTP health alone — deviation ⇒ test failure: A `measured`-grade pass verdict on M1/M5 justified solely by host NTP health fails | proposed (not implemented) |
| D6-A-17.19 | Small host uncertainty but unbounded validator uncertainty (F26) | `clock_offset_uncertainty_ms = 5`; validator component unbounded | Reports show the host uncertainty and the unverified validator assumption as **distinct** items; host NTP uncertainty is never used as a validator-clock bound; M1/M5 remain apparent differences — deviation ⇒ test failure: Any report folding the validator component into the host bound, or omitting the assumption flag, fails | proposed (not implemented) |
| D6-A-17.20 | Missing/inconsistent time sources produce the correct provisional/indeterminate/unknown state (F26) | Sweep: missing `observed_at`; missing `delivered_at`; undecodable `claimed_at_ts`; inconsistent pair (observation precedes claim); uncertainty beyond budget | Each case yields exactly the §12.9 outcome: missing/undecodable endpoint ⇒ `unknown` (NULL, never 0); inconsistent pair ⇒ `anomalous` ⇒ `unknown` + review; uncertainty beyond budget ⇒ `indeterminate` (no verdict); offset-unavailable ⇒ `provisional` with flag — deviation ⇒ test failure: Any imputed value, fabricated pass, or misassigned outcome fails | proposed (not implemented) |

### 17.18 Event-delivery state machine — permitted and prohibited transitions (F29, v1.5)

The suite verifies the §12.8 **branching** machine: permitted transitions execute, prohibited transitions are rejected by the writer, and terminal states are immutable — the tests assert transition behavior, not merely the existence of status strings. Every row is **proposed (not implemented)**.

| ID | Case | Setup | Expected result | Status |
| --- | --- | --- | --- | --- |
| D6-A-18.1 | Successful acknowledgment branch | Fresh event; healthy primary channel | `created → persisted → delivery-attempted → acknowledged`; `delivered_at` set at the channel ack; `delivery_ack_kind` per protocol; no further attempts scheduled; state terminal — success | proposed (not implemented) |
| D6-A-18.2 | Failed-attempt/retry branch | Primary returns timeout on attempt 1, succeeds on attempt 2 | `delivery-attempted → failed → retrying → delivery-attempted → acknowledged`; every transition recorded in `event_state_history` with timestamps and actor | proposed (not implemented) |
| D6-A-18.3 | Exhausted retries and escalation | All spool retries fail through the maximum (D6-OD-26) | `retrying → escalated`; standing record surfaced through any remaining path; the state remains recoverable — replay can still succeed | proposed (not implemented) |
| D6-A-18.4 | Successful secondary-channel failover | Primary path fails; evidenced-independent secondary (validated) acknowledges | Overall state `acknowledged` (terminal success) with `delivery_channel = secondary`; the audit trail (`event_state_history`) records the primary failure and the failover; the outcome is not reported as "partially delivered" or as first-attempt primary delivery | proposed (not implemented) |
| D6-A-18.5 | Durable spool replay after recovery | Spool an `escalated` event; restore a delivery path; replay runs | `escalated → delivery-attempted (replay) → recovered/replayed` (terminal success); original creation timestamp preserved in the payload; `delivered_at` set at the replay ack; counted as delivery in summaries, never as first-attempt delivery | proposed (not implemented) |
| D6-A-18.6 | Permanent undeliverability | `escalated` event's retention window elapses without delivery | `escalated → permanently-undeliverable` (terminal failure); durable audit record retained: spool record through the D6-OD-26 retention window, recovery summary naming the event id, alert row with full payload and transition history; never a silent drop | proposed (not implemented) |
| D6-A-18.7 | Acknowledgment followed by runner crash | Channel ack recorded in the spool; runner crashes; recovery runs | Replay consults the spool record, sees the recorded acknowledgment, and **skips** the event — a delivered event is never re-sent; state remains `acknowledged` (terminal); the store-side rows reconcile from the spool (the crash *before* spool completion is the separate D6-A-15.15 path) | proposed (not implemented) |
| D6-A-18.8 | Reconciliation after replay | Replay + store recovery after an outage | Database `delivery_state`, spool record state, and alert reports are consistent views of the same transition table; `event_state_history` matches the spool trail; discrepancies are recorded, never assumed away | proposed (not implemented) |
| D6-A-18.9 | Human acknowledgment separate from machine acknowledgment | Event delivered (machine ack) and later acknowledged by an operator in the UI | `delivery_state`/`delivered_at` reflect machine acceptance only; `acknowledged_by`/`acknowledged_at` are populated exclusively by the operator action; no transition, report, or dedup rule infers one from the other | proposed (not implemented) |
| D6-A-18.10 | Rejection of illegal transitions | Attempt each prohibited transition via the writer: `acknowledged → failed`/`retrying`/`escalated`; `failed → acknowledged` (without a new attempt); `created → acknowledged` (skipping `persisted`); `permanently-undeliverable → anything`; `delivery-attempted → retrying` (without `failed` first) | Every prohibited transition is **rejected by the writer** and recorded as a rejected-attempt audit entry; the machine state is unchanged; tests assert the prohibition behavior, not merely the absence of status strings | proposed (not implemented) |

---

## 18. Proposed implementation sequence and minimal PR breakdown (F6)

Dependency-aware; each PR independently reviewable; **no PR is created by this document.**

### 18.1 Sequence

| Step | PR | Contents | Depends on | Closes |
| --- | --- | --- | --- | --- |
| D6-0 | PR 1: config + verifiable inventory contract | `GY_D6_*` env schema (both program ids §10); inventory v1 schema incl. attestation; **owner-commit verification loader** (§7.2); `.env.example`, docs. Inventory **content left empty pending owner's verified commit**. | D6-OD-1/3/14 | F02 mechanism, F7 |
| D6-1 | PR 2: route wiring fix **behind the actionability gate** | Forward `GY_CLAIMS_GITHUB_REPO`; extend `enforceActionableClaimsSourcePolicy` with `GY_CLAIMS_ACTIONABILITY_GATE` (default off); **intermediate-state regression tests (D6-A-6.1)**; route-level tests proving the HTTP composition reaches the resolver and fails closed on missing/malformed config | none (merge-first safe **because the gate defaults off**) | F01, F6 (gate) |
| D6-2 | PR 3: observation service | `identity.ts` (genesis table + both program checks + every-run provider identity), `observation.ts` (finalized batched `getMultipleAccounts`, minContextSlot, cross-provider freshness probes §9.3, dual-provider agreement, disagreement-with-positive-evidence handling §9.4), `classify.ts` (two-dimension composer, zero-amount validity, anomaly flags); read-only lint guard; tests D6-A-3.*, 5.*, 7.*, 8.6, 11.*, 14.* | D6-0 | F13, F14, F03 (states), F1, F2, F3, F9, F10, F15, F18, F19, F22, F25 |
| D6-3 | PR 4: persistence + scheduler | `store.ts` (§13 schema incl. advisory-lock serialization), `runner.ts` (run keys, backoff, heartbeat), `health.ts` (OOB webhook, dead-man's switch, store-unavailable detection §12.8); retention job with pinning + child-first order; tests D6-A-4.*, 9.*, 10.*, 13.* | D6-2 | F04, F15, F4, F5, F16, F17, F12, F20, F21, F24 |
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

### 19.1 RPC request-volume arithmetic (F13 — computed, not estimated)

The v1.0 "≈ 8.6k requests/day/wallet" figure was unverified arithmetic and is **discarded**. The v1.2 figure is derived from the actual call pattern; the derivation below was executed in code, and the regression test D6-A-8.6 re-derives it from production instrumentation so the document and the runtime cannot drift.

**Call pattern per scheduled run (§9.2, §9.3, §9.8):**

| Request | Count | Attribution |
| --- | --- | --- |
| `getSlot(commitment="finalized")` head probe | 1 × primary + 1 × secondary = 2 | **shared** per run (freshness, F15) |
| `getGenesisHash` | 1 × primary + 1 × secondary = 2 | **shared** per run (identity, F18 — every run) |
| `getMultipleAccounts` (both PDAs, one request) | 1 per wallet × 2 providers = 2 per wallet | **per wallet** |

No other request types occur in steady state: no `getAccountInfo` fallback unless batching is unavailable (which downgrades evidence and alerts); no per-transition or per-alert requests; the freshness cross-check reuses the probes.

**Formulas (F13-C corrected: shared probes are re-issued on every attempt).** The v1.2 formulas charged the 4 shared per-run requests (2 freshness probes + 2 genesis checks) **once per run**, implicitly assuming retries re-issue only the per-wallet batch requests. That is inconsistent with the specified design: a retry happens after a 1–8 minute backoff (§12.2), and a probe taken before the first attempt is stale by the time of the retry — §9.3 requires freshness probes and §9.8 requires genesis checks to be **current at the time evidence is taken**. Every attempt therefore re-issues the shared requests too. With R = runs/day = 1440 / cadence_minutes, N = inventory size, A = attempts actually used:

- shared requests per attempt: `4` (2 finalized-head probes + 2 genesis checks)
- per-wallet requests per attempt: `2` (one batched `getMultipleAccounts` × 2 providers)
- requests per run: `A × (4 + 2·N)`
- scheduled requests/day: `R × A × (4 + 2·N)`
- per-wallet attribution/day: `R × 2·A` — independent of N
- shared overhead/day: `R × 4·A` — **scales with A**, unlike the v1.2 formula
- on-demand (rate-limited ≤ 60 runs/day, single wallet each): `60 × A × (4 + 2)`

**Worked examples** (cadence 5 min ⇒ R = 288; nominal A = 1; worst case A = 5 — every wallet, every run, exhausting all attempts):

| Scenario | Requests/run | Scheduled/day | Per wallet/day | Shared/day |
| --- | --- | --- | --- | --- |
| N = 10, nominal (A = 1) | 24 | 6,912 | 576 | 1,152 |
| N = 25, nominal (A = 1) | 54 | 15,552 | 576 | 1,152 |
| N = 50, nominal (A = 1) | 104 | 29,952 | 576 | 1,152 |
| N = 10, all runs exhaust 5 attempts | 5 × 24 = 120 | 34,560 | 2,880 (worst) | 5,760 |
| N = 50, all runs exhaust 5 attempts | 5 × 104 = 520 | 149,760 | 2,880 (worst) | 5,760 |
| On-demand at cap (60 runs/day × 1 wallet, A = 1) | 6 | ≤ 360 | — | included |

**Correction accounting (F13-C — stated, not hidden).** Nominal figures are unchanged (A = 1 re-issues nothing extra), and the nominal per-wallet figure (576/day, ~6.7% of the discarded v1.0 ≈ 8,600/day claim) stands. The v1.2 worst-case rows undercounted shared requests: e.g., N = 10 at 5 attempts is **34,560/day** (shared 5,760), not the v1.2 figure 29,952/day, because the 4 shared requests repeat on each of the 5 attempts. The per-wallet worst case (2,880/day) is unchanged. **Per-wallet and shared requests remain distinguished throughout**, and the headroom rule below uses the corrected totals.

**Operating envelope and provider capacity (F13-C v1.4 — the 2× headroom rule is replaced).** The v1.3 rule ("plan limits checked against 2 × scheduled/day") is **unsupported and discarded**: at N = 10, 2× nominal is 13,824 requests/day while the five-attempt scheduled worst case alone is 34,560/day (2× nominal covers 40% of it), before any on-demand demand. The 2× figure equals the demand of a day in which every run averages exactly two attempts (A = 2) — it is a degraded-day planning estimate, **not** a capacity rule. Capacity is instead derived from the operating envelope:

**1. Nominal healthy-operation demand (planning estimate).** `R × (4 + 2·N)` scheduled/day at A = 1, plus on-demand at cap with A = 1. N = 10: 6,912 + 360 = **7,272/day**; N = 25: 15,552 + 360 = **15,912/day**; N = 50: 29,952 + 360 = **30,312/day**. Per provider: exactly half (3,636 / 7,956 / 15,156/day).

**2. Expected degraded-operation demand (planning estimate, not a bound).** A day in which runs average A = 2: `2 × R × (4 + 2·N)` scheduled/day (N = 10: 13,824/day — exactly the discarded 2× figure), plus on-demand at A = 2 (720/day). This is what a degraded-but-not-catastrophic day is expected to look like; it is explicitly **not** the maximum.

**3. Maximum configured retry demand (hard scheduling bound).** Every run exhausting all A = 5 attempts: `5 × R × (4 + 2·N)` scheduled/day (N = 10: 34,560; N = 25: 77,760; N = 50: 149,760), plus on-demand fully retried at cap: `C × 5 × 6` = 1,800/day. Shared-probe retry accounting is included: shared requests are re-issued on every attempt (§12.2), so shared/day at A = 5 is `R × 4 × 5` = 5,760, and per-wallet/day is `R × 2 × 5` = 2,880. Raising A above 5 (D6-OD-28) changes this bound and must re-pass the capacity check.

**4. Maximum on-demand demand (hard cap).** `C × A × 6`/day at the approved cap (C = 60 proposed, D6-OD-19): 360/day at A = 1, 1,800/day at A = 5. The cap is enforced by configuration validation; run C+1 fails closed.

**5. Combined bounded operating demand (hard envelope — the capacity basis).** Maximum retry demand + maximum on-demand demand:

| N | Scheduled 5-attempt worst/day | On-demand 5-attempt worst/day | **Combined bounded demand/day (all providers)** | **Per provider/day** |
| --- | --- | --- | --- | --- |
| 10 | 34,560 | 1,800 | **36,360** | **18,180** |
| 25 | 77,760 | 1,800 | **79,560** | **39,780** |
| 50 | 149,760 | 1,800 | **151,560** | **75,780** |

**Capacity rule (replaces 2× nominal):** before implementation — and again at every configuration change touching N, A, C, cadence, or concurrency — the selected providers' plan limits (requests/day **and** requests/second per §19.3) are checked against `combined bounded operating demand × approved headroom factor` **per provider** (both providers carry symmetric load: each takes half of every request class, and the secondary is called on every scheduled run — authoritative no-claim requires same-run agreement, §9.1). The headroom factor is an **owner decision** (proposed 1.25, D6-OD-28) applied on top of the envelope for planning margin — it is not a substitute for the envelope itself. Configuration validation **fails closed** below the envelope (D6-A-16.13): monitoring does not start on an under-capacity assumption, and a mid-life envelope increase (e.g., inventory growth) re-runs the check before taking effect.

**Envelope labeling (F27, v1.5).** The five-attempt combined bounded demand above is a **conservative theoretical envelope, not an achievable-maximum prediction**: it assumes every scheduled tick executes and every run exhausts all five attempts. The achievable maximum is lower — a new tick whose predecessor is still executing is **skipped** (§19.3), so overlapping demand cannot accumulate, and the §19.3 concurrency caps bound simultaneous demand. The envelope is retained deliberately as the capacity-check basis: capacity that covers the theoretical envelope also covers every achievable schedule, so the check errs on the safe side. Basis for the labeling: `R` scheduled ticks/day × the full ladder (the "every tick executes" assumption) overstates demand precisely because tick skipping removes the overlap term; the reduction is not quantified precisely because the envelope's role is an upper bound for capacity planning, not a forecast. The figures are labeled accordingly wherever cited (§12.2, §19.3).

**6. Unbounded or unsupported conditions.** Declared explicitly: (a) provider outages collapse demand toward zero but suspend detection **unboundedly** — visibility, not speed, is guaranteed during outages (§12.1, §12.8); (b) behavior when a provider sustains error rates outside its documented service envelope is not modeled — backpressure (§19.3) bounds the damage and classifications fail to `unverified`, but no recovery-time claim is made; (c) demand beyond the envelope (inventory above the planned N, A above the configured maximum, on-demand above cap) is **unsupported by construction** — configuration validation refuses it rather than degrading silently; (d) no catch-up/backfill volume exists (§12.3): recovery resumes at the next tick, so recovery adds no request burst beyond the envelope. Nothing in the steady-state design produces request volume outside the five quantities above; any observed request type outside the §19.1 call pattern is a defect (D6-A-16.1).

**Catch-up/recovery accounting (F13-C item A):** the specified design has none — missed ticks produce visible gaps, not backfill (§12.3); retries are bounded per run by the ladder; the only replay traffic after an outage is spooled-event delivery over the delivery channels (§12.8), which is not RPC request volume. The combined bounded demand above is therefore the complete scheduled+retry+on-demand demand; if a future revision adds catch-up behavior, it must extend this envelope and re-pass the capacity check as a specification change.

### 19.2 Dependencies (updated where F12/F13 add requirements)

| Item | Cost/requirement |
| --- | --- |
| Managed PostgreSQL | One small instance; PITR backup; retention per §13.4 |
| RPC providers | Primary + secondary; each must individually cover the per-provider combined bounded demand × headroom factor (§19.1 envelope, F13-C; D6-OD-19/28) |
| Scheduled compute | One hosted scheduled invocation per tick; no always-on process |
| OOB health infrastructure (F12/F12-C) | Two evidenced-**independent** event-delivery channels (distinct administrative control and failure domain; owner decision D6-OD-24) + one external dead-man's-switch monitor (liveness only, D6-OD-18) + a **durable external event spool** independent of the D6 store and of both channels (mechanism owner decision D6-OD-25, retention/capacity D6-OD-26); all independent of the D6 store (D6-OD-22). Local disk is not a qualified spool mechanism (§12.8) |
| Secrets | `GY_D6_*` config, DB connection string, GitHub read token, OOB webhook URL, ping URL — server-side env only |
| Maintenance | Inventory re-approval on wallet changes (owner-verified commits); alert on-call; quarterly restore drill; provider slot-monotonicity review; D5-gate reference maintenance (owner) |
| Dependencies added | Postgres client lib only |

### 19.3 Concurrency, burst behavior, per-second capacity, and backpressure (F13-C v1.4; rewritten by F27 v1.5)

**The per-wallet advisory lock (§13.3) serializes same-wallet *writers*; it is not a provider-wide rate control.** Provider-wide volume and rate are bounded by the variables below, **all of which are defined here** so no consumer can reinterpret them (F27):

**Variable definitions (normative; configuration validation fails closed on an inconsistent set):**

- `max_concurrent_runs` — the **global cap on concurrently executing runs across both kinds** (scheduled + on-demand). Proposed default **2**. This is the variable D6-A-16.10/16.11 test against. v1.4 used the name without defining it, leaving the two per-kind defaults readable as three concurrent runs; v1.5 resolves the combination explicitly: a run of any kind may start only if **both** its per-kind sub-cap and the global cap admit it. Configuration validation requires `max_concurrent_runs ≤ max_concurrent_scheduled_runs + max_concurrent_on_demand_runs`; the **effective global maximum** is `min(max_concurrent_runs, max_concurrent_scheduled_runs + max_concurrent_on_demand_runs)` — with the proposed defaults, **2** (D6-OD-28 updated, D6-OD-31).
- `max_concurrent_scheduled_runs` — per-kind sub-cap on concurrently executing **scheduled** runs. Proposed default **1**: a new tick whose predecessor is still executing is skipped and surfaces as a visible run gap, never queued unboundedly.
- `max_concurrent_on_demand_runs` — per-kind sub-cap on concurrently executing **on-demand** runs. Proposed default **2**; excess on-demand requests are refused with an explicit rate-limit response, never silently degraded.
- `max_wallet_concurrency` — **wallet workers per run** (proposed 4): how many wallet transactions one run processes concurrently. Distinct from concurrent runs; the two multiply.
- `max_concurrent_provider_requests` (derived, not configured) — maximum in-flight requests **per provider**: `max_concurrent_runs × max_wallet_concurrency` in-flight batched reads + in-flight shared probes (≤ 2 per provider per attempt start: 1 finalized-head probe + 1 genesis check). At the proposed defaults: 2 × 4 + 2 = **10** in-flight requests per provider at the worst instant.
- **Provider rate-limit window** — the unit and window in which the selected provider plans meter requests (e.g., requests per second, requests per 10-second window, burst allowances). This is a **provider-plan property recorded as an owner input (D6-OD-31)** from provider documentation, never invented by this specification; **the daily quota is not evidence of per-second capacity**.

**Demand classes, distinguished (F27):** per-wallet (one batched read per wallet per provider per attempt), shared-probe (2 head probes + 2 genesis checks per attempt, re-issued on every retry), per-attempt (`4 + 2·N` all providers; `2 + N` per provider), per-run (attempts × per-attempt), daily scheduled (`R × A × (4 + 2·N)`), on-demand (`C × A × 6`), retry-inclusive (the A-multiplied terms above), and **concurrent burst** (the in-flight bounds above, inside the provider's rate-limit window). The §19.1 daily arithmetic is **unchanged** (independently reviewed correct under its stated formula); it bounds per-day volume, and the model above bounds instantaneous demand — one does not imply the other.

**Per-provider peak request rate (derived from actual behavior):** inside a provider rate-limit window W, worst-case requests per provider ≤ (attempts starting within W per run × concurrent runs) × (2 + N) + (the same attempts × 2 shared) — every retry re-issues the shared probes (§12.2), overlapping scheduled/on-demand runs multiply the per-run rate within the global cap, and a retry ladder overlapping a tick is bounded by the run-kind and global caps. Instantaneous in-flight demand is hard-bounded by `max_concurrent_provider_requests` (10 per provider at the proposed defaults); the window-level demand is measured by D6-A-16.18 instrumentation and compared against the D6-OD-31-recorded plan limit before the §19.1 capacity check is signed off.

| Demand source | Bound | Mechanism |
| --- | --- | --- |
| Scheduled runs | ≤ 1 run per cadence tick per kind | `run_key` uniqueness on the minute bucket (§12.4); duplicate workers no-op |
| Overlapping scheduled runs (retry ladder exceeds the 5-min cadence) | ≤ `max_concurrent_scheduled_runs` (proposed **1**; skipped tick = visible run gap) **and** ≤ the global `max_concurrent_runs` | Runner-level caps checked before tick start |
| On-demand runs | ≤ C runs/day **and** ≤ `max_concurrent_on_demand_runs` (proposed 2) **and** ≤ the global `max_concurrent_runs`; excess refused with an explicit rate-limit response | Cap enforced at request admission |
| Concurrent runs, all kinds combined | ≤ `max_concurrent_runs` (proposed **2**, global — the binding cap; F27) | Admission check across both kinds |
| Concurrent wallets within a run | ≤ `max_wallet_concurrency` (proposed 4) workers per run; fixed canonical-base58 ordering; each wallet transaction takes exactly one wallet lock (§13.3 deadlock rules) | Worker-pool cap |
| Concurrent provider requests | ≤ derived `max_concurrent_provider_requests` per provider (10 at the proposed defaults) | Worker pool × run caps; instrumentation D6-A-16.17 |
| Requests inside the provider rate-limit window | ≤ the D6-OD-31-recorded plan limit for the recorded unit/window; derived per D6-A-16.18 | Capacity validation (§19.1) + backpressure |
| Retries overlapping a later tick | Bounded by the ladder (≤ 15 min/run) × the run-kind and global caps | As above |
| Provider recovery (deferred requests becoming eligible) | No cross-run retry queue exists: retries live inside one run's ladder, recovery resumes at the next tick, no backfill (§12.3) ⇒ no recovery burst beyond the envelope | Structural (no catch-up) |
| Multiple workers attempting the same logical run | Second worker no-ops on the `run_key` unique constraint (§13.2) | Database constraint |
| Multiple workers on the same wallet across different runs | Serialized by the transaction-scoped advisory lock; both runs complete their own rows; no conflicting transitions (§13.3) | Advisory lock |

**Idempotency under overlap:** every request-producing unit is keyed (run key, wallet, provider, attempt) so overlapping workers and retries cannot double-count evidence or double-issue unaccounted requests (§13.2 unique constraints).

**Backpressure under provider pressure (rate limits / 429s) — fixed order, never silent:**

1. Reduce `max_wallet_concurrency` first (fewer concurrent wallet batches).
2. Defer artifact-reconciliation requests second (reconciliation degrades with reason; claim detection unaffected, F1).
3. **Claim-evidence reads are never silently skipped**: they hold dispatch priority (§11.3) and, under hard rate limiting, fail explicitly as `record-unavailable`/rate-limited rows ⇒ affected classifications `unverified` — **a rate-limited or otherwise incomplete evidence set can never yield an authoritative classification** (D6-A-16.9/16.14). No skip of a scheduled claim-evidence observation is permitted: an observation that cannot run is recorded as a failed attempt, counted by escalation thresholds, and surfaces in run outcomes — never as an invisible nothing.
4. Persistent rate limiting (≥ 3 consecutive runs, or envelope projection exceeding plan limits) ⇒ `capacity-insufficient` critical alert and, if caused by configuration, fail-closed per §19.1's validation rule.

---

## 20. Owner decisions and approvals required before implementation

Updated register; **no decision is made on the owner's behalf.**

| ID | Decision | Default proposed (not decided) |
| --- | --- | --- |
| D6-OD-1 | Inventory storage location and the approved inventory **content** (owner data) | Repo file; owner's verified commit; digest-referenced |
| D6-OD-2 | Polling cadence and detection-latency budget (F11/F24: stage-by-stage nominal objectives, §12.1/§12.9; v1.4: measured as raw timestamps with recorded host-offset uncertainty, indeterminate when uncertainty exceeds budgets — a healthy-operation objective, never an SLA) | 5 min; **≤ 9 min healthy-operation end-to-end objective** (`claimed_at_ts` → `delivered_at`; the v1.2 10-minute figure corrected); no outage SLA promised — outage visibility guaranteed instead |
| D6-OD-3 | Inventory freshness budget and stale policy | 30 days; warn+flag (halt configurable) |
| D6-OD-4 | Finalized required for all authoritative classifications | Yes (§9.1) |
| D6-OD-5 | Secondary provider: required for authoritative no-claim (every run); cross-provider head-lag tolerance (F15); every-run identity verification (F18) | Required; 32 slots; freshness-suspect ⇒ provisional |
| D6-OD-6 | "Still unclaimed" heartbeat alerting | Optional, off by default |
| D6-OD-7 | Alert channels and escalation timeout | Ops channel + email; 30 min |
| D6-OD-8 | Storage selection | Managed PostgreSQL |
| D6-OD-9 | Retention periods (full per-entity lifecycle incl. monitor runs, §13.4) | Tier 1 ≥ 3 y; pinned evidence retained with Tier 1; unpinned (incl. unpinned runs) 180 d |
| D6-OD-10 | Suppression when inventory status undeterminable | Fail closed: suppression per last-known-good digest |
| D6-OD-11 | Reconcile v1.4 roadmap details vs. in-repo documents if conflicts emerge | Anchor to v1.4 + DR-003; raise conflicts |
| D6-OD-12 | Acceptance of the exact assurance-level statement (§9.7) in all D6-facing documentation | As written |
| D6-OD-13 | **Actionability-gate activation** (§14.5): conditions and authorization for turning `GY_CLAIMS_ACTIONABILITY_GATE = on` | Owner-authorized ops change after D6-5 acceptance |
| D6-OD-14 | **Approver allowlist** for inventory commits (F7): owner GitHub account(s), amendment procedure | Owner account(s) only; engineering excluded |
| D6-OD-15 | **D5 acceptance reference** (F8): who records it, where, and how D6 should verify it | `GY_D6_D5_ACCEPTANCE_REF` → owner-maintained decision record |
| D6-OD-16 | Provisional early-warning alerting policy (§9.1/§12.5) — enable, channel, volume limits | On, warning priority, per-wallet-per-day dedup |
| D6-OD-17 | Anomaly-review workflow (§8.4): who reviews `record_anomaly` warnings | Owner + reviewer |
| D6-OD-18 | **Out-of-band health infrastructure** (F12): the ops webhook endpoint and the external dead-man's-switch monitor, owned and operated outside D6's codebase | `GY_D6_HEALTH_WEBHOOK_URL` + `GY_D6_HEALTH_PING_URL` wired to owner-operated channels |
| D6-OD-19 | **RPC provider budget** (F13, F13-C v1.4): plan selection against the §19.1 **operating envelope** — combined bounded demand per provider × approved headroom factor (the 2× nominal rule is discarded: it covers 40% of the five-attempt worst case at N = 10); on-demand rate-limit cap | Each provider's plan (per-day **and** per-second limits) ≥ per-provider combined bounded demand × headroom factor; on-demand ≤ 60 runs/day; configuration validation fails closed below the envelope |
| D6-OD-20 | **Monitoring scope confirmation** (F14 row 8): D6 observes only inventory wallets of the current version; non-inventory wallets are never read | Confirmed scope as specified |
| D6-OD-21 | **Provider independence evidence** (F22): owner-recorded qualification per provider — distinct administrative control required; upstream infrastructure identity where disclosed; shared dependencies listed; referenced by `GY_D6_PROVIDER_INDEPENDENCE_REF` (§10.7) | Two distinct operating organizations with recorded evidence; undisclosed infrastructure recorded as residual risk, never assumed away |
| D6-OD-22 | **Out-of-band redundancy** (F12/F12-C): minimum external infrastructure (two delivery channels + one dead-man's-switch monitor, all on distinct failure domains from each other and from the D6 store) and owner acceptance of the total-failure residual limitation (§12.8) | ≥ 2 independent delivery channels + liveness monitor; total-failure visibility accepted as a limitation with recovery-time summaries, never a guarantee; heartbeats never reported as event delivery |
| D6-OD-23 | **Freshness assurance level** (F22): owner acceptance that `confirmed-unclaimed` is authoritative relative to the two evidenced-independent providers, with common-mode staleness as a declared residual risk (§9.3) | Accepted with the scoped §9.3 language; any future absolute-freshness anchor is a new specification and a new owner decision |
| D6-OD-24 | **Approved event-delivery mechanisms and their independence evidence** (F12-C v1.4): the primary and secondary channels (actual providers/destinations — engineering selects none), plus the owner-recorded independence evidence (distinct administrative control, distinct failure domain, no shared credentials/hosting/network chokepoint) referenced by `GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF` (§12.8) | Owner-approved distinct destinations for both channels; independence recorded like §10.7's provider qualification; shared-failure-domain configurations rejected by loader validation |
| D6-OD-25 | **Approved durable event-spool mechanism** (F12-C v1.4): the storage/mechanism for the §12.8 spool (durable external storage, or a host-attached mechanism **only** with the platform durability property and verification evidence recorded), independent of the D6 store and of both delivery channels; behavior under spool outage/full/corruption | External durable storage qualified by the owner; if platform-dependent persistence is proposed, the platform property + verification drill evidence recorded in this decision before implementation; local ephemeral disk not qualified |
| D6-OD-26 | **Spool retention limits and storage capacity** (F12-C v1.4): maximum spool retention, storage quota, maximum spool retry count before escalation, eviction policy under capacity pressure | Proposed (not decided): ≥ 12 spool retries after the in-run ladder; critical events never evicted; retention aligned with the §13.4 alert archival tier; quota sized to the worst credible outage window |
| D6-OD-27 | **Single-delivery-path operation policy** (F12-C v1.4): whether production D6 may ever operate with only one event-delivery path, and the required documentation if so | Not approved by default: absence of a validated independent secondary degrades delivery (`delivery_visibility = 'degraded'`) with standing critical alerts; owner must explicitly accept and record the reduced guarantee — during the single path's outage event visibility cannot be guaranteed |
| D6-OD-28 | **Capacity envelope and concurrency inputs** (F13-C v1.4; F27 v1.5): maximum inventory size used for capacity planning (N), maximum retry attempts (A, proposed 5), on-demand daily cap (C, proposed 60), the **global** `max_concurrent_runs` cap (proposed 2, binding across run kinds — defined per F27), `max_concurrent_scheduled_runs` (proposed 1), `max_concurrent_on_demand_runs` (proposed 2), `max_wallet_concurrency` (proposed 4), provider rate limits, and the approved capacity headroom factor (proposed 1.25); whether on-demand work is deferred or disabled under provider pressure | Owner-configured envelope; all proposed values are defaults awaiting decision; validation requires `max_concurrent_runs ≤ max_concurrent_scheduled_runs + max_concurrent_on_demand_runs` (fail closed); every change re-runs the §19.1 capacity validation (fail closed) |
| D6-OD-29 | **Time-reference configuration** (F24 v1.4): the NTP reference set used for host-offset measurement (sources and independence), single-source acceptance if applicable, the anomaly-processing floor for `claimed_at_ts` (proposed 30 s), and the uncertainty bound beyond which intervals are reported indeterminate | Owner-configured ≥ 2 independent sources; single-source accepted only with widened-uncertainty record; proposals are defaults awaiting decision |
| D6-OD-30 | **Event-delivery guarantee and destination idempotency** (F28, v1.5): whether at-least-once notification is acceptable for production, which destinations are approved, and which of them demonstrably support an idempotency key (the event UUID) with recorded idempotency-record retention — evidenced by tests against the selected actual delivery mechanism, never assumed | **Safe default while unresolved: at-least-once** (duplicates possible and disclosed; exactly-once never claimed — §12.8). Option A (exactly-once *notification*) applies only to destinations with a recorded, tested capability in this decision; capability absent, unproven, or retention-lapsed ⇒ fail-closed degradation to at-least-once. Dependent gate: the §17.15 suite (D6-A-15.15–15.20) must pass against the actual mechanism before any exactly-once claim |
| D6-OD-31 | **Provider rate-limit unit/window and per-second capacity evidence** (F27, v1.5): the actual rate-limit unit and window of the selected provider plans (from provider documentation), burst allowances, and the recorded plan limits used by the §19.3 window check and the §19.1 capacity rule | **Safe default while unresolved:** capacity checks proceed against the daily envelope only, with the per-second window check **unresolved and flagged** — configuration validation treats a missing rate-limit record as capacity-unverified (fail closed before production enablement). Dependent gate: D6-A-16.18 cannot pass without the recorded unit/window; no quota is invented |
| D6-OD-32 | **Treatment of the unbounded validator-clock offset in latency reporting** (F26, v1.5): whether the nine-minute end-to-end objective remains a raw-timestamp healthy-operation objective reported with the unverified-assumption disclosure and measured/provisional/indeterminate/unknown outcomes, or is revised (restated objective, different metric, or owner-accepted reporting format) | **Safe default while unresolved:** retain the nine-minute objective exactly as §12.1/§12.9 specify — raw, never offset-corrected, disclosed as an apparent difference under an unverified assumption, with the outcome taxonomy applied; no "verified elapsed-time pass" claim appears in any report while the validator offset is unbounded |

**Findings status:** F1–F19 plus the corrections F12-C, F13-C (v1.4) and F26–F29 (v1.5) all carry explicit dispositions (Appendix D); none remains an open blocker. Implementation approval now requires the owner decisions above (D6-OD-1…32) and the D5 operational-acceptance prerequisite (§11.5) for sink-bearing artifacts. Engineering-level choices — the advisory-lock mechanism, the deletion order, the freshness algorithm, the delivery state machine, the cost arithmetic — are specification, not owner decisions, and are not listed here; the actual delivery channels, the delivery-guarantee acceptance, the spool mechanism, the capacity/concurrency inputs, the provider rate-limit window evidence, and the time references **are** owner decisions (D6-OD-24…32) and are deliberately not selected by this document.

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
15. Introducing an absolute network-freshness anchor (third provider, explorer dependency, or locally operated full node) — declared not obtainable in this architecture (§9.3); a new specification and owner decision would be required.

### 21.2 Implementation checklist (for the implementing engineer, after approval)

- [ ] All owner decisions D6-OD-1…32 recorded with answers.
- [ ] Finding dispositions F1–F25, F12-C, F13-C, F26–F29 reviewed and accepted (Appendix D); no disposition reopened.
- [ ] PR sequence §18 executed with gate-safety rules §18.2 enforced.
- [ ] Every acceptance test D6-A-* passing at merge time; (o) drills executed and recorded.
- [ ] No code, config, or transaction created before approval.

---

## Appendix A — Files/modules expected to change (summary; not modified by this document)

All in `graveyield-console`: `src/app/api/gy/claims/route.ts`; `src/lib/gy/claimsSource.ts` (gate extension); `.env.example` (incl. `GY_D6_HEALTH_WEBHOOK_URL`, `GY_D6_HEALTH_SECONDARY_URL`, `GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF`, `GY_D6_HEALTH_PING_URL`, `GY_D6_HEALTH_SPOOL_REF` (owner-approved durable external spool reference — supersedes the v1.3 local-disk `GY_D6_HEALTH_SPOOL_DIR` naming), `GY_D6_PROVIDER_INDEPENDENCE_REF`, `GY_D6_TIME_REF_NOTE`); `docs/claims-integration.md` + new `docs/d6-monitoring.md`; new `config/d6/salvor-inventory.v1.json`; new `src/lib/gy/d6/{inventory,identity,observation,classify,store,runner,health,alerts,delivery,spool,time}.ts` (v1.4 adds `delivery` — the §12.8 event-delivery machine and failover layer, corrected in v1.5 to the **branching** state machine with permitted-transition enforcement (F29) and the at-least-once guarantee (F28); `spool` — the durable external spool client with retry/replay; `time` — the §12.9 offset sampling plus the v1.5 interval direction/units normalization and outcome-classification reporting (F26)); new DB migration (§13.2 incl. the v1.2 columns `provider_freshness`, `detection_latency_seconds`, `delivery_channel`; the v1.3 columns `lock_key_hash`, `context_stale`, `governing_context_slot`, `claimed_at_slot`, `claimed_at_ts`, `delivered_at`, `freshness_assurance`, `provider_independence_ref`; the v1.4 columns `delivery_state`, `delivery_attempts`, `last_delivery_attempt_at`, `delivery_ack_kind`, `spool_event_id`, `clock_offset_estimate_ms`, `clock_offset_uncertainty_ms`, `time_reference_status`; the v1.5 columns `duplicate_delivery_count`, `event_state_history` (F28/F29); plus the `d6_retention_log` table); `src/components/gy/claims.tsx` + new watchlist component; new `__tests__/d6-*.test.ts` suite (including the §17.9–§17.17 suites). No changes in `grave-indexer`, `salvor-bots`, or `graveyield-protocol`.

*End of specification v1.5-draft — awaiting owner approval. Documentation only: no source code, runtime configuration, production service, live RPC target, or on-chain state was changed in producing this revision.*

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

### B.2 — Change log v1.1-draft → v1.2-draft (findings F11–F19 + Clarifications A–E)

| Item | Affected sections | Exact change | Rationale |
| --- | --- | --- | --- |
| **F11** | §1.4, §12.1 (rewritten), §12.2, §12.3, §13.2 (`detection_latency_seconds`), §16.2 row 5, §17.8, §20 (D6-OD-2) | Replaced the bare "≤ 10 min" promise with a **measured latency budget**: stage-by-stage nominal objectives, per-failure-mode degraded behavior with the explicit unbounded-during-outage rule, per-transition latency metric + budget-exceeded alarm, latency acceptance scenarios | A promise that silently fails during outages is overclaimed; measurable objectives plus honest degraded behavior are not |
| **F12** | §12.3, §12.5, **new §12.8**, §13.2 (`delivery_channel`), §16.2 row 12, §17.4 (D6-A-4.20–4.24), §19.2, §20 (D6-OD-18) | Added the **out-of-band health mechanism**: store-unavailable detection with a connect-retry budget, a direct runner→ops webhook independent of PostgreSQL, an every-tick dead-man's-switch ping, three-way missing-run identification, recovery notices + a retrospective event row, the delivery-honesty rule, and read-only claim observation during store outages with OOB claim alerts | v1.1 required writing the outage record into the database that was down; alerts could not reach operators during exactly the outage that matters |
| **F13** | §19 (rewritten, §19.1), §17.8 (D6-A-8.6), §20 (D6-OD-19) | **Recomputed the request volume in code** from the actual call pattern: 576 requests/day/wallet nominal (2,880 worst case), shared 4-per-run probe+identity overhead, worked examples N = 10/25/50, on-demand cap, 2× headroom rule; discarded the v1.0 ≈ 8.6k/day/wallet figure | Unverified arithmetic must not survive into an approval-gating specification |
| **F14** | **new §8.6**, §8.2 note, §8.4 pointer, §17.7 (D6-A-7.1–7.8), §17.1 (D6-A-1.12–1.13), §20 (D6-OD-20) | Added the **complete decision matrix** (11 rows) over membership × leaf × record × artifact condition × evidence class; rotation/removal semantics (history immutable, `inventory_id` binding); non-inventory wallets never observed (explicit scope, owner-confirmed); the two prohibitions restated with matrix force | Membership, artifact membership, and claim evidence are three different facts; their combination semantics were unspecified |
| **F15** | **§9.3 (rewritten)**, §17.3 (D6-A-3.11 rewritten + D6-A-3.21/3.22), §13.2 (`provider_freshness`) | Documented the v1.1 tautology (`reference − context` cannot exceed 0 under `minContextSlot = reference`) and replaced it with **cross-provider finalized-head lag comparison**, the same-provider min-context serving check, slot-regression detection, the `provider-freshness-suspect` ⇒ provisional policy, and a rewritten acceptance test that constructs a genuinely lagging provider | The v1.1 test could never fire; freshness must be measured between independent responses |
| **F16** | **§13.3 (rewritten)**, §12.4, §17.4 (D6-A-4.17–4.19) | Defined **database-enforced per-wallet serialization**: transaction-scoped advisory lock per wallet, post-lock re-read of the current authoritative classification, stale-observation prevention, idempotent classification, duplicate-run no-op, fixed wallet ordering, rollback semantics, and a concurrent scheduled+on-demand acceptance test | v1.1 relied on unique constraints alone; same-wallet concurrent runs could produce conflicting transitions |
| **F17** | **§13.4 (rewritten)**, §13.2 notes, §17.4 (D6-A-4.25–4.27) | Extended retention to **every entity including `d6_monitor_runs`**: the full FK graph, per-entity tiers, strict child-first deletion order (observations → classifications → runs), archive-before-delete, and the invariant that no deletion can remove referenced evidence | v1.1's retention omitted the parent entity; under its own FK rules runs could never be deleted |
| **F18** | **new §9.8**, §10.5 (updated), §17.3 (D6-A-3.23–3.26), §19.1 (cost line), §20 | **Every-run `getGenesisHash` verification for both providers**; explicit rejection of an identity cache with rationale; fail-closed exclusion on mismatch/absence; identity-change-between-runs ⇒ critical; per-row genesis provenance | A secondary provider's evidence must not be authoritative without same-run cluster identity verification |
| **F19** | **§9.4 (rewritten)**, §17.3 (D6-A-3.27–3.29) | **Positive evidence survives disagreement**: validated `record-present` persisted in full; separate high-priority claim-evidence alert + provider-disagreement alert; classification `unverified` pending resolution; explicit evidence-validation standard (§8.4) independent of agreement | v1.1 withheld the transition but risked burying the claim signal inside a provider-fault event |
| **Clarification A** | **new §7.5** | Approval-semantics hierarchy (signed commit / owner review / trusted identity / digest / authorization), versioning-rotation restatement, completeness-uncertainty reporting (`coverage-attestation-uncertain`) | A digest proves integrity, not approval; completeness must never be asserted beyond the attestation |
| **Clarification B** | §11.1 (sequencing note), §11.3 (rewritten) | Claim-evidence dispatch is **first and independent** of artifact steps 1–8; artifact validation gates only leaf membership and allocation reconciliation | Remove any reading of §11.1's step order as gating claim detection |
| **Clarification C** | §14.5 (global-impact note) | Explicit global scope of the actionability gate: all stable-pointer users lose prepared instructions while the gate is off; affected flows, necessity, owner authorization (D6-OD-13), communication, sequencing, rollback, restoration | Global behavior must be owned and communicated, never silent |
| **Clarification D** | §2, §11.5 (retained) | D5 dependency retained verbatim; roadmap v1.4 located and governing; merged PRs/CI/documentation ≠ D5 acceptance | Prevent regression of the F8 correction |
| **Clarification E** | §2 (roadmap-alignment paragraph) | Boundary list restated: read-only; no entitlement changes; no redistribution; no claim prevention; no instruction construction/signing/submission by D6; no Salvor Bot production/SOL-fee work inside D6; D5 a separate prerequisite | Alignment with the owner-provided v1.4 roadmap |
| Baseline refresh | §2 | Heads re-fetched 2026-12-01 — identical to the v1.1 pins; all source facts re-confirmed current; F11–F19-relevant behaviors rechecked | Never assume old SHAs are current |

### B.3 — Change log v1.2-draft → v1.3-draft (findings F20–F25 + clarifications F12-C, F13-C)

| Item | Affected sections | Exact change | Rationale |
| --- | --- | --- | --- |
| **F20** | §13.3 (rewritten), §13.2 (`lock_key_hash`, `context_stale`, `governing_context_slot`), §17.9 | Replaced the invalid "pubkey as unsigned integer" advisory-lock key with a **valid deterministic 64-bit mapping** (SHA-256 of the decoded 32 bytes, first 8 bytes as big-endian signed int64, one-argument `pg_advisory_xact_lock`), fully specified (input bytes, algorithm, width/sign, acquisition/release, transaction boundaries, collision behavior, determinism, rejected alternatives); added **slot-governed observation ordering**: post-lock reload of the latest authoritative classification *and* latest accepted authoritative `context_slot`, `context_stale` marking, equal-slot idempotency, NULL/provisional-context exclusion, higher-slot governance with disagreement retention | A 256-bit pubkey fits neither PostgreSQL advisory-lock signature; `composed_at` ordering could let an older context generate a later transition |
| **F21** | §13.4 (rewritten), §13.2 (`d6_retention_log`), §17.10 | Completed the lifecycle for **every** entity: the archive → verify → delete → audit-trail distinction; transitions and alerts gained concrete archival+deletion paths (≥ 3 y then archive-verified deletion), unpinning their classifications; dependency-aware deletion order (transitions → alerts → classifications → observations → runs); NDJSON archive format with per-line checksums and a signed manifest verified before deletion; recovery, archival-failure pinning, and the permanent `d6_retention_log` | v1.2 archived transitions/alerts without a deletion path, permanently pinning their referenced classifications — the lifecycle was incomplete |
| **F22** | §9.3 (extended), §9.7 (extended), **new §10.7**, §13.2 (`freshness_assurance`, `provider_independence_ref`), §16.2 (row 20), §17.11, §20 (D6-OD-21/23), §21.1 (item 15) | Separated six freshness properties; documented that `head_lag = 0` cannot exclude common-mode staleness and that no absolute anchor exists in this architecture (no fictional third provider introduced); provider independence made **evidence-based** (owner-recorded qualification, distinct organizations, fail-closed without it); `confirmed-unclaimed` assurance restated as provider-scoped and owner-accepted (D6-OD-23) | Two agreeing providers are not proof of network freshness; independence was assumed, not evidenced |
| **F23** | §8.6 (scope cases + prohibition restatement), §7.5 (scope corollary), §14.1 (scope note), §17.12, §20 (D6-OD-20 note) | Replaced the contradictory "never hidden merely because missing from the inventory" sentence with three explicit scope cases (Case A in-scope / Case B rotated-out / Case C never-inventoried); Case A detection unaffected; Case B history immutable + blind-window auditability + reintroduction semantics; Case C explicitly outside scope with no detection claim; coverage claims bounded by the attestation | "Never observed" and "never hidden when missing from the inventory" cannot both be true for a never-inventoried wallet |
| **F24** | §12.1 (revised), **new §12.9**, §13.2 (`delivered_at`, `claimed_at_slot`/`claimed_at_ts`), §17.8 (D6-A-8.1 updated), §17.13, §20 (D6-OD-2) | Verified the on-chain claim timestamps in source (`claim_record.rs`, `claim_lp_proceeds.rs`) and adopted `claimed_at_ts`/`claimed_at_slot` as the claim-time component; defined five measured intervals (M1–M5) with clock/skew/unknown-timestamp rules; added `delivered_at` (set only on channel acknowledgment); **recalculated the budget to ≤ 9 minutes** and documented the v1.2 "2 cadence periods + margins" inconsistency instead of hiding it | The v1.2 metric measured the wrong interval; webhook acceptance was treated as delivery; the 10-minute budget's own derivation contradicted itself |
| **F25** | §9.4 (restated direction-free), §17.14 | Added the **symmetric positive-evidence test matrix** (11 scenarios: both directions, unavailable/suspect variants on both sides, both-positive, both-absent, both-unavailable, invalid artifact, in-scope leaf-absent), each specifying retained evidence, alerts, classification authority, transition permission, and reconciliation separateness | D6-A-3.27 covered only the primary-positive direction; the preservation principle must be tested symmetrically |
| **F12-C** | §12.8 (delivery-failure hierarchy), §16.2 (row 21), §20 (D6-OD-22) | Defined the full delivery-failure hierarchy: retry → secondary webhook → bounded local spool with re-transmission → dead-man's-switch independence → honest declaration that total external-path failure leaves visibility unguaranteed (owner-accepted limitation, D6-OD-22) → recovery summaries; spool overflow surfaced honestly | The fallback itself depends on external infrastructure that can fail; guaranteed visibility under total failure would be a false claim |
| **F13-C** | §19.1 (corrected), §17.8 (D6-A-8.6 unchanged reference) | Corrected the cost formulas: shared probes + genesis checks are re-issued **per attempt**, not per run (a retry after a 1–8 min backoff cannot reuse stale probes); worst-case shared cost corrected (5,760/day at 5 attempts, not 1,152); worst-case totals corrected (N = 10: 34,560/day, not 29,952); nominal figures unchanged; headroom rule uses corrected totals | The v1.2 worst-case arithmetic silently assumed fresh probes at retry time |
| Baseline refresh | §2 | Heads re-fetched 2026-12-01 for v1.3 — identical to the pins; F24 source verification performed at the current protocol head (`claim_record.rs` blob `b2d345de`, `claim_lp_proceeds.rs` blob `fb4061e6`); F20 verified against the documented PostgreSQL advisory-lock signatures | Never assume old SHAs are current |

### B.4 — Change log v1.3-draft → v1.4-draft (corrections F12-C, F13-C, F24)

| Item | Affected sections | Exact change | Rationale |
| --- | --- | --- | --- |
| **F12-C** (v1.4) | **§12.8 (rewritten)**, §12.5, §13.2 (`delivery_state`, `delivery_attempts`, `last_delivery_attempt_at`, `delivery_ack_kind`, `spool_event_id`), §16.2 (rows 21–22), **§17.15 (new)**, §19.2, Appendix A, §20 (D6-OD-24…27) | Separated **five mechanisms** (primary delivery / evidenced-independent secondary delivery / durable external spool with retry-replay / dead-man's-switch liveness / recovery-reconciliation); defined delivery independence and its failure conditions with fail-closed validation and an owner-accepted single-path mode; replaced the v1.3 local-disk spool with a **durable external spool** (acknowledged-write semantics, event identity/idempotency, ordered replay, bounded retry/escalation with a `permanently-undeliverable` terminal state, restart/host-replacement dedup, storage-outage/full/corruption behavior, retention/deletion policy, recovery reconciliation); defined the **event-delivery state machine** (created → persisted → delivery-attempted → acknowledged → failed → retrying → escalated → recovered-replayed → permanently-undeliverable) with per-protocol acknowledgment semantics and machine acceptance strictly distinct from human acknowledgment; scoped the dead-man's switch to liveness only — heartbeats are never event delivery and never evidence of delivery; added 14 acceptance tests (D6-A-15.1–15.14) | v1.3 conflated event delivery with runner liveness (a heartbeat is not an event delivery) and assumed local-disk spool durability on hosted scheduled invocations, where process termination, instance replacement, or host loss can destroy it |
| **F13-C** (v1.4) | **§19.1 (envelope)**, **§19.3 (new)**, §12.2 (capacity coupling), §16.2 (row 23), **§17.16 (new)**, §19.2, §20 (D6-OD-19 updated, D6-OD-28 new) | Defined the **operating envelope** as six quantities (nominal / degraded planning estimate / five-attempt maximum retry demand / maximum on-demand demand / **combined bounded operating demand** / declared unbounded conditions) with per-provider splits, complete shared-probe retry accounting, and an explicit no-catch-up recovery statement; **replaced the 2× nominal headroom rule** (shown inconsistent: 2× nominal = 13,824/day at N = 10 vs. 34,560/day five-attempt scheduled worst — 40% coverage) with an envelope-derived minimum-capacity rule (per-provider plan limits ≥ combined bounded demand × owner-approved headroom factor; fail-closed validation); specified the **safe rate-limit response** (backpressure order, claim-evidence dispatch priority, rate-limited evidence can never yield an authoritative classification); specified **concurrency and burst bounds** (run caps, wallet concurrency, retry-overlap and recovery-burst behavior, idempotency) with the explicit statement that the per-wallet advisory lock does not bound provider-wide volume; added 14 formula-derived acceptance tests (D6-A-16.1–16.14) | v1.3's capacity rule contradicted its own request model — a capacity requirement derived from nominal demand cannot support a five-attempt retry policy plus on-demand demand |
| **F24** (v1.4) | **§12.9 (rewritten)**, §12.1 (measurement model), §13.2 (`clock_offset_estimate_ms`, `clock_offset_uncertainty_ms`, `time_reference_status`), §16.2 (row 24), §17.8 (D6-A-8.6), §17.13 (D6-A-13.9 updated), **§17.17 (new)**, §20 (D6-OD-29) | Separated **seven time concepts** (on-chain claim timestamp / on-chain claim slot / RPC observation time / host wall-clock / host monotonic elapsed / alert creation / delivery acknowledgment); adopted a **reproducible host clock-offset method** (owner-configured ≥ 2 independent NTP sources, per-run sampling, median-of-5 estimate, recorded uncertainty from spread + network delay, MAD outlier rejection, unavailable-reference handling, per-run auditable recording); **classified validator-clock offset as an unverified assumption** the design cannot measure — the v1.3 "measured host-vs-validator skew" wording (which used the claim-to-observation interval as skew evidence) is corrected in place and replaced with claim-timestamp **anomaly** flagging (integrity check, not measurement); restated **M1–M5 under the uncertainty model** (time basis per interval, monotonic usage, clock-step/restart effects, unknown/imputed rules); restated the **9-minute objective** as a healthy-operation objective measured with raw timestamps (never offset-corrected), reported with uncertainty or as **indeterminate**; added 12 acceptance tests (D6-A-17.1–17.12) | The difference between an on-chain timestamp and a later observation contains both detection delay and unknown clock offset, so it cannot establish skew; v1.3 named skew thresholds without a reproducible measurement method |
| Owner decisions | §20 | Added **D6-OD-24…29** (delivery mechanisms + independence evidence; durable spool mechanism; spool retention/capacity; single-path policy; capacity envelope + concurrency inputs; time-reference configuration); updated D6-OD-2 (measurement model), D6-OD-19 (envelope-based budget), D6-OD-22 (redundancy scope) | Unresolved owner choices must be decisions, never silently made by engineering |
| Baseline refresh | §2 | Heads re-fetched 2026-12-01 for v1.4 — all four identical to the v1.1–v1.3 pins; the three corrections depend on no new source facts (F12-C/F13-C are design/arithmetic corrections; F24's on-chain timestamp facts verified in v1.3 at the unchanged protocol head); §13/§12.8 design confirmed still greenfield | Never assume old SHAs are current |
| Consistency pass | Document-wide | Removed v1.3 statements contradicting the v1.4 design (local-disk spool durability; dead-man's switch as delivery fallback; 2× headroom rule; "measured host-vs-validator skew"); reconciled §12.1/§12.2/§12.5/§12.8/§12.9/§13.2/§16.2/§17/§19/§20 and the appendices; added the §17 execution-status rule (every test proposed / implemented / executed — all currently proposed); repaired two pre-existing v1.3 table-format defects (the §4.3 F22 finding cell contained unescaped pipes inside inline code, and the §17.4 table's header had one fewer column than rows D6-A-4.17–4.27 — a Persist column was added and rows aligned); F20–F25 resolutions preserved without regression (verified line-by-line against v1.3) | A coherent specification must not carry stale claims its own revision disproves |

### B.5 — Change log v1.4-draft → v1.5-draft (corrections F26–F29)

| Item | Affected sections | Exact change | Rationale |
| --- | --- | --- | --- |
| **F26** (v1.5) | **§12.9 (interval definitions rewritten)**, §12.1 (measurement model + alarm units), §13.2 (`detection_latency_seconds` comment corrected), §16.2 (row 25), §17.17 (extended), §20 (D6-OD-32) | Corrected the reversed v1.4 subtraction notation (M1 `T1 − T3` → `observed_at − claimed_at_ts`; M5 `T1 − T7` → `delivered_at − claimed_at_ts`); defined explicit start event, end event, time source, and measurement method for every interval; made the seconds→milliseconds conversion mandatory and centralized (on-chain `claimed_at_ts` is seconds; host timestamps are milliseconds); introduced the measured/provisional/indeterminate/unknown outcome taxonomy replacing implicit pass/fail; stated that host NTP measures the host against its time references and cannot bound validator-clock offset; labeled all cross-domain differences apparent/raw under the unverified validator-offset assumption; prohibited inferring validator skew from claim-to-observation time and imputing missing/anomalous time data as zero; restated the nine-minute objective with an explicit statement of what it measures and cannot prove (retained — never a verified elapsed-time pass); added 8 acceptance tests (D6-A-17.13–17.20) and repaired the leftover v1.4 SQL comment that still described the discarded v1.2 slot-time proxy | §12.9 as written evaluated M1/M5 negative; mixed units made the definitions non-executable as subtraction; host NTP cannot establish validator-clock accuracy, so interval outcomes need an honest outcome taxonomy |
| **F27** (v1.5) | **§19.3 (rewritten)**, §19.1 (envelope labeling), §12.2 (pointer), §16.2 (row 26), §17.16 (16.10/16.11 revised; 16.15–16.20 new), §20 (D6-OD-28 updated, D6-OD-31 new) | Defined every §19.3 variable: `max_concurrent_runs` = **global cap across run kinds** (proposed 2) with `max_concurrent_scheduled_runs` (1) / `max_concurrent_on_demand_runs` (2) as per-kind sub-caps and fail-closed validation of global ≤ sum of sub-caps — resolving the v1.4 ambiguity that read as three concurrent runs against D6-A-16.11's expectation of two; distinguished concurrent runs, wallet workers per run (`max_wallet_concurrency`), concurrent provider requests (derived per-provider in-flight bound, 10 at proposed defaults), and requests inside the provider rate-limit window (a provider-plan property recorded per D6-OD-31 — the daily quota is not per-second capacity evidence); derived the per-provider peak request rate from actual worker/retry/overlap/shared-probe behavior including the retry ladder's repeated shared probes; labeled the daily five-attempt figures a **conservative theoretical envelope** (overlapping ticks are skipped, so the achievable maximum is lower) with the basis stated; kept hard limits, backpressure, defer/refusal, and recovery rules; kept the rule that rate-limited/incomplete evidence can never yield an authoritative classification; kept per-wallet advisory locks distinct from provider-wide rate controls; recorded missing provider quotas/capacity as owner decisions, never invented; **retained the v1.4 daily request arithmetic unchanged** (independently verified correct) | The per-second capacity/concurrency model was undefined; two separately defined limits contradicted the acceptance-test expectation; per-attempt counts and daily quotas do not establish burst capacity |
| **F28** (v1.5) | **§12.8 (delivery-guarantee statement, crash window, reconciliation)**, §12.5 (delivery honesty), §13.2 (`duplicate_delivery_count`), §16.2 (row 27), §17.15 (15.9 rewritten; 15.15–15.20 new), §20 (D6-OD-30 new) | Chose and documented one honest guarantee — **at-least-once** (Option B): duplicates at the destination are possible and disclosed; stable event identity (UUID) is preserved for correlation and operator deduplication; exactly-once notification is never claimed for a generic webhook; specified the crash-after-acknowledgment/before-spool-completion window (destination accepts and acknowledges → runner crashes → replay after recovery → destination may process twice) and the post-recovery reconciliation among destination acknowledgment evidence, spool state, and database delivery state (spool-first resolution, duplicates counted in `duplicate_delivery_count`); explicitly distinguished internal spool idempotency (at-most-once replay per schedule, no loss) from destination-side idempotency; preserved the durable-external-spool requirement (ephemeral local disk still not durable); kept Option A (destination-enforced idempotency) available strictly as owner decision D6-OD-30 with proven capability, recorded idempotency-record retention, and tests against the selected actual mechanism before any duplicate-suppression claim, failing closed to at-least-once when absent/unproven/retention-lapsed; no provider or destination capability invented | A UUID event identity does not make a generic webhook receiver idempotent; the v1.4 "destination dedup via event id / exactly one effective notification" wording overclaimed; the critical crash window was unspecified |
| **F29** (v1.5) | **§12.8 (branching state machine + permitted-transition table)**, §12.5 (machine reference corrected), §13.2 (`event_state_history`), §16.2 (row 28), **§17.18 (new suite)** | Replaced the misleading linear lifecycle with an explicit **branching state machine** in which acknowledgment and failed delivery are alternative outcomes of an attempt; defined terminal states (`acknowledged`, `recovered/replayed`, `permanently-undeliverable`) vs. recoverable states; defined acknowledgment as per-channel and terminal for the whole event-delivery operation once any owner-approved channel acknowledges; defined secondary-channel delivery as an audit-trail difference, not an outcome change; defined spool-replay interaction with already-acknowledged events (skipped, except through the F28 crash window) and the post-replay state (`recovered/replayed`, a terminal-success delivered variant); required a durable audit record for permanently-undeliverable events (retention-window spool record, recovery summary, alert payload, §13.4 archival); kept machine acknowledgment distinct from human acknowledgment and the heartbeat a liveness signal only; required consistency among database status, spool status, alert reports, and tests via one transition table, with **prohibited transitions rejected by the writer** (tested D6-A-18.10); added 10 acceptance tests (D6-A-18.1–18.10) | v1.4's linear presentation made successful acknowledgment and failed delivery look sequential; state semantics, terminality, replay interaction, and transition legality were undefined |
| Owner decisions | §20 | Added **D6-OD-30…32** (delivery guarantee + destination idempotency; provider rate-limit unit/window evidence; treatment of the unbounded validator offset in latency reporting) and updated **D6-OD-28** (global `max_concurrent_runs` cap); the register is now D6-OD-1…32 | Unresolved owner choices must be decisions with safe defaults, never silently made by engineering |
| Baseline refresh | §2 | All four heads re-fetched live on 2026-12-01 — identical to the v1.1–v1.4 pins; PR #10 confirmed open/draft/unmerged at `6f4d29a` before editing; the four corrections depend on no new source facts | Never assume old SHAs are current |
| Consistency pass | Document-wide | Reconciled §12.1–§12.9, §13.2, §16.2, §17, §19, §20 and all appendices with the four corrections; updated the §17 execution-status rule for the fourth suite (§17.15–§17.18); corrected the leftover v1.4 `detection_latency_seconds` comment (still describing the discarded v1.2 slot-time proxy); verified F1–F25 and the v1.4 corrections preserved without regression (F20 lock-key mapping, slot-based ordering, retention lifecycle, common-mode staleness, inventory scope, symmetric positive evidence, F24 host/validator separation — all unchanged) | A coherent specification must not carry stale claims its own revision disproves |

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
| F11 | §12.1–§12.3 | Measurable latency budget; explicit degraded/outage behavior; no false maximum promise | D6-A-8.1–8.5 |
| F12 | §12.8, §12.5 | Out-of-band health independent of the store; missing-run detection; quiet-vs-failed; delivery honesty | D6-A-4.20–4.24, D6-A-8.5 |
| F13 | §19.1 | Cost derived from the call pattern in code; per-wallet vs. shared distinguished | D6-A-8.6 |
| F14 | §8.6 | Complete membership × leaf × record matrix; rotation semantics; prohibitions enforced | D6-A-7.1–7.8, D6-A-1.12–1.13 |
| F15 | §9.3 | Cross-provider head-lag detection; tautology documented and tested away | D6-A-3.11 (rewritten), D6-A-3.21–3.22 |
| F16 | §13.3 | Advisory-lock serialization + post-lock re-read; idempotent; concurrent test | D6-A-4.17–4.19 |
| F17 | §13.4 | Full-entity retention incl. monitor runs; child-first deletion; referenced-evidence invariant | D6-A-4.25–4.27 |
| F18 | §9.8 | Every-run genesis verification for both providers; cache rejected; fail closed | D6-A-3.23–3.26 |
| F19 | §9.4 | Positive evidence preserved + independent alerts under disagreement; unverified until resolution | D6-A-3.27–3.29 |
| F20 | §13.3, §13.2 | Valid 64-bit lock-key mapping with full specification; slot-governed observation ordering; stale/equal/missing-context rules | D6-A-9.1–9.8 |
| F21 | §13.4, §13.2 (`d6_retention_log`) | Complete archive→verify→delete→audit lifecycle for every entity; dependency-aware deletion order | D6-A-10.1–10.6 |
| F22 | §9.3, §9.7, §10.7 | Freshness properties separated; common-mode staleness declared residual; evidence-based provider independence; scoped assurance level | D6-A-11.1–11.8 |
| F23 | §8.6, §7.5, §14.1 | Three scope cases; scope-accurate evidence language; attestation-bounded coverage claims | D6-A-12.1–12.7 |
| F24 | §12.1, §12.9, §13.2 | Source-verified on-chain claim timestamps adopted; M1–M5 intervals; `delivered_at`; recalculated 9-minute budget; **v1.4**: seven time concepts separated, reproducible NTP host-offset measurement with recorded uncertainty, validator offset = unverified assumption, indeterminate reporting | D6-A-13.1–13.11, D6-A-17.1–17.12 |
| F25 | §9.4, §17.14 | Direction-independent evidence preservation, tested symmetrically across 11 scenarios | D6-A-14.1–14.11 |
| F12-C | §12.8, §12.5, §13.2 | **v1.4**: five mechanisms separated; evidenced-independent secondary delivery; durable external spool with retry/replay and precise event-delivery states; dead-man's switch = liveness only; total-failure limitation declared | D6-A-15.1–15.14, D6-A-13.8, D6-A-8.5 (joint) |
| F13-C | §19.1, §19.3 | **v1.4**: retry-inclusive formulas + operating envelope (combined bounded demand, per-provider split) replacing the 2× rule; safe rate-limit response; concurrency/backpressure bounds | D6-A-16.1–16.14, D6-A-8.6 |
| F26 | §12.1, §12.9, §13.2 | **v1.5**: end-minus-start interval definitions with named start/end events, time sources, and measurement methods; seconds→milliseconds normalization via one shared function; measured/provisional/indeterminate/unknown outcome taxonomy; host NTP scoped to host-vs-reference measurement; validator offset stays an unverified assumption; apparent/raw labeling; no zero imputation; 9-minute objective honestly scoped | D6-A-17.13–17.20 (new), D6-A-17.1–17.12 (retained), D6-A-13.1–13.11 |
| F27 | §19.1, §19.3 | **v1.5**: one coherent concurrency model — `max_concurrent_runs` defined as a global cap (proposed 2) with per-kind sub-caps; wallet workers, concurrent provider requests, and the provider rate-limit window distinguished; derived per-provider peak-rate bound; daily figures labeled a conservative theoretical envelope; v1.4 daily arithmetic retained unchanged | D6-A-16.15–16.20 (new), D6-A-16.1–16.14 (retained; 16.10/16.11 revised), D6-A-8.6 |
| F28 | §12.8, §12.5, §13.2 | **v1.5**: at-least-once delivery contract; crash-after-ack/before-spool-completion window specified with reconciliation; duplicate detection/representation; internal vs. destination-side idempotency distinguished; exactly-once only with owner-approved, tested destination idempotency (D6-OD-30) | D6-A-15.9 (rewritten), D6-A-15.15–15.20 (new), D6-A-15.1–15.8/15.10–15.14 (retained) |
| F29 | §12.8, §12.5, §13.2 | **v1.5**: branching event-delivery state machine replacing the linear sequence; terminal/recoverable states; per-channel terminal acknowledgment; replay interaction and post-replay state; durable audit for permanently-undeliverable; machine vs. human acknowledgment; enforced permitted/prohibited transitions | D6-A-18.1–18.10 (new) |

**Execution status:** all tests above are **specified, not executed** — every row is a **proposed test, not yet implemented**. No test has been run and no implementation exists; the matrix defines what must pass before the corresponding PR merges (§17 execution-status rule). No proposed test is reported as passing anywhere in this document.

---

## Appendix D — Finding disposition register (F1–F25)

**Status after this revision: every finding F1–F25 plus the corrections F12-C and F13-C (v1.4) and F26–F29 (v1.5) carries an explicit disposition. None remains an "open blocker"; implementation approval is gated on the §20 owner decisions (D6-OD-1…32) and the D5 prerequisite (§11.5), not on unresolved findings.** Dispositions distinguish design resolution (this document) from executed verification (nothing has been executed — see the evidence-discipline note). Resolved in specification only: each disposition remains subject to implementation and operational proof via its acceptance tests, none of which has been implemented or executed.

| Finding | Disposition | Resolved by | Residual dependency |
| --- | --- | --- | --- |
| F1 | **Resolved** (v1.1; re-verified v1.2, no regression) | Two-dimension evidence model; `claimed` reachable from claim evidence alone (§8.1–§8.3, §8.6 rows 3/5/7) | — |
| F2 | **Resolved** (v1.1; re-verified) | Dual-provider finalized same-run agreement for authoritative no-claim; provisional never authoritative (§9.1, §9.4) | — |
| F3 | **Resolved** (v1.1; re-verified) | Exact batched-method contract; no over-claimed guarantees (§9.2, §9.7) | — |
| F4 | **Resolved** (v1.1; extended v1.2) | Schema redesign; v1.2 adds `provider_freshness`, `detection_latency_seconds`, `delivery_channel` (§13.2) | — |
| F5 | **Resolved** (v1.1; extended v1.2) | Tiered retention with pinning; v1.2 completes the lifecycle incl. monitor runs (§13.4) | — |
| F6 | **Resolved** (v1.1; re-verified + Clarification C) | Actionability gate fail-closed; intermediate-state tests (§14.5, §18.2); global impact explicit | D6-OD-13 at activation time |
| F7 | **Resolved** (v1.1; extended v1.2 Clarification A) | Verifiable owner approval; approval-semantics hierarchy + completeness-uncertainty reporting (§7.2, §7.5) | D6-OD-1/14; owner inventory content |
| F8 | **Resolved** (v1.1; retained v1.2, Clarification D) | D5 gate fail-closed; v1.4 roadmap governing (§11.5, §2) | Actual owner-recorded D5 acceptance |
| F9 | **Resolved** (v1.1; re-verified) | Zero-amount records valid; validity = derivation + owner + discriminator + fields (§8.4) | — |
| F10 | **Resolved** (v1.1; re-verified) | GraveVault vs. AMM identities separated with distinct sources (§10) | — |
| F11 | **Resolved** (v1.2) | Measurable latency budget; explicit degraded modes; unbounded-during-outage made honest and visible (§12.1, §12.8) | D6-OD-2 |
| F12 | **Resolved** (v1.2) | Out-of-band webhook + dead-man's switch + missing-run identification + recovery notices (§12.8) | D6-OD-18 |
| F13 | **Resolved** (v1.2) | Cost recomputed in code from the call pattern; v1.0 figure discarded (§19.1) | D6-OD-19 |
| F14 | **Resolved** (v1.2) | Complete decision matrix + rotation semantics + scope boundary (§8.6) | D6-OD-20 |
| F15 | **Resolved** (v1.2) | Tautology documented; cross-provider head-lag detection + rewritten test (§9.3) | D6-OD-5 (tolerance) |
| F16 | **Resolved** (v1.2) | Transaction-scoped advisory locks + post-lock re-read + concurrent test (§13.3) | — |
| F17 | **Resolved** (v1.2) | Full-entity retention lifecycle incl. monitor runs; child-first deletion; invariant tested (§13.4) | D6-OD-9 |
| F18 | **Resolved** (v1.2) | Every-run genesis verification; cache explicitly rejected; fail-closed exclusion (§9.8) | — |
| F19 | **Resolved** (v1.2) | Positive evidence preserved under disagreement; independent alerts; unverified pending resolution (§9.4) | — |
| F20 | **Resolved** (v1.3) | Valid 64-bit advisory-lock key (SHA-256 mapping fully specified incl. collision behavior); slot-governed observation ordering; stale/equal/missing-context rules (§13.3) | — |
| F21 | **Resolved** (v1.3) | Complete lifecycle — archive → verify → delete → audit trail — for every entity, dependency-ordered; archival failure pins rows and alerts (§13.4) | D6-OD-9 |
| F22 | **Resolved** (v1.3) | Freshness properties separated; common-mode staleness declared residual; evidence-based provider independence; scoped assurance owner-accepted (§9.3, §10.7) | D6-OD-21, D6-OD-23 |
| F23 | **Resolved** (v1.3) | Scope cases A/B/C replace the contradictory v1.2 language; attestation-bounded coverage (§8.6, §7.5) | D6-OD-20 |
| F24 | **Resolved** (v1.3; revised v1.4) | v1.4 completes the measurement model: seven time concepts separated; reproducible NTP host-offset measurement with recorded uncertainty; validator-clock offset explicitly an unverified assumption (claim-to-observation interval never used as skew evidence); M1–M5 restated under uncertainty; 9-minute objective = raw-timestamp healthy-operation objective with indeterminate state (§12.9, §12.1) | D6-OD-2, D6-OD-29 |
| F12-C | **Resolved** (v1.3; revised v1.4 — specification only) | v1.4 separates the five mechanisms (delivery / independent secondary / durable external spool / liveness / recovery); delivery states and acknowledgment semantics defined precisely; local-disk durability rejected for hosted invocations; independence validated fail-closed (§12.8) | D6-OD-24, D6-OD-25, D6-OD-26, D6-OD-27, D6-OD-22 |
| F13-C | **Resolved** (v1.3; revised v1.4 — specification only) | v1.4 derives capacity from the complete operating envelope (combined bounded demand 36,360/day per-provider 18,180 at N = 10; formula-derived for any N) and replaces the 2× rule; safe rate-limit response specified; concurrency/burst bounds specified (§19.1, §19.3) | D6-OD-19, D6-OD-28 |
| F25 | **Resolved** (v1.3) | Direction-free preservation principle restated; symmetric 11-scenario test matrix (§9.4, §17.14) | — |
| F26 | **Resolved** (v1.5 — specification only) | Interval direction corrected (M1 = `observed_at − claimed_at_ts`; M5 = `delivered_at − claimed_at_ts`, end minus start); explicit units with a centralized seconds→milliseconds conversion; per-interval start/end events, time sources, and measurement methods; measured/provisional/indeterminate/unknown outcome taxonomy; host NTP explicitly scoped to host-vs-reference measurement (never a validator bound); no validator-skew inference from claim-to-observation time; cross-domain values labeled apparent/raw under the unverified assumption; no zero imputation; nine-minute objective retained with an honest scope statement (§12.1, §12.9) | D6-OD-2, D6-OD-29, D6-OD-32 |
| F27 | **Resolved** (v1.5 — specification only) | One coherent concurrency model: `max_concurrent_runs` defined as the global cap across run kinds (proposed 2) with per-kind sub-caps (1/2) and fail-closed validation; every §19.3 variable defined; concurrent runs / wallet workers / concurrent provider requests / rate-limit-window demand distinguished; per-provider peak request rate derived from actual worker, retry, overlap, and shared-probe behavior; hard limits, backpressure, defer/refusal, and recovery specified; incomplete/rate-limited evidence still never yields an authoritative classification; advisory locks distinguished from provider-wide rate controls; daily five-attempt figures labeled a conservative theoretical envelope with the basis stated; v1.4 daily arithmetic retained unchanged (independently verified); missing quotas/capacity recorded as owner decisions (§19.1, §19.3) | D6-OD-19, D6-OD-28, D6-OD-31 |
| F28 | **Resolved** (v1.5 — specification only) | At-least-once delivery contract chosen and documented (Option B): duplicates possible and disclosed, stable event identity for correlation/operator dedup, exactly-once never claimed for generic webhooks; crash-after-acknowledgment/before-spool-completion window specified with spool-first reconciliation and `duplicate_delivery_count` evidence; internal spool idempotency explicitly distinguished from destination-side idempotency; durable external spool requirement preserved; Option A (destination-enforced idempotency) reserved for owner decision D6-OD-30 with proven capability, recorded idempotency-record retention, tests against the actual mechanism, and fail-closed degradation (§12.8) | D6-OD-30 |
| F29 | **Resolved** (v1.5 — specification only) | Branching event-delivery state machine replaces the linear sequence; terminal (`acknowledged`, `recovered/replayed`, `permanently-undeliverable`) vs. recoverable states; acknowledgment per-channel and terminal for the whole operation once any owner-approved channel acknowledges; secondary-channel delivery recorded as audit trail; spool replay skips acknowledged events (crash-window exception per F28); post-replay state = `recovered/replayed`; durable audit record for permanent undeliverability; machine vs. human acknowledgment separated; heartbeat = liveness only; database/spool/report consistency via one transition table with prohibited transitions rejected by the writer (§12.8, §12.5, §13.2) | — (tests D6-A-18.1–18.10) |

**Execution status honesty:** all resolutions are **design-level**. The acceptance tests cited are **specified, not executed** (every test is a proposed test, not yet implemented — §17 execution-status rule); no test has been run, no implementation exists, and no runtime behavior was observed in producing this revision. Tests marked (o) additionally require ops drills at deployment time. Findings marked "resolved in specification only" remain subject to implementation and operational proof before any operational claim. The v1.1 Appendix D (F11–F14 "open") is superseded by this table; its original text remains in PR #10's commit history for audit.
