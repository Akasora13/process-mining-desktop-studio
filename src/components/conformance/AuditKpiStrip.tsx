import React, { useMemo } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  SlidersHorizontal,
  Flame,
} from 'lucide-react';
import type {
  ConformanceAuditResult,
  ConformanceRule,
  RuleConflictWarning,
} from '../../types/conformance';
import { isRuleActive } from '../../types/conformance';

export interface AuditKpiStripProps {
  auditResult: ConformanceAuditResult | null;
  rules: ConformanceRule[];
  conflictWarnings?: RuleConflictWarning[];
  isLoading?: boolean;
  theme?: 'dark' | 'light';
  targetFitnessThreshold?: number;
}

export const AuditKpiStrip: React.FC<AuditKpiStripProps> = ({
  auditResult,
  rules,
  conflictWarnings = [],
  isLoading = false,
  theme = 'light',
  targetFitnessThreshold = 90.0,
}) => {
  const isDark = theme === 'dark';

  // 1. Fitness Score Calculation
  const fitnessScore = useMemo(() => {
    if (!auditResult) return 100.0;
    const raw =
      auditResult.overallFitnessScore !== undefined
        ? auditResult.overallFitnessScore
        : auditResult.overallFitness !== undefined
        ? auditResult.overallFitness * 100
        : 100.0;
    return Math.max(0, Math.min(100, Number.isFinite(raw) ? raw : 100.0));
  }, [auditResult]);

  // 2. Case Breakdown
  const { totalCases, compliantCases, nonCompliantCases, compliantPct, nonCompliantPct } =
    useMemo(() => {
      const total = auditResult?.totalCases ?? 0;
      const comp = auditResult?.compliantCasesCount ?? auditResult?.compliantCases ?? 0;
      const nonComp = auditResult?.nonCompliantCasesCount ?? auditResult?.nonCompliantCases ?? 0;
      const cPct = total > 0 ? (comp / total) * 100 : 0;
      const nPct = total > 0 ? (nonComp / total) * 100 : 0;
      return {
        totalCases: total,
        compliantCases: comp,
        nonCompliantCases: nonComp,
        compliantPct: cPct,
        nonCompliantPct: nPct,
      };
    }, [auditResult]);

  // 3. Rules & Conflict Status
  const { totalRules, activeRules, disabledRules, conflictCount } = useMemo(() => {
    const total = rules.length;
    const active = rules.filter(isRuleActive).length;
    return {
      totalRules: total,
      activeRules: active,
      disabledRules: total - active,
      conflictCount: conflictWarnings.length,
    };
  }, [rules, conflictWarnings]);

  // 4. Violations Summary
  const { totalViolations, avgViolationsPerNonCompliant } = useMemo(() => {
    const total = auditResult?.totalViolationsCount ?? auditResult?.totalViolations ?? 0;
    const avg = nonCompliantCases > 0 ? (total / nonCompliantCases).toFixed(1) : '0';
    return {
      totalViolations: total,
      avgViolationsPerNonCompliant: avg,
    };
  }, [auditResult, nonCompliantCases]);

  // Styling helper for fitness card
  const fitnessTone = useMemo(() => {
    if (fitnessScore >= targetFitnessThreshold) {
      return {
        text: isDark ? 'text-emerald-400' : 'text-emerald-600',
        bg: isDark ? 'bg-emerald-500/10' : 'bg-emerald-50',
        border: isDark ? 'border-emerald-500/30' : 'border-emerald-200',
        badge: isDark
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-emerald-100 text-emerald-800 border-emerald-200',
        label: 'Meets Target SOP',
        Icon: ShieldCheck,
      };
    }
    if (fitnessScore >= 70.0) {
      return {
        text: isDark ? 'text-amber-400' : 'text-amber-600',
        bg: isDark ? 'bg-amber-500/10' : 'bg-amber-50',
        border: isDark ? 'border-amber-500/30' : 'border-amber-200',
        badge: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-100 text-amber-800 border-amber-200',
        label: 'Moderate Deviations',
        Icon: AlertTriangle,
      };
    }
    return {
      text: isDark ? 'text-rose-400' : 'text-rose-600',
      bg: isDark ? 'bg-rose-500/10' : 'bg-rose-50',
      border: isDark ? 'border-rose-500/30' : 'border-rose-200',
      badge: isDark
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : 'bg-rose-100 text-rose-800 border-rose-200',
      label: 'Critical SOP Breach',
      Icon: AlertOctagon,
    };
  }, [fitnessScore, targetFitnessThreshold, isDark]);

  const cardBaseClass = `rounded-2xl p-5 border transition-all duration-200 flex flex-col justify-between ${
    isDark
      ? 'bg-slate-900/90 border-slate-800 shadow-lg shadow-black/20'
      : 'bg-white border-slate-200/90 shadow-sm'
  }`;

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`${cardBaseClass} animate-pulse h-36`}>
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-9 w-9 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="space-y-2 mt-4">
              <div className="h-8 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* ---------------- CARD 1: OVERALL FITNESS ---------------- */}
      <div className={cardBaseClass}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Overall Fitness
          </span>
          <div className={`p-2 rounded-xl ${fitnessTone.bg} ${fitnessTone.text}`}>
            <fitnessTone.Icon className="w-5 h-5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold font-mono tracking-tight ${fitnessTone.text}`}>
              {fitnessScore === 100 ? '100%' : `${fitnessScore.toFixed(1)}%`}
            </span>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${fitnessTone.badge}`}
            >
              {fitnessTone.label}
            </span>
          </div>

          {/* Micro Progress Gauge Bar */}
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-3 relative">
            <div
              className={`h-full transition-all duration-500 ${
                fitnessScore >= targetFitnessThreshold
                  ? 'bg-emerald-500'
                  : fitnessScore >= 70
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${fitnessScore}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            <span>Target: ≥ {targetFitnessThreshold.toFixed(0)}%</span>
            <span>
              {fitnessScore >= targetFitnessThreshold
                ? `+${(fitnessScore - targetFitnessThreshold).toFixed(1)}% vs target`
                : `${(fitnessScore - targetFitnessThreshold).toFixed(1)}% vs target`}
            </span>
          </div>
        </div>
      </div>

      {/* ---------------- CARD 2: CASE COMPLIANCE BREAKDOWN ---------------- */}
      <div className={cardBaseClass}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Case Compliance
          </span>
          <div
            className={`p-2 rounded-xl ${
              isDark ? 'bg-sky-500/10 text-sky-400' : 'bg-sky-50 text-sky-600'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold font-mono tracking-tight text-slate-900 dark:text-white">
              {compliantCases}{' '}
              <span className="text-base font-normal text-slate-400">/ {totalCases}</span>
            </span>
            <span
              className={`text-[11px] font-mono font-semibold ${
                compliantPct >= 80
                  ? 'text-emerald-500'
                  : compliantPct >= 50
                  ? 'text-amber-500'
                  : 'text-rose-500'
              }`}
            >
              {totalCases > 0 ? `${compliantPct.toFixed(1)}%` : '0%'}
            </span>
          </div>

          {/* Mini Stacked Progress Bar */}
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex mt-2.5">
            <div
              style={{ width: `${compliantPct}%` }}
              className="h-full bg-emerald-500 transition-all duration-300"
              title={`Compliant: ${compliantCases} cases`}
            />
            <div
              style={{ width: `${nonCompliantPct}%` }}
              className="h-full bg-rose-500 transition-all duration-300"
              title={`Non-Compliant: ${nonCompliantCases} cases`}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {compliantCases} Compliant
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {nonCompliantCases} Non-Compliant
            </span>
          </div>
        </div>
      </div>

      {/* ---------------- CARD 3: ACTIVE RULES COUNT ---------------- */}
      <div className={cardBaseClass}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Active Rules
          </span>
          <div
            className={`p-2 rounded-xl ${
              isDark ? 'bg-indigo-500/10 text-indigo-400' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold font-mono tracking-tight text-slate-900 dark:text-white">
              {activeRules}
              <span className="text-base font-normal text-slate-400"> / {totalRules}</span>
            </span>

            {conflictCount > 0 ? (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                {conflictCount} Conflict{conflictCount > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                Consistent
              </span>
            )}
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-3">
            <div
              className="h-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${totalRules > 0 ? (activeRules / totalRules) * 100 : 0}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            <span>
              {disabledRules > 0 ? `${disabledRules} rule(s) disabled` : 'All rules enabled'}
            </span>
            <span className="text-[10px] text-slate-400">
              {activeRules === 1 ? '1 rule participating' : `${activeRules} rules participating`}
            </span>
          </div>
        </div>
      </div>

      {/* ---------------- CARD 4: TOTAL VIOLATIONS COUNT ---------------- */}
      <div className={cardBaseClass}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Total Violations
          </span>
          <div
            className={`p-2 rounded-xl ${
              totalViolations === 0
                ? isDark
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-emerald-50 text-emerald-600'
                : isDark
                ? 'bg-rose-500/10 text-rose-400'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            {totalViolations === 0 ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <Flame className="w-5 h-5" />
            )}
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-3xl font-extrabold font-mono tracking-tight ${
                totalViolations === 0
                  ? 'text-emerald-500'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-rose-600'
              }`}
            >
              {totalViolations.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">defect instances</span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-3">
            <div
              className={`h-full transition-all duration-300 ${
                totalViolations === 0 ? 'bg-emerald-500 w-full' : 'bg-rose-500'
              }`}
              style={{
                width: totalViolations === 0 ? '100%' : `${Math.min(100, Math.max(5, totalViolations * 5))}%`,
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            <span>
              {totalViolations === 0
                ? 'Zero defects across log'
                : `Avg ${avgViolationsPerNonCompliant} defects / non-compliant trace`}
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              {totalCases} cases audited
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuditKpiStrip;
