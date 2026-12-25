// SPDX-License-Identifier: Apache-2.0
//
// Raydium V4 pool discovery — the Scout's first pipeline stage.
//
// Ported from the Phase 9 indexer (`indexer/src/sources/raydiumV4.ts`,
// shipped in the GraveYield monorepo) onto the standalone SDK. Enumerates
// every 752-byte AmmInfo account owned by the Raydium V4 AMM program via
// `getProgramAccounts` with a dataSize filter.
//
// v1 discovery target: Raydium V4 only (roadmap Phase 9 + Phase 10).
// Additional sources land in Phase 15 (CLMM, Orca, PumpSwap, Meteora).

import { Connection, PublicKey } from "@solana/web3.js";
import {
  RAYDIUM_V4_PROGRAM_ID,
  RAYDIUM_V4_AMM_INFO_SIZE,
  RAYDIUM_V4_AMM_SLICE_OFFSET,
  RAYDIUM_V4_AMM_SLICE_LENGTH,
  WSOL_MINT,
  parseV4AmmInfo,
  parseV4AmmInfoSlice,
} from "@graveyield/sdk";

/** A pool discovered by a Scout source. */
export interface DiscoveredPool {
  poolAddress: PublicKey;
  /** The AMM program that owns the pool account (Raydium V4 for v1). */
  ammProgramId: PublicKey;
  pool: {
    coinVault: PublicKey;
    pcVault: PublicKey;
    baseMint: PublicKey;
    quoteMint: PublicKey;
    lpMint: PublicKey;
  };
}

/**
 * RaydiumV4Source — enumerates WSOL-paired Raydium V4 AMM pools via
 * filtered, sliced `getProgramAccounts` (`dataSize: 752`, `memcmp` on
 * `pc_mint@432` and `coin_mint@400`, `dataSlice: { offset: 336, length: 160 }`).
 */
export class RaydiumV4Source {
  readonly name = "raydium-v4";
  readonly programId = RAYDIUM_V4_PROGRAM_ID;

  constructor(private readonly opts?: { maxPools?: number }) {}

  /** Yield candidate pools (parsed canonical AmmInfo fields) for enrichment. */
  async *enumeratePools(connection: Connection): AsyncGenerator<DiscoveredPool> {
    const maxPools = this.opts?.maxPools ?? Number.POSITIVE_INFINITY;
    let count = 0;
    const seen = new Set<string>();
    const wsolB58 = WSOL_MINT.toBase58();
    const slice = {
      offset: RAYDIUM_V4_AMM_SLICE_OFFSET,
      length: RAYDIUM_V4_AMM_SLICE_LENGTH,
    };

    for (const mintOffset of [432, 400]) {
      if (count >= maxPools) break;
      const accounts = await connection.getProgramAccounts(RAYDIUM_V4_PROGRAM_ID, {
        encoding: "base64",
        dataSlice: slice,
        filters: [
          { dataSize: RAYDIUM_V4_AMM_INFO_SIZE },
          { memcmp: { offset: mintOffset, bytes: wsolB58 } },
        ],
      });

      for (const account of accounts) {
        if (count >= maxPools) break;
        const data = Buffer.from(account.account.data);
        if (
          data.length !== RAYDIUM_V4_AMM_SLICE_LENGTH &&
          data.length !== RAYDIUM_V4_AMM_INFO_SIZE
        ) {
          continue;
        }

        let poolAddress: PublicKey;
        try {
          poolAddress = new PublicKey(account.pubkey);
        } catch {
          continue;
        }
        const key = poolAddress.toBase58();
        if (seen.has(key)) continue;
        seen.add(key);

        let parsed;
        try {
          parsed =
            data.length === RAYDIUM_V4_AMM_SLICE_LENGTH
              ? parseV4AmmInfoSlice(poolAddress, new Uint8Array(data))
              : parseV4AmmInfo(poolAddress, new Uint8Array(data));
        } catch {
          // Defensive — a corrupted account could still fail the parser.
          continue;
        }

        yield {
          poolAddress,
          ammProgramId: RAYDIUM_V4_PROGRAM_ID,
          pool: {
            coinVault: parsed.coinVault,
            pcVault: parsed.pcVault,
            baseMint: parsed.baseMint,
            quoteMint: parsed.quoteMint,
            lpMint: parsed.lpMint,
          },
        };
        count++;
      }
    }
  }
}
