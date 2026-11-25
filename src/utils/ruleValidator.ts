/**
 * Declarative Conformance Rule Consistency & Contradiction Validator.
 * Implements non-blocking static analysis across the 6 conflict categories
 * mapped in Milestone 1, with 100% parity to src-tauri/src/conformance.rs
 * and src/services/conformanceEngine.ts.
 */

import type {
  ConformanceRule,
  ConflictType,
  RuleConflictWarning,
} from '../types/conformance';
import { getRuleSource, getRuleTarget, isRuleActive } from '../types/conformance';

export interface ConflictCategoryMeta {
  type: ConflictType;
  label: string;
  defaultSeverity: 'critical' | 'warning';
  description: string;
}

export const CONFLICT_CATEGORIES: Record<string, ConflictCategoryMeta> = {
  mandatory_vs_forbidden: {
    type: 'mandatory_vs_forbidden',
    label: 'Mandatory vs Forbidden',
    defaultSeverity: 'critical',
    description: 'An activity is declared both mandatory and strictly forbidden.',
  },
  sequence_vs_forbidden: {
    type: 'sequence_vs_forbidden',
    label: 'Sequence vs Forbidden',
    defaultSeverity: 'warning',
    description: 'A required sequence targets or originates from a forbidden activity.',
  },
  conflicting_successors: {
    type: 'conflicting_successors',
    label: 'Conflicting Direct Successors',
    defaultSeverity: 'critical',
    description: 'An activity has multiple conflicting directly-follows targets in a linear trace.',
  },
  mutual_cycle: {
    type: 'mutual_cycle',
    label: 'Circular Dependency',
    defaultSeverity: 'warning',
    description: 'Two rules enforce immediate mutual succession, forming an endless oscillation.',
  },
  invalid_sla: {
    type: 'invalid_sla',
    label: 'Invalid SLA Threshold',
    defaultSeverity: 'critical',
    description: 'SLA rule specifies a non-positive, zero, or non-finite duration limit.',
  },
  duplicate_rule: {
    type: 'duplicate_rule',
    label: 'Redundant / Subsumed Rule',
    defaultSeverity: 'warning',
    description: 'Identical constraints or redundant SLA thresholds distort Global Fitness scoring.',
  },
};

/**
 * Validates active rules and returns structured conflict warnings.
 * NON-BLOCKING: Returns warning objects without throwing exceptions.
 */
export function validateRules(rules: ConformanceRule[]): RuleConflictWarning[] {
  const warnings: RuleConflictWarning[] = [];
  const activeRules = rules.filter(isRuleActive);
  const n = activeRules.length;
  if (n === 0) return warnings;

  // 1. Single-rule validity checks (e.g. Invalid SLA)
  for (const rule of activeRules) {
    if (rule.ruleType === 'sla_max_duration') {
      const maxDur = rule.maxDurationSeconds;
      if (maxDur === undefined || maxDur === null || !Number.isFinite(maxDur) || maxDur <= 0) {
        warnings.push({
          type: 'invalid_sla',
          conflictType: 'invalid_sla',
          severity: 'critical',
          ruleIds: [rule.id],
          ruleIdA: rule.id,
          ruleNameA: rule.name,
          message: `Invalid SLA: Rule '${rule.name}' specifies non-positive duration threshold: ${maxDur ?? 0}s.`,
        });
      }
    }
  }

  // 2. Pairwise cross-rule contradiction analysis
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const r1 = activeRules[i];
      const r2 = activeRules[j];

      const r1Src = getRuleSource(r1);
      const r1Tgt = getRuleTarget(r1);
      const r2Src = getRuleSource(r2);
      const r2Tgt = getRuleTarget(r2);

      // Category 6: Duplicate & Subsumed Rules
      const isCaseSla =
        r1.ruleType === 'sla_max_duration' &&
        r1Src === '' &&
        r1Tgt === '' &&
        r2Src === '' &&
        r2Tgt === '';
      const isStandardDuplicate =
        r1Src === r2Src && r1Tgt === r2Tgt && r1Src !== '';

      if (r1.ruleType === r2.ruleType && (isStandardDuplicate || isCaseSla)) {
        if (r1.ruleType === 'sla_max_duration') {
          const d1 = r1.maxDurationSeconds ?? 0;
          const d2 = r2.maxDurationSeconds ?? 0;
          const targetDesc = isCaseSla
            ? 'total case lead time'
            : `'${r1Src}' -> '${r1Tgt}'`;

          if (d1 === d2) {
            warnings.push({
              type: 'duplicate_rule',
              conflictType: 'duplicate_rule',
              severity: 'warning',
              ruleIds: [r1.id, r2.id],
              ruleIdA: r1.id,
              ruleIdB: r2.id,
              ruleNameA: r1.name,
              ruleNameB: r2.name,
              message: `Redundancy: Rule '${r1.name}' and rule '${r2.name}' define identical SLA thresholds (${d1}s) for ${targetDesc}.`,
            });
          } else {
            const [tighter, looser] = d1 < d2 ? [r1, r2] : [r2, r1];
            warnings.push({
              type: 'duplicate_rule',
              conflictType: 'duplicate_rule',
              severity: 'warning',
              ruleIds: [tighter.id, looser.id],
              ruleIdA: tighter.id,
              ruleIdB: looser.id,
              ruleNameA: tighter.name,
              ruleNameB: looser.name,
              message: `Redundancy: Rule '${tighter.name}' (SLA <= ${tighter.maxDurationSeconds}s) subsumes rule '${looser.name}' (SLA <= ${looser.maxDurationSeconds}s) for ${targetDesc}.`,
            });
          }
        } else {
          warnings.push({
            type: 'duplicate_rule',
            conflictType: 'duplicate_rule',
            severity: 'warning',
            ruleIds: [r1.id, r2.id],
            ruleIdA: r1.id,
            ruleIdB: r2.id,
            ruleNameA: r1.name,
            ruleNameB: r2.name,
            message: `Redundancy: Rule '${r1.name}' and rule '${r2.name}' define identical constraints on '${r1Src}'. Evaluating duplicate rules skews Global Fitness.`,
          });
        }
      }

      // Category 1: Mandatory vs Forbidden
      const checkMandatoryForbidden = (mand: ConformanceRule, forb: ConformanceRule) => {
        if (mand.ruleType === 'mandatory' && forb.ruleType === 'forbidden') {
          const actMand = getRuleSource(mand);
          const actForb = getRuleSource(forb);
          if (actMand && actMand === actForb) {
            warnings.push({
              type: 'mandatory_vs_forbidden',
              conflictType: 'mandatory_vs_forbidden',
              severity: 'critical',
              ruleIds: [mand.id, forb.id],
              ruleIdA: mand.id,
              ruleIdB: forb.id,
              ruleNameA: mand.name,
              ruleNameB: forb.name,
              message: `Contradiction: Rule '${mand.name}' (Mandatory) and Rule '${forb.name}' (Forbidden) conflict on activity '${actMand}'. No trace can satisfy both.`,
            });
          }
        }
      };
      checkMandatoryForbidden(r1, r2);
      checkMandatoryForbidden(r2, r1);

      // Category 2: Sequence vs Forbidden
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
              conflictType: 'sequence_vs_forbidden',
              severity: 'warning',
              ruleIds: [seq.id, forb.id],
              ruleIdA: seq.id,
              ruleIdB: forb.id,
              ruleNameA: seq.name,
              ruleNameB: forb.name,
              message: `Conflict: Rule '${seq.name}' requires following '${sTgt}', but '${sTgt}' is forbidden by '${forb.name}'.`,
            });
          }

          if (seq.ruleType === 'eventually_follows' && sSrc && fAct && sSrc === fAct) {
            warnings.push({
              type: 'sequence_vs_forbidden',
              conflictType: 'sequence_vs_forbidden',
              severity: 'warning',
              ruleIds: [seq.id, forb.id],
              ruleIdA: seq.id,
              ruleIdB: forb.id,
              ruleNameA: seq.name,
              ruleNameB: forb.name,
              message: `Conflict: Rule '${seq.name}' requires '${sSrc}' to precede '${sTgt}', but '${sSrc}' is strictly forbidden by '${forb.name}'.`,
            });
          }
        }
      };
      checkSeqForbidden(r1, r2);
      checkSeqForbidden(r2, r1);

      // Category 3: Conflicting Direct Successors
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
          conflictType: 'conflicting_successors',
          severity: 'critical',
          ruleIds: [r1.id, r2.id],
          ruleIdA: r1.id,
          ruleIdB: r2.id,
          ruleNameA: r1.name,
          ruleNameB: r2.name,
          message: `Non-deterministic sequence conflict: Activity '${r1Src}' has multiple conflicting directly-follows targets ('${r1Tgt}', '${r2Tgt}') defined in '${r1.name}', '${r2.name}'.`,
        });
      }

      // Category 4: Mutual Direct Cycle (Deadlock)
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
          conflictType: 'mutual_cycle',
          severity: 'warning',
          ruleIds: [r1.id, r2.id],
          ruleIdA: r1.id,
          ruleIdB: r2.id,
          ruleNameA: r1.name,
          ruleNameB: r2.name,
          message: `Circular Dependency: Rule '${r1.name}' (${r1Src} -> ${r1Tgt}) and rule '${r2.name}' (${r2Src} -> ${r2Tgt}) form an immediate mutual loop. Finite non-looping traces will trigger termination violations.`,
        });
      }
    }
  }

  return warnings;
}

/**
 * Returns plain string warning formulations (compatible with test harnesses).
 */
export function validateRuleConsistency(rules: ConformanceRule[]): string[] {
  return validateRules(rules).map((w) => w.message);
}

/**
 * Checks whether any contradiction exists among active rules.
 */
export function hasContradictions(rules: ConformanceRule[]): boolean {
  return validateRules(rules).length > 0;
}

/**
 * Filters conflicts affecting a specific rule ID.
 */
export function getConflictsForRule(ruleId: string, rules: ConformanceRule[]): RuleConflictWarning[] {
  return validateRules(rules).filter((w) => w.ruleIds.includes(ruleId));
}

/**
 * Evaluates draft rule against existing rules in real-time inside RuleBuilderDrawer.
 */
export function findDraftConflicts(
  draftRule: ConformanceRule,
  existingRules: ConformanceRule[]
): RuleConflictWarning[] {
  const simulatedList = [
    ...existingRules.filter((r) => r.id !== draftRule.id),
    { ...draftRule, isEnabled: true, enabled: true },
  ];
  return validateRules(simulatedList).filter((w) => w.ruleIds.includes(draftRule.id));
}
