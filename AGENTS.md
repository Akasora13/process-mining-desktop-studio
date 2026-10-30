# Process Mining Prototype - Workspace Guidelines

## 1. Tauri v2 & Toolchain Invariants
- Always ensure `@tauri-apps/cli` is present in `devDependencies` and `"tauri": "tauri"` is defined in `package.json` scripts.
- Prioritize native Rust implementation inside `src-tauri` for core data calculations to maintain zero external runtime dependencies.

## 2. Process Mining Engineering Invariants
- **Bottleneck Duration Metric:** Always prioritize **Median Duration** over Mean Duration as the primary metric for transition times due to extreme resilience against outlier pauses (weekends, off-hours).
- **Event Log Parser Robustness:** Any event log parser must support multi-delimiter auto-detection (comma, semicolon, tab, pipe), UTF-8 BOM stripping, leading blank lines skipping, and flexible timestamp formats (ISO, RFC 3339, 12h AM/PM, unix epoch, dot dates).
- **Graph Simplification Sliders:** Filter thresholds (Activity % and Path %) must sanitize non-finite inputs (`NaN`, `±Inf`) with fallback to 1.0.

## 3. UI & Licensing Guardrails
- **React Flow Attribution:** Do not hide attribution (`hideAttribution: true`) in `@xyflow/react` unless verified Pro license exists; keep the default attribution visible to maintain a 0-warning console.
- **Permissive Open Source Only:** Use only MIT, Apache-2.0, ISC, or BSD-licensed packages for personal/internal tools.

## 4. Multi-Worker Parallel Delegation Protocol
- Before spawning multiple coding agents in parallel:
  1. Define unified TypeScript types matching Rust Serde JSON.
  2. Assign disjoint, non-overlapping file sets to each worker to prevent race conditions.
  3. Formally record contracts in `docs/PRD - Process Mining Desktop Studio.md` and `docs/Architecture & Technical Design.md`.
