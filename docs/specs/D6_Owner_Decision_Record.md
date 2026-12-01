# D6 Owner Decision Record — Approved Defaults and Storage Architecture

**Document ID:** GY-D6-ODR-001 **v1.3**
**Status:** OWNER DECISIONS RECORDED — active record. Documentation only.
**Date:** 2026-12-01 (UTC+8); v1.1 revision 2026-12-02 (UTC+8); v1.2 revision 2026-12-02 (UTC+8); v1.3 revision 2026-12-02 (UTC+8)
**Approved baseline:** GY-D6-SPEC-002 v1.11-draft (merged via PR #10, commit `f277721f0efeeebb488875cc0a67c58b90789143` on `main`), §20 register D6-OD-1…D6-OD-33
**Companion specification:** GY-D6-SPEC-002 v1.15-draft (`docs/specs/D6_Implementation_Specification_v1_15_draft.md`) — the current specification revision, which carries these decisions into the specification (§4.12, §4.13, §4.14, §4.15, §20, §20.1, §20.2, §13.1, §13.4, Appendices B.13–B.15) and registers D6-OD-34, D6-OD-35, and D6-OD-36 in its §20 register; supersedes v1.14-draft and earlier revisions (preserved unchanged)
**Related:** DR-003 (GY-M1-OWNER-DECISIONS-001); D5 independent-revalidation design (operational acceptance **pending** — §6 below)
**Revision note (pre-merge, same PR):** §4's OD-33 exception wording corrected per independent review of PR #11 — the correction restates the conditional, owner-recorded-only exception process already defined in the approved OD-33 default; **no decision or approved value changed.**
**Revision note (v1.1, 2026-12-02):** §9 added — the owner's explicit authorization of the existing commit-attribution records of PR #12's seven agent-generated commits as new decision entry **D6-OD-34** (owner governance / audit-trail only). **No decision D6-OD-1…D6-OD-33 is altered**; every approved default, condition, safeguard, and qualification above is preserved verbatim.
**Revision note (pre-merge, same PR): companion specification at v1.13-draft.** The companion-specification reference, §8, and §9.3(5) below now cite **GY-D6-SPEC-002 v1.13-draft** (committed on this branch; SHA-256-pinned `40fdbd8fa0efa3567ad5bfa9fe8a011294353ee57534eab1f8cf01f73f9f137b`, 682,485 bytes), which adds §4.13 and the §20 register's D6-OD-34 row (status **Owner Approved — Attribution Accepted**, Appendix B.13 change-log entry "D6-OD-34 registered") with all 33 existing register rows (D6-OD-1…D6-OD-33) **byte-identical to v1.12-draft**; §9.3(5) is annotated as completed accordingly. **No decision D6-OD-1…D6-OD-34 is changed and no record version bump — documentation-pointer consistency update only.**
**Revision note (v1.2, 2026-12-02):** §10 added — the owner's explicit authorization of the three existing PR #13 commits recorded under the agent-selected identity `GraveYield Engineering <engineering@graveyield.invalid>` as new decision entry **D6-OD-35** (owner governance / audit-trail only). **No decision D6-OD-1…D6-OD-34 is altered** — D6-OD-34 remains limited to PR #12 exactly as recorded in §9; the companion-specification reference, §8, and §10.3(7) now cite **GY-D6-SPEC-002 v1.14-draft**, which registers D6-OD-35 in its §20 register. Every approved default, condition, safeguard, and qualification above is preserved verbatim.
**Revision note (pre-merge correction, same PR, no version bump):** two documentation-accuracy corrections applied before merge — (1) the intro normative-surface pointer now cites **GY-D6-SPEC-002 v1.15-draft** (it still cited v1.14-draft, superseded by this PR's v1.15-draft registration); (2) §11.1's provenance wording now records the exact GitHub signature metadata (`verification.verified = false`, reason `unsigned`) instead of an inaccurate description of the API response. No decision D6-OD-1…D6-OD-36 is altered; no authorization scope, boundary, or approved default is changed; §9 and §10 are byte-identical to the previous commit.
**Revision note (pre-merge correction 2, same PR, no version bump):** §11.3(5)'s description of the documentation commits recording this decision corrected — the recording commits (`d578571f53d1a1a3a610ff4958626405b597b675`, `e52ff464a8d5228595d18b192bed6bd8d6a2e56d`) were created by the authorized agent using the owner-directed, GitHub-linked `sethoshi18` metadata (author and committer identical on each, both unsigned); the former statement that their provenance "remains subject to future owner action" removed as inaccurate — no further attribution authorization is required for these commits, and no claim is made that the owner personally performed the Git operations. No decision D6-OD-1…D6-OD-36 is altered; no new owner decision is created; §9 and §10 are byte-identical.
**Revision note (v1.3, 2026-12-02):** §11 added — the owner's explicit authorization of the two PR #13 commits that record decision D6-OD-35 (the GY-D6-SPEC-002 v1.14-draft registration commit `719396c644e49e7a17197f315387d48b21ec65df` and the GY-D6-ODR-001 v1.2 commit `e4153db690a9cbf87a6de731e359e66bf5315380`, which is PR #13's current reviewed head) as new decision entry **D6-OD-36** (owner governance / audit-trail only). **No decision D6-OD-1…D6-OD-35 is altered** — D6-OD-34 remains limited to PR #12 exactly as recorded in §9, and D6-OD-35 remains limited to the three commits recorded in §10.1; the companion-specification reference, §8, and §11.3(7) now cite **GY-D6-SPEC-002 v1.15-draft**, which registers D6-OD-36 in its §20 register. Every approved default, condition, safeguard, and qualification above is preserved verbatim.

This is the **canonical, standalone record of the GraveYield Protocol owner's D6 decisions**. It is the single source of truth for owner-decision status. The v1.15-draft specification's §20 register is the normative specification surface and must be kept consistent with this record; any future change to an owner decision is made by a new revision of both documents, never by silently editing an approved default or a historical specification version (v1.0-draft … v1.11-draft remain preserved unchanged).

**Decision 1 — all 33 proposed owner defaults approved.** The owner has explicitly approved every proposed default in v1.11 §20, D6-OD-1 through D6-OD-33. Each is recorded below as **Owner Approved — Default Accepted** with the **exact proposed values, conditions, safeguards, and qualifications** from the merged v1.11 specification, reproduced verbatim. No default has been modified. Where v1.11 marked a value "proposed (not decided)" or a "safe default while unresolved" posture, the owner's approval makes that proposed value or posture the decided policy exactly as written — it does not select, contract, or verify any actual provider, account, destination, credential, infrastructure mechanism, or operational configuration (see §5).

**Decision 2 — PostgreSQL + Arweave storage architecture approved.** The owner has additionally approved the two-tier storage architecture recorded in §3 below, reflected in the v1.12 specification's updated D6-OD-8 and D6-OD-9 (with their approved retention requirements preserved unchanged).

**Decision 3 — existing D6-0 commit attribution authorized (D6-OD-34, v1.1).** The owner has explicitly authorized the seven existing, unsigned, unlinked commits of PR #12 (`GraveYield/salvor-bots`) to remain as recorded, as the work of the owner's authorized agent. Recorded in full in §9 below; an owner-governance and audit-trail decision only — no code change, no approval-right grant, no D6-OD-1…33 change.
**Decision 4 — PR #13 agent-selected commit attribution authorized (D6-OD-35, v1.2).** The owner has explicitly authorized the three existing commits of PR #13 recorded under the agent-selected identity `GraveYield Engineering <engineering@graveyield.invalid>` to remain as recorded. Recorded in full in §10 below; an owner-governance and audit-trail decision only — no code change, no approval-right grant, no D6-OD-1…34 change.
**Decision 5 — PR #13 documentation-commit attribution authorized (D6-OD-36, v1.3).** The owner has explicitly authorized the two existing PR #13 commits that record decision D6-OD-35 (the GY-D6-SPEC-002 v1.14-draft registration commit `719396c644e49e7a17197f315387d48b21ec65df` and the record's own v1.2 commit `e4153db690a9cbf87a6de731e359e66bf5315380`, PR #13's reviewed head) to remain as recorded. Recorded in full in §11 below; an owner-governance and audit-trail decision only — no code change, no approval-right grant, no D6-OD-1…35 change.

## 1. Approval table — D6-OD-1 … D6-OD-33

| ID | Decision (verbatim, v1.11 §20) | Approved default (verbatim, v1.11 §20) | Status |
| --- | --- | --- | --- |
| D6-OD-1 | Inventory storage location and the approved inventory **content** (owner data) | Repo file; owner's verified commit; digest-referenced | **Owner Approved — Default Accepted** |
| D6-OD-2 | Polling cadence and detection-latency budget (F11/F24: stage-by-stage nominal objectives, §12.1/§12.9; v1.4: measured as raw timestamps with recorded host-offset uncertainty, indeterminate when uncertainty exceeds budgets — a healthy-operation objective, never an SLA) | 5 min; **≤ 9 min healthy-operation end-to-end objective** (`claimed_at_ts` → `delivered_at`; the v1.2 10-minute figure corrected); no outage SLA promised — outage visibility guaranteed instead | **Owner Approved — Default Accepted** |
| D6-OD-3 | Inventory freshness budget and stale policy | 30 days; warn+flag (halt configurable) | **Owner Approved — Default Accepted** |
| D6-OD-4 | Finalized required for all authoritative classifications | Yes (§9.1) | **Owner Approved — Default Accepted** |
| D6-OD-5 | Secondary provider: required for authoritative no-claim (every run); cross-provider head-lag tolerance (F15); every-run identity verification (F18) | Required; 32 slots; freshness-suspect ⇒ provisional | **Owner Approved — Default Accepted** |
| D6-OD-6 | "Still unclaimed" heartbeat alerting | Optional, off by default | **Owner Approved — Default Accepted** |
| D6-OD-7 | Alert channels and escalation timeout | Ops channel + email; 30 min | **Owner Approved — Default Accepted** |
| D6-OD-8 | Storage selection | Managed PostgreSQL | **Owner Approved — Default Accepted** |
| D6-OD-9 | Retention periods (full per-entity lifecycle incl. monitor runs, §13.4) | Tier 1 ≥ 3 y; pinned evidence retained with Tier 1; unpinned (incl. unpinned runs) 180 d | **Owner Approved — Default Accepted** |
| D6-OD-10 | Suppression when inventory status undeterminable | Fail closed: suppression per last-known-good digest | **Owner Approved — Default Accepted** |
| D6-OD-11 | Reconcile v1.4 roadmap details vs. in-repo documents if conflicts emerge | Anchor to v1.4 + DR-003; raise conflicts | **Owner Approved — Default Accepted** |
| D6-OD-12 | Acceptance of the exact assurance-level statement (§9.7) in all D6-facing documentation | As written | **Owner Approved — Default Accepted** |
| D6-OD-13 | **Actionability-gate activation** (§14.5): conditions and authorization for turning `GY_CLAIMS_ACTIONABILITY_GATE = on` | Owner-authorized ops change after D6-5 acceptance | **Owner Approved — Default Accepted** |
| D6-OD-14 | **Approver allowlist** for inventory commits (F7): owner GitHub account(s), amendment procedure | Owner account(s) only; engineering excluded | **Owner Approved — Default Accepted** |
| D6-OD-15 | **D5 acceptance reference** (F8): who records it, where, and how D6 should verify it | `GY_D6_D5_ACCEPTANCE_REF` → owner-maintained decision record | **Owner Approved — Default Accepted** |
| D6-OD-16 | Provisional early-warning alerting policy (§9.1/§12.5) — enable, channel, volume limits | On, warning priority, per-wallet-per-day dedup | **Owner Approved — Default Accepted** |
| D6-OD-17 | Anomaly-review workflow (§8.4): who reviews `record_anomaly` warnings | Owner + reviewer | **Owner Approved — Default Accepted** |
| D6-OD-18 | **Out-of-band health infrastructure** (F12): the ops webhook endpoint and the external dead-man's-switch monitor, owned and operated outside D6's codebase | `GY_D6_HEALTH_WEBHOOK_URL` + `GY_D6_HEALTH_PING_URL` wired to owner-operated channels | **Owner Approved — Default Accepted** |
| D6-OD-19 | **RPC provider budget** (F13, F13-C v1.4): plan selection against the §19.1 **operating envelope** — combined bounded demand per provider × approved headroom factor (the 2× nominal rule is discarded: it covers 40% of the five-attempt worst case at N = 10); on-demand rate-limit cap | Each provider's plan (per-day **and** per-second limits) ≥ per-provider combined bounded demand × headroom factor — the **planning** side only, F27-A v1.7 (runtime enforcement is the §19.3 usable budget = plan limit ÷ factor); on-demand ≤ 60 runs/day; configuration validation fails closed below the envelope | **Owner Approved — Default Accepted** |
| D6-OD-20 | **Monitoring scope confirmation** (F14 row 8): D6 observes only inventory wallets of the current version; non-inventory wallets are never read | Confirmed scope as specified | **Owner Approved — Default Accepted** |
| D6-OD-21 | **Provider independence evidence** (F22): owner-recorded qualification per provider — distinct administrative control required; upstream infrastructure identity where disclosed; shared dependencies listed; referenced by `GY_D6_PROVIDER_INDEPENDENCE_REF` (§10.7) | Two distinct operating organizations with recorded evidence; undisclosed infrastructure recorded as residual risk, never assumed away | **Owner Approved — Default Accepted** |
| D6-OD-22 | **Out-of-band redundancy** (F12/F12-C): minimum external infrastructure (two delivery channels + one dead-man's-switch monitor, all on distinct failure domains from each other and from the D6 store) and owner acceptance of the total-failure residual limitation (§12.8) | ≥ 2 independent delivery channels + liveness monitor; total-failure visibility accepted as a limitation with recovery-time summaries, never a guarantee; heartbeats never reported as event delivery | **Owner Approved — Default Accepted** |
| D6-OD-23 | **Freshness assurance level** (F22): owner acceptance that `confirmed-unclaimed` is authoritative relative to the two evidenced-independent providers, with common-mode staleness as a declared residual risk (§9.3) | Accepted with the scoped §9.3 language; any future absolute-freshness anchor is a new specification and a new owner decision | **Owner Approved — Default Accepted** |
| D6-OD-24 | **Approved event-delivery mechanisms and their independence evidence** (F12-C v1.4): the primary and secondary channels (actual providers/destinations — engineering selects none), plus the owner-recorded independence evidence (distinct administrative control, distinct failure domain, no shared credentials/hosting/network chokepoint) referenced by `GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF` (§12.8) | Owner-approved distinct destinations for both channels; independence recorded like §10.7's provider qualification; shared-failure-domain configurations rejected by loader validation | **Owner Approved — Default Accepted** |
| D6-OD-25 | **Approved durable event-spool mechanism** (F12-C v1.4): the storage/mechanism for the §12.8 spool (durable external storage, or a host-attached mechanism **only** with the platform durability property and verification evidence recorded), independent of the D6 store and of both delivery channels; behavior under spool outage/full/corruption | External durable storage qualified by the owner; if platform-dependent persistence is proposed, the platform property + verification drill evidence recorded in this decision before implementation; local ephemeral disk not qualified | **Owner Approved — Default Accepted** |
| D6-OD-26 | **Spool retention limits and storage capacity** (F12-C v1.4): maximum spool retention, storage quota, maximum spool retry count before escalation, eviction policy under capacity pressure | Proposed (not decided): ≥ 12 spool retries after the in-run ladder; critical events never evicted; retention aligned with the §13.4 alert archival tier; quota sized to the worst credible outage window | **Owner Approved — Default Accepted** |
| D6-OD-27 | **Single-delivery-path operation policy** (F12-C v1.4): whether production D6 may ever operate with only one event-delivery path, and the required documentation if so | Not approved by default: absence of a validated independent secondary degrades delivery (`delivery_visibility = 'degraded'`) with standing critical alerts; owner must explicitly accept and record the reduced guarantee — during the single path's outage event visibility cannot be guaranteed | **Owner Approved — Default Accepted** |
| D6-OD-28 | **Capacity envelope and concurrency inputs** (F13-C v1.4; F27 v1.5): maximum inventory size used for capacity planning (N), maximum retry attempts (A, proposed 5), on-demand daily cap (C, proposed 60), the **global** `max_concurrent_runs` cap (proposed 2, binding across run kinds — defined per F27), `max_concurrent_scheduled_runs` (proposed 1), `max_concurrent_on_demand_runs` (proposed 2), `max_wallet_concurrency` (proposed 4), provider rate limits, and the approved capacity headroom factor (proposed 1.25); whether on-demand work is deferred or disabled under provider pressure | Owner-configured envelope; all proposed values are defaults awaiting decision; validation requires `max_concurrent_runs ≤ max_concurrent_scheduled_runs + max_concurrent_on_demand_runs` (fail closed); every change re-runs the §19.1 capacity validation (fail closed); **v1.7 (F27-A):** the approved factor is applied to **demand** in §19.1 planning (multiply) and to the **recorded quota** in §19.3 runtime enforcement (divide) — the same factor value on both sides, validated > 1, fail-closed on mismatch or on a factor ≤ 1 | **Owner Approved — Default Accepted** |
| D6-OD-29 | **Time-reference configuration** (F24 v1.4): the NTP reference set used for host-offset measurement (sources and independence), single-source acceptance if applicable, the anomaly-processing floor for `claimed_at_ts` (proposed 30 s), and the uncertainty bound beyond which intervals are reported indeterminate | Owner-configured ≥ 2 independent sources; single-source accepted only with widened-uncertainty record; proposals are defaults awaiting decision | **Owner Approved — Default Accepted** |
| D6-OD-30 | **Event-delivery guarantee and destination idempotency** (F28, v1.5): whether at-least-once notification is acceptable for production, which destinations are approved, and which of them demonstrably support an idempotency key (the event UUID) with recorded idempotency-record retention — evidenced by tests against the selected actual delivery mechanism, never assumed | **Safe default while unresolved: at-least-once** (duplicates possible and disclosed; exactly-once never claimed — §12.8). Option A (exactly-once *notification*) applies only to destinations with a recorded, tested capability in this decision; capability absent, unproven, or retention-lapsed ⇒ fail-closed degradation to at-least-once. Dependent gate: the §17.15 suite (D6-A-15.15–15.20) must pass against the actual mechanism before any exactly-once claim | **Owner Approved — Default Accepted** |
| D6-OD-31 | **Provider rate-limit unit/window and per-second capacity evidence** (F27, v1.5): the actual rate-limit unit and window of the selected provider plans (from provider documentation), burst allowances, and the recorded plan limits used by the §19.3 window check and the §19.1 capacity rule | **Safe default while unresolved:** capacity checks proceed against the daily envelope only, with the per-second window check **unresolved and flagged** — configuration validation treats a missing rate-limit record as capacity-unverified (fail closed before production enablement). Dependent gates: D6-A-16.18 cannot pass without the recorded unit/window; the §19.3 window-budget limiter has **no enforceable threshold** until this decision is recorded; **production activation requires the recorded plan limit plus the enforced provider-wide rate-control mechanism (in-flight + window limiters, §19.3) and a passing §19.1 capacity validation — absent any of these, configuration validation fails closed (v1.6)**; no quota is invented. **v1.7 (F27-A):** the recorded plan limit is the **provider quota** from which the §19.3 usable runtime budget is derived (quota ÷ approved factor) — multiplying the quota by the factor was the reversed v1.6 arithmetic and is prohibited; a record that is ambiguous, unparseable, or stale (provider plan changed) is treated as missing (fail closed, D6-A-16.23). **v1.7 (F27-B):** production activation additionally requires the owner-approved cross-instance coordination mechanism (D6-OD-33). **v1.8 (F27-B):** the recorded unit/window must include the provider's **window-expiry semantics** (when consumed units leave the provider's window accounting) — the §19.3 request-window debit (dimension B) persists until the recorded window expires per those recorded semantics; if the exact window-expiry semantics are not recorded, window accounting fails closed (conservative retention, budget unverifiable — D6-A-16.25) and no quota algorithm is invented | **Owner Approved — Default Accepted** |
| D6-OD-32 | **Treatment of the unbounded validator-clock offset in latency reporting** (F26, v1.5): whether the nine-minute end-to-end objective remains a raw-timestamp healthy-operation objective reported with the unverified-assumption disclosure and measured/provisional/indeterminate/unknown outcomes, or is revised (restated objective, different metric, or owner-accepted reporting format) | **Safe default while unresolved:** retain the nine-minute objective exactly as §12.1/§12.9 specify — raw, never offset-corrected, disclosed as an apparent difference under an unverified assumption, with the outcome taxonomy applied; no "verified elapsed-time pass" claim appears in any report while the validator offset is unbounded; **v1.7:** D6-A-8.1 and D6-A-13.10 assert the provisional classification and the raw-threshold/not-a-verified-pass distinction explicitly (F26) | **Owner Approved — Default Accepted** |
| D6-OD-33 | **Cross-instance provider-admission coordination mechanism** (F27-B, v1.7; lease lifecycle and two-dimension accounting v1.8): the owner-approved mechanism providing the §19.3 required properties (shared atomic admission across all runner instances; provider-specific **in-flight and request-window accounting as two distinct dimensions — a completed request releases only its in-flight slot, never its request-window debit**; atomic reservation before issue covering both dimensions; the **lease lifecycle**: maximum request execution deadline, lease-plus-safety-margin bounds, atomic lease renewal, conservative retention on renewal failure / crash / lost response, no reclaim on wall-clock TTL while the client-side operation may still be outstanding, generation-number fencing against stale runners, and the owner-recorded termination-evidence rule (what positively establishes that a client-side request operation has ended — at least as strong as a holder-recorded, locally confirmed terminal outcome with the current generation; rules inferring termination from elapsed time, missed heartbeats, or lease state do not qualify); fail-closed coordination-outage behavior; no bypass on any execution path), its lease/deadline/safety-margin bounds, and its independence evidence (distinct failure domain from both RPC providers and from the D6 store) | **Safe default while unresolved:** fail closed — configuration validation blocks production enablement; a multi-instance deployment without the approved mechanism refuses to start; single-instance development deployments may run process-local limiters only, flagged `coordination=local-only`, **never production-eligible**; **no single-instance production exception exists in this default** — the v1.7 text permitting production with an owner-accepted single-instance-only shape is withdrawn (v1.8) because it lacked consistent safeguards: a single-instance production exception may be recorded **only** in this decision, explicitly, technically justified, and conditional — enforceable singleton guarantees across crashes, restarts, and concurrent launches, documented failure/restart behavior for in-flight accounting and window debits, disclosure of the reduced guarantee, and the recorded approval — and the path does not become active without that evidence; until such a record exists production stays blocked (D6-A-16.34); process-local-only development (`coordination=local-only`) and an owner-recorded singleton production architecture remain distinct eligibility classes — the former is never production-eligible; no vendor, service, store, or safety case is selected or assumed by this specification. **v1.9 (F27-B):** this decision also records the client-side semantics of the in-flight dimension (§19.3) — the mechanism caps D6's own outstanding request operations and does not cap or measure provider-side active processing; if the owner ever records source-backed provider cancellation/termination evidence, it narrows only the disclosures, never the conservative recovery rules. **v1.10 (F27-B):** this decision also records the mechanism's **termination-evidence rule** (§19.3) — the coordination point reclaims an in-flight reservation only when client-side termination is positively established (a holder-recorded, locally confirmed terminal outcome with the current generation, or an owner-recorded evidence rule at least as strong); lease expiry, deadline-plus-margin elapse, and heartbeat disappearance trigger recovery attempts but never constitute termination evidence, and absent such evidence the reservation is retained and capacity fails closed. Dependent gates: D6-A-16.24/16.25/16.26–16.34/16.35–16.39 cannot pass without the mechanism; production-activation condition (iv) of §19.3 stays blocked until this decision is recorded | **Owner Approved — Default Accepted** |

**Labeling note (v1.11 phrasing preserved verbatim):** the *Approved default* cells above reproduce v1.11 §20's wording exactly, including its original labels — "Proposed (not decided):" (e.g. D6-OD-26) and "Safe default while unresolved" (e.g. D6-OD-30…33). Those labels described v1.11's pre-approval state and are **stale as of this record**: the Status column is the operative marker, and every such proposed value or posture is now **owner-accepted as the decided policy**. The v1.12 specification's §20 register carries the same values under refreshed labels ("Approved default (v1.11's proposed value — owner-accepted v1.12)"). What remains genuinely undecided is only the concrete configuration and evidence supply listed in §5 — never the approved values themselves.

**Scope of the approval, in the owner's own grouping:** inventory governance and monitoring cadence (D6-OD-1…3); claim-state classification and RPC finality requirements (D6-OD-4); the secondary RPC provider and provider-independence requirements (D6-OD-5, D6-OD-21, D6-OD-23); alerting, escalation, anomaly review and retention (D6-OD-6, D6-OD-7, D6-OD-9, D6-OD-16, D6-OD-17); the D5 acceptance prerequisite and actionability-gate authorization (D6-OD-13, D6-OD-15); inventory approver restrictions (D6-OD-14); out-of-band health monitoring and redundant event delivery (D6-OD-18, D6-OD-22, D6-OD-24); durable event-spool requirements (D6-OD-25…27); RPC provider budgets, capacity, concurrency, retry and rate-limit policies (D6-OD-19, D6-OD-28, D6-OD-31); time-reference and latency-reporting requirements (D6-OD-29, D6-OD-32); at-least-once delivery and destination idempotency requirements (D6-OD-30); and shared atomic cross-instance provider admission with two-dimensional request accounting, lease lifecycle, termination evidence, generation fencing and fail-closed behavior (D6-OD-33).

## 2. Interpretation rules for the approved defaults

1. **Policy vs. mechanism.** Approving a policy default is not the selection of an actual mechanism. For the "safe default while unresolved" decisions (D6-OD-30, D6-OD-31, D6-OD-32, D6-OD-33) the approved default is the fail-closed or disclosed posture itself — e.g. at-least-once delivery, daily-envelope-only capacity checking with the per-second window check flagged unresolved, the raw nine-minute healthy-operation objective, and production blocked without the approved coordination mechanism. The actual provider, service, quota, destination, or mechanism each posture awaits is still unsupplied (§5).
2. **No silent modification.** Any future change to an approved default requires a new owner decision, recorded in a new revision of this record and of the specification, visibly.
3. **Safeguards travel with the defaults.** Every fail-closed condition, disclosure requirement, dependent gate, and qualification attached to a default in v1.11 §20 is part of the approved decision and remains binding.

## 3. Storage architecture — PostgreSQL (operational) + Arweave (immutable evidence archive)

The owner has explicitly approved the following storage architecture, incorporated into the v1.12 specification (§13.1, §13.4) and reflected in D6-OD-8 and D6-OD-9 (visible annotations; the approved defaults and retention requirements of both rows preserved unchanged).

### 3.1 PostgreSQL — primary operational database

Serves all operational state for fast, reliable application performance:

- Salvor wallet inventory (version register);
- Monitoring state and claim observations;
- Monitoring run history;
- Alert state and delivery tracking;
- Queryable operational records;
- Transactional operations and concurrency control (including the §13.3 advisory-lock and observation-ordering discipline).

### 3.2 Arweave — immutable evidence archive

Serves durable, tamper-evident archival of what outlives the operational store:

- Durable archival of **approved D6 evidence classes** (the §13.4 archive-eligible entities);
- Audit records;
- Finalized monitoring artifacts;
- Cryptographic content digests and references connecting operational records to archived evidence.

Archived bytes must be verifiable against their recorded cryptographic digests. In the §13.4 lifecycle this extends the existing verify-before-delete rule: archive → publish to Arweave → read back and verify against the recorded digests → only then delete the corresponding rows; archive transaction identifiers and content digests are recorded in `d6_retention_log`.

### 3.3 Binding safeguards

1. **No secrets in the immutable public archive.** Secrets, credentials, private keys, RPC credentials, and confidential information must never be archived. Because immutability leaves no correction path, screening happens before every publication, by construction.
2. **Defined evidence classes, redaction before publication.** Which evidence classes may be archived is defined (§13.4 archive eligibility); appropriate redaction is applied to each class before it is published.
3. **Arweave does not replace PostgreSQL** for transactions, live queries, locking, or coordination. It is an archive tier only.
4. **A digest proves bytes, not truth.** A digest proves that retrieved bytes match the committed bytes; it does not independently prove the original information was accurate or complete. The two properties are distinct and must not be conflated in any report.

### 3.4 Effect on D6-OD-8 and D6-OD-9

- **D6-OD-8 (storage selection):** the approved default ("Managed PostgreSQL") is preserved verbatim and annotated in the v1.12 specification with the approved two-tier architecture above.
- **D6-OD-9 (retention periods):** the approved retention requirements are preserved **unchanged** — Tier 1 ≥ 3 y; pinned evidence retained with Tier 1; unpinned (including unpinned runs) 180 d — with the archival tier of the §13.4 lifecycle annotated as the approved Arweave archive. The storage decision changes **where** archived evidence lives, not **how long** anything is kept.

## 4. Preserved independent infrastructure requirements

The PostgreSQL + Arweave decision does **not** automatically satisfy, derive, or discharge the following two separately qualified requirements. Both remain independent owner decisions awaiting their own recorded mechanism and evidence:

1. **D6-OD-25 — approved durable event-spool mechanism.** The §12.8 spool must be independent of the D6 store and of both delivery channels. The approved default (external durable storage qualified by the owner; platform-dependent persistence only with the platform durability property plus verification drill evidence recorded in the decision before implementation; local ephemeral disk not qualified) stands unchanged. Arweave is an archival destination, not a spool; a spool mechanism hosted in PostgreSQL does not qualify, because the spool must be independent of the D6 store.
2. **D6-OD-33 — shared atomic cross-instance provider-admission coordination mechanism.** The §19.3 mechanism must provide shared atomic admission across all runner instances with two-dimensional accounting (in-flight slot + request-window debit), the lease lifecycle, generation fencing, the owner-recorded termination-evidence rule, fail-closed outage behavior, and a failure domain distinct from both RPC providers and the D6 store. The approved fail-closed default stands unchanged: without the recorded mechanism and evidence, multi-instance production refuses to start, and `coordination=local-only` development deployments are never production-eligible. A **single-instance production exception is not automatic and none is active**: it exists only through the process the approved OD-33 default already defines — recorded explicitly in the decision, technically justified, and conditional (enforceable singleton guarantees across crashes, restarts, and concurrent launches; documented failure/restart behavior for in-flight accounting and window debits; disclosure of the reduced guarantee; the recorded owner approval) — and the path does not become active without that record; until such a record exists, production stays blocked (D6-A-16.34). Arweave is not a coordination point, and the D6 store (PostgreSQL) cannot by itself satisfy the distinct-failure-domain requirement.

## 5. What the approvals do not supply

The owner's approval of the policies does not mean every actual provider, account, destination, credential, infrastructure mechanism, or operational configuration has been selected or verified. **No wallet address, approver identity, RPC provider or quota, delivery destination, spool service, coordination infrastructure, time-reference source, or D5 acceptance evidence is created, selected, or presumed anywhere in this record.** The outstanding items are recorded in v1.12 §20.1 and summarized here:

**Concrete configuration values still to be supplied:**

- OD-14: the actual approver allowlist entries (owner GitHub account(s));
- OD-7: the actual ops channel and email endpoints;
- OD-18: the actual ops webhook endpoint and dead-man's-switch ping URL;
- OD-24: the actual primary and secondary delivery destinations;
- OD-28: the maximum inventory size N for capacity planning (and any non-default envelope input);
- OD-29: the actual NTP source set (with the widened-uncertainty record if single-source).

**Owner-recorded evidence still required before dependent gates can pass:**

- OD-21/§10.7: provider-independence qualification evidence per provider (`GY_D6_PROVIDER_INDEPENDENCE_REF`);
- OD-24/§12.8: event-delivery channel independence evidence (`GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF`);
- OD-25/§12.8: the qualified durable spool mechanism (plus the platform-property and drill evidence if platform-dependent persistence is proposed);
- OD-31: each provider's rate-limit unit/window, burst allowances, and window-expiry semantics from provider documentation (D6-A-16.18 cannot pass and the §19.3 window-budget limiter has no enforceable threshold without it);
- OD-30/§17.15: destination idempotency-key capability tests against the actual mechanism before any exactly-once claim;
- OD-33/§19.3: the coordination mechanism, its bounds, and its independence evidence (production-activation condition (iv) stays blocked without it);
- OD-15/§11.5: the D5 acceptance reference — pending D5's own acceptance (§6).

**Implementation and test status:** nothing is implemented — no D6 code, migration, configuration, runner, delivery machine, spool client, admission layer, archival client, or console component exists, and the §18 PR sequence has not started. All 250 acceptance tests in v1.11/v1.12 §17 are **proposed** (0 implemented, 0 executed, nothing reported as passing).

## 6. D5 operational acceptance — still pending

D5 implementation PRs having been merged is not acceptance. D5 operational acceptance remains **pending** and can only be granted after one genuine, validated producer run passes all required checks:

1. Same-run claims artifact and `sink-ledger.json` from the approved Rust producer;
2. Verified producer identity, provenance, run ID, source/head identity, and artifact digests;
3. Independent RPC revalidation and a valid anchor slot;
4. Holder enumeration, balance, supply, and Merkle-root reconciliation;
5. Sink and locker/custody reconciliation;
6. Exact-byte immutable publication and readback;
7. Independent reviewer verification and sign-off.

Until D5 acceptance is recorded (via `GY_D6_D5_ACCEPTANCE_REF` per D6-OD-15), D6's actionability-gate activation and sink-bearing artifact handling remain blocked. Merged PRs, green CI, mocked workflows, and synthetic runs are explicitly not acceptance evidence.

## 7. Boundaries preserved

D6 remains a read-only monitoring/watchlist workstream. Nothing in these decisions changes the GraveVault or GraveScanner on-chain programs, LP-holder entitlements or Merkle allocation, the leaf format or sealed root, the 40/40/20 distribution, the stranded unclaimed Salvor allocation (DR-003), P2 renunciation or on-chain claim authorization, Salvor bot deployment or execution pipelines, or SOL protocol-fee requirements or token design. No actionability-gate activation, Mainnet deployment, or live-chain action is authorized by this record.

## 8. Record maintenance

- This record is maintained alongside the versioned D6 specifications in `docs/specs/`.
- The current specification revision's §20 register (GY-D6-SPEC-002 v1.15-draft) and this record must stay consistent; on any divergence, the two are reconciled by a new visible revision — never by silently editing either.
- Historical specification versions (v1.0-draft … v1.11-draft) are preserved unchanged.
- New owner decisions or changes to approved defaults go into a new revision of this record (GY-D6-ODR-001 v1.x) and a new specification revision, with the change visible.

## 9. Decision 3 — owner authorization of existing D6-0 commit attribution (D6-OD-34)

**Decision ID:** D6-OD-34 (this §9)
**Status:** **Owner Approved — Attribution Accepted** (owner governance / audit-trail decision only)
**Date:** 2026-12-02 (UTC+8)
**Scope:** repository `GraveYield/salvor-bots`, PR #12 ("D6-0: Add configuration and verifiable inventory contract"), base `1436df9a9a41f892abeba9960d643bd1e80c9891` (PR #11 merge commit), head `ae3fd8b39f027abc912fddc6a72a82424eee4dc0`
**Decision text:** the owner authorizes the seven existing commits of PR #12 to **remain as they are** — no rewrite, rebase, squash, or amendment. The engineering work was performed by the owner's **authorized agent** on the owner's behalf, and the owner relies on that agent for repository implementation and Git operations. The owner accepts the commit identities exactly as currently recorded for this work.

### 9.1 Recorded commit provenance (verified against the GitHub API and the local repository before recording; exactly these seven commits, no others)

| # | Commit SHA | Recorded author AND committer identity | GitHub-linked account | Signature |
| --- | --- | --- | --- | --- |
| 1 | `2be3049749c607d791987a90a373609ce76531b8` | `Z User <z@container>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 2 | `2116259a69b0a179981782692795628409426505` | `Z User <z@container>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 3 | `c013021030e227a0395d8f772b90cab57d1a2a16` | `Z User <z@container>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 4 | `4528da616a4990cceef09bb4177353dee3492afd` | `Z User <z@container>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 5 | `42c5e8f63c877e8a5e2c52cb3d9d89029dd8bb8a` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 6 | `515b141ce5c17807471452e655e822f6a0cb6df0` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 7 | `ae3fd8b39f027abc912fddc6a72a82424eee4dc0` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |

All seven commits carry the identical identity for author and committer: four commits under `Z User <z@container>` (commits 1–4) and three under `GraveYield Engineering <engineering@graveyield.invalid>` (commits 5–7). GitHub reports **no linked author or committer account** for any of them, and **all seven are unsigned**.

### 9.2 Owner acknowledgments recorded with this decision

The owner explicitly acknowledges, and this decision must never be read to contradict:

1. The commits are **not cryptographically signed**; no signature verification was or can be performed on them.
2. GitHub does **not** link their author or committer metadata to verified GitHub accounts; the displayed names are not GitHub-verified identities.
3. This authorization records the owner's **acceptance of the existing provenance records for this agent-generated work** — it does **not** claim that the commits are cryptographically signed, and it does **not** claim that GitHub independently verified the identities.

### 9.3 Boundaries of this decision (safeguards preserved unchanged)

1. **This is an owner-governance and audit-trail decision only.** It authorizes nothing in code, no deployment, no activation, and no acceptance of any D6 stage.
2. **D6-OD-14 is NOT amended.** The approver allowlist for inventory commits remains owner-GitHub-account-only with engineering excluded. This decision grants **no approver right, no allowlist entry, and no authorization of inventory commits** to `Z User`, `GraveYield Engineering`, the owner's agent, or any other engineering identity; it concerns commit-authorship provenance in PR #12 exclusively. Any future allowlist entry remains governed by D6-OD-14's own amendment procedure.
3. **No approved default changes.** D6-OD-1 … D6-OD-33 are preserved verbatim; no rule, bound, evidence requirement, schema, or acceptance-test row of GY-D6-SPEC-002 is changed by this decision.
4. **PR #12 remains open and unmerged**, its code and existing commit history unchanged, for independent review of this authorization record. D5 operational acceptance remains **pending** (§6), and `GY_CLAIMS_ACTIONABILITY_GATE` remains **off** and blocked.
5. **Register consistency (per §8) — completed by GY-D6-SPEC-002 v1.13-draft (this branch).** The specification's §20 register now carries the D6-OD-34 row with status **Owner Approved — Attribution Accepted** (§4.13; Appendix B.13 change-log entry "D6-OD-34 registered"), with all 33 existing register rows (D6-OD-1…D6-OD-33) byte-identical to v1.12-draft. This record remains the single source of truth for owner-decision status.

*Decision 3 (D6-OD-34) recorded verbatim from the owner's authorization statement of 2026-12-02 by the owner's authorized agent; the agent's recording role is itself the subject of the owner reliance stated above.*

## 10. Decision 4 — owner authorization of PR #13 agent-selected commit attribution (D6-OD-35)

**Decision ID:** D6-OD-35 (this §10)
**Status:** **Owner Approved — Attribution Accepted** (owner governance / audit-trail decision only)
**Date:** 2026-12-02 (UTC+8)
**Scope:** repository `GraveYield/salvor-bots`, PR #13 ("D6-ODR-001 v1.1: record owner authorization of existing D6-0 commit attribution (D6-OD-34)"), reviewed head `ee24347589fcd922b3f2d8ac6977f4aa03d88334`
**Decision text:** the owner authorizes the three existing commits of PR #13 recorded under the identity `GraveYield Engineering <engineering@graveyield.invalid>` to **remain as they are** — no rewrite, rebase, squash, or amendment. The identity was **selected and configured by the owner's authorized agent**; it is **not the owner's personal GitHub identity**. The owner relies on the agent for the engineering work and Git operations and accepts the recorded provenance for these three commits.

### 10.1 Recorded commit provenance (verified against the GitHub API immediately before recording; exactly these three commits, no others)

| # | Commit SHA | Recorded author AND committer identity | GitHub-linked account | Signature |
| --- | --- | --- | --- | --- |
| 1 | `553b2983fb9fd82e83ae2c92d48b2e47b9ae1c86` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 2 | `5d71eaae628bdf6f21906292e887dbe62ca2b467` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |
| 3 | `ee24347589fcd922b3f2d8ac6977f4aa03d88334` | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`) |

All three commits carry the identical identity for author and committer: `GraveYield Engineering <engineering@graveyield.invalid>`. GitHub reports **no linked author or committer account** for any of them, and **all three are unsigned**. The remaining three commits of PR #13's history (`3083d5f6817c…`, `5b174ee3d45b…`, `fe96957c487f…`) are recorded under `sethoshi.eth <55265644+sethoshi18@users.noreply.github.com>` and are **outside the scope of this decision**.

### 10.2 Owner acknowledgments recorded with this decision

The owner explicitly acknowledges, and this decision must never be read to contradict:

1. The identity `GraveYield Engineering <engineering@graveyield.invalid>` was **selected and configured by the owner's authorized agent**; it is **not the owner's personal GitHub identity**, and it is not claimed to be a verified personal or organizational GitHub identity.
2. The commits are **not cryptographically signed**; no signature verification was or can be performed on them, and GitHub does **not** link their author or committer metadata to a verified account.
3. This authorization records the owner's **acceptance of the existing provenance records for this agent-generated work** — it does **not** claim cryptographic signing, GitHub-verified identity, or personal authorship by the owner.
4. The owner relies on the agent for the engineering work and Git operations performed in these commits.

### 10.3 Boundaries of this decision (safeguards preserved unchanged)

1. **This is an owner-governance and audit-trail decision only.** It authorizes nothing in code, no deployment, no activation, and no acceptance of any D6 stage.
2. **D6-OD-14 is NOT amended.** The approver allowlist for inventory commits remains owner-GitHub-account-only with engineering excluded. This decision grants **no approver right, no allowlist entry, and no authorization of inventory commits** to `GraveYield Engineering`, the owner's agent, or any other engineering identity; any future allowlist entry remains governed by D6-OD-14's own amendment procedure.
3. **No approved default changes.** D6-OD-1 … D6-OD-34 are preserved verbatim; no rule, bound, evidence requirement, schema, or acceptance-test row of GY-D6-SPEC-002 is changed by this decision.
4. **D6-OD-34 remains limited to PR #12 exactly as recorded in §9 and is unchanged by this decision** — this decision concerns the documentation commits of PR #13 exclusively.
5. **Scope is exactly the three identified commits of PR #13's reviewed head** `ee24347589fcd922b3f2d8ac6977f4aa03d88334`; **no future commit, other pull request, or other repository is covered.** The documentation commits that record this decision (GY-D6-ODR-001 v1.2 and GY-D6-SPEC-002 v1.14-draft) are themselves agent-authored under the same agent-selected identity; their provenance is disclosed in the PR record and remains subject to future owner action.
6. **PR #13 remains open and unmerged** (and PR #12 remains open and unmerged), for independent review of this authorization record. D5 operational acceptance remains **pending** (§6), and `GY_CLAIMS_ACTIONABILITY_GATE` remains **off** and blocked.
7. **Register consistency (per §8).** GY-D6-SPEC-002 v1.14-draft (same PR) adds the D6-OD-35 row to its §20 register with status **Owner Approved — Attribution Accepted**, preserving the D6-OD-1…34 rows (D6-OD-1…33 byte-identical to v1.12; D6-OD-34 byte-identical to v1.13) and updating §20.2 and Appendix A.

*Decision 4 (D6-OD-35) recorded verbatim from the owner's authorization statement of 2026-12-02 by the owner's authorized agent; the agent's recording role is itself the subject of the owner reliance stated above.*

## 11. Decision 5 — owner authorization of the PR #13 documentation commits recording D6-OD-35 (D6-OD-36)

**Decision ID:** D6-OD-36 (this §11)
**Status:** **Owner Approved — Attribution Accepted** (owner governance / audit-trail decision only)
**Date:** 2026-12-02 (UTC+8)
**Scope:** repository `GraveYield/salvor-bots`, PR #13 ("D6-ODR-001 v1.1: record owner authorization of existing D6-0 commit attribution (D6-OD-34)"), reviewed head `e4153db690a9cbf87a6de731e359e66bf5315380`
**Decision text:** the owner authorizes the two existing commits of PR #13 that record decision D6-OD-35 — the GY-D6-SPEC-002 v1.14-draft registration commit `719396c644e49e7a17197f315387d48b21ec65df` and the GY-D6-ODR-001 v1.2 commit `e4153db690a9cbf87a6de731e359e66bf5315380` (PR #13's reviewed head) — recorded under the identity `GraveYield Engineering <engineering@graveyield.invalid>` to **remain as they are** — no rewrite, rebase, squash, or amendment. The identity was **selected and configured by the owner's authorized agent**; it is **not the owner's personal GitHub identity**. The owner relies on the agent for the engineering work and Git operations and accepts the recorded provenance for these two commits.

### 11.1 Recorded commit provenance (verified against the GitHub API immediately before recording; exactly these two commits, no others)

| # | Commit SHA | Recorded author AND committer identity | GitHub-linked account | Signature |
| --- | --- | --- | --- | --- |
| 1 | `719396c644e49e7a17197f315387d48b21ec65df` (adds `docs/specs/D6_Implementation_Specification_v1_14_draft.md`; parent `ee24347589fcd922b3f2d8ac6977f4aa03d88334`; author date and committer date 2026-12-01T16:00:00Z) | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`; GitHub's git-commits API reports `verified: false`, `signature: null` — not cryptographically signed) |
| 2 | `e4153db690a9cbf87a6de731e359e66bf5315380` (modifies `docs/specs/D6_Owner_Decision_Record.md`; parent `719396c644e49e7a17197f315387d48b21ec65df`; author date and committer date 2026-12-01T16:00:00Z) | `GraveYield Engineering <engineering@graveyield.invalid>` | none | unsigned (`verification.verified = false`, reason `unsigned`; GitHub's git-commits API reports `verified: false`, `signature: null` — not cryptographically signed) |

Both commits carry the identical identity for author and committer: `GraveYield Engineering <engineering@graveyield.invalid>`. GitHub reports **no linked author or committer account** for either commit, and **neither is signed** — the GitHub git-commits API returns a verification object with `verified: false` and reason `unsigned` for both commits (`signature: null`); no signature verification was or can be performed on them. Commit 1 introduces the GY-D6-SPEC-002 v1.14-draft revision (685,289 bytes; SHA-256 `b58ff7c95d67990067ba8f437601a1b744a30f552949328a44436dedcaeff718`, as pinned in that commit's message and re-verified against the branch tip before recording); commit 2 records GY-D6-ODR-001 v1.2 (§10, decision D6-OD-35) and is the branch tip and reviewed head of PR #13 at the time of this recording. All other commits of PR #13's history (`553b2983fb9f…`, `5d71eaae628b…`, `ee24347589fc…` under the agent-selected identity; `3083d5f6817c…`, `5b174ee3d45b…`, `fe96957c487f…` under `sethoshi.eth <55265644+sethoshi18@users.noreply.github.com>`) are outside the scope of this decision, as is every commit of PR #12.

### 11.2 Owner acknowledgments recorded with this decision

The owner explicitly acknowledges, and this decision must never be read to contradict:

1. The identity `GraveYield Engineering <engineering@graveyield.invalid>` was **selected and configured by the owner's authorized agent**; it is **not the owner's personal GitHub identity**, and it is not claimed to be a verified personal or organizational GitHub identity.
2. The commits are **not cryptographically signed**; no signature verification was or can be performed on them, and GitHub does **not** link their author or committer metadata to a verified account.
3. This authorization records the owner's **acceptance of the existing provenance records for this agent-generated work** — it does **not** claim cryptographic signing, GitHub-verified identity, or personal authorship by the owner.
4. The owner relies on the agent for the engineering work and Git operations performed in these commits.

### 11.3 Boundaries of this decision (safeguards preserved unchanged)

1. **This is an owner-governance and audit-trail decision only.** It authorizes nothing in code, no deployment, no activation, and no acceptance of any D6 stage.
2. **D6-OD-14 is NOT amended.** The approver allowlist for inventory commits remains owner-GitHub-account-only with engineering excluded. This decision grants **no approver right, no allowlist entry, and no authorization of inventory commits** to `GraveYield Engineering`, the owner's agent, or any other engineering identity; any future allowlist entry remains governed by D6-OD-14's own amendment procedure.
3. **No approved default changes.** D6-OD-1 … D6-OD-35 are preserved verbatim; no rule, bound, evidence requirement, schema, or acceptance-test row of GY-D6-SPEC-002 is changed by this decision.
4. **D6-OD-34 remains limited to PR #12 exactly as recorded in §9 and is unchanged by this decision; D6-OD-35 remains limited to the three commits recorded in §10.1 exactly as recorded and is unchanged by this decision** — this decision concerns exclusively the two documentation commits identified in §11.1.
5. **Scope is exactly the two identified commits of PR #13**; **no future commit, other pull request, or other repository is covered.** The documentation commits that record this decision — `d578571f53d1a1a3a610ff4958626405b597b675` (creates GY-D6-ODR-001 v1.3 and GY-D6-SPEC-002 v1.15-draft) and `e52ff464a8d5228595d18b192bed6bd8d6a2e56d` (the pre-merge documentation-accuracy correction to GY-D6-ODR-001 v1.3) — were created by the owner's authorized agent using the **owner-directed, GitHub-linked identity `sethoshi.eth <55265644+sethoshi18@users.noreply.github.com>`** (author and committer identical on each; GitHub links both the author and the committer metadata to account `sethoshi18`, as explicitly directed); both commits are **unsigned** (the GitHub git-commits API reports `verification.verified = false`, reason `unsigned`); **no claim is made that the owner personally performed the Git operations**, and **no further attribution authorization is required for these commits**.
6. **PR #13 remains open and unmerged** (and PR #12 remains open and unmerged), for independent review of this authorization record. D5 operational acceptance remains **pending** (§6), and `GY_CLAIMS_ACTIONABILITY_GATE` remains **off** and blocked.
7. **Register consistency (per §8).** GY-D6-SPEC-002 v1.15-draft (same PR) adds the D6-OD-36 row to its §20 register with status **Owner Approved — Attribution Accepted**, preserving the D6-OD-1…35 rows (D6-OD-1…33 byte-identical to v1.12; D6-OD-34 byte-identical to v1.13; D6-OD-35 byte-identical to v1.14) and updating §20.2 and Appendix A.

*Decision 5 (D6-OD-36) recorded verbatim from the owner's authorization statement of 2026-12-02 by the owner's authorized agent; the agent's recording role is itself the subject of the owner reliance stated above.*

*End of owner decision record GY-D6-ODR-001 v1.3.*
