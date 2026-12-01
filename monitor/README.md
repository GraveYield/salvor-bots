# `@graveyield/monitor`

Part of the GraveYield Salvor Fleet (Phase 11). See the repo root
README for the architecture overview and the CHANGELOG for details.

}
## What this bot is

Monitor/Risk — the fleet observer and verification layer. It consumes
the Scout's and every executor's structured events, tracks opportunity
age / certificate expiry / execution attempts / signatures, verifies
confirmed salvage transactions against the live chain and the
GraveVault SalvageReceipt (total + 40/40/20 shares + reported-vs-chain),
and emits machine-readable diagnostics (stale opportunities, cert
expiry windows, repeated attempts, conflicting claims, receipt
mismatches, unverified confirmations).

## Hard boundary

The Monitor has NO keypair, NO transaction builder, and NO submission
path. It is read-only by construction (asserted by tests over its API
surface).

## Reconciliation

After an executor reports a confirmation, `monitor.reconcile(identity,
bot, signature)` reads the SalvageReceipt PDA for the pool and checks:
the three legs sum to the total; each leg matches its 40/40/20 share
(± 1 lamport for rounding); the executor's reported amounts match the
chain. Verdicts: `receipt-verified`, `receipt-anomaly`,
`receipt-missing`, `chain-unreadable`.

## D6-0 — configuration and verifiable inventory contract

The `src/d6/` modules implement the first bounded D6 step (spec
§18.1 PR 1): the `GY_D6_*` configuration schema (both program-id
identities, §10), the strict `gy.d6-salvor-inventory.v1` schema with
its mandatory completeness attestation (§7.1–§7.3), and the
owner-commit verification loader (§7.2) that fails closed unless an
allowlisted owner's verified commit (or exact-SHA-bound approving
review) introduced the inventory with a matching pinned digest. The
inventory file itself is intentionally absent pending the owner's
verified commit — an absent or unverified inventory is never reported
as coverage, and wallet addresses are exposed only through
`assertUsableForObservation` on an approved verification. Full
behavior, fail-closed conditions, and the outstanding owner-supplied
values (D6-OD-14 allowlist, digest pin, repo coordinates) are
documented in [`docs/D6-0_CONFIGURATION_AND_INVENTORY.md`](../docs/D6-0_CONFIGURATION_AND_INVENTORY.md).


## Test commands

\`\`\`bash
pnpm --filter @graveyield/monitor typecheck
pnpm --filter @graveyield/monitor test
\`\`\`

21 offline tests — 13 monitor units + 8 whole-fleet integration
scenarios (duplicate events, replay, lease races, stale certificates,
failed simulations, route failures, restarts, live settlement
reconciliation). No network, no keys.}
}
}

