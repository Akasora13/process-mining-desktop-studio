# Changelog

All notable milestones and feature updates for **Kiln — Process Mining Desktop Studio** are documented in this file.

## Unreleased / Latest (`main`)

### Conformance Studio & Workspace Ergonomics (`67fa771`)
- Implemented strict Model Editor vs Audit View segregation, dual-perspective case verdicts, and off-baseline deviation overlays (`F36`).
- Converted Conformance Studio drawers (`Model Alignment Diagnostics`, `Case Audit Roster`, `SOP Declarative Rules`) and `RuleBuilderDrawer` into a true flex split-pane workspace with zero canvas backdrop fade/blur (`F37`).
- Added a responsive wrapping top HUD (Health Telemetry KPI strip + `Inspecting Case` pill) and centered Model Editor dock with `Save & Re-Audit` stay-in-editor retention.
- Improved `+ Add` hit-testing above SVG transition edges, node-only local draft adoption for `CASE EXTRA` activities, and temporary overlay cleanup on save.

### DuckDB Engine, Raw Data Forensics & BPMN XOR Replay (`dc71fc9`)
- Integrated embedded **DuckDB 1.2** (`src-tauri/src/duckdb_engine.rs`) for zero-IPC CSV ingestion, server-side SQL slicing, pagination, and 100k-event scaling benchmarks.
- Extended `.pms` project persistence to **Schema `2.1.0`** with dual-mode embedded JSON / external file-path (`external_path`) support for datasets exceeding 25 MB.
- Upgraded `RawDataViewerModal.tsx` with server-side paginated querying, conjunctive multi-column filtering, filtered CSV export, and 1-click forensic drill-down (`View Raw Data`) from Conformance Studio.
- Added BPMN 2.0 uncontrolled XOR-join/XOR-split Petri Net transitions (`src-tauri/src/bpmn.rs`) and automatic BPMN XML re-replay on baseline edits.
- Redesigned Conformance canvas overlays into a non-overlapping 4-quadrant HUD and added MIT `LICENSE` and repository metadata.

### Auto-Whitelist, Inspection Overlays & English Standardization (`5fbc071`)
- Added contextual 1-click auto-whitelist exemptions with optimistic UI updates, reactive re-audit, and `[Undo]` toast reversal.
- Added dynamic `Case Extra` canvas inspection overlays, emerald `START` / purple `END` badges, and full English UI standardization.

### BPMN 2.0 Ingestion, Petri Net Replay & Governance Suite (`9cc97cc`, `2474e7d`, `1982936`)
- Implemented native Rust BPMN 2.0 XML parsing (`quick-xml 0.37`) and Rozinat & van der Aalst Petri Net token replay with parallelism invariance.
- Added Human-in-the-Loop (HITL) baseline synthesis, Curated Whitelist modal, Baseline Version History & rollback, and printable A4 vector PDF audit reports.
- Created official Kiln branding assets (`kiln-logo.png`, `kiln-mark.png`, `banner.png`, and desktop icons) (`389b7fa`).

### Core Discovery, Conformance Studio & Adaptive Dual Theme (`d8208c4`, `947886e`, `1d6582b`)
- Built Dedicated Conformance Checking & SOP Audit Studio (`ConformanceStudio.tsx`) with multi-attribute conditional rules and conflict validation.
- Implemented Dominant Backbone graph simplification (0% Path island-free invariant & majority rework retention), 60 FPS SVG token simulation with auto canvas lock, multi-dimensional case slicing, and adaptive Light/Dark themes.
