/**
 * Conformance Evaluation Fallback Engine for Process Mining Studio.
 * Provides pure TypeScript evaluation with 100% mathematical parity to the native Rust engine.
 */

import type {
  CaseAuditRecord,
  ConformanceAuditResult,
  ConformanceRule,
  RuleConflictWarning,
  RuleEvaluationResult,
  RuleViolation,
} from '../types/conformance';
import { getRuleSource, getRuleTarget, isRuleActive } from '../types/conformance';
import type { EventRecord, FilterCriteria } from '../types/processMining';
import { formatDuration, parseCsvToEvents, sliceEventLog } from './tauriApi';

export interface EvaluateConformanceParams {
  csvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  events?: EventRecord[];
  rules: ConformanceRule[];
  filterCriteria?: FilterCriteria;
}

/**
 * Validates active conformance rules for contradictions, mutual deadlocks,
 * invalid parameters, and duplicates.
 *
 * NON-BLOCKING: Returns structured warnings, never throws exceptions.
 */
export function validateRules(rules: ConformanceRule[]): RuleConflictWarning[] {
  const warnings: RuleConflictWarning[] = [];
  const activeRules = rules.filter(isRuleActive);
  const n = activeRules.length;
  if (n === 0) return warnings;

  // 1. Check individual rule validity (e.g. Invalid SLA)
  for (const rule of activeRules) {
    if (rule.ruleType === 'sla_max_duration') {
      const maxDur = rule.maxDurationSeconds;
      if (maxDur === undefined || maxDur === null || !Number.isFinite(maxDur) || maxDur <= 0) {
        warnings.push({
          type: 'invalid_sla',
          severity: 'critical',
          ruleIds: [rule.id],
          message: `Invalid SLA: Rule '${rule.name}' specifies non-positive duration threshold: ${maxDur ?? 0}s.`,
        });
      }
    }
  }

  // 2. Pairwise analysis across active rules
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const r1 = activeRules[i];
      const r2 = activeRules[j];

      const r1Src = getRuleSource(r1);
      const r1Tgt = getRuleTarget(r1);
      const r2Src = getRuleSource(r2);
      const r2Tgt = getRuleTarget(r2);

      // Check Duplicate & Subsumed Rules
      if (r1.ruleType === r2.ruleType && r1Src === r2Src && r1Tgt === r2Tgt && r1Src !== '') {
        if (r1.ruleType === 'sla_max_duration') {
          const d1 = r1.maxDurationSeconds ?? 0;
          const d2 = r2.maxDurationSeconds ?? 0;
          if (d1 === d2) {
            warnings.push({
              type: 'duplicate_rule',
              severity: 'warning',
              ruleIds: [r1.id, r2.id],
              message: `Redundancy: Rule '${r1.name}' and rule '${r2.name}' define identical SLA thresholds (${d1}s) for '${r1Src}' -> '${r1Tgt}'.`,
            });
          } else {
            const [tighter, looser] = d1 < d2 ? [r1, r2] : [r2, r1];
            warnings.push({
              type: 'duplicate_rule',
              severity: 'warning',
              ruleIds: [tighter.id, looser.id],
              message: `Redundancy: Rule '${tighter.name}' (SLA <= ${tighter.maxDurationSeconds}s) subsumes rule '${looser.name}' (SLA <= ${looser.maxDurationSeconds}s) for '${r1Src}' -> '${r1Tgt}'.`,
            });
          }
        } else {
          warnings.push({
            type: 'duplicate_rule',
            severity: 'warning',
            ruleIds: [r1.id, r2.id],
            message: `Redundancy: Rule '${r1.name}' and rule '${r2.name}' define identical constraints on '${r1Src}'. Evaluating duplicate rules skews Global Fitness.`,
          });
        }
      }

      // Check Mandatory vs Forbidden
      const checkMandatoryForbidden = (mand: ConformanceRule, forb: ConformanceRule) => {
        if (mand.ruleType === 'mandatory' && forb.ruleType === 'forbidden') {
          const actMand = getRuleSource(mand);
          const actForb = getRuleSource(forb);
          if (actMand && actMand === actForb) {
            warnings.push({
              type: 'mandatory_vs_forbidden',
              severity: 'critical',
              ruleIds: [mand.id, forb.id],
              message: `Contradiction: Rule '${mand.name}' (Mandatory) and Rule '${forb.name}' (Forbidden) conflict on activity '${actMand}'. No trace can satisfy both.`,
            });
          }
        }
      };
      checkMandatoryForbidden(r1, r2);
      checkMandatoryForbidden(r2, r1);

      // Check Sequence vs Forbidden
      const checkSeqForbidden = (seq: ConformanceRule, forb: ConformanceRule) => {
        if (
          (seq.ruleType === 'directly_follows' || seq.ruleType === 'eventually_follows') &&
          forb.ruleType === 'forbidden'
        ) {
          const sSrc = getRuleSource(seq);
          const sTgt = getRuleTarget(seq);
          const fAct = getRuleSource(forb);

          if (sTgt && fAct && sTgt === fAct) {
            warnings.push({
              type: 'sequence_vs_forbidden',
              severity: 'warning',
              ruleIds: [seq.id, forb.id],
              message: `Conflict: Rule '${seq.name}' requires following '${sTgt}', but '${sTgt}' is forbidden by '${forb.name}'.`,
            });
          }

          if (seq.ruleType === 'eventually_follows' && sSrc && fAct && sSrc === fAct) {
            warnings.push({
              type: 'sequence_vs_forbidden',
              severity: 'warning',
              ruleIds: [seq.id, forb.id],
              message: `Conflict: Rule '${seq.name}' requires '${sSrc}' to precede '${sTgt}', but '${sSrc}' is strictly forbidden by '${forb.name}'.`,
            });
          }
        }
      };
      checkSeqForbidden(r1, r2);
      checkSeqForbidden(r2, r1);

      // Check Conflicting Successors
      if (
        r1.ruleType === 'directly_follows' &&
        r2.ruleType === 'directly_follows' &&
        r1Src &&
        r1Src === r2Src &&
        r1Tgt &&
        r2Tgt &&
        r1Tgt !== r2Tgt
      ) {
        warnings.push({
          type: 'conflicting_successors',
          severity: 'critical',
          ruleIds: [r1.id, r2.id],
          message: `Non-deterministic sequence conflict: Activity '${r1Src}' has multiple conflicting directly-follows targets ('${r1Tgt}', '${r2Tgt}') defined in '${r1.name}', '${r2.name}'.`,
        });
      }

      // Check Mutual Cycle
      if (
        r1.ruleType === 'directly_follows' &&
        r2.ruleType === 'directly_follows' &&
        r1Src &&
        r1Tgt &&
        r2Src &&
        r2Tgt &&
        r1Src === r2Tgt &&
        r1Tgt === r2Src &&
        r1Src !== r1Tgt
      ) {
        warnings.push({
          type: 'mutual_cycle',
          severity: 'warning',
          ruleIds: [r1.id, r2.id],
          message: `Circular Dependency: Rule '${r1.name}' (${r1Src} -> ${r1Tgt}) and rule '${r2.name}' (${r2Src} -> ${r2Tgt}) form an immediate mutual loop. Finite non-looping traces will trigger termination violations.`,
        });
      }
    }
  }

  return warnings;
}

/**
 * Returns string warning formulations from active rules.
 */
export function validateRuleConsistency(rules: ConformanceRule[]): string[] {
  return validateRules(rules).map(w => w.message);
}

interface GenericEvent {
  caseId: string;
  activity: string;
  timestamp: Date;
}

function normalizeEvent(raw: any): GenericEvent {
  const caseId = String(raw.case_id ?? raw.caseId ?? '');
  const activity = String(raw.activity ?? '');
  const rawTs = raw.timestamp;
  let timestamp: Date;
  if (rawTs instanceof Date) {
    timestamp = rawTs;
  } else if (typeof rawTs === 'string' || typeof rawTs === 'number') {
    timestamp = new Date(rawTs);
  } else {
    timestamp = new Date();
  }
  return { caseId, activity, timestamp };
}

/**
 * Pure TypeScript Conformance Evaluation Engine.
 * Evaluates an event log against active rules, computing Global Fitness and trace audit roster.
 */
export function evaluateConformance(
  rawEvents: EventRecord[] | any[],
  rules: ConformanceRule[]
): ConformanceAuditResult {
  const activeRules = rules.filter(isRuleActive);
  const conflictWarnings = validateRules(rules);
  const warnings = conflictWarnings.map(w => w.message);

  // 1. Group events by case preserving encounter order
  const caseMap = new Map<string, GenericEvent[]>();
  const caseOrder: string[] = [];

  for (const raw of rawEvents) {
    const ev = normalizeEvent(raw);
    let list = caseMap.get(ev.caseId);
    if (!list) {
      list = [];
      caseMap.set(ev.caseId, list);
      caseOrder.push(ev.caseId);
    }
    list.push(ev);
  }

  // 2. Stable chronological sort per case
  for (const list of caseMap.values()) {
    list.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  const totalCases = caseOrder.length;
  const activeRulesCount = activeRules.length;

  // Initialize tracking collections
  const ruleAffectedCases = new Map<string, Set<string>>();
  const ruleViolationCounts = new Map<string, number>();
  for (const r of activeRules) {
    ruleAffectedCases.set(r.id, new Set());
    ruleViolationCounts.set(r.id, 0);
  }

  let totalViolationsAll = 0;
  let compliantCasesCount = 0;
  const caseRecords: CaseAuditRecord[] = [];

  // 3. Evaluate each trace against all active rules
  for (const caseId of caseOrder) {
    const trace = caseMap.get(caseId) || [];
    const traceLength = trace.length;
    const durationSeconds =
      traceLength > 1
        ? Math.max(0, (trace[traceLength - 1].timestamp.getTime() - trace[0].timestamp.getTime()) / 1000)
        : 0;

    const caseViolations: RuleViolation[] = [];
    const violatedRuleIdsSet = new Set<string>();

    for (const rule of activeRules) {
      const src = getRuleSource(rule);
      const tgt = getRuleTarget(rule);
      let ruleViolationsInCase = 0;

      switch (rule.ruleType) {
        case 'mandatory': {
          const minOccurrences = rule.minOccurrences ?? 1;
          const count = trace.filter(e => e.activity === src).length;
          if (count < minOccurrences) {
            ruleViolationsInCase++;
            caseViolations.push({
              ruleId: rule.id,
              ruleName: rule.name,
              ruleType: rule.ruleType,
              caseId,
              description: `Mandatory activity '${src}' missing or insufficient in case trace (found ${count}, expected >= ${minOccurrences}).`,
              severity: 'critical',
              timestamp: trace.length > 0 ? trace[trace.length - 1].timestamp.toISOString() : undefined,
            });
          }
          break;
        }

        case 'forbidden': {
          for (let idx = 0; idx < trace.length; idx++) {
            const ev = trace[idx];
            if (ev.activity === src) {
              ruleViolationsInCase++;
              caseViolations.push({
                ruleId: rule.id,
                ruleName: rule.name,
                ruleType: rule.ruleType,
                caseId,
                description: `Forbidden activity '${src}' occurred at step ${idx + 1} (${ev.timestamp.toISOString()}).`,
                severity: 'critical',
                timestamp: ev.timestamp.toISOString(),
                activityIndex: idx,
              });
            }
          }
          break;
        }

        case 'directly_follows': {
          for (let idx = 0; idx < trace.length; idx++) {
            const ev = trace[idx];
            if (ev.activity === src) {
              if (idx + 1 < trace.length) {
                const nextEv = trace[idx + 1];
                if (nextEv.activity !== tgt) {
                  ruleViolationsInCase++;
                  caseViolations.push({
                    ruleId: rule.id,
                    ruleName: rule.name,
                    ruleType: rule.ruleType,
                    caseId,
                    description: `Activity '${src}' at step ${idx + 1} was directly followed by '${nextEv.activity}', expected '${tgt}'.`,
                    severity: 'critical',
                    timestamp: ev.timestamp.toISOString(),
                    activityIndex: idx,
                  });
                }
              } else {
                // Terminal event without successor
                ruleViolationsInCase++;
                caseViolations.push({
                  ruleId: rule.id,
                  ruleName: rule.name,
                  ruleType: rule.ruleType,
                  caseId,
                  description: `Activity '${src}' at terminal step ${idx + 1} has no following activity, expected '${tgt}'.`,
                  severity: 'critical',
                  timestamp: ev.timestamp.toISOString(),
                  activityIndex: idx,
                });
              }
            }
          }
          break;
        }

        case 'eventually_follows': {
          // Precedence check: B must be preceded by A
          for (let idx = 0; idx < trace.length; idx++) {
            const ev = trace[idx];
            if (ev.activity === tgt) {
              const hasPrior = trace.slice(0, idx).some(prior => prior.activity === src);
              if (!hasPrior) {
                ruleViolationsInCase++;
                caseViolations.push({
                  ruleId: rule.id,
                  ruleName: rule.name,
                  ruleType: rule.ruleType,
                  caseId,
                  description: `Activity '${tgt}' at step ${idx + 1} occurred without prior '${src}'.`,
                  severity: 'critical',
                  timestamp: ev.timestamp.toISOString(),
                  activityIndex: idx,
                });
              }
            }
          }

          // Forward expectation: if A occurs, B must eventually occur after A
          const firstAIdx = trace.findIndex(e => e.activity === src);
          if (firstAIdx !== -1) {
            const hasSubsequentB = trace.slice(firstAIdx + 1).some(sub => sub.activity === tgt);
            if (!hasSubsequentB) {
              ruleViolationsInCase++;
              caseViolations.push({
                ruleId: rule.id,
                ruleName: rule.name,
                ruleType: rule.ruleType,
                caseId,
                description: `Activity '${src}' occurred at step ${firstAIdx + 1} but was never followed by '${tgt}'.`,
                severity: 'critical',
                timestamp: trace[firstAIdx].timestamp.toISOString(),
                activityIndex: firstAIdx,
              });
            }
          }
          break;
        }

        case 'sla_max_duration': {
          const maxDur = rule.maxDurationSeconds ?? 0;
          if (maxDur > 0) {
            if (src && tgt) {
              // Activity-to-activity SLA transition
              let activeSrc: GenericEvent | null = null;
              for (let idx = 0; idx < trace.length; idx++) {
                const ev = trace[idx];
                if (ev.activity === src && !activeSrc) {
                  activeSrc = ev;
                } else if (ev.activity === tgt && activeSrc) {
                  const deltaSec = Math.max(0, (ev.timestamp.getTime() - activeSrc.timestamp.getTime()) / 1000);
                  if (deltaSec > maxDur) {
                    ruleViolationsInCase++;
                    caseViolations.push({
                      ruleId: rule.id,
                      ruleName: rule.name,
                      ruleType: rule.ruleType,
                      caseId,
                      description: `SLA exceeded between '${src}' and '${tgt}': ${formatDuration(deltaSec)} (${deltaSec.toFixed(1)}s) > limit ${formatDuration(maxDur)} (${maxDur}s).`,
                      severity: 'warning',
                      timestamp: ev.timestamp.toISOString(),
                      activityIndex: idx,
                      actualDurationSeconds: deltaSec,
                      maxDurationSeconds: maxDur,
                    });
                  }
                  activeSrc = null; // Reset pairing window
                }
              }
            } else {
              // Total case lead-time SLA
              if (durationSeconds > maxDur) {
                ruleViolationsInCase++;
                caseViolations.push({
                  ruleId: rule.id,
                  ruleName: rule.name,
                  ruleType: rule.ruleType,
                  caseId,
                  description: `Case lead time of ${formatDuration(durationSeconds)} exceeded SLA threshold ${formatDuration(maxDur)}.`,
                  severity: 'warning',
                  timestamp: trace[trace.length - 1]?.timestamp.toISOString(),
                  actualDurationSeconds: durationSeconds,
                  maxDurationSeconds: maxDur,
                });
              }
            }
          }
          break;
        }
      }

      if (ruleViolationsInCase > 0) {
        violatedRuleIdsSet.add(rule.id);
        ruleAffectedCases.get(rule.id)?.add(caseId);
        ruleViolationCounts.set(rule.id, (ruleViolationCounts.get(rule.id) || 0) + ruleViolationsInCase);
      }
    }

    const totalCaseViolations = caseViolations.length;
    totalViolationsAll += totalCaseViolations;
    const isCompliant = totalCaseViolations === 0;
    if (isCompliant) compliantCasesCount++;

    const caseFitness =
      activeRulesCount === 0
        ? 1.0
        : Math.max(0.0, 1.0 - Math.min(activeRulesCount, totalCaseViolations) / activeRulesCount);

    caseRecords.push({
      caseId,
      isCompliant,
      fitness: caseFitness,
      fitnessScore: Math.round(caseFitness * 1000) / 10,
      totalViolations: totalCaseViolations,
      violatedRuleIds: Array.from(violatedRuleIdsSet),
      traceLength,
      durationSeconds,
      violations: caseViolations,
    });
  }

  // 4. Calculate RuleEvaluationResult aggregates
  const ruleEvaluations: RuleEvaluationResult[] = activeRules.map(rule => {
    const affected = ruleAffectedCases.get(rule.id) || new Set();
    const violationCount = ruleViolationCounts.get(rule.id) || 0;
    const compliantCount = totalCases - affected.size;
    const rate = totalCases > 0 ? compliantCount / totalCases : 1.0;

    return {
      ruleId: rule.id,
      rule,
      complianceRate: rate,
      compliancePercentage: Math.round(rate * 1000) / 10,
      violationCount,
      totalViolations: violationCount,
      affectedCaseIds: Array.from(affected),
      compliantCases: compliantCount,
      nonCompliantCases: affected.size,
      totalEvaluated: totalCases,
    };
  });

  // 5. Calculate Global Overall Fitness
  const totalAssertions = totalCases * activeRulesCount;
  const overallFitness =
    totalAssertions === 0
      ? 1.0
      : Math.max(0.0, 1.0 - Math.min(totalAssertions, totalViolationsAll) / totalAssertions);
  const overallFitnessScore = Math.round(overallFitness * 1000) / 10;
  const nonCompliantCasesCount = totalCases - compliantCasesCount;

  return {
    overallFitness,
    overallFitnessScore,
    totalCases,
    compliantCases: compliantCasesCount,
    compliantCasesCount,
    nonCompliantCases: nonCompliantCasesCount,
    nonCompliantCasesCount,
    activeRulesCount,
    totalViolations: totalViolationsAll,
    totalViolationsCount: totalViolationsAll,
    ruleResults: ruleEvaluations,
    ruleEvaluations,
    caseAuditRecords: caseRecords,
    caseRecords,
    warnings,
    conflictWarnings: conflictWarnings.length > 0 ? conflictWarnings : undefined,
  };
}

/**
 * Conformance evaluation wrapper that parses and filters raw CSV content before evaluation.
 */
export function evaluateConformanceFromCsv(params: {
  csvContent: string;
  caseCol: string;
  activityCol: string;
  timeCol: string;
  rules: ConformanceRule[];
  filterCriteria?: FilterCriteria;
}): ConformanceAuditResult {
  let events = parseCsvToEvents(params.csvContent, params.caseCol, params.activityCol, params.timeCol);
  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }
  return evaluateConformance(events, params.rules);
}

// Canonical parity alias
export const evaluateConformanceEngine = evaluateConformance;
