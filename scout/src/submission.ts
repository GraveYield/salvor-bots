// SPDX-License-Identifier: Apache-2.0
//
// Scout transaction assembly — the two transactions the Scout may submit:
//
//   1. `record_launch_price`  (C2 oracle path — only when the pool's
//      LaunchPrice PDA is missing; phase 1 hard-requires that account)
//   2. `evaluate_pool_phase_1` (C1 oracle path — the on-chain evaluation
//      request that writes the EligibilityAnchor)
//
// Q-05 / D-09 canonical C1 path: `buildPhase1TransactionFromCanonicalBundle`
// consumes a signed `grave-indexer` `EvidenceBundle` v1, verifies every
// binding, Ed25519 signature, and live SlotHashes sysvar entry fail-closed,
// and assembles `[compute…, precompile, evaluate_pool_phase_1]` with ZERO
// local `ACTIVITY_ORACLE_KEY` secret custody.

import {
  Connection,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
  type Keypair,
  type AccountMeta,
  type TransactionInstruction,
} from "@solana/web3.js";
import nacl from "tweetnacl";
import {
  GraveYieldClient,
  RAYDIUM_V4_PROGRAM_ID,
  buildAttestationMessage,
  buildEd25519VerifyInstruction,
  buildLaunchPriceEd25519VerifyInstruction,
  buildLaunchPriceMessage,
  buildEvaluatePoolPhase1Ix,
  buildRecordLaunchPriceIx,
  fetchRecentSlotHash,
  raydiumV4ScannerRemainingAccounts,
  IX_DATA_MSG_OFFSET,
  type LaunchPriceDerivation,
} from "@graveyield/sdk";

import { verifyCanonicalC1Bundle } from "./canonicalC1.js";
import type { FeeSettings, OracleIdentity } from "./types.js";

/** Injectable transaction sender (tests replace the network call). */
export type TxSender = (
  connection: Connection,
  tx: Transaction,
  signers: Keypair[],
) => Promise<string>;

/** Default sender — the standard web3.js confirm-once helper. */
export const defaultTxSender: TxSender = (connection, tx, signers) =>
  sendAndConfirmTransaction(connection, tx, signers);

/** Sign a message with an oracle identity (Ed25519, detached). */
export function signAttestation(message: Uint8Array, oracle: OracleIdentity): Uint8Array {
  return nacl.sign.detached(Buffer.from(message), Buffer.from(oracle.secretKey64));
}

/** Assemble [compute…, precompile, target] with the precompile index pinned. */
function assembleAttestedTransaction(
  computeIxs: TransactionInstruction[],
  precompileIx: TransactionInstruction,
  targetIx: TransactionInstruction,
): { tx: Transaction; targetIxIndex: number } {
  const targetIxIndex = computeIxs.length + 1;
  const tx = new Transaction();
  for (const ix of computeIxs) tx.add(ix);
  tx.add(precompileIx);
  tx.add(targetIx);
  return { tx, targetIxIndex };
}

/**
 * Compute-budget instructions for a Scout transaction. A zero fee skips
 * the ixs entirely (a zero priority fee trivially satisfies the Charter
 * ceiling); any other value goes through the SDK's charterGuard, which
 * throws on an over-ceiling fee before anything reaches the network.
 */
async function charterGuardedComputeIxs(
  client: GraveYieldClient,
  fee: FeeSettings,
): Promise<TransactionInstruction[]> {
  if (fee.feeLamportsPerCu.isZero()) return [];
  return client.computeBudgetIxs({
    lamportsPerCu: fee.feeLamportsPerCu,
    ...(fee.computeUnitLimit !== undefined ? { computeUnitLimit: fee.computeUnitLimit } : {}),
  });
}

/** One assembled phase-1 transaction, ready to sign + send. */
export interface Phase1TxBundle {
  tx: Transaction;
  /** The 112-byte attestation message the oracle signed. */
  attestationMessage: Uint8Array;
  /** The oracle's 64-byte signature over `attestationMessage`. */
  attestationSignature: Uint8Array;
  /** Slot at which the attestation was issued (SlotHashes-checked on chain). */
  issuedSlot: number;
  /** Index of the phase-1 instruction inside the assembled transaction. */
  phase1IxIndex: number;
}

/**
 * Q-05 canonical C1 transaction builder: verify a `grave-indexer`
 * `EvidenceBundle` v1 (schema, 6027 echo binding, Ed25519 signature,
 * destination/pool/oracle binding, and live SlotHashes sysvar entry) and
 * assemble `[compute…, ed25519 precompile, evaluate_pool_phase_1]` with
 * ZERO local oracle secret key.
 */
export async function buildPhase1TransactionFromCanonicalBundle(opts: {
  connection: Connection;
  client: GraveYieldClient;
  cluster: "localnet" | "local-mainnet-fork" | "devnet" | "mainnet-beta";
  scannerProgramId: PublicKey;
  ammProgramId?: PublicKey;
  poolAddress: PublicKey;
  expectedBaseMint?: PublicKey | null;
  expectedQuoteMint?: PublicKey | null;
  canonicalBundle: unknown;
  expectedOraclePublicKey?: PublicKey | null;
  writer: PublicKey;
  fee: FeeSettings;
  verifySlotHashes?: boolean;
  /** Pool token/mint accounts used to derive scanner `remaining_accounts` (P1.2/P1.6). */
  poolAccounts?: {
    coinVault: PublicKey;
    pcVault: PublicKey;
    lpMint: PublicKey;
  };
  /** Explicit `remaining_accounts` override (takes precedence over `poolAccounts`). */
  remainingAccounts?: ReadonlyArray<AccountMeta>;
}): Promise<Phase1TxBundle> {
  const verified = await verifyCanonicalC1Bundle(opts.canonicalBundle, {
    connection: opts.connection,
    expectedCluster: opts.cluster,
    expectedScannerProgramId: opts.scannerProgramId,
    expectedAmmProgramId: opts.ammProgramId ?? RAYDIUM_V4_PROGRAM_ID,
    expectedPoolAddress: opts.poolAddress,
    expectedBaseMint: opts.expectedBaseMint ?? null,
    expectedQuoteMint: opts.expectedQuoteMint ?? null,
    expectedOraclePublicKey: opts.expectedOraclePublicKey ?? null,
    verifySlotHashes: opts.verifySlotHashes ?? true,
  });

  const remainingAccounts =
    opts.remainingAccounts ??
    (opts.poolAccounts
      ? raydiumV4ScannerRemainingAccounts({
          poolAddress: verified.poolAddress,
          coinVault: opts.poolAccounts.coinVault,
          pcVault: opts.poolAccounts.pcVault,
          lpMint: opts.poolAccounts.lpMint,
        })
      : undefined);

  const phase1Ix = buildEvaluatePoolPhase1Ix({
    scannerProgramId: opts.scannerProgramId,
    ammProgramId: verified.ammProgramId,
    poolAddress: verified.poolAddress,
    msg: verified.msg,
    writer: opts.writer,
    ...(remainingAccounts ? { remainingAccounts } : {}),
  });

  const computeIxs = await charterGuardedComputeIxs(opts.client, opts.fee);
  const phase1IxIndex = computeIxs.length + 1;
  const precompileIx = buildEd25519VerifyInstruction({
    signature: verified.signature,
    oraclePublicKey: verified.oraclePublicKey,
    message: verified.msg,
    scannerInstructionIndex: phase1IxIndex,
    messageAddressOffset: IX_DATA_MSG_OFFSET,
  });

  const { tx } = assembleAttestedTransaction(computeIxs, precompileIx, phase1Ix);
  return {
    tx,
    attestationMessage: verified.msg,
    attestationSignature: verified.signature,
    issuedSlot: verified.bundle.issuance.issuedSlot,
    phase1IxIndex,
  };
}

/**
 * Legacy local-signing Phase 1 builder (opt-in only under Q-05).
 * Throws on Charter-guard rejection.
 */
export async function buildPhase1Transaction(opts: {
  connection: Connection;
  client: GraveYieldClient;
  scannerProgramId: PublicKey;
  poolAddress: PublicKey;
  /** Real last-swap unix timestamp from the Scout's activity record. */
  lastSwapUnixTs: number;
  oracle: OracleIdentity;
  /** Writer (signer) that pays the EligibilityAnchor rent. */
  writer: PublicKey;
  fee: FeeSettings;
  /** Pool token/mint accounts used to derive scanner `remaining_accounts` (P1.2/P1.6). */
  poolAccounts?: {
    coinVault: PublicKey;
    pcVault: PublicKey;
    lpMint: PublicKey;
  };
  /** Explicit `remaining_accounts` override (takes precedence over `poolAccounts`). */
  remainingAccounts?: ReadonlyArray<AccountMeta>;
}): Promise<Phase1TxBundle> {
  const recent = await fetchRecentSlotHash(opts.connection);
  if (!recent) {
    throw new Error("no valid SlotHashes sysvar entry available — attestation cannot be anchored");
  }
  const issuedSlot = recent.slot;
  const slotHash = recent.hash;

  const attestationMessage = buildAttestationMessage({
    ammProgramId: RAYDIUM_V4_PROGRAM_ID,
    poolAddress: opts.poolAddress,
    lastSwapUnixTs: opts.lastSwapUnixTs,
    issuedSlot,
    slotHash,
  });
  const attestationSignature = signAttestation(attestationMessage, opts.oracle);

  const remainingAccounts =
    opts.remainingAccounts ??
    (opts.poolAccounts
      ? raydiumV4ScannerRemainingAccounts({
          poolAddress: opts.poolAddress,
          coinVault: opts.poolAccounts.coinVault,
          pcVault: opts.poolAccounts.pcVault,
          lpMint: opts.poolAccounts.lpMint,
        })
      : undefined);

  const phase1Ix = buildEvaluatePoolPhase1Ix({
    scannerProgramId: opts.scannerProgramId,
    ammProgramId: RAYDIUM_V4_PROGRAM_ID,
    poolAddress: opts.poolAddress,
    msg: attestationMessage,
    writer: opts.writer,
    ...(remainingAccounts ? { remainingAccounts } : {}),
  });

  const computeIxs = await charterGuardedComputeIxs(opts.client, opts.fee);

  const phase1IxIndex = computeIxs.length + 1;
  const precompileIx = buildEd25519VerifyInstruction({
    signature: attestationSignature,
    oraclePublicKey: opts.oracle.publicKey,
    message: attestationMessage,
    scannerInstructionIndex: phase1IxIndex,
    messageAddressOffset: IX_DATA_MSG_OFFSET,
  });

  const { tx } = assembleAttestedTransaction(computeIxs, precompileIx, phase1Ix);
  return { tx, attestationMessage, attestationSignature, issuedSlot, phase1IxIndex };
}

/** One assembled record-launch-price transaction, ready to sign + send. */
export interface RecordLaunchPriceTxBundle {
  tx: Transaction;
  /** The 168-byte attestation message the launch-price oracle signed. */
  attestationMessage: Uint8Array;
  /** The oracle's 64-byte signature over `attestationMessage`. */
  attestationSignature: Uint8Array;
  /** Slot at which the attestation was issued. */
  issuedSlot: number;
  /** Index of the record instruction inside the assembled transaction. */
  recordIxIndex: number;
}

/**
 * Build the (compute budget, C2 precompile, record_launch_price)
 * transaction. Unlike C1 there is no SlotHashes freshness check on chain
 * (the launch price is a time-invariant historical fact), but the
 * attestation still carries the issuance slot for audit purposes.
 */
export async function buildRecordLaunchPriceTransaction(opts: {
  connection: Connection;
  client: GraveYieldClient;
  scannerProgramId: PublicKey;
  poolAddress: PublicKey;
  /** Launch-price derivation from `deriveLaunchPriceV4`. */
  derivation: LaunchPriceDerivation;
  oracle: OracleIdentity;
  /** Payer for the LaunchPrice PDA rent. */
  payer: PublicKey;
  fee: FeeSettings;
}): Promise<RecordLaunchPriceTxBundle> {
  const issuedSlot = Number(await opts.connection.getSlot());

  const attestationMessage = buildLaunchPriceMessage({
    ammProgramId: RAYDIUM_V4_PROGRAM_ID,
    poolAddress: opts.poolAddress,
    baseMint: opts.derivation.baseMint,
    quoteMint: opts.derivation.quoteMint,
    firstSwapSlot: opts.derivation.firstSwapSlot,
    firstSwapUnixTs: opts.derivation.firstSwapUnixTs,
    launchPriceQ64x64: opts.derivation.launchPriceQ64x64,
    issuedSlot,
  });
  const attestationSignature = signAttestation(attestationMessage, opts.oracle);

  const recordIx = buildRecordLaunchPriceIx({
    scannerProgramId: opts.scannerProgramId,
    ammProgramId: RAYDIUM_V4_PROGRAM_ID,
    poolAddress: opts.poolAddress,
    baseMint: opts.derivation.baseMint,
    quoteMint: opts.derivation.quoteMint,
    launchPriceQ64x64: opts.derivation.launchPriceQ64x64,
    msg: attestationMessage,
    payer: opts.payer,
  });

  const computeIxs = await charterGuardedComputeIxs(opts.client, opts.fee);

  const recordIxIndex = computeIxs.length + 1;
  const precompileIx = buildLaunchPriceEd25519VerifyInstruction({
    signature: attestationSignature,
    oraclePublicKey: opts.oracle.publicKey,
    recordInstructionIndex: recordIxIndex,
  });

  const { tx } = assembleAttestedTransaction(computeIxs, precompileIx, recordIx);
  return { tx, attestationMessage, attestationSignature, issuedSlot, recordIxIndex };
}

/**
 * Sign + send a transaction with the operator keypair through the
 * configured sender. The Charter guard has ALREADY run inside
 * `computeBudgetIxs` — this helper does not re-check.
 */
export async function sendBundle(opts: {
  connection: Connection;
  tx: Transaction;
  signers: Keypair[];
  sender?: TxSender;
}): Promise<string> {
  const sender = opts.sender ?? defaultTxSender;
  return sender(opts.connection, opts.tx, opts.signers);
}
