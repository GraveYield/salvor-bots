// SPDX-License-Identifier: Apache-2.0
//
// The shared execution pipeline (FLEET-M1).
//
// Conservative / Sniper / Experimental ALL submit through this class —
// there is no second transaction-construction path. What it guarantees
// for every executor, in every mode:
//
//   1. Fresh on-chain revalidation BEFORE anything is built
//      (`revalidateOpportunity` — the envelope's state is never trusted).
//   2. A live-derived 13-account Raydium V4 set (`deriveV4CpiAccounts`).
//   3. A CLAIMS-GRADE LP-holder snapshot produced by the Rust
//      `grave-snapshotter-cli` (the SOLE production claims-snapshot
//      producer — D3): the sealed artifact is verified claims-grade
//      (schema, identity binding, governed sink-ledger + locker-evidence
//      provenance, full Merkle re-derivation) before its root is accepted,
//      and the LIVE LP supply is re-pinned against the artifact before a
//      transaction may be built (the on-chain 7018 check, caught early).
//      There is NO TypeScript snapshot fallback in this path.
//   4. A real route quote through the shared RouteAdapter, freshness-
//      checked, with the min-output floor re-derived by the estimator
//      (never the adapter's own floor), slippage only ever tightened
//      below the live config max.
//   5. The D3 fee plan (`policy.planFees` → SDK `derivePriorityFeePlan`)
//      with the Charter guard applied again at assembly AND at submit.
//   6. Dynamically pinned attestation instruction indices: the precompile
//      is built with the phase-2 instruction's FINAL index (the on-chain
//      load_instruction_pair validator requires msg_ix_index ==
//      current_index — compute-budget ixs shift it; FLEET-M0 F3).
//   7. Full-transaction simulation against current state with GraveYield
//      error decoding BEFORE any submission.
//   8. Dry-run / simulation modes NEVER submit; `live` requires explicit
//      enablement (validated in `validatePolicy`) and a signer.
//
// What it deliberately does NOT do: it does not pick strategies (that
// is the policy), does not track history (the store), and does not
// observe (the Monitor).

import {
  Connection,
  PublicKey,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  ComputeBudgetProgram,
  type AddressLookupTableAccount,
  type Blockhash,
  type Keypair,
  type TransactionInstruction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import BN from "bn.js";
import {
  GraveYieldClient,
  buildAttestationMessage,
  buildEd25519VerifyInstruction,
  buildEvaluatePoolPhase2Ix,
  buildSalvagePoolIx,
  buildSnapshotAttestationMessage,
  buildSnapshotEd25519VerifyInstruction,
  minLpBurnRequired,
  raydiumV4ScannerRemainingAccounts,
  fetchRecentSlotHash,
  IX_DATA_MSG_OFFSET,
  RAYDIUM_V4_PROGRAM_ID,
  decodeSalvageReceipt,
  decodeGraveYieldError,
  decodeGraveYieldErrorCode,
  extractCustomErrorCode,
  safeJsonStringify,
  simulateTransaction,
  salvageReceiptPda,
  eligibilityCertPda,
  vaultProtocolConfigPda,
  poolRegistryPda,
  lpHolderPoolVaultPda,
  protocolTreasuryPda,
  vaultSolHoldingPda,
  readLpMintSupply,
  WSOL_MINT,
  type SdkSimulationResult,
} from "@graveyield/sdk";

import {
  type ClaimsSnapshotter,
  type VerifiedClaimsSnapshot,
  ClaimsSnapshotterError,
} from "./snapshotter.js";
import { estimateSalvageEconomics, type EconomicEstimate } from "./estimator.js";
import type { ExecutionPolicy, LiveEnablement } from "./policy.js";
import { validatePolicy, planFees } from "./policy.js";
import { makeEvent, type FleetEventSink, type FailureClass } from "./events.js";
import { revalidateOpportunity, type RevalidatedOpportunity } from "./revalidate.js";
import {
  deriveV4CpiAccounts,
  toRemainingAccounts,
  MissingAccountsError,
} from "./raydiumAccounts.js";
import type { RouteAdapter, RouteQuote } from "./route.js";
import { RouteError } from "./route.js";
import type { OpportunityEnvelope } from "./envelope.js";

/** Injectable transaction sender (tests replace the network call). */
export type TxSender = (
  connection: Connection,
  tx: Transaction | VersionedTransaction,
  signers: Keypair[],
) => Promise<string>;

/** Default sender — confirm-once via web3.js (supports legacy & v0 transactions). */
export const defaultTxSender: TxSender = async (connection, tx, signers) => {
  if (tx instanceof VersionedTransaction) {
    tx.sign(signers);
    const sig = await connection.sendRawTransaction(tx.serialize());
    let confirmRes: { value?: { err?: unknown } | null } | undefined;
    if (typeof connection.getLatestBlockhash === "function") {
      const latest = await connection.getLatestBlockhash("confirmed");
      confirmRes = await connection.confirmTransaction(
        {
          signature: sig,
          blockhash: tx.message.recentBlockhash || latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        "confirmed",
      );
    } else {
      confirmRes = await connection.confirmTransaction(sig);
    }
    if (confirmRes?.value?.err != null) {
      throw new Error(
        `transaction ${sig} failed on-chain: ${JSON.stringify(confirmRes.value.err)}`,
      );
    }
    return sig;
  }
  const { sendAndConfirmTransaction } = await import("@solana/web3.js");
  return sendAndConfirmTransaction(connection, tx, signers);
};

/** A C1 or GY_SNAP1 attestation source — the executor NEVER holds the oracle key itself. */
export interface AttestationSource {
  /**
   * Sign an attestation message (112-byte C1 last-swap or 192-byte
   * `GY_SNAP1` snapshot) with the CURRENT oracle. Tests use a local
   * keypair; production points at the indexer's oracle service. Returns
   * the 64-byte signature and the oracle's public key (the pipeline does
   * not assume which key it is — the on-chain validator binds it to
   * ProtocolConfig.activity_oracle / ProtocolConfig.snapshot_oracle).
   */
  signAttestation(
    message: Uint8Array,
  ): Promise<{ signature: Uint8Array; oraclePublicKey: PublicKey }>;
}

/** A local oracle keypair source (tests + devnet drill). */
export class LocalAttestationSource implements AttestationSource {
  constructor(private readonly oracle: Keypair) {}
  async signAttestation(message: Uint8Array) {
    const nacl = (await import("tweetnacl")).default;
    const signature = nacl.sign.detached(Buffer.from(message), Buffer.from(this.oracle.secretKey));
    return { signature, oraclePublicKey: this.oracle.publicKey };
  }
}

/** The salvage inputs the pipeline assembles from live state. */
export interface SalvageContext {
  revalidated: RevalidatedOpportunity;
  envelope: OpportunityEnvelope;
  /** Salvor signer's public key (fee payer + LP burn source owner). */
  salvor: PublicKey;
  route: RouteQuote;
  /** The verified Rust claims artifact material (D3). */
  snapshot: VerifiedClaimsSnapshot;
  estimate: EconomicEstimate;
}

/** Placeholder recent blockhash for initial v0 compilation prior to `simulate()`. */
const PLACEHOLDER_BLOCKHASH = PublicKey.default.toBase58();

/** A fully prepared v0 transaction, ready for the simulate/submit gates. */
export interface PreparedTransaction {
  kind: "certify-and-salvage" | "salvage-only";
  tx: VersionedTransaction;
  /** Fee payer used to compile the v0 message (reused when refreshing blockhash). */
  payerKey: PublicKey;
  /** Raw instruction list in final transaction order (used for receipt & pin verification). */
  instructions: ReadonlyArray<TransactionInstruction>;
  /** Resolved Address Lookup Tables used to compile `tx`. */
  lookupTables: ReadonlyArray<AddressLookupTableAccount>;
  /** Scanner instruction index (precompile pin) — certify path only. */
  scannerIxIndex: number | null;
  salvageIxIndex: number;
  /** C1 attestation material (certify path only). */
  attestationMessage: Uint8Array | null;
  attestationSignature: Uint8Array | null;
  /** P1.3 `GY_SNAP1` snapshot attestation material. */
  snapshotAttestationMessage: Uint8Array | null;
  snapshotAttestationSignature: Uint8Array | null;
  issuedSlot: number | null;
  feeMicroLamportsPerCu: BN;
  computeUnitLimit: number;
  /** The snapshot material baked into the tx (for the Monitor + restarts). */
  snapshotSummary: {
    merkleRoot: Uint8Array;
    totalSupply: bigint;
    salvorLpAmount: bigint;
    holderCount: number;
    snapshotSlot: number;
    /** SHA-256 over the exact verified artifact bytes (D3 provenance). */
    artifactSha256: string;
  };
  minQuoteOutputLamports: bigint;
  /** The route actually embedded (post-validation). */
  route: RouteQuote;
}

/** Pipeline result for one attempted execution. */
export interface PipelineOutcome {
  ok: boolean;
  stage:
    | "revalidated"
    | "economic-reject"
    | "prepared"
    | "simulated"
    | "submitted"
    | "confirmed"
    | "failed";
  failureClass?: FailureClass;
  reason?: string;
  prepared?: PreparedTransaction;
  simulation?: SdkSimulationResult;
  signature?: string;
  /** The economics verdict computed during preparation (prepared stage). */
  estimate?: EconomicEstimate;
  /** Verified on-chain salvage receipt (live mode, post-confirmation). */
  receipt?: {
    totalProceedsLamports: bigint;
    salvorAmountLamports: bigint;
    lpHolderAmountLamports: bigint;
    protocolAmountLamports: bigint;
    slot: bigint;
  } | null;
}

/** Pipeline construction options. */
export interface PipelineOptions {
  client: GraveYieldClient;
  policy: ExecutionPolicy;
  /** Explicit enablement for live mode (required when mode = "live"). */
  liveEnablement?: LiveEnablement | null;
  routeAdapter: RouteAdapter;
  eventSink: FleetEventSink;
  /**
   * The claims-snapshot producer (D3). Production wiring:
   * `RustCliClaimsSnapshotter` over the built `grave-snapshotter-cli`.
   * REQUIRED — there is no default producer and no TypeScript fallback.
   */
  snapshotter: ClaimsSnapshotter;
  /** Transaction sender — injectable for tests. */
  txSender?: TxSender;
  /** Now (epoch ms) — injectable for deterministic tests. */
  now?: () => number;
}

/**
 * The shared pipeline. One instance per bot; the store/lease layer is
 * the CALLER's responsibility (the pipeline is stateless between runs).
 */
export class ExecutionPipeline {
  readonly client: GraveYieldClient;
  readonly policy: ExecutionPolicy;
  readonly snapshotter: ClaimsSnapshotter;
  private readonly sender: TxSender;
  private readonly routes: RouteAdapter;
  private readonly sink: FleetEventSink;
  private readonly now: () => number;

  constructor(opts: PipelineOptions) {
    // validatePolicy throws on any global-invariant breach (live mode
    // without explicit enablement, bad margins, negative minimums…).
    this.policy = validatePolicy(opts.policy, opts.liveEnablement ?? null);
    this.client = opts.client;
    this.routes = opts.routeAdapter;
    this.sink = opts.eventSink;
    this.sender = opts.txSender ?? defaultTxSender;
    this.now = opts.now ?? Date.now;
    this.snapshotter = opts.snapshotter;
  }

  private emit(
    type: Parameters<typeof makeEvent>[0]["type"],
    data: Record<string, unknown>,
    extra?: Partial<Parameters<typeof makeEvent>[0]>,
  ): void {
    this.sink.emit(
      makeEvent({
        botId: this.policy.botId,
        type,
        data,
        ...(extra ?? {}),
      }),
    );
  }

  // ------------------------------------------------------------ economics

  /**
   * Freshly read the pool + run the shared estimator + fetch a route
   * quote. Shared by both executor paths — economics are computed ONCE,
   * from current data, with exact integer math.
   */
  async estimateCurrent(opts: {
    revalidated: RevalidatedOpportunity;
    salvor: PublicKey;
    salvorLpAmount: bigint;
    envelope: OpportunityEnvelope;
  }): Promise<{ estimate: EconomicEstimate; route: RouteQuote; quoteIsFresh: boolean }> {
    const rv = opts.revalidated;
    const memecoinMint = rv.memecoinMint;

    // Orientation-correct route quote: memecoin → WSOL.
    const effectiveSlippage =
      this.policy.slippageBpsOverride !== undefined && this.policy.slippageBpsOverride !== null
        ? Math.min(this.policy.slippageBpsOverride, rv.vaultConfig.maxSlippageBps)
        : rv.vaultConfig.maxSlippageBps;
    const vaultAuthority = await this.vaultAuthorityPda();
    const vaultWsolAta = getAssociatedTokenAddressSync(WSOL_MINT, vaultAuthority, true);

    const memecoinReserve = rv.coinIsWsol ? rv.pcReserve : rv.coinReserve;
    const burnedMemecoin =
      rv.lpSupply > 0n ? (memecoinReserve * opts.salvorLpAmount) / rv.lpSupply : 0n;
    if (burnedMemecoin === 0n) {
      throw new RouteError(
        "no-route",
        "partial LP burn withdraws 0 memecoin base units — skipping Jupiter quote",
      );
    }

    const route = await this.routes.quote({
      inputMint: memecoinMint,
      outputMint: WSOL_MINT,
      // Quote the EXACT partial-LP memecoin share withdrawn by burning
      // `salvorLpAmount` (P2.1) so route price impact and `inAmount` match
      // the live on-chain Jupiter CPI swap.
      amount: burnedMemecoin,
      slippageBps: effectiveSlippage,
      destinationTokenAccount: vaultWsolAta,
      authority: vaultAuthority,
    });

    const quoteAgeMs = this.now() - route.quotedAtMs;
    const quoteIsFresh = quoteAgeMs <= this.policy.quoteMaxAgeMs;

    // Estimator inputs — pass 1 solves the D3 fee plan from the gross
    // share (cost-independent), pass 2 prices the costs in exactly.
    const estimatorPoolInputs = {
      coinReserve: rv.coinReserve,
      pcReserve: rv.pcReserve,
      lpSupply: rv.lpSupply,
      coinMint: rv.pool.baseMint.toBase58(),
      pcMint: rv.pool.quoteMint.toBase58(),
      wsolMint: WSOL_MINT.toBase58(),
    };
    const estimatorConfigInputs = {
      salvorShareBps: rv.vaultConfig.salvorShareBps,
      maxSlippageBps: rv.vaultConfig.maxSlippageBps,
      jupiterDustThresholdLamports: rv.vaultConfig.jupiterDustThresholdLamports,
    };
    const estimatorCostInputsBase = {
      // Base fee includes Ed25519 precompile signatures:
      // salvage-only = 1 signer + 1 snapshot precompile (2),
      // certify-and-salvage = 1 signer + C1 + snapshot precompiles (3).
      signatureCount: rv.kind === "salvageable" ? 2 : 3,
      frontedRentLamports: this.policy.frontedRentLamports ?? 0n,
      expectedFailureCostLamports: this.policy.expectedFailureCostLamports ?? 0n,
    };

    // Pass 1: gross share (fee budget zeroed — the share is cost-free).
    const grossPass = estimateSalvageEconomics({
      pool: estimatorPoolInputs,
      route: { quoteInAmount: route.inAmount, quoteOutLamports: route.outAmount },
      position: { salvorLpAmount: opts.salvorLpAmount },
      config: estimatorConfigInputs,
      costs: { ...estimatorCostInputsBase, priorityFeeBudgetLamports: 0n },
      slippageBpsOverride: this.policy.slippageBpsOverride ?? null,
      minNetProfitLamports: 0n,
    });
    if (grossPass.status === "reject") {
      return { estimate: grossPass, route, quoteIsFresh };
    }

    // D3 fee plan from the expected profit (margin × gross share),
    // bounded by the LIVE ProtocolConfig ceiling.
    const plan = planFees({
      policy: this.policy,
      expectedProfitLamports: new BN((grossPass.salvorGrossShareLamports ?? 0n).toString(10)),
      protocolCeilingMicroLamportsPerCu: new BN(
        rv.vaultConfig.maxPriorityFeeCeilingLamports.toString(10),
      ),
    });
    const priorityFeeBudgetLamports = BigInt(
      plan.maxMicroLamportsPerCu
        .mul(new BN(this.policy.computeUnitLimit))
        .div(new BN(1_000_000))
        .toString(10),
    );

    // Pass 2: the full economics with the real fee budget.
    const estimate = estimateSalvageEconomics({
      pool: estimatorPoolInputs,
      route: { quoteInAmount: route.inAmount, quoteOutLamports: route.outAmount },
      position: { salvorLpAmount: opts.salvorLpAmount },
      config: estimatorConfigInputs,
      costs: { ...estimatorCostInputsBase, priorityFeeBudgetLamports },
      slippageBpsOverride: this.policy.slippageBpsOverride ?? null,
      minNetProfitLamports: this.policy.minNetProfitLamports,
    });

    return { estimate, route, quoteIsFresh };
  }

  private async vaultAuthorityPda(): Promise<PublicKey> {
    // seeds ["vault_authority"] under the vault program (SDK's pdas.ts).
    const { vaultAuthorityPda } = await import("@graveyield/sdk");
    return vaultAuthorityPda(this.client.graveVaultProgramId);
  }

  // ------------------------------------------------------------ prepare

  /**
   * Read the salvor's LP token account balance (the burn source).
   * Rejects when the ATA is missing or empty — fail closed.
   */
  async readSalvorLpBalance(salvor: PublicKey, lpMint: PublicKey): Promise<bigint> {
    const ata = getAssociatedTokenAddressSync(lpMint, salvor);
    const info = await this.client.connection.getAccountInfo(ata);
    if (!info) return 0n;
    // SPL token account: amount @ 64 (u64 LE).
    const data = info.data;
    if (data.length < 72) throw new Error(`salvor LP ATA ${ata.toBase58()} too short`);
    // web3.js 3.x returns AccountInfo<Uint8Array>; Buffer.from copies the
    // same bytes so the u64 read keeps working.
    return Buffer.from(data).readBigUInt64LE(64);
  }

  /**
   * Revalidate → derive accounts → snapshot → quote → estimate →
   * assemble. Everything up to (but not including) simulation.
   */
  async prepare(opts: {
    envelope: OpportunityEnvelope;
    salvor: PublicKey;
    attestationSource?: AttestationSource;
    /** P1.3 `GY_SNAP1` snapshot oracle source (defaults to `attestationSource`). */
    snapshotAttestationSource?: AttestationSource;
  }): Promise<PipelineOutcome> {
    const { envelope, salvor } = opts;
    const identity = envelope.identity;
    const amm = new PublicKey(identity.ammProgramId);
    const pool = new PublicKey(identity.poolAddress);

    // 1. Revalidate EVERYTHING against the live chain.
    let rv: RevalidatedOpportunity;
    try {
      const outcome = await revalidateOpportunity({
        client: this.client,
        ammProgramId: amm,
        poolAddress: pool,
        minCertRemainingMs: this.policy.minCertRemainingMs,
        options: { now: this.now },
      });
      if (!outcome.ok) {
        this.emit(
          "revalidation-rejected",
          { reason: outcome.reason },
          {
            identity,
            failureClass: outcome.failureClass,
          },
        );
        return {
          ok: false,
          stage: "revalidated",
          failureClass: outcome.failureClass,
          reason: outcome.reason,
        };
      }
      rv = outcome.opportunity;
    } catch (err) {
      return {
        ok: false,
        stage: "revalidated",
        failureClass: "transient-rpc",
        reason: `revalidation threw: ${String(err)}`,
      };
    }

    // Strategy filter: kind acceptance.
    if (!this.policy.accepts.kinds.includes(rv.kind)) {
      const reason = `strategy does not accept kind "${rv.kind}" (envelope said "${envelope.kind}")`;
      this.emit(
        "revalidation-rejected",
        { reason },
        { identity, failureClass: "stale-opportunity" },
      );
      return { ok: false, stage: "revalidated", failureClass: "stale-opportunity", reason };
    }

    // 2. Live-derived CPI account set.
    let derived;
    try {
      derived = await deriveV4CpiAccounts(this.client.connection, rv.pool);
    } catch (err) {
      const failureClass: FailureClass =
        err instanceof MissingAccountsError ? "missing-accounts" : "transient-rpc";
      this.emit("revalidation-rejected", { reason: String(err) }, { identity, failureClass });
      return { ok: false, stage: "revalidated", failureClass, reason: String(err) };
    }

    // 3. Salvor LP balance (burn source) — fail closed on empty.
    const salvorLpAmount = await this.readSalvorLpBalance(salvor, rv.pool.lpMint);
    if (salvorLpAmount === 0n) {
      const reason = `salvor holds no LP for pool ${pool.toBase58()} — nothing to burn`;
      this.emit(
        "revalidation-rejected",
        { reason },
        { identity, failureClass: "missing-accounts" },
      );
      return { ok: false, stage: "revalidated", failureClass: "missing-accounts", reason };
    }
    const minBurn = minLpBurnRequired(rv.lpSupply, rv.vaultConfig.minLpBurnBps);
    if (salvorLpAmount < minBurn) {
      const reason = `salvor LP balance ${salvorLpAmount.toString()} below minimum burn floor ${minBurn.toString()} (${rv.vaultConfig.minLpBurnBps} bps of ${rv.lpSupply.toString()})`;
      this.emit("economic-reject", { reason }, { identity, failureClass: "economic-insufficient" });
      return { ok: false, stage: "economic-reject", failureClass: "economic-insufficient", reason };
    }

    // 4. CLAIMS-GRADE SNAPSHOT (D3): the Rust `grave-snapshotter-cli` is
    //    the SOLE production claims-snapshot producer. The pipeline asks
    //    the configured snapshotter for a fresh, verified, run-bound
    //    artifact for THIS pool/AMM/mint; the snapshotter runs the CLI as
    //    a bounded subprocess, verifies the sealed artifact claims-grade
    //    (schema, identity, governed sink ledger + locker evidence,
    //    full Merkle re-derivation), and returns the root ONLY from the
    //    verified artifact. Every failure here is terminal for this
    //    preparation attempt: no TypeScript fallback, no retry that
    //    changes the evidence package, no root regeneration under the
    //    same attempt identity. The live supply re-pin (the on-chain 7018
    //    check, caught early) follows.
    let snapshot: VerifiedClaimsSnapshot;
    try {
      snapshot = await this.snapshotter.produceSnapshot({
        pool,
        ammProgramId: amm,
        lpMint: rv.pool.lpMint,
      });
    } catch (err) {
      const category =
        err instanceof ClaimsSnapshotterError ? err.category : "unknown-producer-failure";
      const context = err instanceof ClaimsSnapshotterError ? err.context : {};
      // Structured operational reporting: pool, snapshot slot, artifact
      // digest, and failure category — never the RPC URL or arguments.
      this.emit(
        "revalidation-rejected",
        {
          reason: err instanceof Error ? err.message : String(err),
          producer: "grave-snapshotter-cli",
          producerFailureCategory: category,
          pool: pool.toBase58(),
          snapshotSlot: context.snapshotSlot,
          artifactSha256: context.artifactSha256,
        },
        { identity, failureClass: "snapshot-producer" },
      );
      return {
        ok: false,
        stage: "revalidated",
        failureClass: "snapshot-producer",
        reason: `claims snapshotter failure [${category}]`,
      };
    }
    const liveSupply = await readLpMintSupply(this.client.connection, rv.pool.lpMint);
    if (liveSupply !== snapshot.totalSupply) {
      const reason = `LP supply moved between snapshot and preparation (${snapshot.totalSupply.toString()} → ${liveSupply.toString()}) — re-snapshotting is required`;
      this.emit("revalidation-rejected", { reason }, { identity, failureClass: "state-changed" });
      return { ok: false, stage: "revalidated", failureClass: "state-changed", reason };
    }
    const snapshotMinBurn = minLpBurnRequired(snapshot.totalSupply, rv.vaultConfig.minLpBurnBps);
    if (salvorLpAmount < snapshotMinBurn) {
      const reason = `salvor LP balance ${salvorLpAmount.toString()} below snapshot minimum burn floor ${snapshotMinBurn.toString()} (${rv.vaultConfig.minLpBurnBps} bps of ${snapshot.totalSupply.toString()})`;
      this.emit("economic-reject", { reason }, { identity, failureClass: "economic-insufficient" });
      return { ok: false, stage: "economic-reject", failureClass: "economic-insufficient", reason };
    }

    // 5. Route + economics (fresh).
    let quote: RouteQuote;
    let estimate: EconomicEstimate;
    let quoteIsFresh: boolean;
    try {
      const econ = await this.estimateCurrent({
        revalidated: rv,
        salvor,
        salvorLpAmount,
        envelope,
      });
      quote = econ.route;
      estimate = econ.estimate;
      quoteIsFresh = econ.quoteIsFresh;
    } catch (err) {
      const failureClass: FailureClass =
        err instanceof RouteError ? "route-failure" : "transient-route";
      this.emit("revalidation-rejected", { reason: String(err) }, { identity, failureClass });
      return { ok: false, stage: "revalidated", failureClass, reason: String(err) };
    }
    if (!quoteIsFresh) {
      const reason = `route quote older than ${this.policy.quoteMaxAgeMs}ms — refusing to use it`;
      this.emit("revalidation-rejected", { reason }, { identity, failureClass: "route-failure" });
      return { ok: false, stage: "revalidated", failureClass: "route-failure", reason };
    }
    if (estimate.status === "reject") {
      const failureClass: FailureClass = estimate.failureClass ?? "economic-unresolvable";
      const reason = estimate.reason ?? "economics unresolvable";
      this.emit("economic-reject", { reason }, { identity, failureClass });
      return { ok: false, stage: "economic-reject", failureClass, reason };
    }
    if ((estimate.netProfitLamports ?? 0n) < this.policy.minNetProfitLamports) {
      const reason = `net profit ${estimate.netProfitLamports?.toString()} below minimum ${this.policy.minNetProfitLamports.toString()}`;
      this.emit("economic-reject", { reason }, { identity, failureClass: "economic-insufficient" });
      return { ok: false, stage: "economic-reject", failureClass: "economic-insufficient", reason };
    }
    this.emit(
      "economic-pass",
      {
        netProfitLamports: estimate.netProfitLamports?.toString(),
        grossProceedsWsolLamports: estimate.grossProceedsWsolLamports?.toString(),
        minQuoteOutputLamports: estimate.minQuoteOutputLamports?.toString(),
        effectiveSlippageBps: estimate.effectiveSlippageBps,
        swapLegBelowDust: estimate.swapLegBelowDust,
      },
      { identity },
    );

    // 6. Route validation — untrusted until proven otherwise (with N1 forbiddenAccounts).
    const vaultId = this.client.graveVaultProgramId;
    const vaultAuth = await this.vaultAuthorityPda();
    const vaultWsolAta = getAssociatedTokenAddressSync(WSOL_MINT, vaultAuth, true);
    const salvorLpTokenAccount = getAssociatedTokenAddressSync(rv.pool.lpMint, salvor);
    const forbiddenAccounts = [
      vaultProtocolConfigPda(vaultId),
      poolRegistryPda(vaultId, pool),
      salvageReceiptPda(vaultId, pool),
      lpHolderPoolVaultPda(vaultId, pool),
      protocolTreasuryPda(vaultId),
      vaultSolHoldingPda(vaultId, pool),
      eligibilityCertPda(this.client.graveScannerProgramId, amm, pool),
      salvor,
      salvorLpTokenAccount,
    ];
    const routeProblem = validateRouteForSalvage(quote, {
      inputMint: rv.memecoinMint,
      outputMint: WSOL_MINT,
      expectedOutLamports: estimate.minQuoteOutputLamports ?? 0n,
      ...(estimate.effectiveSlippageBps !== undefined
        ? { maxSlippageBps: estimate.effectiveSlippageBps }
        : {}),
      vaultAuthority: vaultAuth,
      vaultWsolAta,
      forbiddenAccounts,
    });
    if (routeProblem) {
      this.emit(
        "revalidation-rejected",
        { reason: routeProblem },
        { identity, failureClass: "route-failure" },
      );
      return {
        ok: false,
        stage: "revalidated",
        failureClass: "route-failure",
        reason: routeProblem,
      };
    }

    // 7. Assemble the v0 transaction for the CURRENT kind.
    const snapshotSource = opts.snapshotAttestationSource ?? opts.attestationSource;
    if (!snapshotSource) {
      const reason =
        "salvage_pool requires a snapshotAttestationSource (or attestationSource) for P1.3 GY_SNAP1 attestation";
      this.emit("revalidation-rejected", { reason }, { identity, failureClass: "config-invalid" });
      return { ok: false, stage: "revalidated", failureClass: "config-invalid", reason };
    }

    const feePlan = planFees({
      policy: this.policy,
      expectedProfitLamports: new BN((estimate.salvorGrossShareLamports ?? 0n).toString(10)),
      protocolCeilingMicroLamportsPerCu: new BN(
        rv.vaultConfig.maxPriorityFeeCeilingLamports.toString(10),
      ),
    });

    const minLpBurnAmount = minLpBurnRequired(snapshot.totalSupply, rv.vaultConfig.minLpBurnBps);
    const salvageIxInput: Omit<Parameters<typeof buildSalvagePoolIx>[0], "snapshotMsg"> = {
      vaultProgramId: vaultId,
      scannerProgramId: this.client.graveScannerProgramId,
      ammProgramId: amm,
      poolAddress: pool,
      salvor,
      salvorLpTokenAccount,
      lpMint: rv.pool.lpMint,
      memecoinMint: rv.memecoinMint,
      lpSnapshotMerkleRoot: snapshot.root,
      lpTotalSupplyAtSnapshot: snapshot.totalSupply,
      salvorLpAmount,
      minQuoteOutputLamports: estimate.minQuoteOutputLamports ?? 0n,
      maxSlippageBpsOverride: this.policy.slippageBpsOverride ?? null,
      jupiterRouteData: quote.routeData,
      jupiterRouteAccountsLen: quote.routeAccounts.length,
      raydiumV4RemainingAccounts: toRemainingAccounts(derived),
      jupiterRouteAccounts: quote.routeAccounts,
    };

    let lookupTables: AddressLookupTableAccount[];
    try {
      lookupTables = await this.resolveLookupTables(quote);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.emit(
        "revalidation-rejected",
        { reason },
        { identity, failureClass: "missing-accounts" },
      );
      return { ok: false, stage: "revalidated", failureClass: "missing-accounts", reason };
    }

    let prepared: PreparedTransaction;
    if (rv.kind === "salvageable") {
      prepared = await this.assembleSalvageOnlyTx({
        rv,
        salvageIxInput,
        feePrice: feePlan.maxMicroLamportsPerCu,
        snapshot,
        estimate,
        route: quote,
        lookupTables,
        minLpBurnAmount,
        snapshotAttestationSource: snapshotSource,
      });
    } else {
      // certification-ready → certify + salvage in ONE atomic v0 tx.
      if (!opts.attestationSource) {
        const reason =
          "certification-ready requires an AttestationSource (oracle-signed C1) — none configured";
        this.emit(
          "revalidation-rejected",
          { reason },
          { identity, failureClass: "config-invalid" },
        );
        return { ok: false, stage: "revalidated", failureClass: "config-invalid", reason };
      }
      prepared = await this.assembleCertifyAndSalvageTx({
        rv,
        salvageIxInput,
        feePrice: feePlan.maxMicroLamportsPerCu,
        snapshot,
        estimate,
        route: quote,
        lookupTables,
        minLpBurnAmount,
        attestationSource: opts.attestationSource,
        snapshotAttestationSource: snapshotSource,
      });
    }

    this.emit(
      "prepared",
      {
        kind: prepared.kind,
        scannerIxIndex: prepared.scannerIxIndex,
        salvageIxIndex: prepared.salvageIxIndex,
        feeMicroLamportsPerCu: prepared.feeMicroLamportsPerCu.toString(),
        computeUnitLimit: prepared.computeUnitLimit,
        holderCount: prepared.snapshotSummary.holderCount,
        snapshotSupply: prepared.snapshotSummary.totalSupply.toString(),
        snapshotSlot: prepared.snapshotSummary.snapshotSlot,
        artifactSha256: prepared.snapshotSummary.artifactSha256,
        salvorLpAmount: prepared.snapshotSummary.salvorLpAmount.toString(),
        minQuoteOutputLamports: prepared.minQuoteOutputLamports.toString(),
        routeAccounts: prepared.route.routeAccounts.length,
        lookupTables: prepared.lookupTables.length,
      },
      { identity },
    );

    return { ok: true, stage: "prepared", prepared, estimate };
  }

  /** Resolve unique route + protocol Address Lookup Tables (fail closed on missing). */
  private async resolveLookupTables(route: RouteQuote): Promise<AddressLookupTableAccount[]> {
    const unique = [
      ...new Set([
        ...(route.addressLookupTableAddresses ?? []),
        ...(this.policy.protocolLookupTableAddresses ?? []),
      ]),
    ];
    if (unique.length === 0) return [];
    const tables: AddressLookupTableAccount[] = [];
    for (const addr of unique) {
      const res = await this.client.connection.getAddressLookupTable(new PublicKey(addr));
      if (!res.value) {
        throw new Error(`address lookup table ${addr} not found on chain`);
      }
      tables.push(res.value);
    }
    return tables;
  }

  /** Compile instructions into a v0 VersionedTransaction with ALTs. */
  private compileV0(
    payerKey: PublicKey,
    recentBlockhash: string,
    instructions: ReadonlyArray<TransactionInstruction>,
    lookupTables: ReadonlyArray<AddressLookupTableAccount>,
  ): VersionedTransaction {
    const message = new TransactionMessage({
      payerKey,
      recentBlockhash: recentBlockhash as Blockhash,
      instructions: [...instructions],
    }).compileToV0Message([...lookupTables]);
    return new VersionedTransaction(message);
  }

  /** [cuLimit, (cuPrice), snapshotPrecompile(pinned), salvage] — the already-certified path. */
  private async assembleSalvageOnlyTx(opts: {
    rv: RevalidatedOpportunity;
    salvageIxInput: Omit<Parameters<typeof buildSalvagePoolIx>[0], "snapshotMsg">;
    feePrice: BN;
    snapshot: VerifiedClaimsSnapshot;
    estimate: EconomicEstimate;
    route: RouteQuote;
    lookupTables: AddressLookupTableAccount[];
    minLpBurnAmount: bigint;
    snapshotAttestationSource: AttestationSource;
  }): Promise<PreparedTransaction> {
    const { rv, lookupTables } = opts;
    const recent = await fetchRecentSlotHash(this.client.connection);
    if (!recent) {
      throw new Error(
        "no valid SlotHashes sysvar entry available — snapshot attestation cannot be anchored",
      );
    }
    const snapshotMsg = buildSnapshotAttestationMessage({
      ammProgramId: opts.salvageIxInput.ammProgramId,
      poolAddress: opts.salvageIxInput.poolAddress,
      lpMint: rv.pool.lpMint,
      lpSnapshotMerkleRoot: opts.snapshot.root,
      lpTotalSupplyAtSnapshot: opts.snapshot.totalSupply,
      minLpBurnAmount: opts.minLpBurnAmount,
      issuedSlot: recent.slot,
      slotHash: recent.hash,
    });
    const { signature: snapshotAttestationSignature, oraclePublicKey: snapshotOracleKey } =
      await opts.snapshotAttestationSource.signAttestation(snapshotMsg);

    const computeIxs = await this.computeIxsFor(opts.feePrice);
    const salvageIxIndex = computeIxs.length + 1;
    const snapshotPrecompileIx = buildSnapshotEd25519VerifyInstruction({
      signature: snapshotAttestationSignature,
      oraclePublicKey: snapshotOracleKey,
      salvageInstructionIndex: salvageIxIndex,
    });
    const salvageIx = buildSalvagePoolIx({ ...opts.salvageIxInput, snapshotMsg });
    const instructions: TransactionInstruction[] = [...computeIxs, snapshotPrecompileIx, salvageIx];
    if (instructions[salvageIxIndex] !== salvageIx) {
      throw new Error("snapshot attestation index pin drifted from the assembled layout");
    }
    const tx = this.compileV0(
      opts.salvageIxInput.salvor,
      PLACEHOLDER_BLOCKHASH,
      instructions,
      lookupTables,
    );
    return {
      kind: "salvage-only",
      tx,
      payerKey: opts.salvageIxInput.salvor,
      instructions,
      lookupTables,
      scannerIxIndex: null,
      salvageIxIndex,
      attestationMessage: null,
      attestationSignature: null,
      snapshotAttestationMessage: snapshotMsg,
      snapshotAttestationSignature,
      issuedSlot: recent.slot,
      feeMicroLamportsPerCu: opts.feePrice,
      computeUnitLimit: this.policy.computeUnitLimit,
      snapshotSummary: {
        merkleRoot: opts.snapshot.root,
        totalSupply: opts.snapshot.totalSupply,
        salvorLpAmount: BigInt(opts.salvageIxInput.salvorLpAmount.toString()),
        holderCount: opts.snapshot.holderCount,
        snapshotSlot: opts.snapshot.snapshotSlot,
        artifactSha256: opts.snapshot.artifactSha256,
      },
      minQuoteOutputLamports: opts.estimate.minQuoteOutputLamports ?? 0n,
      route: opts.route,
    };
  }

  /**
   * [cuLimit, (cuPrice), c1Precompile, phase2, snapshotPrecompile, salvage] —
   * the certification-ready path. The cert is minted and consumed in the
   * SAME v0 transaction, sharing ONE SlotHashes anchor across C1 and GY_SNAP1.
   */
  private async assembleCertifyAndSalvageTx(opts: {
    rv: RevalidatedOpportunity;
    salvageIxInput: Omit<Parameters<typeof buildSalvagePoolIx>[0], "snapshotMsg">;
    feePrice: BN;
    snapshot: VerifiedClaimsSnapshot;
    estimate: EconomicEstimate;
    route: RouteQuote;
    lookupTables: AddressLookupTableAccount[];
    minLpBurnAmount: bigint;
    attestationSource: AttestationSource;
    snapshotAttestationSource: AttestationSource;
  }): Promise<PreparedTransaction> {
    const { rv, lookupTables } = opts;
    const connection = this.client.connection;
    // Canonical (slot, hash) pairing (graveyield-protocol#116): the pair
    // comes from ONE validated SlotHashes sysvar snapshot as a REAL entry
    // and is shared across both C1 and GY_SNAP1 in this atomic tx.
    const recent = await fetchRecentSlotHash(connection);
    if (!recent) {
      throw new Error(
        "no valid SlotHashes sysvar entry available — attestation cannot be anchored",
      );
    }
    const issuedSlot = recent.slot;
    const slotHash = recent.hash;

    // The last-swap timestamp must be REAL: re-derive from Raydium V4
    // history (SDK, fail-closed) — never from the envelope.
    const { deriveLastSwapV4 } = await import("@graveyield/sdk");
    const lastSwap = await deriveLastSwapV4(connection, rv.ammProgramId, rv.poolAddress);
    if (!lastSwap) {
      throw new Error(
        `cannot certify ${rv.poolAddress.toBase58()}: no verified last swap in the covered history (definitive no_swap_in_scan) — no attestation timestamp exists`,
      );
    }

    const attestationMessage = buildAttestationMessage({
      ammProgramId: RAYDIUM_V4_PROGRAM_ID,
      poolAddress: rv.poolAddress,
      lastSwapUnixTs: lastSwap.lastSwapUnixTs,
      issuedSlot,
      slotHash,
    });
    const { signature: attestationSignature, oraclePublicKey } =
      await opts.attestationSource.signAttestation(attestationMessage);

    const snapshotMsg = buildSnapshotAttestationMessage({
      ammProgramId: opts.salvageIxInput.ammProgramId,
      poolAddress: opts.salvageIxInput.poolAddress,
      lpMint: rv.pool.lpMint,
      lpSnapshotMerkleRoot: opts.snapshot.root,
      lpTotalSupplyAtSnapshot: opts.snapshot.totalSupply,
      minLpBurnAmount: opts.minLpBurnAmount,
      issuedSlot,
      slotHash,
    });
    const { signature: snapshotAttestationSignature, oraclePublicKey: snapshotOracleKey } =
      await opts.snapshotAttestationSource.signAttestation(snapshotMsg);

    const phase2 = buildEvaluatePoolPhase2Ix({
      scannerProgramId: this.client.graveScannerProgramId,
      ammProgramId: rv.ammProgramId,
      poolAddress: rv.poolAddress,
      msg: attestationMessage,
      writer: opts.salvageIxInput.salvor,
      remainingAccounts: raydiumV4ScannerRemainingAccounts({
        poolAddress: rv.poolAddress,
        coinVault: rv.pool.coinVault,
        pcVault: rv.pool.pcVault,
        lpMint: rv.pool.lpMint,
      }),
    });

    const computeIxs = await this.computeIxsFor(opts.feePrice);
    // DYNAMIC INDEX PINS: precompiles reference their target instructions at
    // their FINAL transaction indices (compute ixs shift them — F3).
    const scannerIxIndex = computeIxs.length + 1;
    const salvageIxIndex = computeIxs.length + 3;
    const precompileIx = buildEd25519VerifyInstruction({
      signature: attestationSignature,
      oraclePublicKey,
      message: attestationMessage,
      scannerInstructionIndex: scannerIxIndex,
      messageAddressOffset: IX_DATA_MSG_OFFSET,
    });
    const snapshotPrecompileIx = buildSnapshotEd25519VerifyInstruction({
      signature: snapshotAttestationSignature,
      oraclePublicKey: snapshotOracleKey,
      salvageInstructionIndex: salvageIxIndex,
    });
    const salvageIx = buildSalvagePoolIx({ ...opts.salvageIxInput, snapshotMsg });

    const instructions: TransactionInstruction[] = [
      ...computeIxs,
      precompileIx,
      phase2,
      snapshotPrecompileIx,
      salvageIx,
    ];
    // Assert both pins match the assembled layout before returning.
    if (instructions[scannerIxIndex] !== phase2 || instructions[salvageIxIndex] !== salvageIx) {
      throw new Error("attestation index pin drifted from the assembled transaction layout");
    }

    const tx = this.compileV0(
      opts.salvageIxInput.salvor,
      PLACEHOLDER_BLOCKHASH,
      instructions,
      lookupTables,
    );

    return {
      kind: "certify-and-salvage",
      tx,
      payerKey: opts.salvageIxInput.salvor,
      instructions,
      lookupTables,
      scannerIxIndex,
      salvageIxIndex,
      attestationMessage,
      attestationSignature,
      snapshotAttestationMessage: snapshotMsg,
      snapshotAttestationSignature,
      issuedSlot,
      feeMicroLamportsPerCu: opts.feePrice,
      computeUnitLimit: this.policy.computeUnitLimit,
      snapshotSummary: {
        merkleRoot: opts.snapshot.root,
        totalSupply: opts.snapshot.totalSupply,
        salvorLpAmount: BigInt(opts.salvageIxInput.salvorLpAmount.toString()),
        holderCount: opts.snapshot.holderCount,
        snapshotSlot: opts.snapshot.snapshotSlot,
        artifactSha256: opts.snapshot.artifactSha256,
      },
      minQuoteOutputLamports: opts.estimate.minQuoteOutputLamports ?? 0n,
      route: opts.route,
    };
  }

  /**
   * Compute-budget instructions. The limit is ALWAYS set exactly once
   * (salvage bundles are large); the price only when > 0 — a zero fee
   * skips the price ix entirely (a zero priority fee trivially
   * satisfies the Charter). Any non-zero fee goes through the SDK's
   * charterGuard, which throws before anything reaches the network if
   * it exceeds the on-chain ceiling. The SDK call supplies ONLY the
   * price (no duplicate limit ix).
   */
  private async computeIxsFor(feePrice: BN): Promise<TransactionInstruction[]> {
    const ixs: TransactionInstruction[] = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: this.policy.computeUnitLimit }),
    ];
    if (feePrice.gt(new BN(0))) {
      ixs.push(...(await this.client.computeBudgetIxs({ lamportsPerCu: feePrice })));
    }
    return ixs;
  }

  // -------------------------------------------------- simulate + submit

  /** Simulate a prepared v0 transaction against current state. */
  async simulate(
    prepared: PreparedTransaction,
    identity?: import("./envelope.js").FleetOpportunityIdentity,
  ): Promise<PipelineOutcome> {
    // A valid recent blockhash is required for simulation; recompile v0 tx now.
    const { blockhash } = await this.client.connection.getLatestBlockhash();
    prepared.tx = this.compileV0(
      prepared.payerKey,
      blockhash,
      prepared.instructions,
      prepared.lookupTables,
    );
    if (prepared.feeMicroLamportsPerCu.gt(new BN(0))) {
      // Belt-and-braces Charter guard at the gate (the SDK's
      // computeBudgetIxs already checked the attached price).
      const rejection = await this.client.charterGuard({
        feeLamportsPerCu: prepared.feeMicroLamportsPerCu,
      });
      if (rejection) {
        this.emit(
          "simulation-failed",
          { reason: rejection },
          { identity, failureClass: "charter-refusal" },
        );
        return { ok: false, stage: "failed", failureClass: "charter-refusal", reason: rejection };
      }
    }
    const sim = await simulateTransaction(this.client.connection, prepared.tx);
    if (!sim.ok) {
      // web3.js surfaces structured errors ({ InstructionError: [i,
      // { Custom: code }] }) with number or bigint — extract safely via SDK
      // and merge with the message-regex decoder so e.g. 7022 renders
      // even without logs or when JSON.stringify would crash on BigInt.
      const structured = extractCustomErrorCode(sim.raw.err);
      const decoded =
        sim.graveYieldError ??
        (structured !== null ? decodeGraveYieldErrorCode(structured) : undefined);
      this.emit(
        "simulation-failed",
        {
          reason: decoded
            ? `${decoded.program}::${decoded.name} (${decoded.hex}): ${decoded.description}`
            : safeJsonStringify(sim.raw.err),
          logs: sim.logs ?? undefined,
        },
        { identity, failureClass: "simulation-failed" },
      );
      return {
        ok: false,
        stage: "failed",
        failureClass: "simulation-failed",
        reason: decoded?.name ?? "simulation error",
        simulation: sim,
      };
    }
    this.emit("simulated", { unitsConsumed: sim.unitsConsumed }, { identity });
    return { ok: true, stage: "simulated", prepared, simulation: sim };
  }

  /**
   * Submit + confirm. Requires live mode — a hard THROW: dry-run and
   * simulation modes can never reach the network through this class,
   * not even by calling it directly.
   */
  async submit(opts: {
    prepared: PreparedTransaction;
    signer: Keypair;
    identity?: import("./envelope.js").FleetOpportunityIdentity;
  }): Promise<PipelineOutcome> {
    if (this.policy.mode !== "live") {
      this.emit(
        "error",
        {
          reason: `mode "${this.policy.mode}" never submits — flip to live with explicit operator enablement`,
        },
        { identity: opts.identity, failureClass: "config-invalid" },
      );
      throw new Error(
        `submit refused: mode "${this.policy.mode}" never submits — flip to live with explicit operator enablement`,
      );
    }
    const signature = await this.sender(this.client.connection, opts.prepared.tx, [opts.signer]);
    this.emit("submitted", { signature }, { identity: opts.identity });
    const receipt = await this.verifySalvageReceipt(opts.prepared, signature);
    if (receipt.ok) {
      this.emit(
        "confirmed",
        {
          signature,
          totalProceedsLamports: receipt.receipt?.totalProceedsLamports.toString(),
          salvorAmountLamports: receipt.receipt?.salvorAmountLamports.toString(),
        },
        { identity: opts.identity },
      );
      return {
        ok: true,
        stage: "confirmed",
        signature,
        receipt: receipt.receipt,
        prepared: opts.prepared,
      };
    }
    // The tx landed but the receipt read didn't resolve yet — report
    // submission; the Monitor owns the reconciliation retry.
    this.emit(
      "confirmed",
      { signature, receiptVerification: receipt.reason },
      { identity: opts.identity },
    );
    return { ok: true, stage: "confirmed", signature, prepared: opts.prepared };
  }

  /** Read back the SalvageReceipt PDA after confirmation (best-effort; the Monitor re-checks). */
  private async verifySalvageReceipt(
    prepared: PreparedTransaction,
    _signature: string,
  ): Promise<
    { ok: false; reason: string } | { ok: true; receipt: NonNullable<PipelineOutcome["receipt"]> }
  > {
    try {
      // Deterministic: the salvage ix's 4th named account IS the receipt PDA.
      const salvageIx = prepared.instructions[prepared.salvageIxIndex];
      if (!salvageIx) return { ok: false, reason: "salvage instruction missing from prepared tx" };
      const receiptPda = salvageIx.keys[3]?.pubkey;
      if (!receiptPda) return { ok: false, reason: "receipt PDA missing from salvage ix keys" };
      const info = await this.client.connection.getAccountInfo(receiptPda);
      if (!info) return { ok: false, reason: "salvage receipt not found yet" };
      const receipt = decodeSalvageReceipt(info.data);
      return {
        ok: true,
        receipt: {
          totalProceedsLamports: receipt.totalProceedsLamports,
          salvorAmountLamports: receipt.salvorAmountLamports,
          lpHolderAmountLamports: receipt.lpHolderAmountLamports,
          protocolAmountLamports: receipt.protocolAmountLamports,
          slot: receipt.issuedAtSlot,
        },
      };
    } catch (err) {
      return { ok: false, reason: `receipt verification failed: ${String(err)}` };
    }
  }
}

/**
 * Route validation — route data is UNTRUSTED until these hold:
 *   * mints match the conversion the salvage performs;
 *   * the quote's slippage bps ≤ the effective ceiling (tighten-only);
 *   * the route accounts include the vault's WSOL destination
 *     (the on-chain vetting requires it — and the vault's own accounts
 *     must not be abused as intermediate hop custody accounts);
 *   * the expected floor is achievable: quoted out ≥ the estimator's
 *     floor (with the quote's own slippage already applied upstream).
 */
export function validateRouteForSalvage(
  quote: RouteQuote,
  expect: {
    inputMint: PublicKey;
    outputMint: PublicKey;
    expectedOutLamports: bigint;
    /** Optional effective slippage ceiling (bps) enforced against quote.slippageBps. */
    maxSlippageBps?: number;
    /** Optional expected input amount (base units) enforced against quote.inAmount. */
    expectedInAmount?: bigint;
    vaultAuthority: PublicKey;
    vaultWsolAta: PublicKey;
    /** Optional vault custody/state accounts forbidden in route accounts (Phase 3 N1). */
    forbiddenAccounts?: ReadonlyArray<PublicKey>;
    /** Maximum route accounts permitted (default 64). */
    maxRouteAccounts?: number;
  },
): string | null {
  if (quote.inputMint !== expect.inputMint.toBase58()) {
    return `route input mint ${quote.inputMint} != pool memecoin ${expect.inputMint.toBase58()}`;
  }
  if (quote.outputMint !== expect.outputMint.toBase58()) {
    return `route output mint ${quote.outputMint} != WSOL ${expect.outputMint.toBase58()}`;
  }
  if (!Number.isInteger(quote.slippageBps) || quote.slippageBps < 0) {
    return `route slippage bps ${String(quote.slippageBps)} is not a non-negative integer`;
  }
  if (expect.maxSlippageBps !== undefined && quote.slippageBps > expect.maxSlippageBps) {
    return `route slippage bps ${quote.slippageBps} exceeds max ${expect.maxSlippageBps}`;
  }
  if (expect.expectedInAmount !== undefined && quote.inAmount !== expect.expectedInAmount) {
    return `route input amount ${quote.inAmount} != expected ${expect.expectedInAmount}`;
  }
  if (quote.routeData.length === 0) {
    return "route instruction data is empty";
  }
  const maxAccounts = expect.maxRouteAccounts ?? 64;
  if (quote.routeAccounts.length > maxAccounts) {
    return `route account count ${quote.routeAccounts.length} exceeds max ${maxAccounts}`;
  }
  if (quote.outAmount < expect.expectedOutLamports) {
    return `route quote out ${quote.outAmount} below the estimator's floor ${expect.expectedOutLamports}`;
  }
  if (expect.forbiddenAccounts && expect.forbiddenAccounts.length > 0) {
    const forbidden = new Set(expect.forbiddenAccounts.map((k) => k.toBase58()));
    for (const acct of quote.routeAccounts) {
      const key = acct.pubkey.toBase58();
      if (forbidden.has(key)) {
        return `route accounts include forbidden vault custody/state account ${key}`;
      }
    }
  }
  const includesDestination = quote.routeAccounts.some(
    (a) => a.pubkey.equals(expect.vaultWsolAta) && a.isWritable,
  );
  if (!includesDestination) {
    return `route accounts do not include the vault WSOL destination ${expect.vaultWsolAta.toBase58()}`;
  }
  return null;
}

/** Re-export for bots that decode receipts/errors directly. */
export {
  decodeSalvageReceipt,
  salvageReceiptPda,
  eligibilityCertPda,
  decodeGraveYieldError,
  extractCustomErrorCode,
  safeJsonStringify,
};
