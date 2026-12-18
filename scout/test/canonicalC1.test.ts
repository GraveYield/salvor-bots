// SPDX-License-Identifier: Apache-2.0
//
// Q-05 / D-09 canonical grave-indexer C1 evidence tests for @graveyield/scout.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Connection,
  Keypair,
  PublicKey,
  SYSVAR_SLOT_HASHES_PUBKEY,
  type AccountInfo,
} from "@solana/web3.js";
import BN from "bn.js";
import nacl from "tweetnacl";
import {
  DEVNET_SCANNER_PROGRAM_ID,
  DEVNET_VAULT_PROGRAM_ID,
  GraveYieldClient,
  IX_DATA_MSG_OFFSET,
  RAYDIUM_V4_PROGRAM_ID,
  WSOL_MINT,
  buildAttestationMessage,
  parseAttestationMessage,
  scannerProtocolConfigPda,
} from "@graveyield/sdk";

import {
  CanonicalC1EvidenceError,
  FileSystemCanonicalC1Provider,
  InMemoryCanonicalC1Provider,
  buildPhase1TransactionFromCanonicalBundle,
  loadScoutConfig,
  parseCanonicalC1Bundle,
  verifyCanonicalC1Bundle,
  type CanonicalC1EvidenceBundle,
} from "../src/index.js";

const SCANNER_ID = new PublicKey(DEVNET_SCANNER_PROGRAM_ID);
const VAULT_ID = new PublicKey(DEVNET_VAULT_PROGRAM_ID);
const POOL = new PublicKey("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const ISSUED_SLOT = 300_000_004;

function hashFor(slot: number, fill: number): Uint8Array {
  const hash = new Uint8Array(32).fill(fill);
  new DataView(hash.buffer).setBigUint64(0, BigInt(slot), true);
  return hash;
}

function encodeSlotHashes(entries: ReadonlyArray<readonly [number, number]>): Buffer {
  const buf = Buffer.alloc(8 + entries.length * 40);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  view.setBigUint64(0, BigInt(entries.length), true);
  entries.forEach(([slot, fill], i) => {
    view.setBigUint64(8 + i * 40, BigInt(slot), true);
    buf.set(hashFor(slot, fill), 8 + i * 40 + 8);
  });
  return buf;
}

class SlotHashesFakeRpc {
  sysvarData: Buffer | null = encodeSlotHashes([
    [ISSUED_SLOT, 0xd4],
    [300_000_002, 0xd2],
  ]);

  asConnection(): Connection {
    return this as unknown as Connection;
  }

  async getAccountInfo(address: PublicKey) {
    if (address.equals(SYSVAR_SLOT_HASHES_PUBKEY) && this.sysvarData) {
      return {
        lamports: 1_000_000,
        data: Buffer.from(this.sysvarData),
        owner: new PublicKey("Sysvar1111111111111111111111111111111111111"),
        executable: false,
        rentEpoch: 0n,
      } as AccountInfo<Uint8Array>;
    }
    return null;
  }
}

async function makeSignedCanonicalBundle(opts?: {
  oracle?: Keypair;
  poolAddress?: PublicKey;
  cluster?: "devnet" | "mainnet-beta";
  issuedSlot?: number;
  slotHash?: Uint8Array;
  lastSwapUnixTs?: number;
}): Promise<{ bundle: CanonicalC1EvidenceBundle; oracle: Keypair }> {
  const oracle = opts?.oracle ?? (await Keypair.generate());
  const poolAddress = opts?.poolAddress ?? POOL;
  const cluster = opts?.cluster ?? "devnet";
  const issuedSlot = opts?.issuedSlot ?? ISSUED_SLOT;
  const slotHash = opts?.slotHash ?? hashFor(issuedSlot, 0xd4);
  const lastSwapUnixTs = opts?.lastSwapUnixTs ?? 1_700_000_000;

  const msg = buildAttestationMessage({
    ammProgramId: RAYDIUM_V4_PROGRAM_ID,
    poolAddress,
    lastSwapUnixTs,
    issuedSlot,
    slotHash,
  });
  const signature = nacl.sign.detached(Buffer.from(msg), oracle.secretKey);

  return {
    oracle,
    bundle: {
      schemaVersion: 1,
      destination: {
        cluster,
        scannerProgramId: SCANNER_ID.toBase58(),
        protocolConfigPda: scannerProtocolConfigPda(SCANNER_ID).toBase58(),
      },
      poolIdentity: {
        ammProgramId: RAYDIUM_V4_PROGRAM_ID.toBase58(),
        poolAddress: poolAddress.toBase58(),
        baseMint: new PublicKey(new Uint8Array(32).fill(0x13)).toBase58(),
        quoteMint: WSOL_MINT.toBase58(),
        lpMint: new PublicKey(new Uint8Array(32).fill(0x44)).toBase58(),
        coinVault: new PublicKey(new Uint8Array(32).fill(0x11)).toBase58(),
        pcVault: new PublicKey(new Uint8Array(32).fill(0x22)).toBase58(),
      },
      activity: {
        lastSwapUnixTs,
        lastSwapSlot: 299_999_900,
        lastSwapSignature: "5CanonicalGraveIndexerSwapSig11111111111111111111111111111111",
        derivationCluster: "mainnet-beta",
      },
      issuance: {
        issuedSlot,
        slotHashHex: Buffer.from(slotHash).toString("hex"),
        issuedAtUnixMs: 1_766_000_000_000,
      },
      attestation: {
        msgHex: Buffer.from(msg).toString("hex"),
        signatureHex: Buffer.from(signature).toString("hex"),
        oraclePublicKey: oracle.publicKey.toBase58(),
      },
      discoveryFingerprint: "b".repeat(64),
      createdAtUnixMs: 1_766_000_000_000,
    },
  };
}

describe("Q-05 canonical grave-indexer C1 evidence consumer (scout)", () => {
  test("buildPhase1TransactionFromCanonicalBundle assembles valid tx with ZERO local oracle secret", async () => {
    const rpc = new SlotHashesFakeRpc();
    const { bundle, oracle } = await makeSignedCanonicalBundle();
    const writer = (await Keypair.generate()).publicKey;
    const client = new GraveYieldClient({
      connection: rpc.asConnection(),
      cluster: "devnet",
      graveScannerProgramId: SCANNER_ID,
      graveVaultProgramId: VAULT_ID,
    });

    const txBundle = await buildPhase1TransactionFromCanonicalBundle({
      connection: rpc.asConnection(),
      client,
      cluster: "devnet",
      scannerProgramId: SCANNER_ID,
      poolAddress: POOL,
      canonicalBundle: bundle,
      expectedOraclePublicKey: oracle.publicKey,
      writer,
      fee: { feeLamportsPerCu: new BN(0) },
    });

    assert.equal(txBundle.issuedSlot, ISSUED_SLOT);
    assert.equal(txBundle.phase1IxIndex, 1);
    assert.equal(txBundle.tx.instructions.length, 2);

    const phase1Data = txBundle.tx.instructions[1]!.data;
    const embedded = new Uint8Array(
      phase1Data.subarray(IX_DATA_MSG_OFFSET, IX_DATA_MSG_OFFSET + 112),
    );
    assert.equal(Buffer.from(embedded).toString("hex"), bundle.attestation.msgHex);
    assert.equal(parseAttestationMessage(embedded).issuedSlot, ISSUED_SLOT);
  });

  test("FileSystemCanonicalC1Provider reads grave-indexer evidence-<pool>.json", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gy-scout-q05-"));
    try {
      const { bundle, oracle } = await makeSignedCanonicalBundle();
      writeFileSync(join(dir, `evidence-${POOL.toBase58()}.json`), JSON.stringify(bundle), "utf8");
      const provider = new FileSystemCanonicalC1Provider(dir);
      const raw = await provider.getBundleForPool(POOL);
      assert.ok(raw !== null);
      const parsed = parseCanonicalC1Bundle(raw);
      assert.equal(parsed.oraclePublicKey.toBase58(), oracle.publicKey.toBase58());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("InMemoryCanonicalC1Provider returns null for unknown pools and rejects tampered signatures", async () => {
    const provider = new InMemoryCanonicalC1Provider();
    assert.equal(await provider.getBundleForPool(POOL), null);

    const { bundle } = await makeSignedCanonicalBundle();
    const tamperedSig = Buffer.from(bundle.attestation.signatureHex, "hex");
    tamperedSig[0] ^= 0x01;
    bundle.attestation.signatureHex = tamperedSig.toString("hex");

    assert.throws(
      () => parseCanonicalC1Bundle(bundle),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "invalid-signature",
    );
  });

  test("verifyCanonicalC1Bundle fails closed on stale slot, mismatched hash, and wrong oracle", async () => {
    const rpc = new SlotHashesFakeRpc();
    const stale = await makeSignedCanonicalBundle({ issuedSlot: 299_999_000 });
    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(stale.bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
        }),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "slot-hash-stale",
    );

    const wrongHash = await makeSignedCanonicalBundle({
      issuedSlot: ISSUED_SLOT,
      slotHash: hashFor(ISSUED_SLOT, 0x99),
    });
    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(wrongHash.bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
        }),
      (err: unknown) =>
        err instanceof CanonicalC1EvidenceError && err.code === "slot-hash-mismatch",
    );

    const valid = await makeSignedCanonicalBundle();
    const otherOracle = (await Keypair.generate()).publicKey;
    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(valid.bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
          expectedOraclePublicKey: otherOracle,
        }),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "oracle-mismatch",
    );
  });

  test("loadScoutConfig accepts CANONICAL_C1_EVIDENCE_DIR with zero ACTIVITY_ORACLE_KEY and blocks unopted legacy local signing", async () => {
    const oraclePub = (await Keypair.generate()).publicKey;
    const cfg = loadScoutConfig({
      SCOUT_DRY_RUN: "0",
      CANONICAL_C1_EVIDENCE_DIR: "/tmp/gy-evidence",
      ACTIVITY_ORACLE_PUBLIC_KEY: oraclePub.toBase58(),
      SALVOR_KEYPAIR: "/tmp/salvor.json",
    });
    assert.equal(cfg.dryRun, false);
    assert.equal(cfg.canonicalC1EvidenceDir, "/tmp/gy-evidence");
    assert.equal(cfg.activityOraclePublicKey?.toBase58(), oraclePub.toBase58());
    assert.equal(cfg.allowLegacyLocalC1Signing, false);
    assert.equal(cfg.activityOracleKey, null);

    // Without ALLOW_LEGACY_LOCAL_C1_SIGNING=true, ACTIVITY_ORACLE_KEY alone is rejected in SCOUT_DRY_RUN=0.
    assert.throws(
      () =>
        loadScoutConfig({
          SCOUT_DRY_RUN: "0",
          ACTIVITY_ORACLE_KEY: "x",
          SALVOR_KEYPAIR: "/tmp/salvor.json",
        }),
      /Q-05/,
    );
  });

  test("rejects future lastSwapUnixTs (6028), zero oracle pubkey, and baseMint/quoteMint mismatch", async () => {
    const rpc = new SlotHashesFakeRpc();
    const future = await makeSignedCanonicalBundle({ lastSwapUnixTs: 2_000_000_000 });
    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(future.bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
          nowUnixSeconds: 1_766_000_000,
        }),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "invalid-timestamp",
    );

    const { bundle } = await makeSignedCanonicalBundle();
    const wrongMint = (await Keypair.generate()).publicKey;
    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
          expectedBaseMint: wrongMint,
        }),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "pool-mismatch",
    );

    await assert.rejects(
      () =>
        verifyCanonicalC1Bundle(bundle, {
          connection: rpc.asConnection(),
          expectedCluster: "devnet",
          expectedScannerProgramId: SCANNER_ID,
          expectedAmmProgramId: RAYDIUM_V4_PROGRAM_ID,
          expectedPoolAddress: POOL,
          expectedOraclePublicKey: PublicKey.default,
        }),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "oracle-mismatch",
    );

    bundle.attestation.oraclePublicKey = PublicKey.default.toBase58();
    assert.throws(
      () => parseCanonicalC1Bundle(bundle),
      (err: unknown) => err instanceof CanonicalC1EvidenceError && err.code === "malformed-bundle",
    );
  });

  test("loadScoutConfig rejects default all-zero ACTIVITY_ORACLE_PUBLIC_KEY and trims whitespace-only secret env vars", () => {
    assert.throws(
      () =>
        loadScoutConfig({
          ACTIVITY_ORACLE_PUBLIC_KEY: PublicKey.default.toBase58(),
        }),
      /all-zero pubkey/,
    );

    const cfg = loadScoutConfig({
      ACTIVITY_ORACLE_KEY: "   ",
      LAUNCH_PRICE_ORACLE_KEY: "  ",
      SALVOR_KEYPAIR: "\t ",
    });
    assert.equal(cfg.activityOracleKey, null);
    assert.equal(cfg.launchPriceOracleKey, null);
    assert.equal(cfg.salvorKeypair, null);
    assert.equal(cfg.dryRun, true);
  });
});
