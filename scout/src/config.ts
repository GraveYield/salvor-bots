// SPDX-License-Identifier: Apache-2.0
//
// Scout Salvor configuration — environment-driven with safe defaults.
//
// Q-05 / D-09 canonical C1 evidence modes (GY-M1-SPEC-001 §3, §7.3):
//
//   * Canonical mode (default): set `CANONICAL_C1_EVIDENCE_DIR` (pointing to
//     `grave-indexer`'s `evidence/` directory) + `SALVOR_KEYPAIR` (writer/payer).
//     Optional `ACTIVITY_ORACLE_PUBLIC_KEY` pins the expected oracle signer
//     public key. Zero local `ACTIVITY_ORACLE_KEY` secret custody required.
//   * Legacy local signing mode: requires explicit opt-in via
//     `ALLOW_LEGACY_LOCAL_C1_SIGNING=true` + `ACTIVITY_ORACLE_KEY` +
//     `SALVOR_KEYPAIR`.
//   * `SCOUT_DRY_RUN` unset:
//       - canonical C1 evidence dir (or opted-in legacy oracle key) present → submission mode
//       - otherwise → dry-run (discovery/monitor only)
//   * `SCOUT_DRY_RUN=1` → forced dry-run even with C1 source / keys present.
//   * `SCOUT_DRY_RUN=0` → submission mode requires `SALVOR_KEYPAIR` and either
//     `CANONICAL_C1_EVIDENCE_DIR` or (`ALLOW_LEGACY_LOCAL_C1_SIGNING=true` + `ACTIVITY_ORACLE_KEY`).

import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

import { DEVNET_SCANNER_PROGRAM_ID, DEVNET_VAULT_PROGRAM_ID } from "@graveyield/sdk";

/** Spec defaults (Charter-locked at devnet launch) — mirrors the SDK constants. */
export const SCOUT_SPEC_DEFAULTS = {
  inactivitySeconds: 7_776_000n, // 90 d
  priceCollapseBps: 9_900, // 99 %
  minTvlLamports: 500_000_000n, // 0.5 SOL
  lpBurnDustThreshold: 1_000n,
} as const;

/** Scout configuration. */
export interface ScoutConfig {
  rpcUrl: string;
  cluster: "localnet" | "devnet" | "mainnet-beta" | "local-mainnet-fork";
  scannerProgramId: PublicKey;
  vaultProgramId: PublicKey;

  /** Cheap pre-filter thresholds (defaults = spec). */
  inactivitySeconds: bigint;
  priceCollapseBps: number;
  minTvlLamports: bigint;
  lpBurnDustThreshold: bigint;

  /** Max candidates submitted per cycle (indexer convention: 5). */
  maxCandidatesPerCycle: number;
  /** Re-scan interval in milliseconds (default 5 min). */
  pollIntervalMs: number;
  /** Max pools enumerated per scan (Raydium V4 has thousands). */
  maxPoolsPerScan: number;
  /** Signature scan limit for last-swap derivations. */
  signatureScanLimit: number;
  /** Max pages for the launch-price genesis pagination (50 × 1000 sigs). */
  launchPriceMaxPages: number;

  /** True when the Scout must not submit anything. */
  dryRun: boolean;

  /**
   * Q-05 canonical `grave-indexer` C1 evidence directory (`evidence-<pool>.json`).
   * Preferred C1 submission source — zero local oracle secret key required.
   */
  canonicalC1EvidenceDir: string | null;
  /** Optional expected canonical C1 oracle public key (public data only). */
  activityOraclePublicKey: PublicKey | null;
  /** Explicit opt-in to allow legacy local C1 signing via `ACTIVITY_ORACLE_KEY` (default false). */
  allowLegacyLocalC1Signing: boolean;

  /** Base58 32-byte Ed25519 secret — legacy opt-in only (null unless `allowLegacyLocalC1Signing`). */
  activityOracleKey: string | null;
  /** Base58 32-byte Ed25519 secret — absent ⇒ pools without a LaunchPrice PDA are reported, not recorded. */
  launchPriceOracleKey: string | null;
  /** Operator keypair: path to a solana-keygen JSON file or a base58 secret. */
  salvorKeypair: string | null;

  /** compute_unit_price for Scout-submitted txs (SDK units; Charter-guarded). */
  feeLamportsPerCu: BN;
  /** Optional explicit compute-unit limit for Scout-submitted txs. */
  computeUnitLimit: number | null;
  /** Max attempts per pool before the Scout stops retrying submissions. */
  maxSubmitAttempts: number;

  /** Optional JSONL report file path (opportunities + lifecycle events). */
  reportFile: string | null;

  /** Run exactly one cycle and exit (SCOUT_RUN_ONCE=1). */
  runOnce: boolean;
}

function parseBigint(raw: string | undefined, fallback: bigint): bigint {
  if (raw === undefined || raw === "") return fallback;
  const v = BigInt(raw);
  if (v < 0n) throw new RangeError(`negative bigint env value: ${raw}`);
  return v;
}

function parseIntEnv(raw: string | undefined, fallback: number, min: number): number {
  if (raw === undefined || raw === "") return fallback;
  const v = Number.parseInt(raw, 10);
  if (!Number.isFinite(v) || v < min) {
    throw new RangeError(`env int value out of range (min ${min}): ${raw}`);
  }
  return v;
}

/**
 * Resolve the Scout's run mode from the env. Kept pure so tests can pin
 * the dry-run gating without touching `process.env`.
 */
export function resolveDryRun(
  scoutDryRun: string | undefined,
  hasC1SubmissionSource: boolean,
): boolean {
  if (scoutDryRun === "1" || scoutDryRun === "true") return true;
  if (scoutDryRun === "0" || scoutDryRun === "false") return false;
  // Unset: submissions only make sense with a configured C1 source.
  return !hasC1SubmissionSource;
}

/**
 * Load the Scout configuration from an env-like record (defaults to
 * `process.env`). Throws on values that would silently mis-run the bot.
 */
export function loadScoutConfig(env: NodeJS.ProcessEnv = process.env): ScoutConfig {
  const clusterEnv = (env.CLUSTER ?? "devnet").trim();
  let cluster: ScoutConfig["cluster"];
  if (
    clusterEnv === "devnet" ||
    clusterEnv === "mainnet-beta" ||
    clusterEnv === "localnet" ||
    clusterEnv === "local-mainnet-fork"
  ) {
    cluster = clusterEnv;
  } else {
    throw new Error(
      `Unsupported CLUSTER "${clusterEnv}" — expected devnet, mainnet-beta, localnet, or local-mainnet-fork`,
    );
  }

  if (cluster === "mainnet-beta") {
    if (!env.RPC_URL?.trim()) {
      throw new Error("CLUSTER=mainnet-beta requires explicit RPC_URL (refusing devnet fallback)");
    }
    if (!env.SCANNER_PROGRAM_ID?.trim() || !env.VAULT_PROGRAM_ID?.trim()) {
      throw new Error(
        "CLUSTER=mainnet-beta requires explicit SCANNER_PROGRAM_ID and VAULT_PROGRAM_ID (refusing devnet fallback)",
      );
    }
  }

  const rpcUrl = env.RPC_URL ?? "https://api.devnet.solana.com";
  const scannerProgramId = env.SCANNER_PROGRAM_ID
    ? new PublicKey(env.SCANNER_PROGRAM_ID)
    : new PublicKey(DEVNET_SCANNER_PROGRAM_ID);
  const vaultProgramId = env.VAULT_PROGRAM_ID
    ? new PublicKey(env.VAULT_PROGRAM_ID)
    : new PublicKey(DEVNET_VAULT_PROGRAM_ID);

  const canonicalC1EvidenceDir =
    env.CANONICAL_C1_EVIDENCE_DIR && env.CANONICAL_C1_EVIDENCE_DIR.trim() !== ""
      ? env.CANONICAL_C1_EVIDENCE_DIR.trim()
      : null;
  const activityOraclePublicKey =
    env.ACTIVITY_ORACLE_PUBLIC_KEY && env.ACTIVITY_ORACLE_PUBLIC_KEY.trim() !== ""
      ? new PublicKey(env.ACTIVITY_ORACLE_PUBLIC_KEY.trim())
      : null;
  if (activityOraclePublicKey && activityOraclePublicKey.equals(PublicKey.default)) {
    throw new Error("ACTIVITY_ORACLE_PUBLIC_KEY must not be the default all-zero pubkey");
  }
  const allowLegacyLocalC1Signing = env.ALLOW_LEGACY_LOCAL_C1_SIGNING === "true";

  const rawActivityOracleKey =
    env.ACTIVITY_ORACLE_KEY && env.ACTIVITY_ORACLE_KEY.trim() !== ""
      ? env.ACTIVITY_ORACLE_KEY.trim()
      : null;
  const activityOracleKey = allowLegacyLocalC1Signing ? rawActivityOracleKey : null;
  const launchPriceOracleKey =
    env.LAUNCH_PRICE_ORACLE_KEY && env.LAUNCH_PRICE_ORACLE_KEY.trim() !== ""
      ? env.LAUNCH_PRICE_ORACLE_KEY.trim()
      : null;
  const salvorKeypair =
    env.SALVOR_KEYPAIR && env.SALVOR_KEYPAIR.trim() !== "" ? env.SALVOR_KEYPAIR.trim() : null;

  const hasC1Source = canonicalC1EvidenceDir !== null || activityOracleKey !== null;
  const dryRun = resolveDryRun(env.SCOUT_DRY_RUN, hasC1Source);

  if (!dryRun) {
    if (!hasC1Source) {
      if (rawActivityOracleKey !== null && !allowLegacyLocalC1Signing) {
        throw new Error(
          "SCOUT_DRY_RUN=0 rejected under Q-05: local ACTIVITY_ORACLE_KEY signing is disabled by default — " +
            "set CANONICAL_C1_EVIDENCE_DIR (grave-indexer) or explicitly opt in with ALLOW_LEGACY_LOCAL_C1_SIGNING=true",
        );
      }
      throw new Error(
        "SCOUT_DRY_RUN=0 requires CANONICAL_C1_EVIDENCE_DIR (preferred Q-05 path) or " +
          "ALLOW_LEGACY_LOCAL_C1_SIGNING=true + ACTIVITY_ORACLE_KEY",
      );
    }
    if (!salvorKeypair) {
      throw new Error(
        "SCOUT_DRY_RUN=0 requires SALVOR_KEYPAIR — submissions need a writer to pay rent and sign",
      );
    }
  }

  return {
    rpcUrl,
    cluster,
    scannerProgramId,
    vaultProgramId,
    inactivitySeconds: parseBigint(env.INACTIVITY_SECONDS, SCOUT_SPEC_DEFAULTS.inactivitySeconds),
    priceCollapseBps: parseIntEnv(env.PRICE_COLLAPSE_BPS, SCOUT_SPEC_DEFAULTS.priceCollapseBps, 0),
    minTvlLamports: parseBigint(env.MIN_TVL_LAMPORTS, SCOUT_SPEC_DEFAULTS.minTvlLamports),
    lpBurnDustThreshold: parseBigint(
      env.LP_BURN_DUST_THRESHOLD,
      SCOUT_SPEC_DEFAULTS.lpBurnDustThreshold,
    ),
    maxCandidatesPerCycle: parseIntEnv(env.MAX_CANDIDATES_PER_CYCLE, 5, 1),
    pollIntervalMs: parseIntEnv(env.POLL_INTERVAL_MS, 300_000, 1_000),
    maxPoolsPerScan: parseIntEnv(env.MAX_POOLS_PER_SCAN, 1_000, 1),
    signatureScanLimit: parseIntEnv(env.SIGNATURE_SCAN_LIMIT, 1_000, 1),
    launchPriceMaxPages: parseIntEnv(env.LAUNCH_PRICE_MAX_PAGES, 50, 1),
    dryRun,
    canonicalC1EvidenceDir,
    activityOraclePublicKey,
    allowLegacyLocalC1Signing,
    activityOracleKey,
    launchPriceOracleKey,
    salvorKeypair,
    feeLamportsPerCu: new BN(parseIntEnv(env.PRIORITY_FEE_LAMPORTS_PER_CU, 10_000, 0)),
    computeUnitLimit: env.COMPUTE_UNIT_LIMIT
      ? parseIntEnv(env.COMPUTE_UNIT_LIMIT, 300_000, 1)
      : null,
    maxSubmitAttempts: parseIntEnv(env.SCOUT_MAX_SUBMIT_ATTEMPTS, 3, 1),
    reportFile: env.SCOUT_REPORT_FILE ?? null,
    runOnce: env.SCOUT_RUN_ONCE === "1" || env.SCOUT_RUN_ONCE === "true",
  };
}
