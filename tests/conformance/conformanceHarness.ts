/**
 * Conformance Checking & SOP Audit Studio Test Harness
 * 
 * Provides pure TypeScript evaluation, contradiction detection,
 * event trace synthesis, and contract normalization.
 */

export type RuleType =
  | 'directly_follows'
  | 'eventually_follows'
  | 'mandatory'
  | 'forbidden'
  | 'sla_max_duration';

export type ViolationSeverity = 'warning' | 'critical';

export interface ConformanceRule {
  id: string;
  name: string;
  ruleType: RuleType;
  // Normalized activity accessor aliases
  activityA?: string;
  sourceActivity?: string;
  activityB?: string;
  targetActivity?: string;
  maxDurationSeconds?: number;
  minOccurrences?: number;
  description?: string;
  isEnabled?: boolean;
  enabled?: boolean;
  createdAt?: number;
}

export interface RuleViolation {
  ruleId: string;
  caseId: string;
  ruleName: string;
  ruleType: RuleType;
  description: string;
  severity: ViolationSeverity;
  timestamp?: string;
  activityIndex?: number;
  actualDurationSeconds?: number;
  maxDurationSeconds?: number;
}

export interface RuleEvaluationResult {
  ruleId: string;
  rule?: ConformanceRule;
  compliancePercentage: number; // 0.0 - 100.0
  complianceRate: number; // 0.0 - 1.0
  violationCount: number;
  totalViolations: number;
  affectedCaseIds: string[];
  compliantCases: number;
  nonCompliantCases: number;
  totalEvaluated: number;
}

export interface CaseAuditRecord {
  caseId: string;
  isCompliant: boolean;
  fitness: number; // 0.0 - 1.0
  fitnessScore: number; // 0.0 - 100.0
  totalViolations: number;
  violatedRuleIds: string[];
  traceLength: number;
  durationSeconds: number;
  violations: RuleViolation[];
}

export interface ConformanceAuditResult {
  overallFitness: number; // 0.0 - 1.0
  overallFitnessScore: number; // 0.0 - 100.0
  totalCases: number;
  compliantCases: number;
  compliantCasesCount: number;
  nonCompliantCases: number;
  nonCompliantCasesCount: number;
  activeRulesCount: number;
  totalViolations: number;
  totalViolationsCount: number;
  ruleResults: RuleEvaluationResult[];
  ruleEvaluations: RuleEvaluationResult[];
  caseAuditRecords: CaseAuditRecord[];
  caseRecords: CaseAuditRecord[];
  warnings: string[];
}

export interface SimpleEvent {
  caseId: string;
  activity: string;
  timestamp: Date;
  resource?: string;
}

/**
 * Normalizes rule field accessors (handles both activityA/activityB and sourceActivity/targetActivity, enabled/isEnabled)
 */
export function getRuleSource(rule: ConformanceRule): string {
  return (rule.sourceActivity || rule.activityA || '').trim();
}

export function getRuleTarget(rule: ConformanceRule): string {
  return (rule.targetActivity || rule.activityB || '').trim();
}

export function isRuleActive(rule: ConformanceRule): boolean {
  if (rule.isEnabled !== undefined) return rule.isEnabled;
  if (rule.enabled !== undefined) return rule.enabled;
  return true;
}

/**
 * Format duration helper
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  if (total < 3600) {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
  }
  if (total < 86400) {
    const hrs = Math.floor(total / 3600);
    const mins = Math.round((total % 3600) / 60);
    return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
  }
  const days = total / 86400;
  return `${days.toFixed(1)}d`;
}

/**
 * Contradiction and consistency validator
 */
export function validateRuleConsistency(rules: ConformanceRule[]): string[] {
  const warnings: string[] = [];
  const activeRules = rules.filter(isRuleActive);

  // Map activities to their rules
  const mandatoryActivities = new Map<string, ConformanceRule>();
  const forbiddenActivities = new Map<string, ConformanceRule>();
  const directlyFollowsMap = new Map<string, { target: string; rule: ConformanceRule }[]>();
  const eventuallyFollowsPairs: { src: string; tgt: string; rule: ConformanceRule }[] = [];
  const slaRules: ConformanceRule[] = [];

  for (const r of activeRules) {
    const src = getRuleSource(r);
    const tgt = getRuleTarget(r);

    switch (r.ruleType) {
      case 'mandatory':
        if (src) mandatoryActivities.set(src, r);
        break;
      case 'forbidden':
        if (src) forbiddenActivities.set(src, r);
        break;
      case 'directly_follows':
        if (src && tgt) {
          const list = directlyFollowsMap.get(src) || [];
          list.push({ target: tgt, rule: r });
          directlyFollowsMap.set(src, list);
        }
        break;
      case 'eventually_follows':
        if (src && tgt) {
          eventuallyFollowsPairs.push({ src, tgt, rule: r });
        }
        break;
      case 'sla_max_duration':
        slaRules.push(r);
        break;
    }
  }

  // 1. Mandatory vs Forbidden contradiction
  for (const [act, mandRule] of mandatoryActivities.entries()) {
    const forbRule = forbiddenActivities.get(act);
    if (forbRule) {
      warnings.push(
        `Contradiction: Rule '${mandRule.name}' (Mandatory) and Rule '${forbRule.name}' (Forbidden) conflict on activity '${act}'. No trace can satisfy both.`
      );
    }
  }

  // 2. Directly follows with forbidden target
  for (const [src, targets] of directlyFollowsMap.entries()) {
    for (const { target: tgt, rule: dfRule } of targets) {
      const forbTgt = forbiddenActivities.get(tgt);
      if (forbTgt && mandatoryActivities.has(src)) {
        warnings.push(
          `Contradiction: Rule '${dfRule.name}' requires '${src}' to be directly followed by '${tgt}', but '${tgt}' is strictly forbidden by '${forbTgt.name}' and '${src}' is mandatory.`
        );
      } else if (forbTgt) {
        warnings.push(
          `Conflict: Rule '${dfRule.name}' requires following '${tgt}', but '${tgt}' is forbidden by '${forbTgt.name}'.`
        );
      }
    }
  }

  // 3. Directly follows non-deterministic collision (A directly followed by B AND A directly followed by C)
  for (const [src, targets] of directlyFollowsMap.entries()) {
    if (targets.length > 1) {
      const distinctTargets = Array.from(new Set(targets.map(t => t.target)));
      if (distinctTargets.length > 1) {
        const ruleNames = targets.map(t => `'${t.rule.name}'`).join(', ');
        warnings.push(
          `Non-deterministic sequence conflict: Activity '${src}' has multiple conflicting directly-follows targets (${distinctTargets.join(', ')}) defined in ${ruleNames}.`
        );
      }
    }
  }

  // 4. Eventually Follows source forbidden while target is mandatory
  for (const { src, tgt, rule: efRule } of eventuallyFollowsPairs) {
    const forbSrc = forbiddenActivities.get(src);
    const mandTgt = mandatoryActivities.get(tgt);
    if (forbSrc && mandTgt) {
      warnings.push(
        `Contradiction: Rule '${efRule.name}' requires '${src}' before '${tgt}', but '${src}' is forbidden while '${tgt}' is mandatory.`
      );
    }
  }

  // 5. Invalid or redundant SLA durations
  for (const r of slaRules) {
    if (r.maxDurationSeconds !== undefined && r.maxDurationSeconds <= 0) {
      warnings.push(`Invalid SLA: Rule '${r.name}' specifies non-positive duration threshold: ${r.maxDurationSeconds}s.`);
    }
  }

  return warnings;
}

/**
 * Pure TypeScript Conformance Evaluation Engine
 */
export function evaluateConformance(
  events: SimpleEvent[],
  rules: ConformanceRule[]
): ConformanceAuditResult {
  const activeRules = rules.filter(isRuleActive);
  const warnings = validateRuleConsistency(rules);

  // Group events by case preserving encounter order
  const caseMap = new Map<string, SimpleEvent[]>();
  const caseOrder: string[] = [];

  for (const ev of events) {
    let list = caseMap.get(ev.caseId);
    if (!list) {
      list = [];
      caseMap.set(ev.caseId, list);
      caseOrder.push(ev.caseId);
    }
    list.push(ev);
  }

  // Sort events chronologically per case
  for (const list of caseMap.values()) {
    list.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  const totalCases = caseOrder.length;
  const activeRulesCount = activeRules.length;

  // Initialize tracking
  const ruleAffectedCases = new Map<string, Set<string>>();
  const ruleViolationCounts = new Map<string, number>();
  for (const r of activeRules) {
    ruleAffectedCases.set(r.id, new Set());
    ruleViolationCounts.set(r.id, 0);
  }

  let totalViolationsAll = 0;
  const caseRecords: CaseAuditRecord[] = [];
  let compliantCasesCount = 0;

  for (const caseId of caseOrder) {
    const trace = caseMap.get(caseId) || [];
    const traceLength = trace.length;
    const durationSeconds =
      traceLength > 1
        ? (trace[traceLength - 1].timestamp.getTime() - trace[0].timestamp.getTime()) / 1000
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
          // Precedence: B must be preceded by A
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
              // Activity-to-activity SLA
              let activeSrc: SimpleEvent | null = null;
              for (let idx = 0; idx < trace.length; idx++) {
                const ev = trace[idx];
                if (ev.activity === src && !activeSrc) {
                  activeSrc = ev;
                } else if (ev.activity === tgt && activeSrc) {
                  const deltaSec = (ev.timestamp.getTime() - activeSrc.timestamp.getTime()) / 1000;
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
                  activeSrc = null;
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

  // Calculate RuleEvaluationResults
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

  // Calculate Overall Fitness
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
  };
}

/**
 * Event Trace Builders & Test Fixtures
 */
export function buildEvent(caseId: string, activity: string, isoTimestamp: string): SimpleEvent {
  return {
    caseId,
    activity,
    timestamp: new Date(isoTimestamp),
  };
}

export function buildTrace(caseId: string, steps: Array<[string, number]>): SimpleEvent[] {
  // steps: [activity, offsetMinutesFromBase]
  const baseTime = new Date('2026-03-01T08:00:00Z').getTime();
  return steps.map(([activity, offsetMin]) => ({
    caseId,
    activity,
    timestamp: new Date(baseTime + offsetMin * 60 * 1000),
  }));
}
