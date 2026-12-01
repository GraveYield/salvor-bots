// SPDX-License-Identifier: Apache-2.0
//
// D6-0 focused tests — inventory v1 schema (`gy.d6-salvor-inventory.v1`,
// spec §7.1–§7.3, §7.5). Strict schema, whole-document rejection,
// digest identity, attestation. Fixture addresses are SYNTHETIC —
// generated locally, never real wallets, never sample inventory content.

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import bs58 from "bs58";
import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  canonicalDigest,
  canonicalJsonBytes,
  parseInventoryDocument,
  type D6InventoryDocument,
} from "../../src/d6/inventory.js";

function syntheticKey(seed: number): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = (seed * 29 + i * 13) % 256;
  return bs58.encode(bytes);
}

const GV = syntheticKey(101);
const AMM = syntheticKey(102);
const POOL = syntheticKey(103);
const MINT = syntheticKey(104);
const W1 = syntheticKey(201);
const W2 = syntheticKey(202);

/** A minimal schema-valid document. EMPTY wallet list — no inventory content is invented here. */
function validDoc(
  overrides: Partial<D6InventoryDocument> = {},
  wallets: D6InventoryDocument["wallets"] = [],
): D6InventoryDocument {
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
    ...overrides,
  };
}

describe("inventory v1 schema — valid documents", () => {
  test("an empty-wallet document parses (valid, coverage zero, NOT approved)", () => {
    const result = parseInventoryDocument(JSON.stringify(validDoc()));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.emptyWalletList, true);
    assert.equal(result.doc.version, 1);
    assert.match(result.digest, /^[0-9a-f]{64}$/);
  });

  test("a document with wallet entries parses; entries are exposed only via the parsed result", () => {
    const wallets = [
      { wallet: W1, label: "executor-a", role: "executor", added_in_version: 1 },
      {
        wallet: W2,
        label: "sub-a",
        role: "subwallet",
        added_in_version: 1,
        notes: "operated by executor-a",
      },
    ] as D6InventoryDocument["wallets"];
    const result = parseInventoryDocument(JSON.stringify(validDoc({}, wallets)));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.emptyWalletList, false);
    assert.equal(result.doc.wallets.length, 2);
  });

  test("the canonical digest is order-independent and deterministic", () => {
    const a = validDoc();
    const reordered = {
      approval_reference: a.approval_reference,
      attestation: a.attestation,
      wallets: a.wallets,
      scope: a.scope,
      version: a.version,
      schema: a.schema,
    } as unknown as D6InventoryDocument;
    assert.equal(canonicalDigest(a), canonicalDigest(reordered));
    assert.equal(canonicalJsonBytes(a).toString(), canonicalJsonBytes(reordered).toString());
  });

  test("re-parsing identical bytes yields the identical digest", () => {
    const text = JSON.stringify(validDoc());
    const r1 = parseInventoryDocument(text);
    const r2 = parseInventoryDocument(text);
    assert.ok(r1.ok && r2.ok);
    assert.equal(r1.ok && r2.ok ? r1.digest : "", r2.ok ? r2.digest : "");
  });
});

describe("inventory v1 schema — unsupported versions and schema identity", () => {
  test("a different schema identity is rejected (no silent upgrade path)", () => {
    const result = parseInventoryDocument(
      JSON.stringify(
        validDoc({ schema: "gy.d6-salvor-inventory.v2" as unknown as typeof INVENTORY_SCHEMA_ID }),
      ),
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "schema-unsupported");
  });

  test("missing schema field is rejected", () => {
    const doc = validDoc() as unknown as Record<string, unknown>;
    delete doc.schema;
    const result = parseInventoryDocument(JSON.stringify(doc));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "schema-missing");
  });

  test("invalid version (zero / non-integer) is rejected", () => {
    assert.equal(parseInventoryDocument(JSON.stringify(validDoc({ version: 0 }))).ok, false);
    assert.equal(parseInventoryDocument(JSON.stringify(validDoc({ version: 1.5 }))).ok, false);
  });
});

describe("inventory v1 schema — strict keys (exact keys, no extras)", () => {
  test("an extra top-level key rejects the whole document", () => {
    const doc = { ...validDoc(), engineering_note: "extra" } as unknown as D6InventoryDocument;
    const result = parseInventoryDocument(JSON.stringify(doc));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "extra-key");
    assert.equal(result.wholeDocumentRejected, true);
  });

  test("an extra wallet-entry key rejects the whole document", () => {
    const wallets = [
      { wallet: W1, label: "x", role: "other", added_in_version: 1, priority: 5 },
    ] as unknown as D6InventoryDocument["wallets"];
    const result = parseInventoryDocument(JSON.stringify(validDoc({}, wallets)));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "wallet-invalid");
  });
});

describe("inventory v1 schema — scope binding", () => {
  test("missing scope field rejects", () => {
    const doc = validDoc();
    const scope = { ...doc.scope } as unknown as Record<string, unknown>;
    delete scope.lp_mint;
    const result = parseInventoryDocument(JSON.stringify({ ...doc, scope }));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "scope-invalid");
  });

  test("malformed scope addresses reject (wrong byte length, non-base58)", () => {
    const bad = validDoc();
    bad.scope.pool_address = bs58.encode(new Uint8Array(20));
    assert.equal(parseInventoryDocument(JSON.stringify(bad)).ok, false);
    const bad2 = validDoc();
    bad2.scope.lp_mint = "definitely not base58 ###";
    assert.equal(parseInventoryDocument(JSON.stringify(bad2)).ok, false);
  });

  test("conflating GraveVault and AMM identities rejects (distinct identities, §7.3/§10)", () => {
    const doc = validDoc();
    doc.scope.expected_amm_program_id = GV;
    const result = parseInventoryDocument(JSON.stringify(doc));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "scope-identity-conflated");
  });
});

describe("inventory v1 schema — wallet entries", () => {
  test("duplicate entries (same 32 bytes) reject the WHOLE document", () => {
    const wallets = [
      { wallet: W1, label: "a", role: "executor", added_in_version: 1 },
      { wallet: W1, label: "b", role: "subwallet", added_in_version: 1 },
    ] as D6InventoryDocument["wallets"];
    const result = parseInventoryDocument(JSON.stringify(validDoc({}, wallets)));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "wallet-duplicate");
    assert.equal(result.wholeDocumentRejected, true);
  });

  test("malformed wallet entries reject the whole document (never partial-load)", () => {
    const cases: Array<Record<string, unknown>> = [
      { wallet: "!!invalid", label: "x", role: "executor", added_in_version: 1 },
      { wallet: W1, label: "", role: "executor", added_in_version: 1 },
      { wallet: W1, label: "x", role: "kingpin", added_in_version: 1 },
      { wallet: W1, label: "x", role: "executor", added_in_version: 99 },
      { wallet: W1, label: "x", role: "executor" },
    ];
    for (const [i, w] of cases.entries()) {
      const result = parseInventoryDocument(
        JSON.stringify(validDoc({}, [w as D6InventoryDocument["wallets"][number]])),
      );
      assert.equal(result.ok, false, `case ${i} should reject`);
      if (!result.ok) assert.equal(result.code, "wallet-invalid", `case ${i}`);
    }
  });
});

describe("inventory v1 schema — completeness attestation", () => {
  test("missing attestation rejects the whole document", () => {
    const doc = validDoc() as unknown as Record<string, unknown>;
    delete doc.attestation;
    const result = parseInventoryDocument(JSON.stringify(doc));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "attestation-missing");
    assert.equal(result.wholeDocumentRejected, true);
  });

  test("altered attestation text rejects the whole document", () => {
    const doc = validDoc();
    doc.attestation.text = `${D6_COMPLETENESS_ATTESTATION_TEXT} (engineering supplement pending)`;
    const result = parseInventoryDocument(JSON.stringify(doc));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "attestation-altered");
  });

  test("invalid effective_date rejects", () => {
    const doc = validDoc();
    doc.attestation.effective_date = "December 1st";
    assert.equal(parseInventoryDocument(JSON.stringify(doc)).ok, false);
  });

  test("an extra attestation key rejects", () => {
    const doc = validDoc();
    doc.attestation = {
      ...doc.attestation,
      signed_by: "someone",
    } as D6InventoryDocument["attestation"];
    assert.equal(parseInventoryDocument(JSON.stringify(doc)).ok, false);
  });
});

describe("inventory v1 schema — approval reference and malformed input", () => {
  test("empty approval_reference rejects at the schema layer", () => {
    const result = parseInventoryDocument(JSON.stringify(validDoc({ approval_reference: "  " })));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "approval-reference-invalid");
  });

  test("non-JSON bytes reject as not-json", () => {
    const result = parseInventoryDocument(Buffer.from("this is not json {"));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "not-json");
  });

  test("a JSON array instead of an object rejects", () => {
    assert.equal(parseInventoryDocument("[]").ok, false);
  });
});

describe("inventory v1 schema — digest integrity (tamper detection)", () => {
  test("any byte change alters the digest (mismatch detection is the loader's job)", () => {
    const original = JSON.stringify(validDoc());
    const tampered = JSON.parse(original) as D6InventoryDocument;
    tampered.version = 2;
    const d1 = canonicalDigest(JSON.parse(original));
    const d2 = canonicalDigest(tampered);
    assert.notEqual(d1, d2);
  });
});
