import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@solana/web3.js";
import { FleetMonitor } from "../src/monitor.js";

const baseConfig = {
  botId: "monitor-test",
  staleAfterMs: 60_000,
  repeatedAttemptThreshold: 3,
  repeatedFailureThreshold: 3,
};
const noopSink = { emit: () => {} };

describe("salvor-bots monitor security audit regressions", () => {
  it("GY-LOW-20: diagnose ignores malformed certExpiresAt instead of throwing", async () => {
    const mon = new FleetMonitor({
      client: {
        connection: {} as never,
        graveVaultProgramId: (await Keypair.generate()).publicKey,
        graveScannerProgramId: (await Keypair.generate()).publicKey,
      } as never,
      config: baseConfig as never,
      sink: noopSink as never,
    });
    const pool = (await Keypair.generate()).publicKey.toBase58();
    const amm = (await Keypair.generate()).publicKey.toBase58();
    mon.observeFleetEvent({
      tsMs: Date.now(),
      botId: "b1",
      type: "prepared",
      identityKey: `devnet|${amm}|${pool}`,
      data: { certExpiresAt: "not-a-number" },
    } as never);
    assert.doesNotThrow(() => mon.diagnose());
    assert.equal(mon.observe(`devnet|${amm}|${pool}`)?.certExpiresAt, null);
  });

  it("GY-LOW-21: reconcile flags unexpected owner and malformed receipt bytes as receipt-anomaly", async () => {
    const vaultId = (await Keypair.generate()).publicKey;
    const pool = (await Keypair.generate()).publicKey;
    const wrongOwner = (await Keypair.generate()).publicKey;
    const monWrongOwner = new FleetMonitor({
      client: {
        connection: {
          getAccountInfo: async () => ({ owner: wrongOwner, data: Buffer.alloc(128) }),
        } as never,
        graveVaultProgramId: vaultId,
        graveScannerProgramId: (await Keypair.generate()).publicKey,
      } as never,
      config: baseConfig as never,
      sink: noopSink as never,
    });
    const r1 = await monWrongOwner.reconcile(
      `devnet|amm|${pool.toBase58()}`,
      pool.toBase58(),
      "sig1",
      "b1",
    );
    assert.equal(r1.status, "receipt-anomaly");

    const monBadBytes = new FleetMonitor({
      client: {
        connection: {
          getAccountInfo: async () => ({ owner: vaultId, data: Buffer.from([1, 2, 3]) }),
        } as never,
        graveVaultProgramId: vaultId,
        graveScannerProgramId: (await Keypair.generate()).publicKey,
      } as never,
      config: baseConfig as never,
      sink: noopSink as never,
    });
    const r2 = await monBadBytes.reconcile(
      `devnet|amm|${pool.toBase58()}`,
      pool.toBase58(),
      "sig2",
      "b1",
    );
    assert.equal(r2.status, "receipt-anomaly");
  });
});
