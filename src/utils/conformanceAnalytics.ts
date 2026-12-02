/**
 * Conformance Analytics & Problem Ranking Engine.
 * Pure in-memory TypeScript calculation engine (<2ms execution).
 * Zero external runtime dependencies.
 */

import type {
  CaseAuditRecord,
  ConformanceAuditResult,
  ConformanceCategoryBreakdown,
  ConformanceOverviewSummary,
  ConformanceRule,
  DualPerspectiveVerdict,
  ProblemCategory,
  ProblemSeverity,
  RankedProblemFinding,
  RuleType,
  RuleVerdictStatus,
  RuleViolation,
  TopologyVerdictStatus,
  WhitelistedException,
} from '../types/conformance';
import type { BpmnReplayResult, ReferenceModelType } from '../types/bpmn';
import type { EventRecord } from '../types/processMining';
import {
  isRuleActive,
  getRuleSource,
  getRuleTarget,
} from '../types/conformance';
import { calculateMedian } from '../services/tauriApi';

/**
 * Maps a ruleType or deviation string into one of the 5 standardized Problem Categories.
 */
export function mapRuleTypeToCategory(ruleType: string): ProblemCategory {
  switch (ruleType) {
    case 'sla_max_duration':
      return 'sla_breach';
    case 'mandatory':
      return 'skipped_mandatory';
    case 'forbidden':
    case 'forbidden_transition':
      return 'forbidden_transition';
    case 'max_repetitions':
    case 'max_activity_occurrences':
    case 'max_transition_repeats':
      return 'excessive_rework';
    case 'directly_follows':
    case 'eventually_follows':
    case 'structural_deviation':
    default:
      return 'structural_deviation';
  }
}

/**
 * Returns a human-friendly label for a ProblemCategory.
 */
export function getCategoryLabel(category: ProblemCategory): string {
  switch (category) {
    case 'sla_breach':
      return 'SLA Time Breaches';
    case 'skipped_mandatory':
      return 'Skipped Mandatory Steps';
    case 'forbidden_transition':
      return 'Forbidden Transitions';
    case 'excessive_rework':
      return 'Excessive Rework Loops';
    case 'structural_deviation':
      return 'Structural Deviations';
  }
}

/**
 * Deterministic severity assignment based on PRD hierarchy and impact score.
 */
export function classifyProblemSeverity(
  category: ProblemCategory,
  affectedCasePercentage: number,
  slaTargetSeconds?: number,
  deltaOverrunSeconds?: number,
  ruleSeverity?: string,
  impactScore?: number
): ProblemSeverity {
  // 1. Critical Tier
  if (category === 'skipped_mandatory') return 'critical';
  if (category === 'forbidden_transition') return 'critical';
  if (ruleSeverity === 'critical') return 'critical';
  if (category === 'structural_deviation' && affectedCasePercentage >= 15.0) return 'critical';
  if (affectedCasePercentage >= 30.0) return 'critical';
  if (impactScore !== undefined && impactScore >= 50.0) return 'critical';

  if (
    category === 'sla_breach' &&
    slaTargetSeconds !== undefined &&
    slaTargetSeconds > 0 &&
    deltaOverrunSeconds !== undefined
  ) {
    // Extreme delay (> 2x target or > 1x target on >= 25% cases)
    if (deltaOverrunSeconds >= 2 * slaTargetSeconds) {
      return 'critical';
    }
    if (deltaOverrunSeconds > slaTargetSeconds && affectedCasePercentage >= 25.0) {
      return 'critical';
    }
  }

  // 2. Major Tier
  if (affectedCasePercentage >= 10.0) return 'major';
  if (impactScore !== undefined && impactScore >= 20.0) return 'major';
  if (
    category === 'sla_breach' &&
    slaTargetSeconds !== undefined &&
    slaTargetSeconds > 0 &&
    deltaOverrunSeconds !== undefined &&
    deltaOverrunSeconds > 0
  ) {
    return 'major';
  }
  if (category === 'excessive_rework' && affectedCasePercentage >= 5.0) {
    return 'major';
  }
  if (category === 'structural_deviation' && affectedCasePercentage >= 5.0) {
    return 'major';
  }

  // 3. Minor Tier (mild delay, sporadic rework/deviation < 5%)
  return 'minor';
}

/**
 * Computes Composite Impact Score:
 * Impact Score = Severity Weight * (Affected Cases / Total Cases * 100) * Delay Factor
 * where Critical = 3.0, Major = 2.0, Minor = 1.0,
 * and Delay Factor = 1.0 + min(2.0, Delta Overrun / Target SLA) clamped to max 3.0.
 */
export function calculateImpactScore(
  severity: ProblemSeverity,
  affectedCasePercentage: number,
  slaTargetSeconds?: number,
  deltaOverrunSeconds?: number
): number {
  const severityWeight = severity === 'critical' ? 3.0 : severity === 'major' ? 2.0 : 1.0;

  let delayFactor = 1.0;
  if (
    slaTargetSeconds !== undefined &&
    Number.isFinite(slaTargetSeconds) &&
    slaTargetSeconds > 0 &&
    deltaOverrunSeconds !== undefined &&
    Number.isFinite(deltaOverrunSeconds) &&
    deltaOverrunSeconds > 0
  ) {
    const overrunRatio = deltaOverrunSeconds / slaTargetSeconds;
    delayFactor = 1.0 + Math.min(2.0, overrunRatio);
  }

  const rawScore = severityWeight * affectedCasePercentage * delayFactor;
  return Math.round(rawScore * 10) / 10;
}

/**
 * Computes the complete ranked list of problem findings from audit results and event logs.
 */
export function computeRankedProblemFindings(
  auditResult?: ConformanceAuditResult | null,
  _events: EventRecord[] = [],
  rules: ConformanceRule[] = [],
  whitelistedExceptions: WhitelistedException[] = [],
  options?: { maxFindings?: number; bpmnReplayResult?: BpmnReplayResult | null }
): RankedProblemFinding[] {
  const replayResult = options?.bpmnReplayResult;
  const caseRecords = auditResult?.caseAuditRecords || auditResult?.caseRecords || [];

  let totalCases = auditResult?.totalCases ?? caseRecords.length;
  if ((!totalCases || totalCases === 0) && replayResult?.totalCases) {
    totalCases = replayResult.totalCases;
  }
  if ((!totalCases || totalCases === 0) && replayResult?.caseRecords?.length) {
    totalCases = replayResult.caseRecords.length;
  }
  if ((!totalCases || totalCases === 0) && _events && _events.length > 0) {
    totalCases = new Set(_events.map((e) => e.case_id)).size;
  }
  totalCases = Math.max(0, totalCases);

  const hasAuditData = caseRecords.length > 0;
  const hasReplayData = Boolean(
    replayResult &&
    ((replayResult.caseRecords && replayResult.caseRecords.length > 0) ||
     (replayResult.deviatingEdges && replayResult.deviatingEdges.length > 0))
  );

  if (totalCases === 0 || (!hasAuditData && !hasReplayData)) {
    return [];
  }

  const safeRules = Array.isArray(rules) ? rules : [];
  const safeExceptions = Array.isArray(whitelistedExceptions) ? whitelistedExceptions : [];

  const rulesMap = new Map<string, ConformanceRule>();
  for (const rule of safeRules) {
    rulesMap.set(rule.id, rule);
  }

  // Pre-index caseRecords into Map for O(1) whitelist resolution
  const caseMap = new Map<string, CaseAuditRecord>();
  for (const cr of caseRecords) {
    if (cr && cr.caseId) {
      caseMap.set(cr.caseId, cr);
    }
  }

  // Pre-index whitelisted case IDs for O(1) membership lookup
  const whitelistedCaseIds = new Set<string>();
  for (const w of safeExceptions) {
    if (w.type === 'case' && w.caseId) {
      whitelistedCaseIds.add(w.caseId);
    }
  }

  // Group all violations by rule or unique activity/category signature
  interface ViolationGroup {
    key: string;
    ruleId?: string;
    rule?: ConformanceRule;
    ruleType: string;
    title: string;
    description: string;
    sourceActivity?: string;
    targetActivity?: string;
    violations: RuleViolation[];
    caseIds: Set<string>;
    resourcesMap: Map<string, number>;
  }

  const groups = new Map<string, ViolationGroup>();

  for (const caseRecord of caseRecords) {
    const caseId = caseRecord.caseId;
    const violations = caseRecord.violations || [];

    for (const v of violations) {
      const rule = v.ruleId ? rulesMap.get(v.ruleId) : undefined;
      const ruleType = v.ruleType || rule?.ruleType || 'unknown';
      const sourceAct = rule ? getRuleSource(rule) : undefined;
      const targetAct = rule ? getRuleTarget(rule) : undefined;

      const groupKey = v.ruleId || `${ruleType}::${sourceAct || ''}::${targetAct || ''}::${v.description || ''}`;

      let group = groups.get(groupKey);
      if (!group) {
        let title = rule?.name || v.ruleName || '';
        if (!title) {
          if (ruleType === 'sla_max_duration') {
            title = sourceAct && targetAct ? `SLA Breach: ${sourceAct} → ${targetAct}` : 'SLA Duration Breach';
          } else if (ruleType === 'mandatory') {
            title = sourceAct ? `Skipped Mandatory: ${sourceAct}` : 'Skipped Mandatory Step';
          } else if (ruleType === 'forbidden' || ruleType === 'forbidden_transition') {
            title = sourceAct && targetAct ? `Forbidden: ${sourceAct} → ${targetAct}` : 'Forbidden Transition';
          } else if (ruleType.includes('rework') || ruleType.includes('repeat')) {
            title = sourceAct ? `Excessive Rework: ${sourceAct}` : 'Excessive Rework Loop';
          } else {
            title = v.description || 'Process Deviation';
          }
        }

        const description = rule?.description || v.description || '';

        group = {
          key: groupKey,
          ruleId: v.ruleId,
          rule,
          ruleType,
          title,
          description,
          sourceActivity: sourceAct,
          targetActivity: targetAct,
          violations: [],
          caseIds: new Set<string>(),
          resourcesMap: new Map<string, number>(),
        };
        groups.set(groupKey, group);
      }

      group.violations.push(v);
      group.caseIds.add(caseId);

      // Extract and count resource attribution
      const res = (v.resource || caseRecord.primaryResource || '').trim();
      if (res) {
        group.resourcesMap.set(res, (group.resourcesMap.get(res) || 0) + 1);
      }
      if (caseRecord.involvedResources) {
        for (const ir of caseRecord.involvedResources) {
          const trimmed = ir.trim();
          if (trimmed && trimmed !== res) {
            group.resourcesMap.set(trimmed, (group.resourcesMap.get(trimmed) || 0) + 1);
          }
        }
      }
    }
  }

  const findings: RankedProblemFinding[] = [];

  for (const group of groups.values()) {
    const affectedCaseCount = group.caseIds.size;
    const affectedCasePercentage = totalCases > 0 ? Math.round((affectedCaseCount / totalCases) * 1000) / 10 : 0.0;
    const affectedCaseIds = Array.from(group.caseIds);

    const category = mapRuleTypeToCategory(group.ruleType);

    // SLA & Duration calculations
    let slaTargetSeconds: number | undefined = undefined;
    let actualMedianSeconds: number | undefined = undefined;
    let actualMeanSeconds: number | undefined = undefined;
    let deltaOverrunSeconds: number | undefined = undefined;

    if (category === 'sla_breach') {
      const rawTarget =
        group.rule?.maxDurationSeconds ??
        group.violations.find((v) => typeof v.maxDurationSeconds === 'number')?.maxDurationSeconds ??
        0;
      slaTargetSeconds = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 0;

      const durations = group.violations
        .map((v) => v.actualDurationSeconds)
        .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d >= 0);

      actualMedianSeconds = durations.length > 0 ? calculateMedian(durations) : 0;
      actualMeanSeconds =
        durations.length > 0 ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10 : 0;
      deltaOverrunSeconds = Math.max(0, actualMedianSeconds - slaTargetSeconds);
    }

    // Responsible resources sorted descending by frequency
    const responsibleResources = Array.from(group.resourcesMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([r]) => r);

    // Whitelist check
    const isRuleWhitelisted =
      Boolean(group.ruleId && safeExceptions.some((w) => w.type === 'rule' && w.ruleId === group.ruleId)) ||
      Boolean(
        group.sourceActivity &&
          group.targetActivity &&
          safeExceptions.some(
            (w) =>
              w.type === 'deviation' &&
              w.sourceActivity === group.sourceActivity &&
              w.targetActivity === group.targetActivity
          )
      );

    const areAllCasesWhitelisted =
      affectedCaseIds.length > 0 &&
      affectedCaseIds.every((cid) => {
        const cr = caseMap.get(cid);
        return cr?.isWhitelisted || whitelistedCaseIds.has(cid);
      });

    const isWhitelisted = isRuleWhitelisted || areAllCasesWhitelisted;

    // Severity & Impact Score
    let severity = classifyProblemSeverity(
      category,
      affectedCasePercentage,
      slaTargetSeconds,
      deltaOverrunSeconds,
      group.rule?.description?.includes('critical') ? 'critical' : undefined
    );

    let impactScore = calculateImpactScore(severity, affectedCasePercentage, slaTargetSeconds, deltaOverrunSeconds);

    // Dynamic elevation if composite impact score exceeds thresholds
    if (impactScore >= 50.0 && severity !== 'critical') {
      severity = 'critical';
      impactScore = calculateImpactScore(severity, affectedCasePercentage, slaTargetSeconds, deltaOverrunSeconds);
    } else if (impactScore >= 20.0 && severity === 'minor') {
      severity = 'major';
      impactScore = calculateImpactScore(severity, affectedCasePercentage, slaTargetSeconds, deltaOverrunSeconds);
    }

    findings.push({
      id: group.ruleId || `finding_${findings.length + 1}`,
      category,
      severity,
      title: group.title,
      description: group.description,
      ruleId: group.ruleId,
      ruleType: group.rule?.ruleType,
      sourceActivity: group.sourceActivity,
      targetActivity: group.targetActivity,
      affectedCaseCount,
      affectedCasePercentage,
      affectedCaseIds,
      impactScore,
      slaTargetSeconds,
      actualMedianSeconds,
      actualMeanSeconds,
      deltaOverrunSeconds,
      responsibleResources,
      isWhitelisted,
    });
  }

  // Process BPMN / Golden Variant Replay Result Deviations
  if (replayResult) {
    const replayCaseRecords = replayResult.caseRecords || [];

    // 1. Unmapped Activities
    const unmappedMap = new Map<string, Set<string>>();
    for (const cr of replayCaseRecords) {
      for (const d of cr.deviations || []) {
        if (d.type === 'unmapped_activity' && d.activity) {
          const act = d.activity.trim();
          if (!unmappedMap.has(act)) {
            unmappedMap.set(act, new Set());
          }
          unmappedMap.get(act)!.add(cr.caseId);
        }
      }
    }

    for (const [act, caseIdsSet] of unmappedMap.entries()) {
      const affectedCaseCount = caseIdsSet.size;
      const affectedCasePercentage =
        totalCases > 0 ? Math.round((affectedCaseCount / totalCases) * 1000) / 10 : 0.0;
      const affectedCaseIds = Array.from(caseIdsSet);
      const severity: ProblemSeverity = classifyProblemSeverity(
        'structural_deviation',
        affectedCasePercentage
      );
      const impactScore = calculateImpactScore(severity, affectedCasePercentage);

      // Whitelist check
      const isWhitelisted =
        safeExceptions.some(
          (w) =>
            (w.type === 'deviation' || (w as any).type === 'activity') &&
            w.sourceActivity === act
        ) ||
        (affectedCaseIds.length > 0 &&
          affectedCaseIds.every((cid) => whitelistedCaseIds.has(cid)));

      findings.push({
        id: `bpmn_unmapped_${act.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        category: 'structural_deviation',
        severity,
        title: `Unmapped Activity: ${act}`,
        description: `Activity '${act}' was executed in practice but is not defined in the Graph Baseline diagram.`,
        ruleType: 'structural_deviation' as any,
        sourceActivity: act,
        affectedCaseCount,
        affectedCasePercentage,
        affectedCaseIds,
        impactScore,
        responsibleResources: [],
        isWhitelisted,
      });
    }

    // 2. Deviating Edges
    for (const edge of replayResult.deviatingEdges || []) {
      const source = edge.source.trim();
      const target = edge.target.trim();
      const affectedCaseCount = edge.caseCount;
      const affectedCasePercentage =
        totalCases > 0 ? Math.round((affectedCaseCount / totalCases) * 1000) / 10 : 0.0;
      const affectedCaseIds = edge.sampleCaseIds || [];
      const severity: ProblemSeverity = classifyProblemSeverity(
        'structural_deviation',
        affectedCasePercentage
      );
      const impactScore = calculateImpactScore(severity, affectedCasePercentage);

      const isWhitelisted =
        safeExceptions.some(
          (w) =>
            w.type === 'deviation' &&
            w.sourceActivity === source &&
            w.targetActivity === target
        ) ||
        (affectedCaseIds.length > 0 &&
          affectedCaseIds.every((cid) => whitelistedCaseIds.has(cid)));

      findings.push({
        id: `bpmn_edge_${source.replace(/[^a-zA-Z0-9_-]/g, '_')}_${target.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        category: 'structural_deviation',
        severity,
        title: `Disallowed Transition: ${source} → ${target}`,
        description: `Direct transition from '${source}' to '${target}' is not permitted by the Graph Baseline model.`,
        ruleType: 'structural_deviation' as any,
        sourceActivity: source,
        targetActivity: target,
        affectedCaseCount,
        affectedCasePercentage,
        affectedCaseIds,
        impactScore,
        responsibleResources: [],
        isWhitelisted,
      });
    }

    // 3. Premature Terminations & Stranded Tokens
    const prematureCaseIds = new Set<string>();
    for (const cr of replayCaseRecords) {
      if (
        cr.remainingTokens > 0 ||
        (cr.deviations &&
          cr.deviations.some(
            (d) =>
              d.type === 'remaining_token' ||
              (d.type === 'missing_token' &&
                (!d.activity ||
                  d.description?.toLowerCase().includes('premature') ||
                  d.description?.toLowerCase().includes('terminal')))
          ))
      ) {
        prematureCaseIds.add(cr.caseId);
      }
    }

    if (prematureCaseIds.size > 0) {
      const affectedCaseCount = prematureCaseIds.size;
      const affectedCasePercentage =
        totalCases > 0 ? Math.round((affectedCaseCount / totalCases) * 1000) / 10 : 0.0;
      const affectedCaseIds = Array.from(prematureCaseIds);
      const severity: ProblemSeverity = 'critical';
      const impactScore = calculateImpactScore(severity, affectedCasePercentage);

      const isWhitelisted =
        affectedCaseIds.length > 0 &&
        affectedCaseIds.every((cid) => whitelistedCaseIds.has(cid));

      findings.push({
        id: 'bpmn_premature_stranded',
        category: 'skipped_mandatory',
        severity,
        title: 'Prematurely Terminated / Stalled Cases',
        description:
          'Process cases ended before reaching the official End Event or left unresolved workflow tokens (stalled).',
        ruleType: 'mandatory' as any,
        affectedCaseCount,
        affectedCasePercentage,
        affectedCaseIds,
        impactScore,
        responsibleResources: [],
        isWhitelisted,
      });
    }
  }

  // Sort descending by impactScore, breaking ties by affectedCaseCount
  findings.sort((a, b) => {
    if (b.impactScore !== a.impactScore) {
      return b.impactScore - a.impactScore;
    }
    return b.affectedCaseCount - a.affectedCaseCount;
  });

  if (options?.maxFindings && options.maxFindings > 0) {
    return findings.slice(0, options.maxFindings);
  }

  return findings;
}

/**
 * Computes Executive Conformance Overview Summary KPIs, Donut Metrics, and 5-way Category Breakdowns.
 */
export function computeConformanceOverviewSummary(
  auditResult: ConformanceAuditResult,
  _events: EventRecord[] = [],
  rules: ConformanceRule[] = [],
  whitelistedExceptions: WhitelistedException[] = []
): ConformanceOverviewSummary {
  const caseRecords = auditResult?.caseAuditRecords || auditResult?.caseRecords || [];
  const totalCases = auditResult?.totalCases ?? caseRecords.length;

  const compliantCasesCount =
    auditResult?.compliantCasesCount ?? auditResult?.compliantCases ?? caseRecords.filter((c) => c.isCompliant).length;

  const nonCompliantCasesCount =
    auditResult?.nonCompliantCasesCount ??
    auditResult?.nonCompliantCases ??
    Math.max(0, totalCases - compliantCasesCount);

  // Strict compliant cases: compliant with ZERO violations naturally and not whitelisted
  const strictCompliantCasesCount =
    totalCases > 0
      ? caseRecords.filter((c) => c.isCompliant && !c.isWhitelisted && (!c.violations || c.violations.length === 0))
          .length
      : 0;

  const caseComplianceRate =
    totalCases > 0 ? Math.round((compliantCasesCount / totalCases) * 1000) / 10 : 100.0;

  const strictComplianceRate =
    totalCases > 0 ? Math.round((strictCompliantCasesCount / totalCases) * 1000) / 10 : 100.0;

  let overallFitnessScore =
    auditResult?.overallFitnessScore ??
    (auditResult?.overallFitness !== undefined ? auditResult.overallFitness * 100.0 : 100.0);

  if (totalCases === 0) {
    overallFitnessScore = 100.0;
  }
  overallFitnessScore = Math.max(0.0, Math.min(100.0, Math.round(overallFitnessScore * 10) / 10));

  const totalViolationsCount =
    auditResult?.totalViolationsCount ??
    auditResult?.totalViolations ??
    caseRecords.reduce((sum, c) => sum + (c.violations?.length ?? 0), 0);

  const safeRules = Array.isArray(rules) ? rules : [];
  const safeExceptions = Array.isArray(whitelistedExceptions) ? whitelistedExceptions : [];

  const activeRulesCount = safeRules.filter(isRuleActive).length;

  // Compute category breakdowns
  const categoryStats: Record<ProblemCategory, { violationCount: number; caseIds: Set<string> }> = {
    sla_breach: { violationCount: 0, caseIds: new Set() },
    skipped_mandatory: { violationCount: 0, caseIds: new Set() },
    forbidden_transition: { violationCount: 0, caseIds: new Set() },
    excessive_rework: { violationCount: 0, caseIds: new Set() },
    structural_deviation: { violationCount: 0, caseIds: new Set() },
  };

  for (const caseRecord of caseRecords) {
    const caseId = caseRecord.caseId;
    for (const v of caseRecord.violations || []) {
      const cat = mapRuleTypeToCategory(v.ruleType || 'unknown');
      categoryStats[cat].violationCount += 1;
      categoryStats[cat].caseIds.add(caseId);
    }
  }

  const categoryBreakdowns: ConformanceCategoryBreakdown[] = (
    [
      'sla_breach',
      'skipped_mandatory',
      'forbidden_transition',
      'excessive_rework',
      'structural_deviation',
    ] as ProblemCategory[]
  ).map((category) => {
    const stat = categoryStats[category];
    const percentageOfViolations =
      totalViolationsCount > 0 ? Math.round((stat.violationCount / totalViolationsCount) * 1000) / 10 : 0.0;

    let defaultSeverity: ProblemSeverity = 'minor';
    if (category === 'skipped_mandatory' || category === 'forbidden_transition') {
      defaultSeverity = 'critical';
    } else if (category === 'excessive_rework') {
      defaultSeverity = 'major';
    } else if (category === 'sla_breach') {
      defaultSeverity = stat.violationCount > 0 ? 'major' : 'minor';
    }

    return {
      category,
      label: getCategoryLabel(category),
      violationCount: stat.violationCount,
      caseCount: stat.caseIds.size,
      percentageOfViolations,
      severity: defaultSeverity,
    };
  });

  // Calculate problem findings to obtain accurate critical/major/minor counts
  const findings = computeRankedProblemFindings(auditResult, _events, safeRules, safeExceptions);
  const criticalProblemsCount = findings.filter((f) => f.severity === 'critical').length;
  const majorProblemsCount = findings.filter((f) => f.severity === 'major').length;
  const minorProblemsCount = findings.filter((f) => f.severity === 'minor').length;

  return {
    overallFitnessScore,
    caseComplianceRate,
    totalCases,
    compliantCasesCount,
    nonCompliantCasesCount,
    strictCompliantCasesCount,
    strictComplianceRate,
    totalViolationsCount,
    activeRulesCount,
    categoryBreakdowns,
    criticalProblemsCount,
    majorProblemsCount,
    minorProblemsCount,
    // Backward compatibility aliases
    overallFitness: Math.round((overallFitnessScore / 100.0) * 10000) / 10000,
    totalViolations: totalViolationsCount,
    compliantCases: compliantCasesCount,
    nonCompliantCases: nonCompliantCasesCount,
  };
}

/**
 * Escapes a cell according to RFC 4180 rules and neutralizes CSV formula injection (DDE).
 */
export function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  if (val === undefined || val === null) return '';
  let str = String(val);

  // Neutralize CSV formula injection if the string starts with formula triggers (=, +, -, @)
  if (
    typeof val !== 'number' &&
    (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@'))
  ) {
    str = `'${str}`;
  }

  if (str.includes(',') || str.includes('"') || str.includes('\r') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 compliant CSV export from ranked problem findings.
 */
export function exportFindingsToCsv(findings: RankedProblemFinding[], _totalCases?: number): string {
  const headers = [
    'Rank',
    'ID',
    'Category',
    'Severity',
    'Title',
    'Impact Score',
    'Affected Cases',
    'Affected %',
    'SLA Target (s)',
    'Median Actual (s)',
    'Overrun (s)',
    'Responsible Resources',
    'Whitelisted',
  ];

  const rows = findings.map((f, index) => {
    return [
      index + 1,
      f.id,
      f.category,
      f.severity,
      f.title,
      f.impactScore,
      f.affectedCaseCount,
      f.affectedCasePercentage,
      f.slaTargetSeconds !== undefined ? f.slaTargetSeconds : '',
      f.actualMedianSeconds !== undefined ? f.actualMedianSeconds : '',
      f.deltaOverrunSeconds !== undefined ? f.deltaOverrunSeconds : '',
      f.responsibleResources.join('; '),
      f.isWhitelisted ? 'Yes' : 'No',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

function sanitizeScore(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, Math.round(val * 10) / 10));
}

/**
 * Pure Dual-Perspective Case Merger.
 * Separates Graph Baseline topological route alignment from declarative SOP Business Rule compliance.
 */
export function buildDualPerspectiveCaseRecords(params: {
  events: EventRecord[];
  auditResult: ConformanceAuditResult | null;
  bpmnReplayResult: BpmnReplayResult | null;
  referenceType: ReferenceModelType;
  whitelistedExceptions?: WhitelistedException[];
}): CaseAuditRecord[] {
  const { events, auditResult, bpmnReplayResult, referenceType, whitelistedExceptions = [] } = params;

  const caseStats = new Map<string, { count: number; duration: number; firstTime: number; lastTime: number }>();
  for (const ev of events || []) {
    const cid = ev.case_id;
    if (!cid) continue;
    const t = ev.timestamp ? new Date(ev.timestamp).getTime() : 0;
    const existing = caseStats.get(cid);
    if (!existing) {
      caseStats.set(cid, { count: 1, duration: 0, firstTime: t, lastTime: t });
    } else {
      existing.count += 1;
      if (t > 0 && Number.isFinite(t)) {
        if (existing.firstTime === 0 || t < existing.firstTime) existing.firstTime = t;
        if (t > existing.lastTime) existing.lastTime = t;
        existing.duration = Math.max(0, Math.round((existing.lastTime - existing.firstTime) / 1000));
      }
    }
  }

  const whitelistedCaseIds = new Set<string>();
  for (const w of whitelistedExceptions || []) {
    if (w && w.type === 'case' && w.caseId) {
      whitelistedCaseIds.add(w.caseId);
    }
  }

  const auditRecords = auditResult?.caseAuditRecords || auditResult?.caseRecords || [];
  const hasAuditRecords = auditRecords.length > 0;
  const auditByCase = new Map<string, CaseAuditRecord>();
  for (const ar of auditRecords) {
    if (ar && ar.caseId) {
      auditByCase.set(ar.caseId, ar);
    }
  }

  const buildRuleStatus = (ar?: CaseAuditRecord, forcedWhitelisted?: boolean): RuleVerdictStatus => {
    if (!ar) {
      return { isCompliant: true, complianceScore: 100, violationsCount: 0 };
    }
    const caseWhitelisted = Boolean(forcedWhitelisted || ar.isWhitelisted || whitelistedCaseIds.has(ar.caseId));
    const rawViolationsCount =
      typeof ar.totalViolations === 'number' && Number.isFinite(ar.totalViolations)
        ? ar.totalViolations
        : (ar.violations?.length ?? 0);
    const isRuleCompliant = caseWhitelisted
      ? true
      : typeof ar.isCompliant === 'boolean'
        ? ar.isCompliant
        : rawViolationsCount === 0;
    const rawScore =
      typeof ar.fitnessScore === 'number' && Number.isFinite(ar.fitnessScore)
        ? ar.fitnessScore
        : typeof ar.fitness === 'number' && Number.isFinite(ar.fitness)
          ? ar.fitness * 100
          : isRuleCompliant
            ? 100
            : 0;
    return {
      isCompliant: isRuleCompliant,
      complianceScore: caseWhitelisted ? 100 : sanitizeScore(rawScore, isRuleCompliant ? 100 : 0),
      violationsCount: caseWhitelisted ? 0 : rawViolationsCount,
    };
  };

  const hasReplayRecords = Boolean(bpmnReplayResult?.caseRecords && bpmnReplayResult.caseRecords.length > 0);
  const isGraphMode =
    referenceType === 'synthesized_baseline' || referenceType === 'bpmn' || referenceType === 'golden_variant';

  if ((isGraphMode && hasReplayRecords) || (!hasAuditRecords && hasReplayRecords)) {
    return bpmnReplayResult!.caseRecords.map((r) => {
      const stats = caseStats.get(r.caseId);
      const ar = auditByCase.get(r.caseId);
      const isWhitelisted = Boolean(ar?.isWhitelisted || whitelistedCaseIds.has(r.caseId));
      const deviations = r.deviations || [];
      const topologyAligned = Boolean(r.isCompliant);
      const rawTopoScore =
        typeof r.fitnessScore === 'number' && Number.isFinite(r.fitnessScore)
          ? r.fitnessScore
          : typeof r.fitness === 'number' && Number.isFinite(r.fitness)
            ? r.fitness * 100
            : topologyAligned
              ? 100
              : 0;
      const topoScore = sanitizeScore(rawTopoScore, topologyAligned ? 100 : 0);

      const topologyStatus: TopologyVerdictStatus = {
        isAligned: topologyAligned,
        fitnessScore: topoScore,
        deviationsCount: deviations.length,
        hasAlternativeOrLoop: !topologyAligned || deviations.length > 0,
      };

      const ruleStatus = buildRuleStatus(ar, isWhitelisted);

      let overallVerdict: DualPerspectiveVerdict;
      if (isWhitelisted) {
        overallVerdict = 'whitelisted';
      } else if (!ruleStatus.isCompliant) {
        overallVerdict = 'sop_violation';
      } else if (!topologyStatus.isAligned) {
        overallVerdict = 'alternative_route_sop_compliant';
      } else {
        overallVerdict = 'compliant';
      }

      const isCompliant = isWhitelisted ? true : topologyStatus.isAligned && ruleStatus.isCompliant;
      const sopViolations = ar?.violations || [];
      const bpmnViolations: RuleViolation[] = deviations.map((d, i) => ({
        ruleId: `bpmn_dev_${i}`,
        ruleName: d.type === 'unmapped_activity' ? 'Unmapped Activity' : 'Structural Deviation',
        ruleType: (d.type === 'unmapped_activity' ? 'mandatory' : 'directly_follows') as RuleType,
        severity: 'critical' as const,
        caseId: r.caseId,
        description: d.description,
        sourceActivity: d.source || d.activity,
        targetActivity: d.target,
      }));
      const combinedViolations = [...bpmnViolations, ...sopViolations];
      const totalViolations = isWhitelisted
        ? 0
        : bpmnViolations.length + (ruleStatus.isCompliant ? 0 : Math.max(ruleStatus.violationsCount, sopViolations.length));

      return {
        caseId: r.caseId,
        isCompliant,
        fitness: Math.max(0, Math.min(1, topoScore / 100)),
        fitnessScore: topoScore,
        totalViolations,
        violatedRuleIds: isWhitelisted
          ? []
          : Array.from(new Set(combinedViolations.map((v) => v.ruleId))),
        traceLength: stats?.count || (r.producedTokens || 0),
        durationSeconds: stats?.duration || 0,
        violations: combinedViolations,
        primaryResource: ar?.primaryResource,
        involvedResources: ar?.involvedResources,
        isWhitelisted: isWhitelisted || undefined,
        whitelistReason: ar?.whitelistReason,
        topologyStatus,
        ruleStatus,
        overallVerdict,
      };
    });
  }

  if (hasAuditRecords) {
    return auditRecords.map((ar) => {
      const isWhitelisted = Boolean(ar.isWhitelisted || whitelistedCaseIds.has(ar.caseId));
      const ruleStatus = buildRuleStatus(ar, isWhitelisted);
      const isCompliant = isWhitelisted ? true : ruleStatus.isCompliant;
      const overallVerdict: DualPerspectiveVerdict = isWhitelisted
        ? 'whitelisted'
        : isCompliant
          ? 'compliant'
          : 'sop_violation';
      const sanitizedScore = isWhitelisted
        ? 100
        : sanitizeScore(
            typeof ar.fitnessScore === 'number' && Number.isFinite(ar.fitnessScore)
              ? ar.fitnessScore
              : typeof ar.fitness === 'number' && Number.isFinite(ar.fitness)
                ? ar.fitness * 100
                : undefined,
            isCompliant ? 100 : 0
          );

      return {
        ...ar,
        isCompliant,
        isWhitelisted: isWhitelisted || ar.isWhitelisted,
        fitness: Math.max(0, Math.min(1, sanitizedScore / 100)),
        fitnessScore: sanitizedScore,
        totalViolations: isWhitelisted ? 0 : ar.totalViolations,
        ruleStatus,
        overallVerdict,
      };
    });
  }

  if (caseStats.size > 0) {
    return Array.from(caseStats.entries()).map(([cid, stats]) => {
      const isWhitelisted = whitelistedCaseIds.has(cid);
      return {
        caseId: cid,
        isCompliant: true,
        fitness: 1.0,
        fitnessScore: 100,
        totalViolations: 0,
        violatedRuleIds: [],
        traceLength: stats.count,
        durationSeconds: stats.duration,
        violations: [],
        isWhitelisted: isWhitelisted || undefined,
        ruleStatus: { isCompliant: true, complianceScore: 100, violationsCount: 0 },
        overallVerdict: isWhitelisted ? 'whitelisted' : 'compliant',
      };
    });
  }

  return [];
}

/**
 * Extracts the actual violating destination activity from a RuleViolation.
 * Checks terminal `has no following activity` BEFORE reading `targetActivity`
 * because the TS conformance engine stores the *expected* target on terminal breaches.
 */
export function extractViolatingDestination(violation: RuleViolation): string | null {
  if (!violation) return null;
  const desc = violation.description || '';
  if (/has no following activity/i.test(desc)) {
    return '(Terminal / End)';
  }
  if (violation.targetActivity?.trim()) {
    return violation.targetActivity.trim();
  }
  const precedenceMatch = desc.match(
    /Activity '(.+?)' at step \d+ occurred without prior '(.+?)'/
  );
  if (precedenceMatch?.[1]) {
    return precedenceMatch[1].trim() || null;
  }
  const match =
    desc.match(/was directly followed by '(.+?)', expected '/) ||
    desc.match(/was directly followed by '(.+?)'\.?$/) ||
    desc.match(/occurred without prior '(.+?)'\.?$/) ||
    desc.match(/occurred at step \d+ but was never followed by '(.+?)'\.?$/) ||
    desc.match(/was never followed by '(.+?)'\.?$/) ||
    desc.match(/Forbidden transition from '(.+?)' to '(.+?)' occurred at step/) ||
    desc.match(/Forbidden transition from '(.+?)' to '(.+?)'\.?$/);
  return (match?.[2] ?? match?.[1])?.trim() || null;
}

export interface RuleBreachSummary {
  totalViolations: number;
  actualTargets: Array<{ target: string; count: number }>;
  primaryTargetLabel: string | null;
  tooltipDetails: string;
}

/**
 * Aggregates actual violating destination activities for a given rule across all case records.
 */
export function summarizeRuleBreachTargets(
  rule: ConformanceRule,
  auditResult?: ConformanceAuditResult | null
): RuleBreachSummary {
  const emptySummary: RuleBreachSummary = {
    totalViolations: 0,
    actualTargets: [],
    primaryTargetLabel: null,
    tooltipDetails: '',
  };
  if (!auditResult) {
    return emptySummary;
  }

  const ruleEval =
    auditResult.ruleResults?.find((r) => r.ruleId === rule.id) ??
    auditResult.ruleEvaluations?.find((r) => r.ruleId === rule.id);
  if (ruleEval && ruleEval.violationCount === 0) {
    return emptySummary;
  }

  const records = auditResult.caseAuditRecords || auditResult.caseRecords || [];
  const targetCounts = new Map<string, number>();
  let totalViolations = 0;

  for (const rec of records) {
    if (rec.totalViolations === 0) continue;
    if (Array.isArray(rec.violatedRuleIds)) {
      if (!rec.violatedRuleIds.includes(rule.id)) continue;
    } else if (rec.isWhitelisted) {
      continue;
    }
    for (const v of rec.violations || []) {
      if (v.ruleId !== rule.id) continue;
      totalViolations += 1;
      const dest = extractViolatingDestination(v);
      if (dest) {
        targetCounts.set(dest, (targetCounts.get(dest) || 0) + 1);
      }
    }
  }

  if (totalViolations === 0) {
    return emptySummary;
  }

  const actualTargets = Array.from(targetCounts.entries())
    .map(([target, count]) => ({ target, count }))
    .sort((a, b) => b.count - a.count || a.target.localeCompare(b.target));

  let primaryTargetLabel: string | null = null;
  if (actualTargets.length === 1) {
    primaryTargetLabel = `→ ${actualTargets[0].target}`;
  } else if (actualTargets.length > 1) {
    primaryTargetLabel = `→ ${actualTargets[0].target} (+${actualTargets.length - 1} more)`;
  }

  const ruleLabel = rule.name || getRuleSource(rule) || rule.id;
  const breachWord = totalViolations === 1 ? 'breach' : 'breaches';
  const tooltipDetails =
    actualTargets.length > 0
      ? `${ruleLabel} — ${totalViolations} ${breachWord}: ${actualTargets
          .map((t) => `→ ${t.target} (${t.count})`)
          .join(', ')}`
      : `${ruleLabel} — ${totalViolations} ${breachWord}`;

  return {
    totalViolations,
    actualTargets,
    primaryTargetLabel,
    tooltipDetails,
  };
}
