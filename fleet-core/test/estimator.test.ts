// SPDX-License-Identifier: Apache-2.0
//
// Economic estimator unit tests (FLEET-M1) — exact integer semantics.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import BN from "bn.js";

import { estimateSalvageEconomics, memecoinSideOf, scaleByBpsFloor } from "../src/index.js";

// A healthy derelict fixture: 10M LP supply; salvor burns 1M (10%).
const POOL = {
  coinReserve: 1_000_000n, // memecoin, coin side
  pcReserve: 5_000_000_000n, // 5 WSOL, pc side
  lpSupply: 10_000_000n,
  coinMint: "MEME11111111111111111111111111111111111111",
  pcMint: "So11111111111111111111111111111111111111112",
  wsolMint: "So11111111111111111111111111111111111111112",
};
const ROUTE = { quoteInAmount: 1_000_000n, quoteOutLamports: 4_950_000_000n }; // 1 meme → 4.95 WSOL (99% of spot)
const POSITION = { salvorLpAmount: 1_000_000n };
const CONFIG = {
  salvorShareBps: 4_000,
  maxSlippageBps: 300,
  jupiterDustThresholdLamports: 666_666n,
};
const COSTS_ZERO = {
  priorityFeeBudgetLamports: 0n,
  signatureCount: 1,
  frontedRentLamports: 0n,
  lamportsPerSignature: 0n,
};
const COSTS_BASE_FEE = {
  priorityFeeBudgetLamports: 0n,
  signatureCount: 1,
  frontedRentLamports: 0n,
}; // 1 × 5_000 lamports

describe("estimateSalvageEconomics", () => {
  test("proportional withdraw + route conversion + live 40% share (integer exact)", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    // memecoin out = 10% of 1M = 100_000 base units.
    assert.equal(est.memecoinOut, 100_000n);
    // direct WSOL = 10% of 5 WSOL = 0.5 WSOL = 500_000_000 lamports.
    assert.equal(est.directWsolOut, 500_000_000n);
    // converted = (100_000 × 4_950_000_000) / 1_000_000 = 495_000_000 lamports.
    assert.equal(est.grossProceedsWsolLamports, 995_000_000n);
    // salvor share 40% = 398_000_000.
    assert.equal(est.salvorGrossShareLamports, 398_000_000n);
    assert.equal(est.netProfitLamports, 398_000_000n);
  });

  test("the default base fee (5_000 lamports per signature) is priced in", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: COSTS_BASE_FEE,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.costs?.baseFees, 5_000n);
    assert.equal(est.netProfitLamports, 397_995_000n);
  });

  test("break-even gross and min-output floor are integer-exact", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: {
        priorityFeeBudgetLamports: 100_000n,
        signatureCount: 2,
        frontedRentLamports: 50_000n,
        lamportsPerSignature: 5_000n,
        expectedFailureCostLamports: 10_000n,
      },
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    // costs = 100_000 + 2×5_000 + 50_000 + 10_000 = 170_000.
    assert.equal(est.costs?.total, 170_000n);
    // break-even gross = ceil(170_000 × 10_000 / 4_000) = 425_000.
    assert.equal(est.breakEvenGrossWsolLamports, 425_000n);
    // on-chain floor = spot 500_000_000 × (10000−300)/10000 = 485_000_000 (clamped above quoteAfterSlippage 480_150_000).
    assert.equal(est.minQuoteOutputLamports, 485_000_000n);
    assert.equal(est.effectiveSlippageBps, 300);
  });

  test("strategy slippage override TIGHTENS below the config max, never widens", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      slippageBpsOverride: 100, // tighter
      minNetProfitLamports: 0n,
    });
    assert.equal(est.effectiveSlippageBps, 100);
    // on-chain floor = spot 500_000_000 × (10000−100)/10000 = 495_000_000.
    assert.equal(est.minQuoteOutputLamports, 495_000_000n);

    const widened = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      slippageBpsOverride: 5_000, // attempts to widen past 300
      minNetProfitLamports: 0n,
    });
    assert.equal(
      widened.effectiveSlippageBps,
      300,
      "override above the config max must clamp to the config max",
    );
  });

  test("net below the configured minimum is flagged economic-insufficient (status still ok)", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: {
        priorityFeeBudgetLamports: 500_000_000n,
        signatureCount: 1,
        frontedRentLamports: 0n,
      },
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    assert.equal(est.failureClass, "economic-insufficient");
  });

  test("dust: implied spot value below the dust threshold skips the swap leg (matches should_run_jupiter_swap)", () => {
    // 0.1% burn -> directWsolOut = 500_000, impliedWsolOut = 500_000 < 666_666 dust.
    const tinyPos = { salvorLpAmount: 1_000n };
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: { quoteInAmount: 1_000_000n, quoteOutLamports: 5_000_000n },
      position: tinyPos,
      config: CONFIG,
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    assert.equal(est.swapLegBelowDust, true);
    // Only the direct WSOL side counts: 500_000.
    assert.equal(est.grossProceedsWsolLamports, 500_000n);
    assert.equal(est.minQuoteOutputLamports, 0n, "no swap leg → no floor");

    // Non-dust pool (impliedWsolOut = 500_000_000) with a sub-dust quote (500_000)
    // still executes on-chain and must reject route-failure rather than bypass SLIP-001.
    const badQuote = estimateSalvageEconomics({
      pool: POOL,
      route: { quoteInAmount: 1_000_000n, quoteOutLamports: 5_000_000n },
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(badQuote.status, "reject");
    assert.equal(badQuote.failureClass, "route-failure");
  });

  test("mirror orientation (WSOL on the coin side) computes symmetric economics", () => {
    const mirror = {
      ...POOL,
      coinMint: POOL.wsolMint,
      pcMint: POOL.coinMint,
      coinReserve: POOL.pcReserve,
      pcReserve: POOL.coinReserve,
    };
    const est = estimateSalvageEconomics({
      pool: mirror,
      route: ROUTE,
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    assert.equal(
      est.grossProceedsWsolLamports,
      995_000_000n,
      "the same reserves must price identically after mirroring",
    );
  });

  test("rejects: no WSOL side, zero supply, zero LP, LP > supply, empty quote", () => {
    const badOrientation = { ...POOL, pcMint: "USDC11111111111111111111111111111111111111" };
    assert.equal(
      estimateSalvageEconomics({
        pool: badOrientation,
        route: ROUTE,
        position: POSITION,
        config: CONFIG,
        costs: COSTS_ZERO,
        minNetProfitLamports: 0n,
      }).failureClass,
      "economic-unresolvable",
    );
    assert.equal(
      estimateSalvageEconomics({
        pool: { ...POOL, lpSupply: 0n },
        route: ROUTE,
        position: POSITION,
        config: CONFIG,
        costs: COSTS_ZERO,
        minNetProfitLamports: 0n,
      }).failureClass,
      "economic-unresolvable",
    );
    assert.equal(
      estimateSalvageEconomics({
        pool: POOL,
        route: ROUTE,
        position: { salvorLpAmount: 0n },
        config: CONFIG,
        costs: COSTS_ZERO,
        minNetProfitLamports: 0n,
      }).failureClass,
      "economic-unresolvable",
    );
    assert.equal(
      estimateSalvageEconomics({
        pool: POOL,
        route: ROUTE,
        position: { salvorLpAmount: 10_000_001n },
        config: CONFIG,
        costs: COSTS_ZERO,
        minNetProfitLamports: 0n,
      }).failureClass,
      "economic-unresolvable",
    );
    assert.equal(
      estimateSalvageEconomics({
        pool: POOL,
        route: { quoteInAmount: 0n, quoteOutLamports: 0n },
        position: POSITION,
        config: CONFIG,
        costs: COSTS_ZERO,
        minNetProfitLamports: 0n,
      }).failureClass,
      "route-failure",
    );
  });

  test("validation: negative amounts and negative minimums throw RangeError", () => {
    assert.throws(
      () =>
        estimateSalvageEconomics({
          pool: { ...POOL, coinReserve: -1n },
          route: ROUTE,
          position: POSITION,
          config: CONFIG,
          costs: COSTS_ZERO,
          minNetProfitLamports: 0n,
        }),
      RangeError,
    );
    assert.throws(
      () =>
        estimateSalvageEconomics({
          pool: POOL,
          route: ROUTE,
          position: POSITION,
          config: CONFIG,
          costs: COSTS_ZERO,
          minNetProfitLamports: -1n,
        }),
      RangeError,
    );
  });

  test("zero salvor share is never salvageable (no keep, no work)", () => {
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: { ...CONFIG, salvorShareBps: 0 },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "reject");
  });

  test("clamps minQuoteOutputLamports to on-chain spot slippage floor on non-zero AMM impact", () => {
    // 2% LP burn -> memecoinOut = 2_000_000, spot impliedWsolOut = 20_000_000 lamports.
    // Realistic constant-product quote with ~2.2% impact = 19_560_000 lamports.
    // Under maxSlippageBps = 500 (5%), on-chain floor = 19_000_000 lamports.
    const pos = { salvorLpAmount: 20_000n };
    const memecoinOut = (POOL.coinReserve * pos.salvorLpAmount) / POOL.lpSupply;
    const spotOut = (memecoinOut * POOL.pcReserve) / POOL.coinReserve;
    const realisticOut = (spotOut * 978n) / 1000n;
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: { quoteInAmount: memecoinOut, quoteOutLamports: realisticOut },
      position: pos,
      config: { ...CONFIG, maxSlippageBps: 500 },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "ok");
    const onChainFloor = (spotOut * 9500n) / 10_000n;
    assert.equal(est.minQuoteOutputLamports, onChainFloor);
    assert.ok((est.minQuoteOutputLamports ?? 0n) <= realisticOut);
  });

  test("rejects quote strictly below on-chain spot slippage floor", () => {
    const pos = { salvorLpAmount: 20_000n };
    const memecoinOut = (POOL.coinReserve * pos.salvorLpAmount) / POOL.lpSupply;
    const spotOut = (memecoinOut * POOL.pcReserve) / POOL.coinReserve;
    const badOut = (spotOut * 900n) / 1000n; // 10% below spot > 5% cap
    const est = estimateSalvageEconomics({
      pool: POOL,
      route: { quoteInAmount: memecoinOut, quoteOutLamports: badOut },
      position: pos,
      config: { ...CONFIG, maxSlippageBps: 500 },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(est.status, "reject");
    assert.equal(est.failureClass, "route-failure");
  });

  test("dust parity: wsolReserve=0 and u64::MAX sentinel skip swap even with non-zero quote", () => {
    const zeroWsol = estimateSalvageEconomics({
      pool: { ...POOL, pcReserve: 0n },
      route: { quoteInAmount: 100_000n, quoteOutLamports: 1_000_000n },
      position: POSITION,
      config: CONFIG,
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(zeroWsol.status, "ok");
    assert.equal(zeroWsol.swapLegBelowDust, true);
    assert.equal(zeroWsol.grossProceedsWsolLamports, 0n);
    assert.equal(zeroWsol.minQuoteOutputLamports, 0n);

    const sentinel = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: { ...CONFIG, jupiterDustThresholdLamports: 18_446_744_073_709_551_615n },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(sentinel.status, "ok");
    assert.equal(sentinel.swapLegBelowDust, true);
    assert.equal(sentinel.grossProceedsWsolLamports, 500_000_000n);
    assert.equal(sentinel.minQuoteOutputLamports, 0n);
  });

  test("exact SLIP-001 rounding boundary and post-withdraw reserve parity", () => {
    // Non-divisible reserves & bps: W=1_000_000_003, M=10_000_000, burn=9_999_999
    // postWsol=101, postMem=1 -> post-withdraw impliedWsolOut = 9_999_999 * 101 = 1_009_999_899
    const skewedPool = {
      ...POOL,
      coinReserve: 10_000_000n,
      pcReserve: 1_000_000_003n,
      lpSupply: 10_000_000n,
    };
    const pos = { salvorLpAmount: 9_999_999n };
    const implied = 9_999_999n * 101n;
    const cap = 333;
    const exactFloor = (implied * (10_000n - BigInt(cap))) / 10_000n;
    const okAtFloor = estimateSalvageEconomics({
      pool: skewedPool,
      route: { quoteInAmount: 9_999_999n, quoteOutLamports: exactFloor },
      position: pos,
      config: { ...CONFIG, maxSlippageBps: cap },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(okAtFloor.status, "ok");
    assert.equal(okAtFloor.minQuoteOutputLamports, exactFloor);

    const failBelowFloor = estimateSalvageEconomics({
      pool: skewedPool,
      route: { quoteInAmount: 9_999_999n, quoteOutLamports: exactFloor - 1n },
      position: pos,
      config: { ...CONFIG, maxSlippageBps: cap },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(failBelowFloor.status, "reject");
    assert.equal(failBelowFloor.failureClass, "route-failure");
  });

  test("clamps maxSlippageBps to HARD_MAX_SLIPPAGE_BPS=1_000 and rejects malformed bps", () => {
    const clamped = estimateSalvageEconomics({
      pool: POOL,
      route: ROUTE,
      position: POSITION,
      config: { ...CONFIG, maxSlippageBps: 5_000 },
      costs: COSTS_ZERO,
      minNetProfitLamports: 0n,
    });
    assert.equal(clamped.status, "ok");
    assert.equal(clamped.effectiveSlippageBps, 1_000);
    assert.equal(clamped.minQuoteOutputLamports, 450_000_000n);

    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () =>
          estimateSalvageEconomics({
            pool: POOL,
            route: ROUTE,
            position: POSITION,
            config: CONFIG,
            costs: COSTS_ZERO,
            slippageBpsOverride: bad,
            minNetProfitLamports: 0n,
          }),
        RangeError,
      );
    }
    assert.throws(
      () =>
        estimateSalvageEconomics({
          pool: POOL,
          route: ROUTE,
          position: POSITION,
          config: { ...CONFIG, maxSlippageBps: -5 },
          costs: COSTS_ZERO,
          minNetProfitLamports: 0n,
        }),
      RangeError,
    );
  });
});

describe("helpers", () => {
  test("scaleByBpsFloor is integer-floor", () => {
    assert.equal(scaleByBpsFloor(new BN(999), 50).toString(10), "4"); // 999 × 50/10_000 = 4.995 → 4
    assert.equal(scaleByBpsFloor(new BN(1_000_000), 10_000).toString(10), "1000000");
    assert.throws(() => scaleByBpsFloor(new BN(1), -1), RangeError);
  });

  test("memecoinSideOf derives orientation from the mints", () => {
    const side = memecoinSideOf(POOL);
    assert.equal(side.memecoinMint, POOL.coinMint);
    assert.equal(side.coinIsWsol, false);
    assert.throws(
      () => memecoinSideOf({ ...POOL, pcMint: "USDC11111111111111111111111111111111111111" }),
      /7019/,
    );
  });
});
