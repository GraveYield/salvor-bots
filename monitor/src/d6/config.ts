// SPDX-License-Identifier: Apache-2.0
//
// D6 configuration contract (spec §10.3, §18.1 D6-0).
//
// Defines and validates the `GY_D6_*` environment configuration for the
// D6 No-Claim Monitoring workstream. This module is pure validation: it
// never reads the chain, never performs RPC calls, and never derives PDAs.
//
// Governing sources (binding):
//   * GY-D6-SPEC-002 v1.12-draft — §7 (inventory governance), §10 (identity
//     controls), §18.1 (D6-0 scope), §20 (approved owner decisions);
//   * GY-D6-ODR-001 (canonical owner-decision record).
//
// Fail-closed discipline: any missing/invalid required variable is a hard
// error. There are NO invented production defaults for owner-supplied
// values (D6-OD-14 approver allowlist, pinned inventory digest, GitHub
// repo coordinates): when such a value is absent the error is classified
// as `owner-outstanding` so operations can distinguish "misconfigured"
// from "the owner has not supplied this yet" — both fail closed.
//
// Approved defaults that ARE recorded (D6-OD-3): freshness budget 30 days,
// stale policy warn+flag (halt configurable) — these are owner-approved
// policy defaults, not invented values.

import { isBase58_32Bytes } from "./base58.js";

/** Clusters the D6 monitor may target (spec §10.3). */
export const D6_CLUSTERS = ["devnet", "mainnet-beta"] as const;
export type D6Cluster = (typeof D6_CLUSTERS)[number];

/** Stale-inventory policy options (D6-OD-3: warn+flag default; halt configurable). */
export const D6_STALE_POLICIES = ["warn", "halt"] as const;
export type D6StalePolicy = (typeof D6_STALE_POLICIES)[number];

/** Approved freshness budget default (D6-OD-3: 30 days). */
export const D6_INVENTORY_FRESHNESS_DAYS_DEFAULT = 30;

/** Approved stale-policy default (D6-OD-3: warn + flag). */
export const D6_STALE_POLICY_DEFAULT: D6StalePolicy = "warn";

/**
 * GitHub login syntax (the spec does not fix a regex; this is GitHub's
 * documented username rule: 1–39 chars, alphanumerics and single interior
 * hyphens, no leading/trailing hyphen). Validation of *authorization*
 * (owner status) is not possible from syntax — the allowlist content is
 * an owner decision (D6-OD-14) supplied by configuration.
 */
const GITHUB_LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

export type ConfigErrorKind =
  "required-missing" | "invalid" | "owner-outstanding-missing" | "owner-outstanding-invalid";

export interface D6ConfigError {
  /** The offending environment variable (or "config" for cross-variable errors). */
  variable: string;
  kind: ConfigErrorKind;
  message: string;
}

/**
 * Fully validated D6 configuration. Construction is the only path in;
 * every field has been validated before an object of this type exists.
 */
export interface D6Config {
  cluster: D6Cluster;
  /** GraveVault program id (§10.1) — PDA derivation root; must match inventory scope. */
  gravevaultProgramId: string;
  /** Optional AMM cross-check pin (§10.2) — NEVER used for derivation or owner checks. */
  expectedAmmProgramId: string | null;
  poolAddress: string;
  lpMint: string;
  rpcPrimaryUrl: URL;
  rpcSecondaryUrl: URL | null;
  /** D6-OD-14 allowlist (owner-supplied). Empty is impossible: fail-closed at load. */
  approverAllowlist: readonly string[];
  /** Inventory file path (repo-relative), OD-1 "repo file" storage. */
  inventoryPath: string;
  /** Owner-pinned SHA-256 digest of the approved inventory canonical bytes (OD-1 digest-referenced). */
  inventoryDigest: string | null;
  /** GitHub `owner/repo` coordinates the inventory commit is verified in. */
  inventoryGithubRepo: string | null;
  /** Approved freshness budget in days (D6-OD-3). */
  inventoryFreshnessDays: number;
  /** Approved stale policy (D6-OD-3: warn default; halt configurable). */
  stalePolicy: D6StalePolicy;
}

export type D6ConfigLoadResult =
  { ok: true; config: D6Config } | { ok: false; errors: readonly D6ConfigError[] };

function fail(variable: string, kind: ConfigErrorKind, message: string): D6ConfigError {
  return { variable, kind, message };
}

/**
 * Variables whose *value* can only come from the owner. When they are
 * absent the load fails closed AND the error is tagged so the operator
 * knows this is not fixable by engineering (the value must not be
 * invented — D6-OD-14, OD-1 digest-referenced storage, §7.2).
 */
const OWNER_OUTSTANDING_VARIABLES = new Set([
  "GY_D6_APPROVER_ALLOWLIST",
  "GY_D6_INVENTORY_DIGEST",
  "GY_D6_INVENTORY_GITHUB_REPO",
]);

function classify(variable: string, present: boolean, invalid: boolean): ConfigErrorKind {
  const outstanding = OWNER_OUTSTANDING_VARIABLES.has(variable);
  if (!present) return outstanding ? "owner-outstanding-missing" : "required-missing";
  return invalid ? (outstanding ? "owner-outstanding-invalid" : "invalid") : "invalid";
}

function parseBase58_32(
  env: Record<string, string | undefined>,
  variable: string,
  errors: D6ConfigError[],
): string | null {
  const raw = env[variable];
  if (raw === undefined || raw === "") {
    errors.push(
      fail(
        variable,
        classify(variable, false, false),
        "required: set it to the owner-approved value (no default exists)",
      ),
    );
    return null;
  }
  if (!isBase58_32Bytes(raw)) {
    errors.push(
      fail(variable, "invalid", "must be a base58 string that decodes to exactly 32 bytes"),
    );
    return null;
  }
  return raw;
}

function parseHttpsUrl(
  env: Record<string, string | undefined>,
  variable: string,
  required: boolean,
  errors: D6ConfigError[],
): URL | null {
  const raw = env[variable];
  if (raw === undefined || raw === "") {
    if (required) {
      errors.push(
        fail(
          variable,
          "required-missing",
          "required: an absolute HTTPS RPC endpoint (no devnet public default exists for the monitor)",
        ),
      );
    }
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    errors.push(fail(variable, "invalid", "must be an absolute URL"));
    return null;
  }
  if (url.protocol !== "https:") {
    errors.push(
      fail(variable, "invalid", "must use HTTPS (plaintext HTTP endpoints are rejected)"),
    );
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    errors.push(
      fail(variable, "invalid", "must not embed credentials (user:pass@ URLs are rejected)"),
    );
    return null;
  }
  return url;
}

/**
 * Validate and load the D6 configuration from an environment-like record.
 * Returns `ok: false` with every error found (never throws for config
 * problems, never substitutes defaults for missing required values).
 */
export function loadD6Config(env: Record<string, string | undefined>): D6ConfigLoadResult {
  const errors: D6ConfigError[] = [];

  // GY_D6_CLUSTER (§10.3): must match a checked-in genesis-hash table entry
  // (devnet | mainnet-beta); unset ⇒ fail closed.
  const clusterRaw = env.GY_D6_CLUSTER;
  let cluster: D6Cluster | null = null;
  if (clusterRaw === undefined || clusterRaw === "") {
    errors.push(
      fail(
        "GY_D6_CLUSTER",
        "required-missing",
        "required: expected cluster (devnet | mainnet-beta); unset ⇒ fail closed",
      ),
    );
  } else if (!(D6_CLUSTERS as readonly string[]).includes(clusterRaw)) {
    errors.push(fail("GY_D6_CLUSTER", "invalid", `must be one of: ${D6_CLUSTERS.join(" | ")}`));
  } else {
    cluster = clusterRaw as D6Cluster;
  }

  // Both program-id variables (§10.1/§10.2). GraveVault is required; the
  // AMM pin is optional but validated whenever present. The two are
  // DISTINCT identities with DISTINCT sources — conflation is rejected
  // here as well as at the inventory layer (§7.3, §10.4).
  const gravevaultProgramId = parseBase58_32(env, "GY_D6_GRAVEVAULT_PROGRAM_ID", errors);
  const ammRaw = env.GY_D6_EXPECTED_AMM_PROGRAM_ID;
  let expectedAmmProgramId: string | null = null;
  if (ammRaw !== undefined && ammRaw !== "") {
    if (!isBase58_32Bytes(ammRaw)) {
      errors.push(
        fail(
          "GY_D6_EXPECTED_AMM_PROGRAM_ID",
          "invalid",
          "must be a base58 string that decodes to exactly 32 bytes",
        ),
      );
    } else {
      expectedAmmProgramId = ammRaw;
    }
  }
  if (
    gravevaultProgramId !== null &&
    expectedAmmProgramId !== null &&
    gravevaultProgramId === expectedAmmProgramId
  ) {
    errors.push(
      fail(
        "GY_D6_EXPECTED_AMM_PROGRAM_ID",
        "invalid",
        "must be distinct from GY_D6_GRAVEVAULT_PROGRAM_ID: GraveVault (derivation root) and AMM (registry data field) are distinct identities (§10.1/§10.2)",
      ),
    );
  }

  const poolAddress = parseBase58_32(env, "GY_D6_POOL_ADDRESS", errors);
  const lpMint = parseBase58_32(env, "GY_D6_LP_MINT", errors);

  const rpcPrimaryUrl = parseHttpsUrl(env, "GY_D6_RPC_PRIMARY_URL", true, errors);
  const rpcSecondaryUrl = parseHttpsUrl(env, "GY_D6_RPC_SECONDARY_URL", false, errors);

  // GY_D6_APPROVER_ALLOWLIST (D6-OD-14): comma-separated GitHub logins of
  // owner accounts. Absent/empty/invalid ⇒ fail closed. Engineering
  // accounts must not appear on the allowlist — enforcement of that
  // constraint is part of the owner decision itself; the loader never
  // presumes any account (including accounts that authored prior PRs) is
  // an owner.
  const allowlistRaw = env.GY_D6_APPROVER_ALLOWLIST;
  let approverAllowlist: string[] | null = null;
  if (allowlistRaw === undefined || allowlistRaw.trim() === "") {
    errors.push(
      fail(
        "GY_D6_APPROVER_ALLOWLIST",
        "owner-outstanding-missing",
        "owner-supplied value not yet provided (D6-OD-14): comma-separated GitHub logins of owner accounts authorized to approve inventory commits; engineering accounts excluded. Inventory verification fails closed until the owner supplies this",
      ),
    );
  } else {
    const entries = allowlistRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== "");
    if (entries.length === 0) {
      errors.push(
        fail(
          "GY_D6_APPROVER_ALLOWLIST",
          "owner-outstanding-invalid",
          "allowlist must contain at least one GitHub login (empty ⇒ fail closed)",
        ),
      );
    } else {
      const bad = entries.filter((s) => !GITHUB_LOGIN_PATTERN.test(s));
      if (bad.length > 0) {
        errors.push(
          fail(
            "GY_D6_APPROVER_ALLOWLIST",
            "owner-outstanding-invalid",
            `not valid GitHub login(s): ${bad.join(", ")}`,
          ),
        );
      } else {
        approverAllowlist = entries;
      }
    }
  }

  // Inventory location (OD-1: repo file). Path has a documented default;
  // it is a location, not an owner-supplied *value*.
  const inventoryPathRaw = env.GY_D6_INVENTORY_PATH;
  const inventoryPath =
    inventoryPathRaw === undefined || inventoryPathRaw === ""
      ? "config/d6/salvor-inventory.v1.json"
      : inventoryPathRaw;
  if (inventoryPath.includes("..")) {
    errors.push(
      fail("GY_D6_INVENTORY_PATH", "invalid", "must not contain path traversal segments"),
    );
  }

  // Pinned digest (OD-1 digest-referenced storage; §7.2 step 3): 64 hex
  // chars. Owner-supplied; absent ⇒ fail closed with an owner-outstanding
  // error (verification cannot run without the pin).
  const digestRaw = env.GY_D6_INVENTORY_DIGEST;
  let inventoryDigest: string | null = null;
  if (digestRaw === undefined || digestRaw === "") {
    errors.push(
      fail(
        "GY_D6_INVENTORY_DIGEST",
        "owner-outstanding-missing",
        "owner-supplied value not yet provided (OD-1): SHA-256 hex digest of the approved inventory's canonical bytes; inventory verification fails closed until the owner supplies this",
      ),
    );
  } else if (!/^[0-9a-f]{64}$/i.test(digestRaw)) {
    errors.push(
      fail(
        "GY_D6_INVENTORY_DIGEST",
        "owner-outstanding-invalid",
        "must be a 64-character SHA-256 hex digest",
      ),
    );
  } else {
    inventoryDigest = digestRaw.toLowerCase();
  }

  // GitHub repo coordinates for commit verification (§7.2 step 3 "fetch the
  // commit that introduced the current inventory blob on main").
  const repoRaw = env.GY_D6_INVENTORY_GITHUB_REPO;
  let inventoryGithubRepo: string | null = null;
  if (repoRaw === undefined || repoRaw === "") {
    errors.push(
      fail(
        "GY_D6_INVENTORY_GITHUB_REPO",
        "owner-outstanding-missing",
        "owner-supplied value not yet provided: the GitHub `owner/repo` whose `main` branch carries the owner-verified inventory commit; inventory verification fails closed until the owner supplies this",
      ),
    );
  } else if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoRaw)) {
    errors.push(
      fail("GY_D6_INVENTORY_GITHUB_REPO", "owner-outstanding-invalid", "must be `owner/repo`"),
    );
  } else {
    inventoryGithubRepo = repoRaw;
  }

  // Freshness budget (D6-OD-3: approved default 30 days; warn+flag, halt
  // configurable). These defaults are owner-approved policy, not
  // inventions; explicit overrides are validated and must stay in bounds.
  const freshnessRaw = env.GY_D6_INVENTORY_FRESHNESS_DAYS;
  let inventoryFreshnessDays = D6_INVENTORY_FRESHNESS_DAYS_DEFAULT;
  if (freshnessRaw !== undefined && freshnessRaw !== "") {
    const n = Number(freshnessRaw);
    if (!Number.isInteger(n) || n < 1 || n > 3650) {
      errors.push(
        fail(
          "GY_D6_INVENTORY_FRESHNESS_DAYS",
          "invalid",
          "must be an integer between 1 and 3650 (days)",
        ),
      );
    } else {
      inventoryFreshnessDays = n;
    }
  }

  const staleRaw = env.GY_D6_STALE_POLICY;
  let stalePolicy = D6_STALE_POLICY_DEFAULT;
  if (staleRaw !== undefined && staleRaw !== "") {
    if (!(D6_STALE_POLICIES as readonly string[]).includes(staleRaw)) {
      errors.push(
        fail("GY_D6_STALE_POLICY", "invalid", `must be one of: ${D6_STALE_POLICIES.join(" | ")}`),
      );
    } else {
      stalePolicy = staleRaw as D6StalePolicy;
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  // The remaining required values are non-null by the validation above.
  return {
    ok: true,
    config: {
      cluster: cluster as D6Cluster,
      gravevaultProgramId: gravevaultProgramId as string,
      expectedAmmProgramId,
      poolAddress: poolAddress as string,
      lpMint: lpMint as string,
      rpcPrimaryUrl: rpcPrimaryUrl as URL,
      rpcSecondaryUrl,
      approverAllowlist: approverAllowlist as readonly string[],
      inventoryPath,
      inventoryDigest,
      inventoryGithubRepo,
      inventoryFreshnessDays,
      stalePolicy,
    },
  };
}
