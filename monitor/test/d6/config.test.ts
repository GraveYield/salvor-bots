// SPDX-License-Identifier: Apache-2.0
//
// D6-0 focused tests — the GY_D6_* configuration contract
// (spec §10.3, §18.1 D6-0; owner decisions D6-OD-1/OD-3/OD-14).
//
// Fixture addresses are SYNTHETIC base58 strings generated from local
// byte arrays. They are not, and must never be mistaken for, approved
// inventory content or real wallet addresses.

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import bs58 from "bs58";
import { loadD6Config, type D6ConfigError } from "../../src/d6/config.js";

/** Deterministic synthetic 32-byte base58 key (test fixture only). */
function syntheticKey(seed: number): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = (seed * 31 + i * 7) % 256;
  return bs58.encode(bytes);
}

const GV = syntheticKey(1);
const AMM = syntheticKey(2);
const POOL = syntheticKey(3);
const MINT = syntheticKey(4);

const VALID = {
  GY_D6_CLUSTER: "devnet",
  GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
  GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
  GY_D6_POOL_ADDRESS: POOL,
  GY_D6_LP_MINT: MINT,
  GY_D6_RPC_PRIMARY_URL: "https://primary.example.invalid",
  GY_D6_RPC_SECONDARY_URL: "https://secondary.example.invalid",
  GY_D6_APPROVER_ALLOWLIST: "owner-one, owner-two",
  GY_D6_INVENTORY_DIGEST: "a".repeat(64),
  GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
};

function errorsOf(variable: string, errors: readonly D6ConfigError[]): D6ConfigError[] {
  return errors.filter((e) => e.variable === variable);
}

describe("D6 configuration contract — valid configuration", () => {
  test("a complete valid environment loads", () => {
    const result = loadD6Config(VALID);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.config.cluster, "devnet");
    assert.equal(result.config.gravevaultProgramId, GV);
    assert.equal(result.config.expectedAmmProgramId, AMM);
    assert.equal(result.config.poolAddress, POOL);
    assert.equal(result.config.lpMint, MINT);
    assert.equal(result.config.rpcPrimaryUrl?.protocol, "https:");
    assert.equal(result.config.rpcSecondaryUrl?.protocol, "https:");
    assert.deepEqual([...result.config.approverAllowlist], ["owner-one", "owner-two"]);
    assert.equal(result.config.inventoryPath, "config/d6/salvor-inventory.v1.json");
    assert.equal(result.config.inventoryDigest, "a".repeat(64));
    assert.equal(result.config.inventoryGithubRepo, "GraveYield/graveyield-console");
    // Approved defaults (D6-OD-3), not invented values:
    assert.equal(result.config.inventoryFreshnessDays, 30);
    assert.equal(result.config.stalePolicy, "warn");
  });

  test("approved defaults apply when the optional knobs are unset", () => {
    const result = loadD6Config({
      ...VALID,
      GY_D6_INVENTORY_FRESHNESS_DAYS: undefined,
      GY_D6_STALE_POLICY: undefined,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.config.inventoryFreshnessDays, 30);
    assert.equal(result.config.stalePolicy, "warn");
  });

  test("explicit in-bounds overrides are accepted", () => {
    const result = loadD6Config({
      ...VALID,
      GY_D6_INVENTORY_FRESHNESS_DAYS: "45",
      GY_D6_STALE_POLICY: "halt",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.config.inventoryFreshnessDays, 45);
    assert.equal(result.config.stalePolicy, "halt");
  });
});

describe("D6 configuration contract — required configuration missing", () => {
  for (const variable of [
    "GY_D6_CLUSTER",
    "GY_D6_GRAVEVAULT_PROGRAM_ID",
    "GY_D6_POOL_ADDRESS",
    "GY_D6_LP_MINT",
    "GY_D6_RPC_PRIMARY_URL",
  ]) {
    test(`${variable} unset ⇒ fail closed with a required-missing error (no default invented)`, () => {
      const env = { ...VALID } as Record<string, string | undefined>;
      delete env[variable];
      const result = loadD6Config(env);
      assert.equal(result.ok, false);
      if (result.ok) return;
      const errs = errorsOf(variable, result.errors);
      assert.equal(errs.length, 1);
      assert.equal(errs[0].kind, "required-missing");
    });

    test(`${variable} empty string ⇒ fail closed`, () => {
      const result = loadD6Config({ ...VALID, [variable]: "" });
      assert.equal(result.ok, false);
      if (result.ok) return;
      assert.equal(errorsOf(variable, result.errors)[0].kind, "required-missing");
    });
  }

  test("an empty environment fails closed with ALL required errors reported", () => {
    const result = loadD6Config({});
    assert.equal(result.ok, false);
    if (result.ok) return;
    const variables = new Set(result.errors.map((e) => e.variable));
    for (const v of [
      "GY_D6_CLUSTER",
      "GY_D6_GRAVEVAULT_PROGRAM_ID",
      "GY_D6_POOL_ADDRESS",
      "GY_D6_LP_MINT",
      "GY_D6_RPC_PRIMARY_URL",
    ]) {
      assert.ok(variables.has(v), `missing error for ${v}`);
    }
  });
});

describe("D6 configuration contract — invalid values", () => {
  test("invalid cluster is rejected", () => {
    const result = loadD6Config({ ...VALID, GY_D6_CLUSTER: "testnet" });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(errorsOf("GY_D6_CLUSTER", result.errors)[0].kind, "invalid");
  });

  test("program-id variables that are not 32-byte base58 are rejected", () => {
    const result = loadD6Config({
      ...VALID,
      GY_D6_GRAVEVAULT_PROGRAM_ID: "not-base58!!",
      GY_D6_POOL_ADDRESS: bs58.encode(new Uint8Array(31)),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(errorsOf("GY_D6_GRAVEVAULT_PROGRAM_ID", result.errors)[0].kind, "invalid");
    assert.equal(errorsOf("GY_D6_POOL_ADDRESS", result.errors)[0].kind, "invalid");
  });

  test("GraveVault and AMM program ids must be distinct identities (conflation rejected)", () => {
    const result = loadD6Config({ ...VALID, GY_D6_EXPECTED_AMM_PROGRAM_ID: GV });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(
      errorsOf("GY_D6_EXPECTED_AMM_PROGRAM_ID", result.errors)[0].message.includes("distinct"),
    );
  });

  test("plaintext HTTP and credential-bearing RPC URLs are rejected", () => {
    const http = loadD6Config({
      ...VALID,
      GY_D6_RPC_PRIMARY_URL: "http://primary.example.invalid",
    });
    assert.equal(http.ok, false);
    const creds = loadD6Config({
      ...VALID,
      GY_D6_RPC_PRIMARY_URL: "https://user:pass@primary.example.invalid",
    });
    assert.equal(creds.ok, false);
  });

  test("malformed freshness override and stale policy are rejected", () => {
    const bad1 = loadD6Config({ ...VALID, GY_D6_INVENTORY_FRESHNESS_DAYS: "0" });
    const bad2 = loadD6Config({ ...VALID, GY_D6_INVENTORY_FRESHNESS_DAYS: "30.5" });
    const bad3 = loadD6Config({ ...VALID, GY_D6_STALE_POLICY: "ignore" });
    for (const r of [bad1, bad2, bad3]) {
      assert.equal(r.ok, false);
    }
  });

  test("inventory path with traversal segments is rejected", () => {
    const result = loadD6Config({ ...VALID, GY_D6_INVENTORY_PATH: "../elsewhere/inventory.json" });
    assert.equal(result.ok, false);
  });
});

describe("D6 configuration contract — owner-supplied values not yet provided (fail closed, classified)", () => {
  test("missing approver allowlist (D6-OD-14) is owner-outstanding AND fails closed", () => {
    const env = { ...VALID } as Record<string, string | undefined>;
    delete env.GY_D6_APPROVER_ALLOWLIST;
    const result = loadD6Config(env);
    assert.equal(result.ok, false);
    if (result.ok) return;
    const errs = errorsOf("GY_D6_APPROVER_ALLOWLIST", result.errors);
    assert.equal(errs[0].kind, "owner-outstanding-missing");
    assert.ok(errs[0].message.includes("D6-OD-14"));
  });

  test("empty allowlist fails closed", () => {
    const result = loadD6Config({ ...VALID, GY_D6_APPROVER_ALLOWLIST: " , ," });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(
      errorsOf("GY_D6_APPROVER_ALLOWLIST", result.errors)[0].kind,
      "owner-outstanding-invalid",
    );
  });

  test("malformed GitHub logins fail closed", () => {
    const result = loadD6Config({
      ...VALID,
      GY_D6_APPROVER_ALLOWLIST: "ok-login, -badstart, bad-, eng_account!",
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    const err = errorsOf("GY_D6_APPROVER_ALLOWLIST", result.errors)[0];
    assert.equal(err.kind, "owner-outstanding-invalid");
    assert.ok(err.message.includes("-badstart"));
  });

  test("the loader never presumes an engineering or automation account is an owner", () => {
    // sethoshi18 (or any account that authored prior PRs) is NOT auto-added:
    // the allowlist contains exactly what the owner configured, nothing more.
    const result = loadD6Config({ ...VALID, GY_D6_APPROVER_ALLOWLIST: "owner-account" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual([...result.config.approverAllowlist], ["owner-account"]);
  });

  test("missing pinned digest is owner-outstanding AND fails closed", () => {
    const env = { ...VALID } as Record<string, string | undefined>;
    delete env.GY_D6_INVENTORY_DIGEST;
    const result = loadD6Config(env);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(
      errorsOf("GY_D6_INVENTORY_DIGEST", result.errors)[0].kind,
      "owner-outstanding-missing",
    );
  });

  test("digest that is not 64 hex chars fails closed", () => {
    const result = loadD6Config({ ...VALID, GY_D6_INVENTORY_DIGEST: "abcd" });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(
      errorsOf("GY_D6_INVENTORY_DIGEST", result.errors)[0].kind,
      "owner-outstanding-invalid",
    );
  });

  test("missing GitHub repo coordinates are owner-outstanding AND fail closed", () => {
    const env = { ...VALID } as Record<string, string | undefined>;
    delete env.GY_D6_INVENTORY_GITHUB_REPO;
    const result = loadD6Config(env);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(
      errorsOf("GY_D6_INVENTORY_GITHUB_REPO", result.errors)[0].kind,
      "owner-outstanding-missing",
    );
  });
});
