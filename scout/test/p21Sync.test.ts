// SPDX-License-Identifier: Apache-2.0
//
// P2.1 Scout sync regression tests:
//   - "local-mainnet-fork" cluster support (config + canonical C1 bundle)
//   - Scanner remaining_accounts ([coinVault, pcVault, lpMint, uncxLpTrackerPda])
//   - Sliced/filtered RaydiumV4Source.enumeratePools (dataSlice 336/160 + WSOL memcmp + dedup)

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import nacl from "tweetnacl";
import {
  DEVNET_SCANNER_PROGRAM_ID,
  DEVNET_VAULT_PROGRAM_ID,
  GraveYieldClient,
  RAYDIUM_V4_AMM_INFO_SIZE,
  RAYDIUM_V4_AMM_SLICE_LENGTH,
  RAYDIUM_V4_AMM_SLICE_OFFSET,
  RAYDIUM_V4_PROGRAM_ID,
  WSOL_MINT,
  buildAttestationMessage,
  scannerProtocolConfigPda,
  uncxLpTrackerPda,
  vaultProtocolConfigPda,
} from "@graveyield/sdk";

import {
  RaydiumV4Source,
  buildPhase1Transaction,
  buildPhase1TransactionFromCanonicalBundle,
  loadScoutConfig,
  type CanonicalC1EvidenceBundle,
} from "../src/index.js";
import { FakeConnection, FIXED_SLOT, encodeScannerConfig, encodeVaultConfig } from "./helpers.js";

const SCANNER_ID = new PublicKey(DEVNET_SCANNER_PROGRAM_ID);
const VAULT_ID = new PublicKey(DEVNET_VAULT_PROGRAM_ID);
const POOL = new PublicKey("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const COIN_VAULT = new PublicKey(new Uint8Array(32).fill(0x11));
const PC_VAULT = new PublicKey(new Uint8Array(32).fill(0x22));
const MEME_MINT = new PublicKey(new Uint8Array(32).fill(0x13));
const LP_MINT = new PublicKey(new Uint8Array(32).fill(0x44));

function encodeSlice(opts: {
  coinVault: PublicKey;
  pcVault: PublicKey;
  baseMint: PublicKey;
  quoteMint: PublicKey;
  lpMint: PublicKey;
}): Buffer {
  const buf = Buffer.alloc(RAYDIUM_V4_AMM_SLICE_LENGTH);
  buf.set(opts.coinVault.toBytes(), 0);
  buf.set(opts.pcVault.toBytes(), 32);
  buf.set(opts.baseMint.toBytes(), 64);
  buf.set(opts.quoteMint.toBytes(), 96);
  buf.set(opts.lpMint.toBytes(), 128);
  return buf;
}

describe("P2.1 Scout sync", () => {
  test("loadScoutConfig accepts local-mainnet-fork cluster", () => {
    const cfg = loadScoutConfig({
      CLUSTER: "local-mainnet-fork",
      RPC_URL: "http://127.0.0.1:8899",
      SCANNER_PROGRAM_ID: SCANNER_ID.toBase58(),
      VAULT_PROGRAM_ID: VAULT_ID.toBase58(),
    });
    assert.equal(cfg.cluster, "local-mainnet-fork");
  });

  test("RaydiumV4Source.enumeratePools uses dataSlice 336/160, WSOL memcmp filters, and deduplicates", async () => {
    const seenOpts: Array<Record<string, unknown>> = [];
    const poolA = new PublicKey(new Uint8Array(32).fill(0xa1));
    const poolB = new PublicKey(new Uint8Array(32).fill(0xb2));
    const sliceA = encodeSlice({
      coinVault: COIN_VAULT,
      pcVault: PC_VAULT,
      baseMint: MEME_MINT,
      quoteMint: WSOL_MINT,
      lpMint: LP_MINT,
    });
    const sliceB = encodeSlice({
      coinVault: COIN_VAULT,
      pcVault: PC_VAULT,
      baseMint: WSOL_MINT,
      quoteMint: MEME_MINT,
      lpMint: LP_MINT,
    });
    const fakeConn = {
      async getProgramAccounts(_prog: PublicKey, opts: Record<string, unknown>) {
        seenOpts.push(opts);
        if (seenOpts.length === 1) {
          return [{ pubkey: poolA, account: { data: sliceA } }];
        }
        // Return poolA again to prove deduplication across pc_mint@432 and coin_mint@400 queries.
        return [
          { pubkey: poolA, account: { data: sliceA } },
          { pubkey: poolB, account: { data: sliceB } },
        ];
      },
    } as unknown as Connection;

    const src = new RaydiumV4Source();
    const out = [];
    for await (const p of src.enumeratePools(fakeConn)) out.push(p);

    assert.equal(seenOpts.length, 2);
    assert.deepEqual(seenOpts[0]?.["dataSlice"], {
      offset: RAYDIUM_V4_AMM_SLICE_OFFSET,
      length: RAYDIUM_V4_AMM_SLICE_LENGTH,
    });
    const filters0 = seenOpts[0]?.["filters"] as Array<Record<string, unknown>>;
    const filters1 = seenOpts[1]?.["filters"] as Array<Record<string, unknown>>;
    assert.deepEqual(filters0[0], { dataSize: RAYDIUM_V4_AMM_INFO_SIZE });
    assert.deepEqual(filters0[1], { memcmp: { offset: 432, bytes: WSOL_MINT.toBase58() } });
    assert.deepEqual(filters1[1], { memcmp: { offset: 400, bytes: WSOL_MINT.toBase58() } });
    assert.equal(out.length, 2);
    assert.ok(out[0]?.poolAddress.equals(poolA));
    assert.ok(out[1]?.poolAddress.equals(poolB));
  });

  test("buildPhase1Transaction and canonical local-mainnet-fork bundle attach 4 scanner remaining_accounts", async () => {
    const oracleKp = await Keypair.generate();
    const writer = new PublicKey(new Uint8Array(32).fill(0x99));
    const fake = new FakeConnection();
    fake.setAccount(
      scannerProtocolConfigPda(SCANNER_ID),
      encodeScannerConfig({
        authority: PublicKey.default,
        activityOracle: oracleKp.publicKey,
        launchPriceOracle: oracleKp.publicKey,
      }),
      SCANNER_ID,
    );
    fake.setAccount(
      vaultProtocolConfigPda(VAULT_ID),
      encodeVaultConfig({ authority: PublicKey.default }),
      VAULT_ID,
    );
    fake.setSlotHashes([[FIXED_SLOT, 0xd4]]);

    const client = new GraveYieldClient({
      connection: fake.asConnection(),
      graveScannerProgramId: SCANNER_ID,
      graveVaultProgramId: VAULT_ID,
    });
    const fee = { feeLamportsPerCu: new BN(0), computeUnitLimit: 300_000 };
    const poolAccounts = { coinVault: COIN_VAULT, pcVault: PC_VAULT, lpMint: LP_MINT };

    const legacyBundle = await buildPhase1Transaction({
      connection: fake.asConnection(),
      client,
      scannerProgramId: SCANNER_ID,
      poolAddress: POOL,
      lastSwapUnixTs: 1_700_000_000,
      oracle: { publicKey: oracleKp.publicKey, secretKey64: oracleKp.secretKey },
      writer,
      fee,
      poolAccounts,
    });
    const phase1Ix = legacyBundle.tx.instructions[legacyBundle.phase1IxIndex]!;
    assert.equal(phase1Ix.keys.length, 8 + 4);
    assert.ok(phase1Ix.keys[8]?.pubkey.equals(COIN_VAULT));
    assert.ok(phase1Ix.keys[9]?.pubkey.equals(PC_VAULT));
    assert.ok(phase1Ix.keys[10]?.pubkey.equals(LP_MINT));
    assert.ok(phase1Ix.keys[11]?.pubkey.equals(uncxLpTrackerPda(POOL)));

    const slotHash = new Uint8Array(32).fill(0xd4);
    new DataView(slotHash.buffer).setBigUint64(0, BigInt(FIXED_SLOT), true);
    const msg = buildAttestationMessage({
      ammProgramId: RAYDIUM_V4_PROGRAM_ID,
      poolAddress: POOL,
      lastSwapUnixTs: 1_700_000_000,
      issuedSlot: FIXED_SLOT,
      slotHash,
    });
    const sig = nacl.sign.detached(Buffer.from(msg), oracleKp.secretKey);
    const canonicalBundle: CanonicalC1EvidenceBundle = {
      schemaVersion: 1,
      destination: {
        cluster: "local-mainnet-fork",
        scannerProgramId: SCANNER_ID.toBase58(),
        protocolConfigPda: scannerProtocolConfigPda(SCANNER_ID).toBase58(),
      },
      poolIdentity: {
        ammProgramId: RAYDIUM_V4_PROGRAM_ID.toBase58(),
        poolAddress: POOL.toBase58(),
        baseMint: MEME_MINT.toBase58(),
        quoteMint: WSOL_MINT.toBase58(),
        lpMint: LP_MINT.toBase58(),
        coinVault: COIN_VAULT.toBase58(),
        pcVault: PC_VAULT.toBase58(),
      },
      activity: {
        lastSwapUnixTs: 1_700_000_000,
        lastSwapSlot: FIXED_SLOT - 10,
        lastSwapSignature: "5CanonicalGraveIndexerSwapSig11111111111111111111111111111111",
        derivationCluster: "local-mainnet-fork",
      },
      issuance: {
        issuedSlot: FIXED_SLOT,
        slotHashHex: Buffer.from(slotHash).toString("hex"),
        issuedAtUnixMs: 1_766_000_000_000,
      },
      attestation: {
        msgHex: Buffer.from(msg).toString("hex"),
        signatureHex: Buffer.from(sig).toString("hex"),
        oraclePublicKey: oracleKp.publicKey.toBase58(),
      },
      discoveryFingerprint: "b".repeat(64),
      createdAtUnixMs: 1_766_000_000_000,
    };

    const canonBuilt = await buildPhase1TransactionFromCanonicalBundle({
      connection: fake.asConnection(),
      client,
      cluster: "local-mainnet-fork",
      scannerProgramId: SCANNER_ID,
      poolAddress: POOL,
      expectedBaseMint: MEME_MINT,
      expectedQuoteMint: WSOL_MINT,
      canonicalBundle,
      expectedOraclePublicKey: oracleKp.publicKey,
      writer,
      fee,
      poolAccounts,
    });
    const canonIx = canonBuilt.tx.instructions[canonBuilt.phase1IxIndex]!;
    assert.equal(canonIx.keys.length, 8 + 4);
    assert.ok(canonIx.keys[11]?.pubkey.equals(uncxLpTrackerPda(POOL)));
  });
});
