import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { defaultTxSender, validateRouteForSalvage } from "../src/pipeline.js";

describe("salvor-bots fleet-core security audit regressions", () => {
  it("GY-MED-05: defaultTxSender throws when confirmTransaction returns value.err", async () => {
    const payer = await Keypair.generate();
    const blockhash = (await Keypair.generate()).publicKey.toBase58();
    const msg = new TransactionMessage({
      payerKey: payer.publicKey,
      recentBlockhash: blockhash,
      instructions: [],
    }).compileToV0Message();
    const vtx = new VersionedTransaction(msg);
    const fakeConn = {
      sendRawTransaction: async () => "fakeSig123",
      getLatestBlockhash: async () => ({
        blockhash: (await Keypair.generate()).publicKey.toBase58(),
        lastValidBlockHeight: 100,
      }),
      confirmTransaction: async () => ({ value: { err: { InstructionError: [0, "Custom"] } } }),
    };
    await assert.rejects(
      () => defaultTxSender(fakeConn as never, vtx, [payer]),
      /failed on-chain/,
    );
  });

  it("GY-MED-06: validateRouteForSalvage rejects loosened slippageBps and mismatched inAmount", async () => {
    const inputMint = (await Keypair.generate()).publicKey;
    const outputMint = (await Keypair.generate()).publicKey;
    const vaultAuthority = (await Keypair.generate()).publicKey;
    const vaultWsolAta = (await Keypair.generate()).publicKey;
    const baseQuote = {
      inputMint: inputMint.toBase58(),
      outputMint: outputMint.toBase58(),
      inAmount: 1_000n,
      outAmount: 500n,
      slippageBps: 150,
      routeData: new Uint8Array([1, 2, 3]),
      routeAccounts: [{ pubkey: vaultWsolAta, isSigner: false, isWritable: true }],
      quotedAtMs: Date.now(),
      adapter: "test",
    };

    const badSlippage = validateRouteForSalvage(baseQuote, {
      inputMint,
      outputMint,
      expectedOutLamports: 100n,
      maxSlippageBps: 100,
      vaultAuthority,
      vaultWsolAta,
    });
    assert.ok(badSlippage && /slippage/i.test(badSlippage));

    const badIn = validateRouteForSalvage(
      { ...baseQuote, slippageBps: 50, inAmount: 999n },
      {
        inputMint,
        outputMint,
        expectedOutLamports: 100n,
        maxSlippageBps: 100,
        expectedInAmount: 1_000n,
        vaultAuthority,
        vaultWsolAta,
      },
    );
    assert.ok(badIn && /input amount/i.test(badIn));

    const ok = validateRouteForSalvage(
      { ...baseQuote, slippageBps: 50 },
      {
        inputMint,
        outputMint,
        expectedOutLamports: 100n,
        maxSlippageBps: 100,
        expectedInAmount: 1_000n,
        vaultAuthority,
        vaultWsolAta,
      },
    );
    assert.equal(ok, null);
    void PublicKey;
  });
});
