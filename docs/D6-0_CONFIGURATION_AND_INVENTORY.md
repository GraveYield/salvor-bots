# D6-0 — Configuration and Verifiable Inventory Contract (Consolidated to `graveyield-console`)

**Status:** consolidated under **Track 2 / B1 (`DEF-5`)** — 2026-12-17.

Per **GY-D6-SPEC-002 §15.1** (all D6 implementation in `GraveYield/graveyield-console`) and **§15.3** (`GraveYield/salvor-bots` unchanged for D6), the duplicated D6-0 modules previously carried under `monitor/src/d6/` (`base58.ts`, `config.ts`, `inventory.ts`, `ownerCommit.ts`) and `monitor/test/d6/` have been retired from this repository without reopening D6-0…D6-5.

## Single Canonical Home

All D6-0…D6-5 modules, tests, and documentation are maintained exclusively in **`GraveYield/graveyield-console`**:

- Configuration contract (`GY_D6_*`, including `RETIRED_PROGRAM_IDS`, `GY_D6_PROVIDER_INDEPENDENCE_REF`, and `GY_D6_D5_ACCEPTANCE_REF`): `src/lib/gy/d6/config.ts`
- Inventory v1 schema (`gy.d6-salvor-inventory.v1`) and canonical digest: `src/lib/gy/d6/inventory.ts`
- Owner-commit verification and approved version history (§7.2, D6-OD-14): `src/lib/gy/d6/ownerCommit.ts`
- Observation, persistence, alerts, suppression, and watchlist documentation: `docs/d6-monitoring.md`

## Preserved Governance Boundaries

- `GY_CLAIMS_ACTIONABILITY_GATE` remains `OFF`.
- No inventory content is shipped in this repository; `salvor-inventory.v1.json` is introduced only by an owner-verified commit (`D6-OD-14`).
- `D6-0`…`D6-5` are not reopened; `@graveyield/monitor` remains read-only with no signing or execution path.
