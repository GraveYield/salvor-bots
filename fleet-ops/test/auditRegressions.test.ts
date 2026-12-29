import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FleetRunner } from "../src/runner.js";
import { AlertManager } from "../src/alerts.js";
import { HealthRegistry } from "../src/health.js";

describe("salvor-bots fleet-ops security audit regressions", () => {
  it("GY-MED-07: FleetRunner skips overlapping scout ticks while a cycle is in flight", async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const scout = {
      runOnce: async () => {
        calls++;
        await gate;
        return {
          discoveredCount: 0,
          candidateCount: 0,
          evaluatedCount: 0,
          launchPricesRecorded: 0,
          phase1Submitted: 0,
          phase1Failed: 0,
          errors: [],
        };
      },
    };
    const monitor = {
      diagnose: () => [],
      observeScoutEvent: () => {},
      observeFleetEvent: () => {},
      snapshot: () => [],
    };
    const runner = new FleetRunner({
      scout: scout as never,
      monitor: monitor as never,
      health: new HealthRegistry(),
      alerts: new AlertManager(),
      scoutPollMs: 10,
      monitorPollMs: 10_000,
    });
    const stop = runner.start();
    await new Promise((r) => setTimeout(r, 45));
    assert.equal(calls, 1, "overlapping scout ticks should be skipped while cycle is in flight");
    release();
    await new Promise((r) => setTimeout(r, 20));
    stop();
  });
});
