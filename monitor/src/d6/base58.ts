// SPDX-License-Identifier: Apache-2.0
//
// Base58 / 32-byte address validation for the D6 inventory contract
// (spec §7.1: "every address validated as base58 decoding to exactly
// 32 bytes").

import bs58 from "bs58";

/**
 * True iff `value` is a base58 string that decodes to exactly 32 bytes
 * (a Solana public key). Base58 canonicalization for duplicate detection
 * uses these decoded bytes, not the string form.
 */
export function isBase58_32Bytes(value: string): boolean {
  try {
    return bs58.decode(value).length === 32;
  } catch {
    return false;
  }
}

/** Decode to the canonical 32 bytes, or `null` when invalid. */
export function base58To32Bytes(value: string): Uint8Array | null {
  try {
    const bytes = bs58.decode(value);
    return bytes.length === 32 ? bytes : null;
  } catch {
    return null;
  }
}
