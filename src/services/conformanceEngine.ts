/**
 * Conformance Evaluation Fallback Engine for Process Mining Studio.
 * Provides pure TypeScript evaluation with 100% mathematical parity to the native Rust engine.
 */

import type {
  AttributeCondition,
  AttributeOperator,
  CaseAuditRecord,
  ConformanceAuditResult,
  ConformanceRule,
  RuleConflictWarning,
  RuleEvaluationResult,
  RuleViolation,
  WhitelistedException,
} from '../types/conformance';
import { getRuleSource, getRuleTarget, isRuleActive } from '../types/conformance';
import type { EventRecord, FilterCriteria } from '../types/processMining';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../utils/bpmnLayout';
import { formatDuration, parseCsvToEvents, sliceEventLog } from './tauriApi';

export interface EvaluateConformanceParams {
  csvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  events?: EventRecord[];
  rules: ConformanceRule[];
  filterCriteria?: FilterCriteria;
  whitelistedExceptions?: WhitelistedException[];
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

      // Check Mandatory vs MaxRepetitions
      const checkMandatoryMaxRep = (mand: ConformanceRule, maxRep: ConformanceRule) => {
        if (mand.ruleType === 'mandatory' && maxRep.ruleType === 'max_repetitions') {
          const mAct = getRuleSource(mand);
          const rAct = getRuleSource(maxRep);
          if (mAct && rAct && mAct === rAct) {
            const minReq = mand.minOccurrences ?? 1;
            const maxLim = maxRep.maxOccurrences ?? 1;
            if (minReq > maxLim) {
              warnings.push({
                type: 'mandatory_vs_forbidden',
                severity: 'critical',
                ruleIds: [mand.id, maxRep.id],
                message: `Contradiction: Rule '${mand.name}' requires >= ${minReq} occurrences of '${mAct}', but Rule '${maxRep.name}' restricts it to <= ${maxLim}x. No trace can satisfy both.`,
              });
            }
          }
        }
      };
      checkMandatoryMaxRep(r1, r2);
      checkMandatoryMaxRep(r2, r1);

      // Check MaxRepetitions Pairwise Duplicate / Subsumed
      if (
        r1.ruleType === 'max_repetitions' &&
        r2.ruleType === 'max_repetitions' &&
        r1Src &&
        r1Src === r2Src
      ) {
        const l1 = r1.maxOccurrences ?? 1;
        const l2 = r2.maxOccurrences ?? 1;
        if (l1 === l2) {
          warnings.push({
            type: 'duplicate_rule',
            severity: 'warning',
            ruleIds: [r1.id, r2.id],
            message: `Redundancy: Rule '${r1.name}' and rule '${r2.name}' define identical repetition limits (<= ${l1}x) on '${r1Src}'.`,
          });
        } else {
          const [tighter, looser] = l1 < l2 ? [r1, r2] : [r2, r1];
          warnings.push({
            type: 'duplicate_rule',
            severity: 'warning',
            ruleIds: [tighter.id, looser.id],
            message: `Redundancy: Rule '${tighter.name}' (Limit <= ${tighter.maxOccurrences ?? 1}x) subsumes rule '${looser.name}' (Limit <= ${looser.maxOccurrences ?? 1}x) on '${r1Src}'.`,
          });
        }
      }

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

export interface GenericEvent {
  caseId: string;
  activity: string;
  timestamp: Date;
  resource?: string;
  attributes?: Record<string, string | number>;
  [key: string]: any;
}

export type ConformanceEvent = GenericEvent;

export function normalizeEvent(raw: any): GenericEvent {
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

  // Preserve attributes dictionary and top-level custom properties
  const attributes: Record<string, string | number> = { ...(raw.attributes || {}) };
  for (const [k, v] of Object.entries(raw)) {
    if (!['case_id', 'caseId', 'activity', 'timestamp', 'attributes', 'resource'].includes(k)) {
      if (typeof v === 'string' || typeof v === 'number') {
        attributes[k] = v;
      }
    }
  }

  return {
    ...raw,
    caseId,
    activity,
    timestamp,
    resource: raw.resource ? String(raw.resource) : undefined,
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
  };
}

export function compareAttributeValue(
  actual: string | number,
  operator: AttributeOperator,
  target: string | number
): boolean {
  const numActual = typeof actual === 'number' ? actual : Number(actual);
  const numTarget = typeof target === 'number' ? target : Number(target);
  const isNumeric =
    !Number.isNaN(numActual) &&
    !Number.isNaN(numTarget) &&
    String(actual).trim() !== '' &&
    String(target).trim() !== '';

  switch (operator) {
    case 'equals':
      if (isNumeric) return numActual === numTarget;
      return String(actual).trim().toLowerCase() === String(target).trim().toLowerCase();
    case 'not_equals':
      if (isNumeric) return numActual !== numTarget;
      return String(actual).trim().toLowerCase() !== String(target).trim().toLowerCase();
    case 'greater_than':
      return isNumeric ? numActual > numTarget : false;
    case 'greater_than_or_equal':
      return isNumeric ? numActual >= numTarget : false;
    case 'less_than':
      return isNumeric ? numActual < numTarget : false;
    case 'less_than_or_equal':
      return isNumeric ? numActual <= numTarget : false;
    case 'contains':
      return String(actual).toLowerCase().includes(String(target).toLowerCase());
    default:
      return true;
  }
}

export function matchesScopeCondition(
  caseEvents: GenericEvent[],
  condition?: AttributeCondition
): boolean {
  if (!condition || !condition.attribute || !condition.operator) {
    return true; // Unscoped rule applies to all cases
  }

  const values: (string | number)[] = [];
  for (const ev of caseEvents) {
    const v = ev.attributes?.[condition.attribute] ?? (ev as any)[condition.attribute];
    if (v !== undefined && v !== null && v !== '') {
      values.push(v);
    }
  }

  // If attribute is missing completely from all events, case is out of scope
  if (values.length === 0) {
    return false;
  }

  if (condition.operator === 'not_equals') {
    return values.every((v) => compareAttributeValue(v, 'not_equals', condition.value));
  } else {
    return values.some((v) => compareAttributeValue(v, condition.operator, condition.value));
  }
}

/**
 * Filters rule violations against active whitelisted exceptions.
 */
export function filterWhitelistedViolations(
  violations: RuleViolation[],
  whitelist?: WhitelistedException[],
  caseId?: string
): { activeViolations: RuleViolation[]; whitelistedViolations: RuleViolation[] } {
  if (!whitelist || whitelist.length === 0) {
    return { activeViolations: [...violations], whitelistedViolations: [] };
  }

  const activeViolations: RuleViolation[] = [];
  const whitelistedViolations: RuleViolation[] = [];

  for (const v of violations) {
    const isWhitelisted = whitelist.some((w) => {
      // 1. Case-level exemption
      if (w.type === 'case' && ((w.caseId && w.caseId === v.caseId) || (caseId && w.caseId === caseId))) return true;
      if (w.caseId && (w.caseId === v.caseId || (caseId && w.caseId === caseId)) && !w.ruleId && !w.sourceActivity) return true;
      // 2. Pure Rule-level exemption (only when no specific activity or deviation is specified)
      if (w.ruleId && w.ruleId === v.ruleId && !w.sourceActivity && !w.targetActivity) {
        if (!w.caseId || w.caseId === v.caseId) return true;
      }

      // 3. Deviation-level exemption (sourceActivity -> targetActivity)
      if (w.sourceActivity && w.targetActivity) {
        let matchesDeviation = false;
        if (v.sourceActivity && v.targetActivity) {
          matchesDeviation =
            v.sourceActivity === w.sourceActivity && v.targetActivity === w.targetActivity;
        } else {
          matchesDeviation =
            v.description.includes(w.sourceActivity) && v.description.includes(w.targetActivity);
        }
        if (matchesDeviation) {
          if ((!w.ruleId || w.ruleId === v.ruleId) && (!w.caseId || w.caseId === v.caseId)) return true;
        }
      }

      // 4. Single-activity exemption (mandatory, forbidden, max repetitions)
      if (w.sourceActivity && !w.targetActivity) {
        let matchesActivity = false;
        if (v.sourceActivity) {
          matchesActivity = v.sourceActivity === w.sourceActivity;
        } else {
          matchesActivity = v.description.includes(w.sourceActivity);
        }
        if (matchesActivity) {
          if ((!w.ruleId || w.ruleId === v.ruleId) && (!w.caseId || w.caseId === v.caseId)) return true;
        }
      }
      return false;
    });

    if (isWhitelisted) {
      whitelistedViolations.push(v);
    } else {
      activeViolations.push(v);
    }
  }

  return { activeViolations, whitelistedViolations };
}

export function evaluateRuleOnCase(
  trace: GenericEvent[],
  rule: ConformanceRule,
  caseId: string = ''
): { inScope: boolean; violations: RuleViolation[] } {
  if (!matchesScopeCondition(trace, rule.scopeCondition)) {
    return { inScope: false, violations: [] };
  }

  const src = getRuleSource(rule);
  const tgt = getRuleTarget(rule);
  const violations: RuleViolation[] = [];
  const traceLength = trace.length;
  const durationSeconds =
    traceLength > 1
      ? Math.max(0, (trace[traceLength - 1].timestamp.getTime() - trace[0].timestamp.getTime()) / 1000)
      : 0;

  switch (rule.ruleType) {
    case 'mandatory': {
      const minOccurrences = rule.minOccurrences ?? 1;
      const count = trace.filter(e => e.activity === src).length;
      if (count < minOccurrences) {
        const lastEv = trace.length > 0 ? trace[trace.length - 1] : undefined;
        violations.push({
          ruleId: rule.id,
          ruleName: rule.name,
          ruleType: rule.ruleType,
          caseId,
          description: `Mandatory activity '${src}' missing or insufficient in case trace (found ${count}, expected >= ${minOccurrences}).`,
          severity: 'critical',
          timestamp: lastEv?.timestamp.toISOString(),
          resource: lastEv?.resource,
          sourceActivity: src,
        });
      }
      break;
    }

    case 'forbidden': {
      for (let idx = 0; idx < trace.length; idx++) {
        const ev = trace[idx];
        if (ev.activity === src) {
          violations.push({
            ruleId: rule.id,
            ruleName: rule.name,
            ruleType: rule.ruleType,
            caseId,
            description: `Forbidden activity '${src}' occurred at step ${idx + 1} (${ev.timestamp.toISOString()}).`,
            severity: 'critical',
            timestamp: ev.timestamp.toISOString(),
            activityIndex: idx,
            resource: ev.resource,
            sourceActivity: src,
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
              violations.push({
                ruleId: rule.id,
                ruleName: rule.name,
                ruleType: rule.ruleType,
                caseId,
                description: `Activity '${src}' at step ${idx + 1} was directly followed by '${nextEv.activity}', expected '${tgt}'.`,
                severity: 'critical',
                timestamp: ev.timestamp.toISOString(),
                activityIndex: idx,
                resource: nextEv.resource || ev.resource,
                sourceActivity: src,
                targetActivity: nextEv.activity,
              });
            }
          } else {
            // Terminal event without successor
            violations.push({
              ruleId: rule.id,
              ruleName: rule.name,
              ruleType: rule.ruleType,
              caseId,
              description: `Activity '${src}' at terminal step ${idx + 1} has no following activity, expected '${tgt}'.`,
              severity: 'critical',
              timestamp: ev.timestamp.toISOString(),
              activityIndex: idx,
              resource: ev.resource,
              sourceActivity: src,
              targetActivity: tgt,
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
            violations.push({
              ruleId: rule.id,
              ruleName: rule.name,
              ruleType: rule.ruleType,
              caseId,
              description: `Activity '${tgt}' at step ${idx + 1} occurred without prior '${src}'.`,
              severity: 'critical',
              timestamp: ev.timestamp.toISOString(),
              activityIndex: idx,
              resource: ev.resource,
              sourceActivity: src,
              targetActivity: tgt,
            });
          }
        }
      }

      // Forward expectation: if A occurs, B must eventually occur after A
      const firstAIdx = trace.findIndex(e => e.activity === src);
      if (firstAIdx !== -1) {
        const hasSubsequentB = trace.slice(firstAIdx + 1).some(sub => sub.activity === tgt);
        if (!hasSubsequentB) {
          violations.push({
            ruleId: rule.id,
            ruleName: rule.name,
            ruleType: rule.ruleType,
            caseId,
            description: `Activity '${src}' occurred at step ${firstAIdx + 1} but was never followed by '${tgt}'.`,
            severity: 'critical',
            timestamp: trace[firstAIdx].timestamp.toISOString(),
            activityIndex: firstAIdx,
            resource: trace[firstAIdx].resource,
            sourceActivity: src,
            targetActivity: tgt,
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
                violations.push({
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
                  resource: ev.resource || activeSrc.resource,
                  sourceActivity: src,
                  targetActivity: tgt,
                });
              }
              activeSrc = null; // Reset pairing window
            }
          }
        } else {
          // Total case lead-time SLA
          if (durationSeconds > maxDur) {
            const lastEv = trace[trace.length - 1];
            violations.push({
              ruleId: rule.id,
              ruleName: rule.name,
              ruleType: rule.ruleType,
              caseId,
              description: `Case lead time of ${formatDuration(durationSeconds)} exceeded SLA threshold ${formatDuration(maxDur)}.`,
              severity: 'warning',
              timestamp: lastEv?.timestamp.toISOString(),
              actualDurationSeconds: durationSeconds,
              maxDurationSeconds: maxDur,
              resource: lastEv?.resource,
            });
          }
        }
      }
      break;
    }

    case 'max_repetitions': {
      if (!src) break;
      const maxLimit =
        rule.maxOccurrences !== undefined && rule.maxOccurrences > 0
          ? Math.floor(rule.maxOccurrences)
          : 1;
      const matchingEvents = trace.filter((ev) => ev.activity === src);
      const count = matchingEvents.length;
      if (count > maxLimit) {
        const violatingEv = matchingEvents[maxLimit];
        const activityIndex = trace.indexOf(violatingEv);
        violations.push({
          ruleId: rule.id,
          ruleName: rule.name,
          ruleType: rule.ruleType,
          caseId,
          description: `Activity '${src}' occurred ${count} times, exceeding maximum repetition limit of ${maxLimit}x.`,
          severity: 'warning',
          timestamp: violatingEv?.timestamp ? violatingEv.timestamp.toISOString() : undefined,
          activityIndex: activityIndex >= 0 ? activityIndex : undefined,
          actualDurationSeconds: count,
          maxDurationSeconds: maxLimit,
          resource: violatingEv?.resource,
          sourceActivity: src,
        });
      }
      break;
    }

    case 'max_activity_occurrences': {
      if (!src) break;
      const maxLimit =
        rule.maxOccurrences !== undefined && rule.maxOccurrences > 0
          ? Math.floor(rule.maxOccurrences)
          : 1;
      const matchingEvents = trace.filter((ev) => ev.activity === src);
      const count = matchingEvents.length;
      if (count > maxLimit) {
        const violatingEv = matchingEvents[maxLimit];
        const activityIndex = trace.indexOf(violatingEv);
        violations.push({
          ruleId: rule.id,
          ruleName: rule.name,
          ruleType: rule.ruleType,
          caseId,
          description: `Activity '${src}' occurred ${count} times, exceeding maximum allowed occurrences of ${maxLimit}x.`,
          severity: 'warning',
          timestamp: violatingEv?.timestamp ? violatingEv.timestamp.toISOString() : undefined,
          activityIndex: activityIndex >= 0 ? activityIndex : undefined,
          actualDurationSeconds: count,
          maxDurationSeconds: maxLimit,
          resource: violatingEv?.resource,
          sourceActivity: src,
        });
      }
      break;
    }

    case 'max_transition_repeats': {
      if (!src || !tgt) break;
      const maxLimit =
        rule.maxOccurrences !== undefined && rule.maxOccurrences > 0
          ? Math.floor(rule.maxOccurrences)
          : 1;
      let count = 0;
      let firstBreachIdx = -1;
      let firstBreachEv: GenericEvent | undefined;

      for (let idx = 0; idx < trace.length - 1; idx++) {
        if (trace[idx].activity === src && trace[idx + 1].activity === tgt) {
          count++;
          if (count > maxLimit && firstBreachIdx === -1) {
            firstBreachIdx = idx + 1;
            firstBreachEv = trace[idx + 1];
          }
        }
      }

      if (count > maxLimit) {
        const desc =
          src === tgt
            ? `Self-loop transition on '${src}' repeated ${count} times, exceeding loop limit of ${maxLimit}x.`
            : `Transition from '${src}' to '${tgt}' repeated ${count} times, exceeding maximum limit of ${maxLimit}x.`;

        violations.push({
          ruleId: rule.id,
          ruleName: rule.name,
          ruleType: rule.ruleType,
          caseId,
          description: desc,
          severity: 'warning',
          timestamp: firstBreachEv?.timestamp ? firstBreachEv.timestamp.toISOString() : undefined,
          activityIndex: firstBreachIdx >= 0 ? firstBreachIdx : undefined,
          actualDurationSeconds: count,
          maxDurationSeconds: maxLimit,
          resource: firstBreachEv?.resource,
          sourceActivity: src,
          targetActivity: tgt,
        });
      }
      break;
    }

    case 'forbidden_transition': {
      if (!src || !tgt) break;
      for (let idx = 0; idx < trace.length - 1; idx++) {
        if (trace[idx].activity === src && trace[idx + 1].activity === tgt) {
          const nextEv = trace[idx + 1];
          violations.push({
            ruleId: rule.id,
            ruleName: rule.name,
            ruleType: rule.ruleType,
            caseId,
            description: `Forbidden transition from '${src}' to '${tgt}' occurred at step ${idx + 1} -> ${idx + 2}.`,
            severity: 'critical',
            timestamp: nextEv.timestamp.toISOString(),
            activityIndex: idx + 1,
            resource: nextEv.resource || trace[idx].resource,
            sourceActivity: src,
            targetActivity: tgt,
          });
        }
      }
      break;
    }
  }

  return { inScope: true, violations };
}

/**
 * Pure TypeScript Conformance Evaluation Engine.
 * Evaluates an event log against active rules, computing Global Fitness and trace audit roster.
 */
export function evaluateConformance(
  rawEvents: EventRecord[] | any[],
  rules: ConformanceRule[],
  whitelistedExceptionsOrConfig?: WhitelistedException[] | any,
  maybeWhitelistedExceptions?: WhitelistedException[]
): ConformanceAuditResult {
  const whitelistedExceptions: WhitelistedException[] | undefined = Array.isArray(whitelistedExceptionsOrConfig)
    ? whitelistedExceptionsOrConfig
    : Array.isArray(maybeWhitelistedExceptions)
    ? maybeWhitelistedExceptions
    : whitelistedExceptionsOrConfig?.whitelistedExceptions;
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
  const ruleInScopeCases = new Map<string, Set<string>>();
  const ruleOutOfScopeCases = new Map<string, Set<string>>();

  for (const r of activeRules) {
    ruleAffectedCases.set(r.id, new Set());
    ruleViolationCounts.set(r.id, 0);
    ruleInScopeCases.set(r.id, new Set());
    ruleOutOfScopeCases.set(r.id, new Set());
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

    // Resource attribution for trace
    const involvedSet = new Set<string>();
    const resCounts = new Map<string, number>();
    for (const ev of trace) {
      if (ev.resource && typeof ev.resource === 'string') {
        const trimmed = ev.resource.trim();
        if (trimmed) {
          involvedSet.add(trimmed);
          resCounts.set(trimmed, (resCounts.get(trimmed) || 0) + 1);
        }
      }
    }
    const involvedResources = Array.from(involvedSet).sort();
    let primaryResource: string | undefined;
    let maxCount = 0;
    for (const [r, count] of resCounts.entries()) {
      if (count > maxCount || (count === maxCount && (!primaryResource || r < primaryResource))) {
        primaryResource = r;
        maxCount = count;
      }
    }

    const caseViolations: RuleViolation[] = [];
    let applicableRulesForCase = 0;

    for (const rule of activeRules) {
      const evalRes = evaluateRuleOnCase(trace, rule, caseId);
      if (!evalRes.inScope) {
        ruleOutOfScopeCases.get(rule.id)?.add(caseId);
        continue; // Exclude out-of-scope cases from evaluation & denominator!
      }

      ruleInScopeCases.get(rule.id)?.add(caseId);
      applicableRulesForCase++;

      if (evalRes.violations.length > 0) {
        caseViolations.push(...evalRes.violations);
      }
    }

    // Whitelist Partitioning
    const { activeViolations, whitelistedViolations } = filterWhitelistedViolations(
      caseViolations,
      whitelistedExceptions,
      caseId
    );

    const caseWhitelistReason = whitelistedExceptions?.find((w) => {
      return (
        (w.type === 'case' && w.caseId === caseId) ||
        (w.caseId === caseId && !w.ruleId && !w.sourceActivity)
      );
    })?.reason;

    const hasWhitelistedViolation =
      caseWhitelistReason !== undefined || whitelistedViolations.length > 0;

    const activeViolatedRuleIdsSet = new Set<string>();
    for (const v of activeViolations) {
      activeViolatedRuleIdsSet.add(v.ruleId);
      ruleAffectedCases.get(v.ruleId)?.add(caseId);
      ruleViolationCounts.set(v.ruleId, (ruleViolationCounts.get(v.ruleId) || 0) + 1);
    }

    const totalActiveViolations = activeViolations.length;
    totalViolationsAll += totalActiveViolations;
    const isCompliant = totalActiveViolations === 0;
    if (isCompliant) compliantCasesCount++;

    const caseFitness =
      applicableRulesForCase === 0
        ? 1.0
        : Math.max(0.0, 1.0 - Math.min(applicableRulesForCase, totalActiveViolations) / applicableRulesForCase);

    caseRecords.push({
      caseId,
      isCompliant,
      fitness: caseFitness,
      fitnessScore: Math.round(caseFitness * 1000) / 10,
      totalViolations: totalActiveViolations,
      violatedRuleIds: Array.from(activeViolatedRuleIdsSet),
      traceLength,
      durationSeconds,
      violations: caseViolations, // Retain full forensic violations
      primaryResource,
      involvedResources: involvedResources.length > 0 ? involvedResources : undefined,
      isWhitelisted: hasWhitelistedViolation,
      whitelistReason: caseWhitelistReason,
    });
  }

  // 4. Calculate RuleEvaluationResult aggregates
  const ruleEvaluations: RuleEvaluationResult[] = activeRules.map(rule => {
    const inScope = ruleInScopeCases.get(rule.id) || new Set();
    const outOfScope = ruleOutOfScopeCases.get(rule.id) || new Set();
    const inScopeCount = inScope.size;
    const affected = ruleAffectedCases.get(rule.id) || new Set();
    const violationCount = ruleViolationCounts.get(rule.id) || 0;
    const compliantCount = inScopeCount - affected.size;
    const rate = inScopeCount > 0 ? compliantCount / inScopeCount : 1.0;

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
      totalEvaluated: inScopeCount,
      inScopeCases: inScopeCount,
      outOfScopeCases: outOfScope.size,
    };
  });

  // 5. Calculate Global Overall Fitness
  let totalAssertions = 0;
  for (const r of activeRules) {
    totalAssertions += ruleInScopeCases.get(r.id)?.size ?? 0;
  }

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

export interface SynthesizedBaselineResult {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
  compliantCaseCount: number;
  compliantCasesCount: number;
  totalCaseCount: number;
  totalCasesCount: number;
  complianceRate: number;
  isFallback: boolean;
  dominantVariant?: {
    activities: string[];
    caseCount: number;
    percentage: number;
  };
}

/**
 * Synthesizes a reference WorkFlow Net from the 100% compliant cohort of traces.
 *
 * Algorithm:
 * 1. Evaluates raw event log against active conformance rules.
 * 2. Filters cases with zero rule violations (isCompliant === true).
 * 3. If no cases are compliant, falls back to the full dataset with a warning flag (isFallback = true).
 * 4. Extracts the dominant sequential variant (most frequent sequence of activities) from the cohort.
 * 5. Generates a valid WorkFlow Net with Start Event, distinct Task nodes, End Event, and Sequence Flow edges
 *    conforming strictly to BpmnLayoutNode[] and BpmnLayoutEdge[] for ELK layout and BPMN 2.0 XML export.
 */
export function synthesizeBaselineModelFromCompliantTraces(
  events: EventRecord[] | any[],
  rules: ConformanceRule[]
): SynthesizedBaselineResult {
  if (!events || events.length === 0) {
    return {
      nodes: [],
      edges: [],
      compliantCaseCount: 0,
      compliantCasesCount: 0,
      totalCaseCount: 0,
      totalCasesCount: 0,
      complianceRate: 1.0,
      isFallback: true,
    };
  }

  // 1. Evaluate compliance across all cases
  const auditResult = evaluateConformance(events, rules);
  const totalCaseCount = auditResult.totalCases;
  const compliantRecords = auditResult.caseRecords.filter((r) => r.isCompliant);
  const compliantCaseCount = compliantRecords.length;
  const isFallback = compliantCaseCount === 0;

  const targetCaseIds = new Set<string>(
    isFallback
      ? auditResult.caseRecords.map((r) => r.caseId)
      : compliantRecords.map((r) => r.caseId)
  );

  // 2. Group target events by case and sort chronologically
  const caseMap = new Map<string, Array<{ activity: string; timestamp: Date }>>();
  for (const raw of events) {
    const caseId = String((raw as any).case_id ?? (raw as any).caseId ?? '');
    if (!targetCaseIds.has(caseId)) continue;

    const activity = String((raw as any).activity ?? '').trim();
    const rawTs = (raw as any).timestamp;
    const ts = rawTs instanceof Date ? rawTs : new Date(rawTs);

    let list = caseMap.get(caseId);
    if (!list) {
      list = [];
      caseMap.set(caseId, list);
    }
    list.push({ activity, timestamp: ts });
  }

  for (const list of caseMap.values()) {
    list.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // 3. Extract dominant trace sequence from the cohort
  const variantFrequency = new Map<string, { activities: string[]; count: number }>();
  for (const list of caseMap.values()) {
    const trace = list.map((e) => e.activity).filter(Boolean);
    if (trace.length === 0) continue;
    const key = trace.join('§§§');
    const existing = variantFrequency.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      variantFrequency.set(key, { activities: trace, count: 1 });
    }
  }

  const sortedVariants = Array.from(variantFrequency.values()).sort((a, b) => b.count - a.count);
  const dominant = sortedVariants[0];

  if (!dominant || dominant.activities.length === 0) {
    return {
      nodes: [],
      edges: [],
      compliantCaseCount,
      compliantCasesCount: compliantCaseCount,
      totalCaseCount,
      totalCasesCount: totalCaseCount,
      complianceRate: totalCaseCount > 0 ? compliantCaseCount / totalCaseCount : 1.0,
      isFallback,
    };
  }

  const dominantActivities = dominant.activities;
  const cohortCaseCount = targetCaseIds.size;
  const percentage = cohortCaseCount > 0 ? (dominant.count / cohortCaseCount) * 100 : 100;

  // 4. Construct BpmnLayoutNode[] and BpmnLayoutEdge[] WorkFlow Net
  const nodes: BpmnLayoutNode[] = [];
  const edges: BpmnLayoutEdge[] = [];

  const startId = '__synth_start__';
  const endId = '__synth_end__';

  nodes.push({
    id: startId,
    kind: 'event',
    label: 'Start',
    eventSubKind: 'start',
  });

  const taskIds: string[] = [];
  for (let idx = 0; idx < dominantActivities.length; idx++) {
    const act = dominantActivities[idx];
    const sanitizedName = act.replace(/[^a-zA-Z0-9_]/g, '_');
    const taskId = `task_${sanitizedName}_${idx + 1}`;
    taskIds.push(taskId);

    nodes.push({
      id: taskId,
      kind: 'task',
      label: act,
    });
  }

  nodes.push({
    id: endId,
    kind: 'event',
    label: 'End',
    eventSubKind: 'end',
  });

  // Connect linear chain: Start -> Task 1 -> Task 2 -> ... -> End
  const chain = [startId, ...taskIds, endId];
  for (let i = 0; i < chain.length - 1; i++) {
    edges.push({
      id: `synth_flow_${i + 1}`,
      source: chain[i],
      target: chain[i + 1],
    });
  }

  return {
    nodes,
    edges,
    compliantCaseCount,
    compliantCasesCount: compliantCaseCount,
    totalCaseCount,
    totalCasesCount: totalCaseCount,
    complianceRate: totalCaseCount > 0 ? compliantCaseCount / totalCaseCount : 1.0,
    isFallback,
    dominantVariant: {
      activities: dominantActivities,
      caseCount: dominant.count,
      percentage: Math.round(percentage * 10) / 10,
    },
  };
}
