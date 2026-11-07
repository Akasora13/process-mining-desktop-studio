# TEST_INFRA.md — Conformance Checking & SOP Audit Studio Test Infrastructure

**Document Reference:** `TEST_INFRA.md`  
**Target Milestone:** Iteration 3 — Dedicated Conformance Checking & SOP Audit Studio  
**Author:** `test_writer_it3_e2e`  
**Date:** 2026-11-07  
**Test Harness Version:** 1.0.0  

---

## 1. Executive Summary & Test Architecture

The **Conformance Checking & SOP Audit Studio** introduces declarative process compliance verification into the Process Mining Desktop Studio. To ensure rock-solid stability, zero-regression guarantee, and mathematical precision, the E2E test infrastructure is architected as an **opaque-box, contract-driven test harness** capable of executing completely headless in pure TypeScript/Node.js environments without requiring an active Tauri native binary or browser UI.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                             Process Mining Studio E2E Test Runner                           │
│                                      (tests/runner.ts)                                      │
├──────────────────────────────────────────────────────────────┬──────────────────────────────┤
│               Core DFG & Canvas Test Suites                  │ Iteration 3 Conformance      │
│  - Tier 1: Core Process Mining DFG Discovery (F1 - F24)      │ Audit Test Suites            │
│  - Tier 2: Threshold & Slicing Boundaries                    │ (tests/conformance/runner.ts)│
│  - Tier 3: Pairwise Slicing & Variant Combinations           ├──────────────────────────────┤
│  - Tier 4: Real-World Order-to-Cash & Loan Datasets          │ 30 Tier 1 Feature Tests      │
│  - Tier 5: Adversarial Stress, Layout & Rework Invariants    │ 15 Tier 2 Boundary Tests     │
│                                                              │ 15 Tier 3 Combination Tests  │
│                                                              │ 16 Tier 4 Real-World Tests   │
│                                                              │ (76 Total Conformance Tests) │
└──────────────────────────────────────────────────────────────┴──────────────────────────────┘
```

---

## 2. Test File Layout & Inventory

All Conformance test artifacts are modularized under `tests/conformance/`:

| File | Purpose | Test Count | Key Coverage Areas |
|---|---|---|---|
| `tests/conformance/conformanceHarness.ts` | Test Engine, Contradiction Validator & Fixture Synthesizer | — | Pure TS evaluation engine, flexible contract normalizers, duration formatters, trace builder |
| `tests/conformance/tier1_feature_coverage.ts` | Tier 1: Declarative Rule Feature Coverage | 30 tests | 6 Directly Follows, 6 Eventually Follows, 6 Mandatory, 6 Forbidden, 6 SLA Max Duration |
| `tests/conformance/tier2_boundary_corner.ts` | Tier 2: Boundary & Corner Cases | 15 tests | Empty logs, 0 rules, cyclic loops, duplicate events, negative/zero SLA, simultaneous timestamps, extreme violations clamp |
| `tests/conformance/tier3_cross_feature.ts` | Tier 3: Cross-Feature Combinations | 15 tests | Pairwise interactions, contradiction detection, non-blocking execution, rule toggling, compound failure, golden path |
| `tests/conformance/tier4_real_world_scenarios.ts` | Tier 4: Real-World Business Scenarios | 16 tests | Banking Loan Approval SOP, Procure-to-Pay (P2P) Anti-Maverick, ITIL Incident Management SLA |
| `tests/conformance/runner.ts` | Dedicated Conformance Test Runner | 76 tests | Standalone runner executing all 4 Conformance Tiers |
| `tests/runner.ts` | Master Project Test Runner | 384 tests | Comprehensive studio test runner wiring all 308 legacy + 76 conformance tests |

---

## 3. Feature Inventory & Verification Mapping

| Feature ID | Feature Name | Test Identifier | Verification Assertions |
|---|---|---|---|
| **F-CONF-01** | **Directly Follows Rule ($A \rightarrow B$)** | `T1.1.1` – `T1.1.6` | Immediate successor compliance, intervening activity violation, terminal event violation, vacuous satisfaction on absent source, self-loop handling |
| **F-CONF-02** | **Eventually Follows Rule ($A \dots\rightarrow B$)** | `T1.2.1` – `T1.2.6` | Precedence compliance ($A$ before $B$), target before source violation, target without source violation, source without target violation, multiple occurrences |
| **F-CONF-03** | **Mandatory Existence Rule ($\text{count}(A) \ge 1$)** | `T1.3.1` – `T1.3.6` | Presence satisfaction, absence violation, multiple occurrences, custom `minOccurrences` threshold, single-event trace, disabled toggle |
| **F-CONF-04** | **Forbidden Activity Rule ($\text{count}(A) = 0$)** | `T1.4.1` – `T1.4.6` | Absence satisfaction, single occurrence violation, multi-occurrence violations count, step indexing, timestamp attribution, disabled toggle |
| **F-CONF-05** | **SLA Max Duration Rule ($\Delta t \le T_{\text{max}}$)** | `T1.5.1` – `T1.5.6` | Within SLA compliance, SLA exceeded warning violation, total case lead-time SLA, inapplicable SLA, incomplete transition handling |
| **F-CONF-06** | **Zero-Baseline & Empty State Invariants** | `T2.1` – `T2.3` | Empty event log (0 cases) evaluates safely without divide-by-zero ($F = 1.0$), 0 rules configured evaluates to 100% fitness, disabled rules yield 0 active rules |
| **F-CONF-07** | **Cyclic Loops & Trace Stress** | `T2.5` – `T2.7` | Infinite cyclic loops ($A \to B \to A \to B$) evaluate without stack overflow, deviation in cycle flagged at exact step, ping-pong oscillation counts all violations |
| **F-CONF-08** | **Non-Blocking Contradiction Validator** | `T3.4` – `T3.7`, `T3.14` | Mandatory vs Forbidden detected, Directly Follows with Forbidden target detected, conflicting successors detected, non-blocking execution guarantee (audit proceeds) |
| **F-CONF-09** | **Global Fitness Score Harmonization** | `T2.10`, `T2.14`, `T3.11` | $\text{Overall Fitness} = 1 - \frac{\sum v_c}{N \times R}$, strictly clamped to $[0.0, 1.0]$, macro overall fitness equals arithmetic mean of Case Audit Roster fitness scores |
| **F-CONF-10** | **Loan Approval SOP Audit** | `T4.1.1` – `T4.1.6` | Happy-path 36h loan, regulatory breach (skipping credit check), process deviation, officer underwriting bypass, 72h SLA breach, 5-case portfolio aggregation |
| **F-CONF-11** | **Procure-to-Pay (P2P) Compliance** | `T4.2.1` – `T4.2.5` | Standard P2P cycle, maverick buying without PO, payment without 3-way match, unvetted vendor missing KYC, 14-day payment SLA breach |
| **F-CONF-12** | **ITIL Incident Management SLA** | `T4.3.1` – `T4.3.5` | P1 incident resolved under 1h, unauthorized direct production DB hotfix, incident closed without commander notification, skipped triage, 5h outage SLA breach |

---

## 4. Conformance Semantics & Mathematical Formulations

### 4.1 Declarative Rule Semantics

1. **Directly Follows:**
   $$\forall i \in \{1, \dots, k\} \mid e_i = A \implies (i < k \land e_{i+1} = B)$$
2. **Eventually Follows (Precedence & Response):**
   $$\forall j \in \{1, \dots, k\} \mid e_j = B \implies (\exists i < j \mid e_i = A) \quad \land \quad \forall i \mid e_i = A \implies (\exists j > i \mid e_j = B)$$
3. **Mandatory Existence:**
   $$\text{count}(A, \sigma) \ge \text{minOccurrences} \quad (\text{default } 1)$$
4. **Forbidden Activity:**
   $$\text{count}(A, \sigma) = 0$$
5. **SLA Max Duration:**
   $$\Delta t = t(B) - t(A) \le T_{\text{max}}$$

### 4.2 Global Fitness Score Formulation

$$\text{Global Fitness} = \begin{cases}
1.0 & \text{if } N = 0 \lor R = 0 \\
\max\left(0.0, 1.0 - \frac{\min(N \times R, \sum_{c=1}^N v_c)}{N \times R}\right) & \text{otherwise}
\end{cases}$$

Where:
- $N$ is total cases evaluated.
- $R$ is active enabled rules count.
- $v_c$ is total violations observed in case $c$.

**Harmonization Invariant:**
$$\frac{1}{N} \sum_{c=1}^N \text{Case Fitness}_c \equiv \text{Global Fitness}$$

---

## 5. Execution Commands & Pass/Fail Criteria

### Commands:
```bash
# Run dedicated Conformance Checking E2E Test Suite (76 tests)
npx tsx tests/conformance/runner.ts

# Run Master Studio Test Suite (384 tests across all tiers)
npx tsx tests/runner.ts
```

### Pass/Fail Criteria:
- **Zero Failures:** 100% of registered tests must pass with exit code `0`.
- **Zero Divide-by-Zero:** Empty datasets or 0 rules must yield valid finite numbers ($1.0$ / $100\%$).
- **Strict Clamping:** Fitness scores must never fall below $0.0$ or exceed $1.0$.
- **Non-blocking Validator:** Contradictory rules must emit advisory warning strings without throwing runtime exceptions.
