// SPDX-License-Identifier: Apache-2.0
//
// Route adapter interface + the Jupiter v6 adapter (FLEET-M1).
//
// The SDK's salvage_pool builder deliberately does NOT fetch quotes or
// build routes — the salvor supplies `jupiterRouteData` (verbatim swap
// instruction data the vault forwards to the Jupiter v6 program) and
// the route accounts. This module is the fleet's single seam for that:
//
//   * `RouteAdapter` — the interface every executor goes through.
//   * `JupiterV6RouteAdapter` — an HTTP adapter for a Jupiter v6
//     quote/swap-compatible endpoint (base URL injectable; operators
//     point it at their own gateway). NOT used by tests — tests inject
//     `FakeRouteAdapter`, and no automated test ever hits an external
//     API (mandate §10).
//
// Route data is UNTRUSTED until validated: the pipeline checks mint
// orientation, freshness, consistency (in/out amounts), and re-derives
// the min-output floor itself before a quote may be used in a tx.

import { PublicKey, type AccountMeta } from "@solana/web3.js";

/** A validated route quote for one conversion leg. */
export interface RouteQuote {
  /** Input mint (base58) — the memecoin. */
  inputMint: string;
  /** Output mint (base58) — WSOL for the salvage swap leg. */
  outputMint: string;
  /** Quoted input amount (input-mint base units). */
  inAmount: bigint;
  /** Quoted output amount (lamports for WSOL out). */
  outAmount: bigint;
  /** Slippage bps the QUOTE was computed with. */
  slippageBps: number;
  /** Verbatim swap instruction data the vault CPIs to Jupiter v6. */
  routeData: Uint8Array;
  /** The route accounts (verbatim order), vault WSOL destination included. */
  routeAccounts: ReadonlyArray<AccountMeta>;
  /** When the route was produced (epoch ms) — freshness is enforced downstream. */
  quotedAtMs: number;
  /** Adapter name for attribution. */
  adapter: string;
  /** Optional Address Lookup Tables returned by `/swap-instructions`. */
  addressLookupTableAddresses?: ReadonlyArray<string>;
}

/** Quote request — the conversion the salvage swap leg must perform. */
export interface RouteQuoteRequest {
  inputMint: PublicKey;
  outputMint: PublicKey;
  /** Amount to convert (input-mint base units). */
  amount: bigint;
  /** Slippage bps to quote with (the pipeline's effective value). */
  slippageBps: number;
  /**
   * The WSOL destination the vault controls — the route's output
   * account. The on-chain vetting requires the vault's WSOL ATA to be
   * present in the route accounts.
   */
  destinationTokenAccount: PublicKey;
  /** The route's payer/authority (the vault authority PDA on chain). */
  authority: PublicKey;
}

/** The route seam every executor shares. */
export interface RouteAdapter {
  readonly name: string;
  /** Produce a quote + verbatim route, or throw `RouteError`. */
  quote(req: RouteQuoteRequest): Promise<RouteQuote>;
}

/** Typed route failure — classified into the fleet taxonomy. */
export class RouteError extends Error {
  constructor(
    public readonly reason:
      | "no-route"
      | "quote-stale"
      | "unsupported-pair"
      | "endpoint-unavailable"
      | "endpoint-error"
      | "malformed-response",
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "RouteError";
  }
}

const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/**
 * Jupiter v6 quote/swap-instructions HTTP adapter. The endpoint contract is
 * the Mainnet-compatible Jupiter v6 shape: `GET {base}/quote?…` →
 * `{ inAmount, outAmount, … }` and `POST {base}/swap-instructions` →
 * `{ swapInstruction: { programId, data, accounts }, addressLookupTableAddresses }`.
 * Operators may point `baseUrl` at any compatible gateway and override
 * `swapInstructionsPath` if a custom proxy mounts it elsewhere.
 *
 * This adapter NEVER hits external networks in tests; tests inject a mock
 * `fetchImpl` or use `FakeRouteAdapter`.
 */
export class JupiterV6RouteAdapter implements RouteAdapter {
  readonly name = "jupiter-v6";
  constructor(
    private readonly opts: {
      baseUrl: string;
      /** Path for swap-instruction assembly (default `/swap-instructions`). */
      swapInstructionsPath?: string;
      /** Optional extra HTTP headers (e.g. gateway API key). */
      headers?: Record<string, string>;
      /** Request legacy-transaction-compatible routes (default `false` for v0 + ALT transactions). */
      asLegacyTransaction?: boolean;
      /** Use Jupiter shared intermediate accounts (default `true`, required by P1.4(b)). */
      useSharedAccounts?: boolean;
      /** Injectable fetch (Node 24 global by default). */
      fetchImpl?: typeof fetch;
      /** Timeout per HTTP call (ms). */
      timeoutMs?: number;
    },
  ) {}

  async quote(req: RouteQuoteRequest): Promise<RouteQuote> {
    const fetchImpl = this.opts.fetchImpl ?? fetch;
    const base = this.opts.baseUrl.replace(/\/+$/, "");
    const swapPath = this.opts.swapInstructionsPath ?? "/swap-instructions";
    const normalizedSwapPath = swapPath.startsWith("/") ? swapPath : `/${swapPath}`;
    const asLegacy = this.opts.asLegacyTransaction ?? false;
    const useSharedAccounts = this.opts.useSharedAccounts ?? true;
    const url =
      `${base}/quote?inputMint=${req.inputMint.toBase58()}` +
      `&outputMint=${req.outputMint.toBase58()}` +
      `&amount=${req.amount.toString()}` +
      `&slippageBps=${req.slippageBps}` +
      `&onlyDirectRoutes=true&maxAccounts=64` +
      (asLegacy ? "&asLegacyTransaction=true" : "");
    const quoteRes = await this.call(
      fetchImpl,
      url,
      this.opts.headers ? { headers: this.opts.headers } : undefined,
    );
    if (!quoteRes.ok) {
      if (quoteRes.status === 400)
        throw new RouteError(
          "no-route",
          `no route for ${req.inputMint.toBase58()}→${req.outputMint.toBase58()}`,
          400,
        );
      throw new RouteError(
        "endpoint-error",
        `quote endpoint returned ${quoteRes.status}`,
        quoteRes.status,
      );
    }
    const quoteBody = (await quoteRes.json()) as {
      inputMint?: string;
      outputMint?: string;
      inAmount?: string;
      outAmount?: string;
      slippageBps?: number;
    };
    if (
      typeof quoteBody.inAmount !== "string" ||
      typeof quoteBody.outAmount !== "string" ||
      !/^[0-9]+$/.test(quoteBody.inAmount) ||
      !/^[0-9]+$/.test(quoteBody.outAmount)
    ) {
      throw new RouteError(
        "malformed-response",
        "quote response missing valid integer inAmount/outAmount",
      );
    }
    if (quoteBody.inputMint !== undefined && quoteBody.inputMint !== req.inputMint.toBase58()) {
      throw new RouteError("malformed-response", "quote response inputMint does not match request");
    }
    if (quoteBody.outputMint !== undefined && quoteBody.outputMint !== req.outputMint.toBase58()) {
      throw new RouteError(
        "malformed-response",
        "quote response outputMint does not match request",
      );
    }

    // Assemble the swap instruction for the vault authority via Jupiter v6 `/swap-instructions`.
    const swapRes = await this.call(fetchImpl, `${base}${normalizedSwapPath}`, {
      method: "POST",
      headers: { ...(this.opts.headers ?? {}), "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse: quoteBody,
        userPublicKey: req.authority.toBase58(),
        destinationTokenAccount: req.destinationTokenAccount.toBase58(),
        wrapAndUnwrapSol: false, // the vault manages its own WSOL ATA
        useSharedAccounts,
        asLegacyTransaction: asLegacy,
      }),
    });
    if (!swapRes.ok) {
      throw new RouteError(
        "endpoint-error",
        `swap endpoint returned ${swapRes.status}`,
        swapRes.status,
      );
    }
    const swapBody = (await swapRes.json()) as {
      swapInstruction?: {
        programId?: string;
        data?: string;
        accounts?: Array<{ pubkey: string; isSigner: boolean; isWritable: boolean }>;
      };
      addressLookupTableAddresses?: unknown;
    };
    const ix = swapBody.swapInstruction;
    if (!ix || typeof ix.data !== "string" || !Array.isArray(ix.accounts)) {
      throw new RouteError(
        "malformed-response",
        "swap response missing swapInstruction.data/accounts",
      );
    }
    if (ix.data.length === 0 || !BASE64_RE.test(ix.data)) {
      throw new RouteError(
        "malformed-response",
        "swapInstruction.data is not valid non-empty base64",
      );
    }
    if (ix.programId !== "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4") {
      throw new RouteError(
        "malformed-response",
        `swapInstruction.programId is missing or not Jupiter v6 (${String(ix.programId)})`,
      );
    }
    const routeData = Uint8Array.from(Buffer.from(ix.data, "base64"));
    if (routeData.length === 0) {
      throw new RouteError("malformed-response", "swapInstruction.data decoded to empty bytes");
    }
    let routeAccounts: AccountMeta[];
    try {
      routeAccounts = ix.accounts.map((a) => {
        if (
          !a ||
          typeof a.pubkey !== "string" ||
          typeof a.isSigner !== "boolean" ||
          typeof a.isWritable !== "boolean"
        ) {
          throw new Error("invalid account meta");
        }
        return {
          pubkey: new PublicKey(a.pubkey),
          isSigner: a.isSigner,
          isWritable: a.isWritable,
        };
      });
    } catch {
      throw new RouteError(
        "malformed-response",
        "swapInstruction.accounts contains invalid account meta",
      );
    }
    let alts: string[] | undefined;
    if (swapBody.addressLookupTableAddresses !== undefined) {
      if (!Array.isArray(swapBody.addressLookupTableAddresses)) {
        throw new RouteError(
          "malformed-response",
          "addressLookupTableAddresses must be an array of base58 public keys",
        );
      }
      alts = swapBody.addressLookupTableAddresses.map((x) => {
        if (typeof x !== "string") {
          throw new RouteError(
            "malformed-response",
            "addressLookupTableAddresses contains non-string entry",
          );
        }
        try {
          return new PublicKey(x).toBase58();
        } catch {
          throw new RouteError(
            "malformed-response",
            `addressLookupTableAddresses contains invalid pubkey (${x})`,
          );
        }
      });
    }
    const inAmount = BigInt(quoteBody.inAmount);
    if (inAmount !== req.amount) {
      throw new RouteError(
        "malformed-response",
        `route quote inAmount ${inAmount} does not match requested ${req.amount}`,
      );
    }
    const quotedSlippageBps =
      quoteBody.slippageBps === undefined ? req.slippageBps : quoteBody.slippageBps;
    if (
      typeof quotedSlippageBps !== "number" ||
      !Number.isInteger(quotedSlippageBps) ||
      quotedSlippageBps < 0 ||
      quotedSlippageBps > req.slippageBps
    ) {
      throw new RouteError(
        "malformed-response",
        `route quote slippageBps (${String(quoteBody.slippageBps)}) exceeds requested ceiling ${req.slippageBps} or is invalid`,
      );
    }
    return {
      inputMint: req.inputMint.toBase58(),
      outputMint: req.outputMint.toBase58(),
      inAmount,
      outAmount: BigInt(quoteBody.outAmount),
      slippageBps: quotedSlippageBps,
      routeData,
      routeAccounts,
      quotedAtMs: Date.now(),
      adapter: this.name,
      ...(alts && alts.length > 0 ? { addressLookupTableAddresses: alts } : {}),
    };
  }

  private async call(fetchImpl: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.opts.timeoutMs ?? 10_000);
    try {
      return await fetchImpl(url, { ...init, signal: ctrl.signal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("abort")) {
        let safeUrl = "<redacted>";
        try {
          const parsed = new URL(url);
          safeUrl = `${parsed.origin}${parsed.pathname}`;
        } catch {
          // keep redacted
        }
        throw new RouteError("endpoint-unavailable", `route endpoint timed out: ${safeUrl}`);
      }
      throw new RouteError("endpoint-unavailable", `route endpoint unreachable: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Deterministic fake for tests — canned routes with controllable
 * failures. NEVER leaves the process.
 */
export class FakeRouteAdapter implements RouteAdapter {
  readonly name = "fake";
  /** Calls observed (test assertions). */
  readonly calls: RouteQuoteRequest[] = [];
  constructor(private readonly responder: (req: RouteQuoteRequest) => Promise<RouteQuote>) {}

  async quote(req: RouteQuoteRequest): Promise<RouteQuote> {
    this.calls.push(req);
    return this.responder(req);
  }
}

/** Build a healthy fake quote for a memecoin→WSOL leg. */
export function fakeRouteQuote(opts: {
  inputMint: string;
  outputMint: string;
  inAmount: bigint;
  outAmount: bigint;
  slippageBps?: number;
  quotedAtMs?: number;
  routeData?: Uint8Array;
  routeAccounts?: ReadonlyArray<AccountMeta>;
  addressLookupTableAddresses?: ReadonlyArray<string>;
}): RouteQuote {
  return {
    inputMint: opts.inputMint,
    outputMint: opts.outputMint,
    inAmount: opts.inAmount,
    outAmount: opts.outAmount,
    slippageBps: opts.slippageBps ?? 100,
    routeData: opts.routeData ?? Uint8Array.from([0xde, 0xad, 0xbe, 0xef]),
    routeAccounts: opts.routeAccounts ?? [],
    quotedAtMs: opts.quotedAtMs ?? Date.now(),
    adapter: "fake",
    ...(opts.addressLookupTableAddresses !== undefined
      ? { addressLookupTableAddresses: opts.addressLookupTableAddresses }
      : {}),
  };
}
