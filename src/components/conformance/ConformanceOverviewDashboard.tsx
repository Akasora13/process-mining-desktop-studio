import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  RotateCcw,
  FastForward,
  Activity,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Target,
  BarChart3,
} from 'lucide-react';
import type { ConformanceOverviewSummary, ProblemCategory } from '../../types/conformance';

export interface ConformanceOverviewDashboardProps {
  summary: ConformanceOverviewSummary;
  onNavigateToProblems: () => void;
  onNavigateToCanvas: () => void;
  theme?: 'dark' | 'light';
}

export const ConformanceOverviewDashboard: React.FC<ConformanceOverviewDashboardProps> = ({
  summary,
  onNavigateToProblems,
  onNavigateToCanvas,
  theme: _theme = 'dark',
}) => {
  // SVG Donut calculation constants
  const radius = 70;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius; // ~439.82

  const safeRate = Math.max(0, Math.min(100, summary.caseComplianceRate));
  const compliantStrokeLength = (safeRate / 100) * circumference;
  const nonCompliantStrokeLength = ((100 - safeRate) / 100) * circumference;

  // Determine overall health tier
  const isHealthy = safeRate >= 90;
  const isModerate = safeRate >= 70 && safeRate < 90;

  const healthPill = isHealthy ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
      <CheckCircle2 className="w-3.5 h-3.5" />
      Compliant / Healthy
    </span>
  ) : isModerate ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
      <AlertTriangle className="w-3.5 h-3.5" />
      Moderate Risk
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30">
      <AlertTriangle className="w-3.5 h-3.5" />
      High Deviation Risk
    </span>
  );

  const getCategoryIcon = (category: ProblemCategory) => {
    switch (category) {
      case 'sla_breach':
        return <Clock className="w-4 h-4 text-amber-500" />;
      case 'skipped_mandatory':
        return <FastForward className="w-4 h-4 text-rose-500" />;
      case 'forbidden_transition':
        return <AlertTriangle className="w-4 h-4 text-purple-400" />;
      case 'excessive_rework':
        return <RotateCcw className="w-4 h-4 text-sky-400" />;
      case 'structural_deviation':
      default:
        return <Activity className="w-4 h-4 text-indigo-400" />;
    }
  };

  const getCategoryColor = (category: ProblemCategory) => {
    switch (category) {
      case 'sla_breach':
        return 'bg-amber-500';
      case 'skipped_mandatory':
        return 'bg-rose-500';
      case 'forbidden_transition':
        return 'bg-purple-500';
      case 'excessive_rework':
        return 'bg-sky-500';
      case 'structural_deviation':
      default:
        return 'bg-indigo-500';
    }
  };

  const totalProblems =
    summary.criticalProblemsCount + summary.majorProblemsCount + summary.minorProblemsCount;

  return (
    <div
      role="region"
      aria-label="Conformance Overview Dashboard"
      className="flex-1 h-full overflow-y-auto p-6 space-y-6"
    >
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-700/50">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2.5 tracking-tight">
            <BarChart3 className="w-6 h-6 text-cyan-400" />
            Executive Conformance Overview
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Visual health assessment of process trace compliance against active SOP rules and SLA benchmarks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onNavigateToProblems}
            title="Inspect prioritized compliance problems and urgency rankings"
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg shadow-cyan-900/30 transition-colors"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Investigate Ranked Problems ({totalProblems})</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onNavigateToCanvas}
            title="Switch to Reference Model Canvas view"
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            <Target className="w-4 h-4 text-emerald-400" />
            <span>Open Reference Canvas</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Main Grid: SVG Donut Chart + Executive KPI Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Interactive SVG Donut Gauge */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-md p-6 flex flex-col items-center justify-center relative shadow-xl">
          <div className="text-center mb-4">
            <h3 className="text-sm font-semibold text-slate-300">Case Compliance Rate</h3>
            <p className="text-xs text-slate-400 mt-0.5">Compliant traces vs detected SOP breaches</p>
          </div>

          {/* Pure SVG Donut */}
          <div className="relative w-56 h-56 flex items-center justify-center my-2">
            <svg
              className="w-full h-full transform -rotate-90"
              viewBox="0 0 200 200"
              aria-label={`Donut chart showing ${safeRate.toFixed(1)}% compliance rate`}
            >
              {/* Background Track Circle */}
              <circle
                cx="100"
                cy="100"
                r={radius}
                className="stroke-slate-800/80"
                strokeWidth={strokeWidth}
                fill="transparent"
              />

              {/* Compliant Arc (Emerald) */}
              {safeRate > 0 && (
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  className="stroke-emerald-500 transition-all duration-700 ease-out"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${compliantStrokeLength} ${circumference}`}
                  strokeDashoffset={0}
                  strokeLinecap="round"
                  fill="transparent"
                />
              )}

              {/* Non-Compliant Arc (Rose) */}
              {safeRate < 100 && (
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  className="stroke-rose-500 transition-all duration-700 ease-out"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${nonCompliantStrokeLength} ${circumference}`}
                  strokeDashoffset={-compliantStrokeLength}
                  strokeLinecap="round"
                  fill="transparent"
                />
              )}
            </svg>

            {/* SVG Center Info */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-3xl font-extrabold text-white tracking-tight">
                {safeRate.toFixed(1)}%
              </span>
              <div className="mt-1">{healthPill}</div>
              <span className="text-[11px] text-slate-400 mt-1 font-medium">
                {summary.compliantCasesCount} of {summary.totalCases} cases
              </span>
            </div>
          </div>

          {/* Donut Legend */}
          <div className="flex items-center justify-center gap-6 mt-4 text-xs font-medium">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-500" />
              <span className="text-slate-300">Compliant ({summary.compliantCasesCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-500" />
              <span className="text-slate-300">Non-Compliant ({summary.nonCompliantCasesCount})</span>
            </div>
          </div>
        </div>

        {/* Right Column: 4 Executive KPI Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card 1: Model Alignment Fitness */}
          <div
            title="Harmonic alignment score between actual process log traces and reference model"
            className="rounded-2xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col justify-between hover:border-slate-600 transition-colors shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Alignment Fitness
              </span>
              <span className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                <Target className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-white tracking-tight">
                {summary.overallFitnessScore.toFixed(1)}%
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Harmonic process model fitness index across all observed traces
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Evaluated on {summary.totalCases} cases</span>
              <span className="text-cyan-400 font-medium">SOP Baseline</span>
            </div>
          </div>

          {/* Card 2: Case Compliance Rate */}
          <div
            title="Percentage of process cases satisfying all active SOP rules and SLA thresholds"
            className="rounded-2xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col justify-between hover:border-slate-600 transition-colors shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Case Compliance
              </span>
              <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-white tracking-tight">
                {summary.caseComplianceRate.toFixed(1)}%
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {summary.compliantCasesCount} compliant vs {summary.nonCompliantCasesCount} violating
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>{summary.activeRulesCount} active rules</span>
              <span className="text-emerald-400 font-medium">Operational</span>
            </div>
          </div>

          {/* Card 3: Total Violations Detected */}
          <div
            title="Total rule violation instances detected across the entire case cohort"
            className="rounded-2xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col justify-between hover:border-slate-600 transition-colors shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Total Violations
              </span>
              <span className="p-2 rounded-xl bg-rose-500/10 text-rose-400">
                <AlertTriangle className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-white tracking-tight">
                {summary.totalViolationsCount}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {summary.criticalProblemsCount} critical · {summary.majorProblemsCount} major ·{' '}
                {summary.minorProblemsCount} minor
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <button
                type="button"
                onClick={onNavigateToProblems}
                className="text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1 font-medium"
              >
                <span>View findings</span>
                <ChevronRight className="w-3 h-3" />
              </button>
              <span className="text-rose-400 font-medium">{summary.criticalProblemsCount} Critical</span>
            </div>
          </div>

          {/* Card 4: Strict Compliant Cases */}
          <div
            title="Cases that passed strictly with zero natural violations (without relying on whitelisting exemptions)"
            className="rounded-2xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col justify-between hover:border-slate-600 transition-colors shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Strict Compliant
              </span>
              <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-white tracking-tight">
                {summary.strictCompliantCasesCount}
                <span className="text-sm font-normal text-slate-400 ml-1.5">
                  / {summary.totalCases}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {summary.strictComplianceRate.toFixed(1)}% naturally 0-deviation cases
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Zero-exemption cohort</span>
              <span className="text-indigo-400 font-medium">Gold Standard</span>
            </div>
          </div>
        </div>
      </div>

      {/* Violation Category Breakdown Section */}
      <div className="rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-md p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-white">Violation Category Distribution</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Breakdown of deviations by regulatory and operational category
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToProblems}
            className="text-xs text-cyan-400 hover:text-cyan-300 font-medium flex items-center gap-1 transition-colors"
          >
            <span>Inspect All in Problem Tracker</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {summary.categoryBreakdowns.map((breakdown) => {
            const hasViolations = breakdown.violationCount > 0;
            return (
              <div
                key={breakdown.category}
                onClick={onNavigateToProblems}
                title={`Click to filter problem findings for ${breakdown.label}`}
                className="group p-3 rounded-xl border border-slate-800/80 bg-slate-800/30 hover:bg-slate-800/60 hover:border-slate-700 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs mb-2">
                  <div className="flex items-center gap-2.5">
                    <span className="p-1.5 rounded-lg bg-slate-800 text-slate-300 group-hover:scale-105 transition-transform">
                      {getCategoryIcon(breakdown.category)}
                    </span>
                    <span className="font-semibold text-slate-200 group-hover:text-cyan-300 transition-colors">
                      {breakdown.label}
                    </span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[10px] font-semibold uppercase ${
                        breakdown.severity === 'critical'
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          : breakdown.severity === 'major'
                          ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                          : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                      }`}
                    >
                      {breakdown.severity}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-slate-400 font-medium">
                    <span>
                      <strong className="text-white">{breakdown.violationCount}</strong> violations
                    </span>
                    <span>
                      <strong className="text-white">{breakdown.caseCount}</strong> cases
                    </span>
                    <span className="text-slate-300 w-12 text-right">
                      {breakdown.percentageOfViolations.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Horizontal Progress Bar */}
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      hasViolations ? getCategoryColor(breakdown.category) : 'bg-transparent'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, breakdown.percentageOfViolations))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
