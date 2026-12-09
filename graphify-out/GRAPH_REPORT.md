# Graph Report - salvor-bots  (2026-12-09)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1866 nodes · 3869 edges · 81 communities (72 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 68 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8a869853`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80

## God Nodes (most connected - your core abstractions)
1. `ExecutionPipeline` - 36 edges
2. `buildWorld()` - 31 edges
3. `GraveYieldClient` - 28 edges
4. `InMemoryFleetStore` - 25 edges
5. `FleetEventSink` - 23 edges
6. `FleetMonitor` - 21 edges
7. `FakeConnection` - 20 edges
8. `FakeConnection` - 20 edges
9. `FleetStore` - 20 edges
10. `MemoryEventSink` - 20 edges

## Surprising Connections (you probably didn't know these)
- `MonitorOptions` --references--> `FleetEventSink`  [EXTRACTED]
  monitor/src/monitor.ts → fleet-core/src/events.ts
- `@graveyield/fleet-core@workspace:*` --declares--> `@graveyield/fleet-core`  [EXTRACTED]
  conservative/package.json → sniper/package.json
- `@graveyield/sdk@workspace:*` --declares--> `@graveyield/sdk`  [EXTRACTED]
  conservative/package.json → scout/package.json
- `@solana/spl-token@^0.4.6` --declares--> `@solana/spl-token`  [EXTRACTED]
  conservative/package.json → package.json
- `@solana/web3.js@^3.1.1` --declares--> `@solana/web3.js`  [EXTRACTED]
  conservative/package.json → package.json

## Import Cycles
- None detected.

## Communities (81 total, 9 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (46): installedPool(), derivedKey(), encodeAmmInfo(), encodeAnchor(), encodeCert(), encodeLaunchPriceAccount(), encodeMint(), encodeScannerConfig() (+38 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (52): assertHex32(), bigintEqual(), BS58_DECODE(), CLAIMS_ARTIFACT_FORMAT_VERSION, ClaimsArtifactJson, ClaimsSnapshotterError, compareOwnerBytes(), DEFAULT_MAX_ARTIFACT_BYTES (+44 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (34): CONSERVATIVE_TUNABLES, ConservativeSalvor, certificationReadyEnvelope(), makeBot(), NOW(), NOW_SEC, salvageableEnvelope(), DEFAULT_RISK_CAPS (+26 more)

### Community 3 - "Community 3"
Cohesion: 0.09
Nodes (27): ConservativeConfig, ConservativeOptions, ExperimentalConfig, ExperimentalOptions, RiskCaps, OpportunityEnvelope, FleetEventSink, AttestationSource (+19 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (30): deliveryIdOf(), describeEnvelope(), FleetCluster, FleetOpportunityIdentity, OPPORTUNITY_ENVELOPE_VERSION, opportunityKey(), OpportunityKind, OpportunityProvenance (+22 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (37): toRemainingAccounts(), revalidateOpportunity(), AUTHORITY, canonicalFixtureVaultSigner(), derivedKey(), encodeAmmInfo(), encodeAnchor(), encodeCert() (+29 more)

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (35): assertM1Sourcing(), assertM1SourcingForPool(), base58OrNull(), evaluateM1Sourcing(), isParsedPool(), M1SourcingAccepted, M1SourcingError, M1SourcingInput (+27 more)

### Community 7 - "Community 7"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 8 - "Community 8"
Cohesion: 0.06
Nodes (38): @solana/spl-token@^0.4.6, dependencies, bn.js@^5.2.1, @coral-xyz/anchor@^0.32.1, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1, description, devDependencies (+30 more)

### Community 9 - "Community 9"
Cohesion: 0.11
Nodes (26): DEVNET_SCANNER_PROGRAM_ID, DEVNET_VAULT_PROGRAM_ID, AUTHORITY, buildPool(), SCANNER_ID, uniquePublicKey(), VAULT_ID, encodeAmmInfo() (+18 more)

### Community 10 - "Community 10"
Cohesion: 0.10
Nodes (32): CLAIM_RECORD_SEED, claimRecordPda(), ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, eligibilityCertPda(), LAUNCH_PRICE_SEED, LP_HOLDER_POOL_SEED, lpHolderPoolVaultPda() (+24 more)

### Community 11 - "Community 11"
Cohesion: 0.14
Nodes (25): ALL_CRITERIA_MASK, CRITERION_EPOCH_CONFIRMED, CRITERION_INACTIVITY, CRITERION_LP_NOT_BURNED, CRITERION_MIN_TVL, CRITERION_NO_LOCK, CRITERION_PRICE_COLLAPSE, preFilterPool() (+17 more)

### Community 12 - "Community 12"
Cohesion: 0.06
Nodes (33): name, permissions, runs-on, steps, strategy, build-mode, language, jobs (+25 more)

### Community 13 - "Community 13"
Cohesion: 0.10
Nodes (10): ActivityIndexer, CandidateTracker, MIN_EPOCH_CONFIRMATION, MONITORABLE_STATES, monitorCandidate(), MonitorOutcome, composeSinks(), ScoutSalvor (+2 more)

### Community 14 - "Community 14"
Cohesion: 0.08
Nodes (29): CUR_INSTRUCTION_INDEX, DeriveLastSwapEvidenceOptions, deriveLastSwapEvidenceV4(), deriveLastSwapV4(), ED25519_HEADER_LEN, fetchCandidateTx(), fetchRecentSlotHash(), fetchSlotHash() (+21 more)

### Community 15 - "Community 15"
Cohesion: 0.07
Nodes (30): dependencies, bn.js@^5.2.1, bs58@^6.0.0, @graveyield/fleet-core@workspace:*, @graveyield/sdk@workspace:*, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1, description (+22 more)

### Community 16 - "Community 16"
Cohesion: 0.07
Nodes (30): tweetnacl@^1.0.3, tweetnacl@^1.0.3, dependencies, bn.js@^5.2.1, bs58@^6.0.0, @graveyield/sdk@workspace:*, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1 (+22 more)

### Community 17 - "Community 17"
Cohesion: 0.12
Nodes (26): assertDiscriminator(), ClaimRecord, decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+18 more)

### Community 18 - "Community 18"
Cohesion: 0.07
Nodes (29): @graveyield/sdk@workspace:*, bin, graveyield-scout, dependencies, bs58@^6.0.0, @graveyield/sdk@workspace:*, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1 (+21 more)

### Community 19 - "Community 19"
Cohesion: 0.13
Nodes (21): CertifyAndSalvageIxs, ClaimLpProceedsInput, EvaluatePoolOutcome, Phase1Input, RecordLaunchPriceInput, LastSwapDerivation, LaunchPriceDerivation, buildPriorityFeePolicy() (+13 more)

### Community 20 - "Community 20"
Cohesion: 0.13
Nodes (14): EconomicEstimate, FailureClass, defaultTxSender(), PipelineOutcome, PreparedTransaction, SalvageContext, TxSender, planFees() (+6 more)

### Community 21 - "Community 21"
Cohesion: 0.08
Nodes (28): classifySwapCandidate(), NotEconomicSwapReason, RAYDIUM_V4_ADMIN_TAGS, RAYDIUM_V4_INITIALIZATION_TAGS, RAYDIUM_V4_LIQUIDITY_TAGS, RAYDIUM_V4_REMOVED_TAGS, RAYDIUM_V4_SWAP_TAG_NAMES, RAYDIUM_V4_SWAP_TAGS (+20 more)

### Community 22 - "Community 22"
Cohesion: 0.08
Nodes (27): dependencies, bn.js@^5.2.1, bs58@^6.0.0, @graveyield/fleet-core@workspace:*, @graveyield/sdk@workspace:*, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1, tweetnacl@^1.0.3 (+19 more)

### Community 23 - "Community 23"
Cohesion: 0.10
Nodes (22): isBase58_32Bytes(), classify(), ConfigErrorKind, D6_CLUSTERS, D6_INVENTORY_FRESHNESS_DAYS_DEFAULT, D6_STALE_POLICIES, D6_STALE_POLICY_DEFAULT, D6Cluster (+14 more)

### Community 24 - "Community 24"
Cohesion: 0.09
Nodes (26): @solana/web3.js@^3.1.1, bin, graveyield-fleet, dependencies, bn.js@^5.2.1, @graveyield/fleet-core@workspace:*, @graveyield/monitor@workspace:*, @graveyield/scout@workspace:* (+18 more)

### Community 25 - "Community 25"
Cohesion: 0.10
Nodes (27): devDependencies, @types/bn.js@^5.1.5, @types/node@^24.0.0, typescript@^5.6.0, devDependencies, @types/bn.js@^5.1.5, @types/node@^24.0.0, typescript@^5.6.0 (+19 more)

### Community 26 - "Community 26"
Cohesion: 0.08
Nodes (26): dependencies, bn.js@^5.2.1, bs58@^6.0.0, @graveyield/fleet-core@workspace:*, @graveyield/sdk@workspace:*, @solana/spl-token@^0.4.6, @solana/web3.js@^3.1.1, description (+18 more)

### Community 27 - "Community 27"
Cohesion: 0.09
Nodes (24): dependencies, bn.js@^5.2.1, bs58@^6.0.0, @graveyield/fleet-core@workspace:*, description, tsx@^4.19.0, engines, node (+16 more)

### Community 28 - "Community 28"
Cohesion: 0.14
Nodes (9): out, ConsoleReportSink, JsonlFileReportSink, makeEvent(), MemoryReportSink, ReportSink, ScoutEvent, ScoutEventType (+1 more)

### Community 29 - "Community 29"
Cohesion: 0.08
Nodes (24): concurrency, cancel-in-progress, group, env, NODE_VERSION, jobs, verify, name (+16 more)

### Community 30 - "Community 30"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 31 - "Community 31"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 32 - "Community 32"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 33 - "Community 33"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 34 - "Community 34"
Cohesion: 0.10
Nodes (14): canonicalDigest(), D6ApprovingReview, AMM, CommitSpec, configWith(), doc(), fakeSource(), GV (+6 more)

### Community 35 - "Community 35"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 36 - "Community 36"
Cohesion: 0.34
Nodes (20): writer(), buildClaimLpProceedsIx(), buildEvaluatePoolPhase1Ix(), buildEvaluatePoolPhase2Ix(), buildInvalidateAnchorIx(), buildRecordLaunchPriceIx(), buildScannerEmergencyPauseIx(), buildScannerInitializeIx() (+12 more)

### Community 37 - "Community 37"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 38 - "Community 38"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 39 - "Community 39"
Cohesion: 0.09
Nodes (22): compilerOptions, declaration, declarationMap, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+14 more)

### Community 40 - "Community 40"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 41 - "Community 41"
Cohesion: 0.12
Nodes (15): FleetEventType, makeEvent(), encodeSalvageReceipt(), EventSource, MonitorConfig, MonitorOptions, ObservedOpportunity, Reconciliation (+7 more)

### Community 42 - "Community 42"
Cohesion: 0.17
Nodes (10): compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof(), entry(), pk() (+2 more)

### Community 43 - "Community 43"
Cohesion: 0.13
Nodes (5): AlertSeverity, AlertSink, ConsoleAlertSink, JsonlAlertSink, WebhookAlertSink

### Community 44 - "Community 44"
Cohesion: 0.14
Nodes (19): base58To32Bytes(), ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+11 more)

### Community 45 - "Community 45"
Cohesion: 0.18
Nodes (9): ScannerProtocolConfig, VaultProtocolConfig, buildCertifyAndSalvage(), CertifyAndSalvageInput, CertifyAndSalvageOutput, GraveYieldClient, Phase2Input, SalvagePoolIxInput (+1 more)

### Community 46 - "Community 46"
Cohesion: 0.13
Nodes (16): estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, EstimatorPositionInputs, EstimatorRouteInputs, memecoinSideOf(), reject() (+8 more)

### Community 47 - "Community 47"
Cohesion: 0.14
Nodes (11): validateRouteForSalvage(), fakeRouteQuote(), JupiterV6RouteAdapter, RouteError, RouteQuoteRequest, MEME, mockFetch(), REQ (+3 more)

### Community 48 - "Community 48"
Cohesion: 0.14
Nodes (8): ComponentStatus, deriveReportedStatus(), HealthComponent, HealthComponentReport, HealthRegistry, HealthSnapshot, overallStatus(), ReportedStatus

### Community 49 - "Community 49"
Cohesion: 0.22
Nodes (16): ScoutConfig, PreFilterThresholds, ScoutOptions, SUBMISSION_STATES, assembleAttestedTransaction(), buildPhase1Transaction(), buildRecordLaunchPriceTransaction(), charterGuardedComputeIxs() (+8 more)

### Community 50 - "Community 50"
Cohesion: 0.16
Nodes (11): SnapshotterRequest, FIXED_SLOT, healthyRouteAdapter(), makePipeline(), NOW(), NOW_SEC, policy(), RecordingAttestationSource (+3 more)

### Community 51 - "Community 51"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 52 - "Community 52"
Cohesion: 0.14
Nodes (13): D6InventoryParseResult, assertUsableForObservation(), D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6InventoryVersionRecord, InventoryApproved, InventoryRejection (+5 more)

### Community 53 - "Community 53"
Cohesion: 0.12
Nodes (14): ATTESTATION_MSG_LEN, buildAttestationMessage(), ED25519_PROGRAM_ID, IX_DATA_MSG_OFFSET, parseAttestationMessage(), PRECOMPILE_MIN_LEN, PRECOMPILE_PK_OFFSET, PRECOMPILE_SIG_OFFSET (+6 more)

### Community 55 - "Community 55"
Cohesion: 0.18
Nodes (12): buildEd25519VerifyInstruction(), buildLaunchPriceEd25519VerifyInstruction(), buildLaunchPriceMessage(), deriveLaunchPriceV4(), LAUNCH_PRICE_IX_MIN_LEN, LAUNCH_PRICE_MSG_LEN, LAUNCH_PRICE_MSG_OFFSET, LaunchPriceAttestation (+4 more)

### Community 56 - "Community 56"
Cohesion: 0.26
Nodes (8): JsonlEventSink, composeAlertSinks(), FleetOpsConfig, loadFleetOpsConfig(), main(), parseArgs(), positiveInt(), wireFleet()

### Community 58 - "Community 58"
Cohesion: 0.26
Nodes (7): Alert, FleetRunner, cycleResult(), Harness, harness(), MonitorDiagnostic, ScoutCycleResult

### Community 59 - "Community 59"
Cohesion: 0.14
Nodes (11): canonicalJsonBytes(), canonicalize(), D6_COMPLETENESS_ATTESTATION_TEXT, D6InventoryDocument, INVENTORY_SCHEMA_ID, AMM, GV, MINT (+3 more)

### Community 61 - "Community 61"
Cohesion: 0.19
Nodes (9): classifyEvaluation(), EvaluationCheck, EvaluationVerdict, HARD_FAIL_CRITERIA, SOFT_FAIL_CRITERIA, cleanCheck, check(), outcome() (+1 more)

### Community 64 - "Community 64"
Cohesion: 0.17
Nodes (12): @solana/web3.js, cross-spawn, minimatch, @solana/web3.js, stream-json, toml, uuid, ws (+4 more)

### Community 66 - "Community 66"
Cohesion: 0.31
Nodes (9): AMM_INFO_OFFSETS, DerivedV4Accounts, deriveV4CpiAccounts(), fetchAccount(), MARKET_STATE_OFFSETS, MissingAccountsError, readPubkey(), readU64LE() (+1 more)

### Community 67 - "Community 67"
Cohesion: 0.31
Nodes (9): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta, SdkSimulationResult, simulateAndDecode() (+1 more)

### Community 68 - "Community 68"
Cohesion: 0.33
Nodes (5): createGitHubOwnerCommitSource(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 69 - "Community 69"
Cohesion: 0.22
Nodes (4): DiscoveredPool, RaydiumV4Source, scannerProgramId, vaultProgramId

### Community 70 - "Community 70"
Cohesion: 0.36
Nodes (7): main(), loadScoutConfig(), parseBigint(), parseIntEnv(), resolveDryRun(), SCOUT_SPEC_DEFAULTS, buildScout()

### Community 71 - "Community 71"
Cohesion: 0.36
Nodes (6): assertLen(), decodeBase58(), keypairFromBytes(), loadOracleIdentity(), loadSalvorKeypair(), toSecretKey64()

### Community 72 - "Community 72"
Cohesion: 0.36
Nodes (5): AccountDisc, accountDiscriminator(), globalDiscriminator(), ScannerIx, VaultIx

### Community 73 - "Community 73"
Cohesion: 0.29
Nodes (4): AlertManager, DIAGNOSTIC_SEVERITY, FleetRunnerOptions, stringifyDetail()

### Community 74 - "Community 74"
Cohesion: 0.25
Nodes (8): scripts, build, clean, fmt:ts, fmt:ts:check, lint, test, typecheck

### Community 75 - "Community 75"
Cohesion: 0.33
Nodes (5): ALPHABET_INDEX, decodeBase58(), decodeInstructionData(), collectV4Hits(), scan()

### Community 76 - "Community 76"
Cohesion: 0.33
Nodes (6): scripts, build, clean, start, test, typecheck

### Community 79 - "Community 79"
Cohesion: 0.50
Nodes (3): printWidth, tabWidth, trailingComma

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CandidateQueue` connect `Community 62` to `Community 49`, `Community 11`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.053994732221246705 - nodes in this community are weakly interconnected._
- **Why does `GraveYieldClient` connect `Community 45` to `Community 6`, `Community 9`, `Community 42`, `Community 17`, `Community 19`, `Community 53`, `Community 55`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05454545454545454 - nodes in this community are weakly interconnected._
- **Why does `SnapshotMerkleTree` connect `Community 42` to `Community 19`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08181818181818182 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.09294199860237597 - nodes in this community are weakly interconnected._