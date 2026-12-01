#!/usr/bin/env python3
"""GY-D6-SPEC-002 v1.12-draft -> v1.13-draft surgical revision assembler.

Registers owner decision D6-OD-34 (existing D6-0 commit attribution, recorded in
GY-D6-ODR-001 v1.1 section 9) in the v1.12-draft implementation specification's
section 20 register, per the register-consistency requirement of the record's
section 8 / 9.3(5).

Design guarantees:
- Every edit anchor is asserted to occur EXACTLY ONCE in the source document
  (or, for line-scan anchors, to match EXACTLY ONE line).
- All 33 existing register rows (D6-OD-1 ... D6-OD-33) are verified
  byte-identical in the output.
- The output is written atomically (only after every assertion passes).
- No other content is touched; the revision adds only the documented
  v1.13 changes (header/revision control, new section 4.13, one new register
  row, section 20.1/20.2 notes, Appendix A companion reference, Appendix B.13,
  end-of-document line).

Run from the repository root:  python3 docs/specs/apply_v1_13_revision.py
"""

import hashlib
import re
import sys
from pathlib import Path

SRC = Path("docs/specs/D6_Implementation_Specification_v1_12_draft.md")
DST = Path("docs/specs/D6_Implementation_Specification_v1_13_draft.md")

# ---------------------------------------------------------------------------
# Edit definitions: (anchor, replacement) applied with exact-once assertions.
# ---------------------------------------------------------------------------

E_DOC_ID = (
    "**Document ID:** GY-D6-SPEC-002 **v1.12-draft**",
    "**Document ID:** GY-D6-SPEC-002 **v1.13-draft**",
)

E_SUPERSEDES = (
    "**Supersedes:** GY-D6-SPEC-002 v1.11-draft (2026-12-01) — revised to record",
    "**Supersedes:** GY-D6-SPEC-002 v1.12-draft (2026-12-01) — revised to register the owner's decision **D6-OD-34** (existing D6-0 commit attribution, recorded in GY-D6-ODR-001 v1.1 §9) in the §20 register and §20.2, completing the register-consistency requirement of GY-D6-ODR-001 §8 and §9.3(5) at this visible revision: an owner-governance / audit-trail decision only — no approved default of D6-OD-1…D6-OD-33 is changed; no rule, bound, evidence requirement, schema, or acceptance-test row is changed; D6-OD-14 is not amended; PR #12 remains open and unmerged; D5 operational acceptance remains pending; `GY_CLAIMS_ACTIONABILITY_GATE` remains off. **Historical v1.12 supersedes summary (retained for continuity):** GY-D6-SPEC-002 v1.11-draft (2026-12-01) — revised to record",
)

E_STILL_OPEN = (
    "are now **approved as defaults** (§20; canonical record GY-D6-ODR-001); what remains open is",
    "are now **approved as defaults** (§20; canonical record GY-D6-ODR-001), and the owner's additional decision **D6-OD-34** (existing D6-0 commit attribution — GY-D6-ODR-001 v1.1 §9) is registered in §20; what remains open is",
)

E_STATUS = (
    "**Status:** DRAFT — owner decisions D6-OD-1…33 approved as defaults (recorded in this revision); awaiting",
    "**Status:** DRAFT — owner decisions D6-OD-1…33 approved as defaults (recorded in v1.12) and owner decision D6-OD-34 registered in this revision (register consistency with GY-D6-ODR-001 v1.1); awaiting",
)

E_DATE = (
    "**Date:** 2026-12-01 (UTC+8)",
    "**Date:** 2026-12-01 (UTC+8); v1.13 revision 2026-12-02 (UTC+8)",
)

E_GOVERNING = (
    "**GY-D6-ODR-001 (canonical D6 owner-decision record, established in this revision — §20.2)**",
    "**GY-D6-ODR-001 v1.1 (canonical D6 owner-decision record, established in v1.12 and revised to v1.1 — §20.2)**",
)

E_REGISTER_HEADER = (
    "| ID | Decision | Approved default (v1.11's proposed value — owner-accepted v1.12) | Owner decision status (v1.12) |",
    "| ID | Decision | Approved default (v1.11's proposed value — owner-accepted v1.12) | Owner decision status (v1.12; D6-OD-34 v1.13) |",
)

E_S20_INTRO = (
    "The status column records the approval; the actual providers, accounts, destinations, credentials, mechanisms, and operational configuration it awaits are listed in §20.1.",
    "The status column records the approval; the actual providers, accounts, destinations, credentials, mechanisms, and operational configuration it awaits are listed in §20.1. v1.13: the register additionally carries **D6-OD-34** (§4.13) — the owner's authorization of the existing commit attribution of PR #12's seven D6-0 commits, recorded in GY-D6-ODR-001 v1.1 §9 — with status **Owner Approved — Attribution Accepted**; an owner-governance / audit-trail decision only, added by this revision with no D6-OD-1…33 row altered.",
)

E_S20_1 = (
    "To keep the project's true state readable, this section separates what is **decided policy** from what is still **unsupplied** — configuration values, evidence, and implementation. Nothing in the unsupplied columns may be reported as satisfied by the approval itself.",
    "To keep the project's true state readable, this section separates what is **decided policy** from what is still **unsupplied** — configuration values, evidence, and implementation. Nothing in the unsupplied columns may be reported as satisfied by the approval itself. v1.13 additionally registers D6-OD-34 (§4.13) as **Owner Approved — Attribution Accepted**: an owner-governance / audit-trail decision (existing D6-0 commit attribution) that creates no configuration value, no evidence obligation, and no implementation authorization beyond those already listed below.",
)

E_S202_HEADING = (
    "### 20.2 Canonical owner-decision record (GY-D6-ODR-001, established in this revision)",
    "### 20.2 Canonical owner-decision record (GY-D6-ODR-001, established in v1.12; revised to v1.1 and registered here in this revision)",
)

E_S202_BODY = (
    "It records all 33 decisions as **Owner Approved — Default Accepted** with the verbatim v1.11 defaults, the approved PostgreSQL + Arweave storage architecture with its safeguards, the outstanding supply/evidence items, and the preserved boundaries (OD-25/OD-33 independent; D5 pending; read-only scope). It is the single source of truth for owner-decision status:",
    "It records all 33 decisions as **Owner Approved — Default Accepted** with the verbatim v1.11 defaults, the approved PostgreSQL + Arweave storage architecture with its safeguards, the outstanding supply/evidence items, and the preserved boundaries (OD-25/OD-33 independent; D5 pending; read-only scope); its **v1.1 revision (2026-12-02)** additionally records **D6-OD-34** — the owner's authorization of the existing commit attribution of PR #12's seven D6-0 commits (§9) — which this revision registers in the §20 register above, completing the register-consistency requirement the two documents impose on each other (the record's §8 requires new owner decisions to enter through a new revision of both; §9.3(5) of the record recorded the interim state in which the record alone was the operative decision source pending this revision). It is the single source of truth for owner-decision status:",
)

E_S202_HISTORICAL = (
    "Historical specification versions (v1.0-draft … v1.11-draft) are preserved unchanged.",
    "Historical specification versions (v1.0-draft … v1.12-draft) are preserved unchanged.",
)

E_APPENDIX_A = (
    "GY-D6-ODR-001 — the canonical owner-decision record established by the v1.12 revision, maintained alongside the versioned specifications",
    "GY-D6-ODR-001 — the canonical owner-decision record established by the v1.12 revision and revised to v1.1 (2026-12-02) to record D6-OD-34 (§9), maintained alongside the versioned specifications",
)

E_END_LINE = (
    "*End of specification v1.12-draft — owner decisions D6-OD-1…33 approved as defaults (canonical record GY-D6-ODR-001); PostgreSQL + Arweave storage architecture adopted; D5 operational acceptance pending; awaiting implementation approval and the outstanding configuration/evidence supply (§20.1).",
    "*End of specification v1.13-draft — owner decisions D6-OD-1…33 approved as defaults and D6-OD-34 registered (canonical record GY-D6-ODR-001 v1.1; §9 for D6-OD-34); PostgreSQL + Arweave storage architecture adopted; D5 operational acceptance pending; awaiting implementation approval and the outstanding configuration/evidence supply (§20.1).",
)

REVISION_TABLE_ROW = "| v1.13-draft | Registers the owner's decision **D6-OD-34** (§4.13): the owner's authorization of the existing commit attribution of PR #12's seven D6-0 commits — recorded in GY-D6-ODR-001 v1.1 §9 and carried into the §20 register (D6-OD-1…33 preserved verbatim; D6-OD-14 not amended); the register-consistency revision required by GY-D6-ODR-001 §8/§9.3(5). Owner-governance / audit-trail decision only. No rule, bound, evidence requirement, schema, or acceptance-test row changed; no finding reopened; 250 acceptance tests unchanged, all `proposed`, nothing reported as passing; D5 operational acceptance remains **pending**; read-only monitoring scope unchanged; actionability gate off. Documentation only: no implementation, no application code, no migration, no live RPC, no transaction, no deployment, no D6 activation. Full change log: Appendix B.13; traceability: Appendix C; dispositions: Appendix D. |"

REGISTER_ROW_OD34 = "| D6-OD-34 | **Existing D6-0 commit attribution** (owner governance / audit trail; recorded 2026-12-02 in GY-D6-ODR-001 v1.1 §9; §4.13): the owner's authorization that the seven existing commits of PR #12 (\"D6-0: Add configuration and verifiable inventory contract\"; base `1436df9a9a41f892abeba9960d643bd1e80c9891`, head `ae3fd8b39f027abc912fddc6a72a82424eee4dc0`) **remain as they are** — no rewrite, rebase, squash, or amendment — as the work of the owner's authorized agent | Not applicable — this decision has no v1.11 proposed default and is recorded directly by the owner in GY-D6-ODR-001 v1.1 §9; the exact per-commit SHA/identity table is §9.1 of the record (four commits under `Z User <z@container>`, three under `GraveYield Engineering <engineering@graveyield.invalid>`; author and committer identical on each; none GitHub-linked; all seven unsigned) | **Owner Approved — Attribution Accepted** (v1.13; GY-D6-ODR-001 v1.1 §9): the owner accepts the existing provenance records for this agent-generated work — no cryptographic signing is claimed and no GitHub identity verification is claimed; **D6-OD-14 is not amended** (the approver allowlist for inventory commits remains owner-GitHub-account-only with engineering excluded — no approver right, allowlist entry, or inventory-commit authorization is granted to `Z User`, `GraveYield Engineering`, the owner's agent, or any other engineering identity; any future allowlist entry remains governed by D6-OD-14's own amendment procedure); scope is exactly the seven commits of PR #12's recorded head — no future commit and no other repository is covered; PR #12 remains open and unmerged; D5 operational acceptance remains pending; `GY_CLAIMS_ACTIONABILITY_GATE` remains off and blocked |"

S413 = """### 4.13 Owner decision D6-OD-34 registered — existing D6-0 commit attribution authorized (this revision, v1.13; canonical record GY-D6-ODR-001 v1.1 §9)

This revision is not a review-correction round and changes no normative rule of v1.12. It registers one new owner decision, **D6-OD-34**, recorded in the canonical owner-decision record **GY-D6-ODR-001 v1.1 §9** (2026-12-02, UTC+8): the owner has explicitly authorized the **seven existing commits of PR #12** ("D6-0: Add configuration and verifiable inventory contract", base `1436df9a9a41f892abeba9960d643bd1e80c9891`, head `ae3fd8b39f027abc912fddc6a72a82424eee4dc0`) to **remain as they are** — no rewrite, rebase, squash, or amendment — as the work of the owner's **authorized agent**, on whose repository implementation and Git operations the owner relies. This is an owner-governance and audit-trail decision only.

**Recorded provenance (verified against the GitHub API and the local repository before recording; GY-D6-ODR-001 v1.1 §9.1).** The seven commits carry the identical identity for author and committer: four under `Z User <z@container>` and three under `GraveYield Engineering <engineering@graveyield.invalid>`; GitHub reports no linked author or committer account for any of them, and all seven are unsigned (`verification.verified = false`, reason `unsigned`). The exact per-commit SHA/identity table is §9.1 of the record and is not duplicated here. The owner's acknowledgments recorded with the the decision (§9.2): the commits are not cryptographically signed; GitHub does not link their author or committer metadata to verified GitHub accounts; the authorization records acceptance of the existing provenance records for this agent-generated work and does not claim signing or GitHub identity verification.

**Boundaries preserved (GY-D6-ODR-001 v1.1 §9.3).** The decision authorizes nothing in code, no deployment, no activation, and no acceptance of any D6 stage. **D6-OD-14 is not amended**: the approver allowlist for inventory commits remains owner-GitHub-account-only with engineering excluded — no approver right, allowlist entry, or inventory-commit authorization is granted to `Z User`, `GraveYield Engineering`, the owner's agent, or any other engineering identity; any future allowlist entry remains governed by D6-OD-14's own amendment procedure. D6-OD-1 … D6-OD-33 are preserved verbatim; no rule, bound, evidence requirement, schema, or acceptance-test row of this specification is changed by this revision. PR #12 remains open and unmerged; D5 operational acceptance remains pending (§11.5, §20.1); `GY_CLAIMS_ACTIONABILITY_GATE` remains off and blocked.

**Register consistency.** The record's §8 requires the record and this specification's §20 register to stay consistent, with new owner decisions entering through a new revision of both documents. GY-D6-ODR-001 v1.1 §9.3(5) recorded the interim state in which §9 of the record was the operative decision source pending this revision; this revision adds the D6-OD-34 row to the §20 register (D6-OD-1 … D6-OD-33 rows byte-identical) and updates §20.2, completing that requirement.

**Documentation consequences of this revision (complete list):** header and revision control updated (Supersedes, Status, Date, Governing references, revision-control table, §20 register status-column header); this §4.13 added; §20 register gains the D6-OD-34 row; §20 register intro and §20.1 gain the D6-OD-34 registration note; §20.2 updated (record at v1.1, consistency completed, historical-preservation range extended to v1.12-draft); Appendix A's companion-record reference updated; Appendix B.13 added. Nothing else changes.

"""

APPENDIX_B13 = """### B.13 — Change log v1.12-draft → v1.13-draft (owner decision D6-OD-34 registered; register consistency with GY-D6-ODR-001 v1.1 completed)

| Change | Scope | Description | Rationale |
| --- | --- | --- | --- |
| D6-OD-34 registered | §20 register (new row), §4.13 (new), §20.2, GY-D6-ODR-001 v1.1 §9 | The owner's decision D6-OD-34 — authorization of the existing commit attribution of PR #12's seven D6-0 commits (no rewrite, rebase, squash, or amendment; work of the owner's authorized agent) — carried into the §20 register with status **Owner Approved — Attribution Accepted**; the exact per-commit SHA/identity table remains §9.1 of the record; the decision is owner-governance / audit-trail only and grants no approver right (D6-OD-14 not amended) | The owner's explicit authorization, recorded in GY-D6-ODR-001 v1.1 §9; the record's §8 requires the register to be kept consistent through a new revision of both documents |
| §20.2 consistency update | §20.2 | §20.2 updated: the canonical record is at v1.1; the interim register-consistency state recorded in the record's §9.3(5) is completed by this revision; the historical-preservation range extended to v1.12-draft | Register consistency per GY-D6-ODR-001 §8 |
| Companion-document references updated | Header (Supersedes, Governing references), §20.2, Appendix A; GY-D6-ODR-001 v1.1 (companion-specification reference and pre-merge revision note) | The specification's references to the canonical record updated to v1.1 (which records D6-OD-34 in §9); the record's companion-specification reference updated to v1.13-draft (which registers D6-OD-34) | The two documents must reference each other's current revisions |
| No normative change | Document-wide | No rule, bound, evidence requirement, schema, or acceptance-test row of v1.12 is changed; the D6-OD-1…33 register rows are byte-identical to v1.12; no finding reopened; 250 tests unchanged, all `proposed`; read-only monitoring scope unchanged; D5 pending unchanged; actionability gate off | Scope discipline — decision registration only |

"""

# Line-scan anchors (asserted to match exactly one line; insertion after that line).
S412_LAST_PARA_PREFIX = "**Documentation consequences of this revision (complete list):** header and revision control updated; this §4.12 added;"
S5_HEADING = "## 5. Current architecture and verified behavior"
REV12_ROW_PREFIX = "| v1.12-draft | Records the owner's decisions (§4.12):"
OD33_ROW_PREFIX = "| D6-OD-33 | "
B13_HEADING_ANCHOR = "## Appendix C — Traceability matrix (finding → section → requirement → acceptance test)"


def replace_once(text: str, old: str, new: str, label: str) -> str:
    n = text.count(old)
    assert n == 1, f"anchor {label!r} occurs {n} times (expected exactly 1)"
    return text.replace(old, new, 1)


def insert_after_line(text: str, line_prefix: str, inserted_block: str, label: str) -> str:
    lines = text.split("\n")
    hits = [i for i, ln in enumerate(lines) if ln.startswith(line_prefix)]
    assert len(hits) == 1, f"line anchor {label!r} matches {len(hits)} lines (expected exactly 1)"
    i = hits[0]
    lines.insert(i + 1, inserted_block.rstrip("\n"))
    return "\n".join(lines)


def insert_before_line(text: str, line_prefix: str, inserted_block: str, label: str) -> str:
    lines = text.split("\n")
    hits = [i for i, ln in enumerate(lines) if ln.startswith(line_prefix)]
    assert len(hits) == 1, f"line anchor {label!r} matches {len(hits)} lines (expected exactly 1)"
    i = hits[0]
    # Insert the block, then exactly one empty separator line before the anchor line.
    lines[i:i] = [inserted_block.rstrip("\n"), ""]
    return "\n".join(lines)


def register_row_lines(text: str):
    """Register rows: lines starting with '| D6-OD-<digits> | ' (the B.13 change-log
    row '| D6-OD-34 registered |' deliberately does not match)."""
    pat = re.compile(r"^\| D6-OD-\d+ \| ")
    return [ln for ln in text.split("\n") if pat.match(ln)]


def main() -> None:
    src = SRC.read_text(encoding="utf-8")
    t = src

    # Header / revision control
    t = replace_once(t, *E_DOC_ID, label="E_DOC_ID")
    t = replace_once(t, *E_SUPERSEDES, label="E_SUPERSEDES")
    t = replace_once(t, *E_STILL_OPEN, label="E_STILL_OPEN")
    t = replace_once(t, *E_STATUS, label="E_STATUS")
    t = replace_once(t, *E_DATE, label="E_DATE")
    t = replace_once(t, *E_GOVERNING, label="E_GOVERNING")

    # Revision-control table: insert the v1.13 row after the v1.12 row.
    t = insert_after_line(t, REV12_ROW_PREFIX, REVISION_TABLE_ROW, label="REV12_ROW")

    # New section 4.13, inserted after section 4.12's last paragraph, before section 5.
    t = insert_before_line(t, S5_HEADING, S413, label="S5_HEADING")

    # Section 20 register: header label, intro note, new D6-OD-34 row.
    t = replace_once(t, *E_REGISTER_HEADER, label="E_REGISTER_HEADER")
    t = replace_once(t, *E_S20_INTRO, label="E_S20_INTRO")
    t = insert_after_line(t, OD33_ROW_PREFIX, REGISTER_ROW_OD34, label="OD33_ROW")

    # Section 20.1 note and 20.2 updates.
    t = replace_once(t, *E_S20_1, label="E_S20_1")
    t = replace_once(t, *E_S202_HEADING, label="E_S202_HEADING")
    t = replace_once(t, *E_S202_BODY, label="E_S202_BODY")
    t = replace_once(t, *E_S202_HISTORICAL, label="E_S202_HISTORICAL")

    # Appendix A companion reference.
    t = replace_once(t, *E_APPENDIX_A, label="E_APPENDIX_A")

    # Appendix B.13, inserted after the B.12 table (before the Appendix C heading).
    t = insert_before_line(t, B13_HEADING_ANCHOR, APPENDIX_B13, label="B13_HEADING_ANCHOR")

    # End-of-document line.
    t = replace_once(t, *E_END_LINE, label="E_END_LINE")

    # ---- Preservation verification -----------------------------------------
    src_rows = register_row_lines(src)
    dst_rows = register_row_lines(t)
    assert len(src_rows) == 33, f"source register rows: {len(src_rows)} (expected 33)"
    assert len(dst_rows) == 34, f"output register rows: {len(dst_rows)} (expected 34)"
    for idx, (a, b) in enumerate(zip(src_rows, dst_rows), start=1):
        assert a == b, f"register row {idx} altered"
    assert dst_rows[33].startswith("| D6-OD-34 | "), "D6-OD-34 row not appended after D6-OD-33"

    # Every insertion present exactly once; no stray v1.13 self-references beyond the intended ones.
    assert t.count("v1.13-draft") >= 5, "v1.13-draft mentions missing"
    assert t.count("| D6-OD-34 |") == 1
    assert t.count("### 4.13 ") == 1
    assert t.count("### B.13 —") == 1
    assert t != src

    # ---- Write atomically ---------------------------------------------------
    data = t.encode("utf-8")
    sha256 = hashlib.sha256(data).hexdigest()
    blob = hashlib.sha1(b"blob %d\x00" % len(data) + data).hexdigest()
    DST.write_bytes(data)

    print(f"OK v1.13 assembled")
    print(f"bytes: {len(data)} (source {len(src.encode('utf-8'))})")
    print(f"sha256: {sha256}")
    print(f"git-blob-sha1: {blob}")
    print(f"register rows: 34 (33 byte-identical + D6-OD-34)")


if __name__ == "__main__":
    sys.exit(main())
