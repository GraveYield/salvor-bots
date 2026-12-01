// SPDX-License-Identifier: Apache-2.0
//
// D6-0 focused tests — the owner-commit verification loader
// (spec §7.2, §7.4, §7.5; D6-OD-14; §17.1 acceptance cases D6-A-1.1–1.13
// in their D6-0-observable subset).
//
// Central discipline under test:
//   * A commit's existence in the repo, or its authorship by an
//     engineering/automation account, NEVER approves an inventory.
//   * Any failing verification step fails closed and NEVER exposes
//     wallet addresses.
//   * An absent inventory (the D6-0 handover state) is NOT an empty
//     approved inventory.
//
// All fixture addresses are synthetic (generated locally).

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import bs58 from "bs58";
import { loadD6Config, type D6Config } from "../../src/d6/config.js";
import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  canonicalDigest,
  type D6InventoryDocument,
} from "../../src/d6/inventory.js";
import {
  assertUsableForObservation,
  verifyInventoryApproval,
  type D6ApprovingReview,
  type D6CommitInfo,
  type D6OwnerCommitSource,
} from "../../src/d6/ownerCommit.js";

function syntheticKey(seed: number): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = (seed * 23 + i * 11) % 256;
  return bs58.encode(bytes);
}

const GV = syntheticKey(11);
const AMM = syntheticKey(12);
const POOL = syntheticKey(13);
const MINT = syntheticKey(14);
const OWNER = "graveyield-owner";
const ENGINEER = "sethoshi18"; // explicitly treated as NOT authorized: prior PR authorship confers nothing

function doc(wallets: D6InventoryDocument["wallets"] = []): D6InventoryDocument {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: MINT,
      gravevault_program_id: GV,
      expected_amm_program_id: AMM,
    },
    wallets,
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
    approval_reference: "GY-D6-ODR-001",
  };
}

function configWith(
  docOverride: Partial<D6InventoryDocument> = {},
  wallets: D6InventoryDocument["wallets"] = [],
): { config: D6Config; digest: string; text: string } {
  const d = doc(wallets);
  Object.assign(d, docOverride);
  const text = JSON.stringify(d);
  const loaded = loadD6Config({
    GY_D6_CLUSTER: "devnet",
    GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
    GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: MINT,
    GY_D6_RPC_PRIMARY_URL: "https://primary.example.invalid",
    GY_D6_APPROVER_ALLOWLIST: OWNER,
    GY_D6_INVENTORY_DIGEST: canonicalDigest(JSON.parse(text)),
    GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
    GY_D6_STALE_POLICY: "warn",
  });
  if (!loaded.ok) throw new Error(`fixture config invalid: ${JSON.stringify(loaded.errors)}`);
  return { config: loaded.config, digest: canonicalDigest(JSON.parse(text)), text };
}

interface CommitSpec {
  sha?: string;
  authorLogin?: string | null;
  committerLogin?: string | null;
  verified?: boolean;
  verificationReason?: string;
  date?: string;
  files?: Array<{ filename: string; status: string }>;
  reviews?: D6ApprovingReview[];
  recordExists?: boolean;
  recordText?: string;
  throwOnCommit?: boolean;
}

/** A scripted fake commit source — no network, no RPC, deterministic. */
function fakeSource(spec: CommitSpec): D6OwnerCommitSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async getIntroducingCommit() {
      calls.push("getIntroducingCommit");
      if (spec.throwOnCommit) throw new Error("api down");
      if (spec.sha === undefined) return null;
      const info: D6CommitInfo = {
        sha: spec.sha,
        authorLogin: spec.authorLogin ?? null,
        committerLogin: spec.committerLogin ?? null,
        date: spec.date ?? "2026-11-20T00:00:00Z",
        message: "chore(d6): inventory v1",
        verification: {
          verified: spec.verified === true,
          reason: spec.verified === true ? null : (spec.verificationReason ?? "unsigned"),
        },
        files: spec.files ?? [{ filename: "config/d6/salvor-inventory.v1.json", status: "added" }],
      };
      return info;
    },
    async getApprovingReviews() {
      calls.push("getApprovingReviews");
      return spec.reviews ?? [];
    },
    async resolveDecisionRecord() {
      calls.push("resolveDecisionRecord");
      if (spec.recordExists === false) return { exists: false, text: null };
      return {
        exists: true,
        text:
          spec.recordText ?? "inventory version 1 for the Salvor no-claim monitoring workstream",
      };
    },
  };
}

async function verify(opts: {
  config: D6Config;
  text: string | null;
  source: D6OwnerCommitSource;
  nowIso?: () => string;
}) {
  return verifyInventoryApproval({
    config: opts.config,
    readInventoryFile: async () => (opts.text === null ? null : Buffer.from(opts.text, "utf8")),
    source: opts.source,
    nowIso: opts.nowIso ?? (() => "2026-12-01T00:00:00Z"),
  });
}

describe("owner-commit verification — the D6-0 handover state", () => {
  test("no inventory file at all ⇒ rejected `inventory-absent`, never an empty approved inventory", async () => {
    const { config } = configWith();
    const result = await verify({ config, text: null, source: fakeSource({ sha: "abc123" }) });
    assert.equal(result.status, "rejected");
    assert.ok(result.status === "rejected");
    assert.equal(result.reasonCode, "inventory-absent");
    assert.ok(result.message.includes("owner's verified commit"));
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — allowlist fail-closed (D6-OD-14)", () => {
  test("an empty allowlist on a hand-built config ⇒ rejected `allowlist-absent`", async () => {
    const { config, text } = configWith();
    const broken: D6Config = { ...config, approverAllowlist: [] };
    const result = await verify({ config: broken, text, source: fakeSource({ sha: "abc123" }) });
    assert.ok(result.status === "rejected" && result.reasonCode === "allowlist-absent");
  });

  test("a signed commit authored by a NON-allowlisted account is NOT approval", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "def456",
        authorLogin: ENGINEER,
        committerLogin: ENGINEER,
        verified: true,
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
    assert.ok(result.message.includes("not authorize inventory"));
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — commit mechanics (§7.2 item 3)", () => {
  test("no introducing commit on main ⇒ rejected `commit-not-found`", async () => {
    const { config, text } = configWith();
    const result = await verify({ config, text, source: fakeSource({}) });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-not-found");
  });

  test("a commit touching files outside config/d6/ is rejected", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "aaa111",
        authorLogin: OWNER,
        verified: true,
        files: [
          { filename: "config/d6/salvor-inventory.v1.json", status: "added" },
          { filename: "monitor/src/index.ts", status: "modified" },
        ],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "touches-outside-config-d6");
    assert.ok(result.message.includes("monitor/src/index.ts"));
  });

  test("an unsigned owner commit without an approving review is rejected `commit-unsigned`", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "bbb222", authorLogin: OWNER, verified: false }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "commit-unsigned");
  });

  test("an unsigned commit approved by an allowlisted owner's review on the carrying PR IS accepted (§7.2 path b)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ccc333",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "ccc333" }],
      }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.record.approverLogin, OWNER);
    assert.equal(result.record.signatureVerified, false);
  });

  test("an approving review by a NON-allowlisted reviewer is not approval", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "ddd444",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: "another-engineer", state: "APPROVED", commitSha: "ddd444" }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("a review bound to a DIFFERENT commit SHA does not approve this blob", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "eee555",
        authorLogin: ENGINEER,
        verified: false,
        reviews: [{ login: OWNER, state: "APPROVED", commitSha: "old-sha-not-this-one" }],
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "approver-not-allowlisted");
  });

  test("commit-source failure fails closed as `verification-unavailable`", async () => {
    const { config, text } = configWith();
    const result = await verify({ config, text, source: fakeSource({ throwOnCommit: true }) });
    assert.ok(result.status === "rejected" && result.reasonCode === "verification-unavailable");
  });
});

describe("owner-commit verification — approval reference and digest", () => {
  test("an approval_reference that resolves to no record fails closed (D6-A-1.3)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "fff666",
        authorLogin: OWNER,
        verified: true,
        recordExists: false,
      }),
    });
    assert.ok(
      result.status === "rejected" && result.reasonCode === "approval-reference-unresolved",
    );
  });

  test("a record that exists but does not name this inventory version fails closed", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "aaa777",
        authorLogin: OWNER,
        verified: true,
        recordText: "an unrelated owner decision about cadence",
      }),
    });
    assert.ok(
      result.status === "rejected" && result.reasonCode === "approval-reference-unresolved",
    );
  });

  test("tampered bytes (digest mismatch vs pinned) reject even with a perfect commit (D6-A-1.5)", async () => {
    const { config, text } = configWith();
    const tampered = JSON.parse(text) as D6InventoryDocument;
    // Tamper a value that keeps the schema, scope, and version naming
    // intact so the rejection lands specifically on the digest pin.
    tampered.attestation.effective_date = "2026-11-01";
    const result = await verify({
      config,
      text: JSON.stringify(tampered),
      source: fakeSource({ sha: "bbb888", authorLogin: OWNER, verified: true }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "digest-mismatch");
    assert.ok(!("wallets" in result));
  });
});

describe("owner-commit verification — scope binding and staleness", () => {
  test("inventory scope differing from the configured environment fails closed (D6-A-1.9)", async () => {
    const differentScope = doc();
    differentScope.scope.pool_address =
      POOL === syntheticKey(13) ? syntheticKey(999) : syntheticKey(13);
    const text = JSON.stringify(differentScope);
    const digest = canonicalDigest(JSON.parse(text));
    const loaded = loadD6Config({
      GY_D6_CLUSTER: "devnet",
      GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
      GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
      GY_D6_POOL_ADDRESS: POOL,
      GY_D6_LP_MINT: MINT,
      GY_D6_RPC_PRIMARY_URL: "https://primary.example.invalid",
      GY_D6_APPROVER_ALLOWLIST: OWNER,
      GY_D6_INVENTORY_DIGEST: digest,
      GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
    });
    if (!loaded.ok) throw new Error("fixture config invalid");
    const result = await verify({
      config: loaded.config,
      text,
      source: fakeSource({ sha: "ccc999", authorLogin: OWNER, verified: true }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "identity-mismatch");
    assert.ok(result.message.includes("pool_address"));
  });

  test("approval older than the 30-day budget flags stale and does NOT claim authoritative coverage (warn policy)", async () => {
    const { config, text } = configWith();
    const staleConfig: D6Config = { ...config, stalePolicy: "warn" };
    const result = await verify({
      config: staleConfig,
      text,
      source: fakeSource({
        sha: "ddd000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-01-01T00:00:00Z",
      }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.stale, true);
    assert.equal(result.usableForObservation, true); // run proceeds, flagged non-authoritative
  });

  test("stale approval under the halt policy fails closed (D6-OD-3 halt option)", async () => {
    const { config, text } = configWith();
    const haltConfig: D6Config = { ...config, stalePolicy: "halt" };
    const result = await verify({
      config: haltConfig,
      text,
      source: fakeSource({
        sha: "eee000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-01-01T00:00:00Z",
      }),
    });
    assert.ok(result.status === "rejected" && result.reasonCode === "inventory-stale-halt");
  });

  test("fresh approval is not stale", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({
        sha: "fff000",
        authorLogin: OWNER,
        verified: true,
        date: "2026-11-25T00:00:00Z",
      }),
    });
    assert.ok(result.status === "approved" && result.stale === false);
  });
});

describe("owner-commit verification — the approved path and exposure rules", () => {
  test("a signed, allowlisted, reference-resolved, digest-matching commit approves; record matches §13.2 shape", async () => {
    const wallets = [
      { wallet: syntheticKey(55), label: "executor-main", role: "executor", added_in_version: 1 },
    ] as D6InventoryDocument["wallets"];
    const { config, text } = configWith({}, wallets);
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "0123456789abcdef", authorLogin: OWNER, verified: true }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.deepEqual(
      { ...result.record },
      {
        inventoryId: result.record.inventoryId,
        version: 1,
        commitSha: "0123456789abcdef",
        approverLogin: OWNER,
        signatureVerified: true,
        approvalReference: "GY-D6-ODR-001",
        completenessAttested: true,
        effectiveDate: "2026-12-01",
        walletCount: 1,
        verifiedAt: "2026-12-01T00:00:00Z",
      },
    );
    assert.equal(result.wallets.length, 1);
    assert.equal(result.wallets[0].wallet, syntheticKey(55));
    assert.equal(result.emptyWalletList, false);
    assert.equal(result.stale, false);
  });

  test("an approved EMPTY wallet list is valid-with-coverage-zero, not a coverage claim (D6-A-1.7)", async () => {
    const { config, text } = configWith();
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "111222", authorLogin: OWNER, verified: true }),
    });
    assert.equal(result.status, "approved");
    if (result.status !== "approved") return;
    assert.equal(result.emptyWalletList, true);
    assert.equal(result.record.walletCount, 0);
    assert.equal(result.wallets.length, 0);
  });

  test("EVERY rejection variant exposes no wallet list", async () => {
    const { config, text } = configWith();
    const results = [
      await verify({ config, text: null, source: fakeSource({ sha: "s1" }) }),
      await verify({ config, text, source: fakeSource({}) }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s2", authorLogin: ENGINEER, verified: true }),
      }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s3", authorLogin: OWNER, verified: false }),
      }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "s4", authorLogin: OWNER, verified: true, recordExists: false }),
      }),
      await verify({
        config,
        text: JSON.stringify({ ...JSON.parse(text), version: 9 }),
        source: fakeSource({ sha: "s5", authorLogin: OWNER, verified: true }),
      }),
    ];
    for (const r of results) {
      assert.equal(r.status, "rejected");
      assert.ok(!("wallets" in r), "rejections must never expose wallets");
    }
  });
});

describe("the observation gate — no wallet/RPC reads from unverified inventory", () => {
  test("assertUsableForObservation throws on every rejected verification", async () => {
    const { config, text } = configWith();
    const rejected = [
      await verify({ config, text: null, source: fakeSource({ sha: "g1" }) }),
      await verify({
        config,
        text,
        source: fakeSource({ sha: "g2", authorLogin: ENGINEER, verified: true }),
      }),
    ];
    for (const r of rejected) {
      assert.throws(() => assertUsableForObservation(r), /inventory not usable for observation/);
    }
  });

  test("assertUsableForObservation returns the approved verification — the ONLY route to wallet addresses", async () => {
    const wallets = [
      { wallet: syntheticKey(77), label: "sub-1", role: "subwallet", added_in_version: 1 },
    ] as D6InventoryDocument["wallets"];
    const { config, text } = configWith({}, wallets);
    const result = await verify({
      config,
      text,
      source: fakeSource({ sha: "g3", authorLogin: OWNER, verified: true }),
    });
    const approved = assertUsableForObservation(result);
    assert.equal(approved.wallets.length, 1);
    assert.equal(approved.wallets[0].wallet, syntheticKey(77));
  });
});
