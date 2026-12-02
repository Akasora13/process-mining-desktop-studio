import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  X,
  Printer,
} from 'lucide-react';
import type {
  CaseAuditRecord,
  ConformanceAuditResult,
  ConformanceRule,
  RankedProblemFinding,
} from '../../types/conformance';
import { formatDuration } from '../../services/tauriApi';
import { computeRankedProblemFindings } from '../../utils/conformanceAnalytics';

export interface AuditReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  auditResult: ConformanceAuditResult;
  dualPerspectiveCases?: CaseAuditRecord[];
  rules: ConformanceRule[];
  rankedProblems?: RankedProblemFinding[];
  datasetName?: string;
  theme?: 'dark' | 'light';
}

export const AuditReportModal: React.FC<AuditReportModalProps> = ({
  isOpen,
  onClose,
  auditResult,
  dualPerspectiveCases,
  rules,
  rankedProblems: propRankedProblems,
  datasetName = 'Default Process Dataset',
}) => {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const [reportDate] = useState(() => new Date().toLocaleString());

  // Sort rules by compliance ascending (worst compliance first)
  const sortedRules = useMemo(() => {
    const evals = auditResult.ruleEvaluations || auditResult.ruleResults || [];
    return [...evals].sort((a, b) => a.complianceRate - b.complianceRate);
  }, [auditResult]);

  // Ranked problem findings
  const highImpactProblems = useMemo(() => {
    if (propRankedProblems && propRankedProblems.length > 0) {
      return propRankedProblems.slice(0, 10);
    }
    return computeRankedProblemFindings(auditResult, [], rules, [], { maxFindings: 10 });
  }, [propRankedProblems, auditResult, rules]);

  // Extract top non-compliant / alternative-route cases across the dataset
  const topDeviations = useMemo(() => {
    const cases =
      dualPerspectiveCases && dualPerspectiveCases.length > 0
        ? dualPerspectiveCases
        : auditResult.caseAuditRecords || auditResult.caseRecords || [];
    const nonCompliant = cases.filter((c) => !c.isCompliant);
    return nonCompliant
      .sort((a, b) => b.totalViolations - a.totalViolations || a.fitness - b.fitness)
      .slice(0, 10);
  }, [auditResult, dualPerspectiveCases]);

  if (!isOpen) return null;

  return (
    <>
      {/* Zero-Bloat Native Vector Print CSS Engine */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 15mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            background: #ffffff !important;
            color: #0f172a !important;
            overflow: visible !important;
          }
          img {
            max-width: 100% !important;
            display: inline-block !important;
          }
          /* Hide app UI chrome, backdrop, toolbars, and action buttons */
          header, aside, .react-flow, nav, button, .no-print, [role="dialog"] > div:first-child {
            display: none !important;
          }
          /* Unclip modal container to allow multi-page document pagination */
          [role="dialog"] {
            position: static !important;
            display: block !important;
            overflow: visible !important;
            inset: auto !important;
            box-shadow: none !important;
            border: none !important;
            background: transparent !important;
            width: 100% !important;
            height: auto !important;
          }
          [role="dialog"] > div:last-child {
            overflow: visible !important;
            padding: 0 !important;
            background: transparent !important;
          }
          #kiln-audit-report-printable {
            display: block !important;
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
          .page-break {
            page-break-before: always;
          }
        }
      `}</style>

      {/* Modal Backdrop */}
      <div
        className="no-print fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Window Container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-4 sm:inset-6 md:inset-10 z-50 flex flex-col rounded-2xl shadow-2xl border overflow-hidden bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800"
      >
        {/* Top Control Header Bar (Excluded on print) */}
        <div className="no-print px-6 py-3.5 border-b flex items-center justify-between shrink-0 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 shrink-0 shadow-xs">
              <img src="/kiln-mark.png" alt="Kiln Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>Audit Report Preview &amp; Print</span>
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                  Kiln A4
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Official enterprise compliance audit report formatted for A4 portrait export
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-sm cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Document Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-200/70 dark:bg-slate-950/80">
          {/* A4 Vector Paper Sheet */}
          <div
            id="kiln-audit-report-printable"
            className="max-w-[210mm] min-h-[297mm] mx-auto bg-white text-slate-900 shadow-xl border border-slate-300 p-10 font-sans"
          >
            {/* Header / Kiln Corporate Identity */}
            <div className="border-b-2 border-slate-900 pb-6 mb-8 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-50 border border-slate-200/90 p-1 shrink-0 shadow-xs">
                    <img
                      src="/kiln-mark.png"
                      alt="Kiln Logo (KL)"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 leading-none">
                      <span className="font-black text-lg tracking-tight text-slate-900">
                        Kiln
                      </span>
                      <span className="font-bold text-xs tracking-wider uppercase text-slate-500">
                        Process Mining Studio
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold tracking-wider uppercase text-sky-600 block mt-0.5">
                      Enterprise Compliance &amp; SOP Audit
                    </span>
                    {/* Preserves searchability for official corporate identity */}
                    <span className="sr-only">KILN PROCESS MINING STUDIO KL</span>
                  </div>
                </div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  CONFORMANCE &amp; SOP AUDIT REPORT
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Empirical Verification of Standard Operating Procedures (SOP) &amp; Regulatory Invariants
                </p>
              </div>

              <div className="text-right text-xs space-y-1 text-slate-600">
                <div><span className="font-semibold text-slate-800">Dataset:</span> {datasetName}</div>
                <div><span className="font-semibold text-slate-800">Generated:</span> {reportDate}</div>
                <div><span className="font-semibold text-slate-800">Engine:</span> Kiln Conformance v1.0</div>
              </div>
            </div>

            {/* Executive KPI Matrix */}
            <div className="grid grid-cols-4 gap-4 mb-8">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Global Fitness Score
                </span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {auditResult.overallFitnessScore.toFixed(1)}%
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Scale: 0.0% – 100.0%
                </span>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Case Compliance Rate
                </span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {auditResult.totalCases > 0
                    ? ((auditResult.compliantCases / auditResult.totalCases) * 100).toFixed(1)
                    : '100.0'}%
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  {auditResult.compliantCases} of {auditResult.totalCases} cases compliant
                </span>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Active SOP Rules
                </span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {auditResult.activeRulesCount}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Evaluated across all traces
                </span>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Total Deviations
                </span>
                <span className="text-2xl font-black text-rose-600 mt-1 block">
                  {auditResult.totalViolations}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Discovered non-compliances
                </span>
              </div>
            </div>

            {/* Section 1: Active SOP Rules Breakdown Table */}
            <div className="mb-8">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-2 mb-3">
                1. Active SOP Rules Evaluation
              </h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600 font-semibold">
                    <th className="py-2 pr-2">Rule Name</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2">Scope Condition</th>
                    <th className="py-2 px-2 text-right">In-Scope</th>
                    <th className="py-2 px-2 text-right">Compliance</th>
                    <th className="py-2 pl-2 text-right">Deviations</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRules.map((evalResult) => {
                    const rule = evalResult.rule || rules.find((r) => r.id === evalResult.ruleId);
                    const scope = rule?.scopeCondition
                      ? `${rule.scopeCondition.attribute} ${rule.scopeCondition.operator} ${rule.scopeCondition.value}`
                      : 'All Cases';
                    return (
                      <tr key={evalResult.ruleId} className="border-b border-slate-100 hover:bg-slate-50/50">
                        <td className="py-2 pr-2 font-medium">{rule?.name || evalResult.ruleId}</td>
                        <td className="py-2 px-2 font-mono text-[11px] text-slate-600">
                          {rule?.ruleType || 'custom'}
                        </td>
                        <td className="py-2 px-2 text-[11px] text-slate-600">{scope}</td>
                        <td className="py-2 px-2 text-right">{evalResult.inScopeCases ?? evalResult.totalEvaluated}</td>
                        <td className="py-2 px-2 text-right font-semibold">
                          {evalResult.compliancePercentage.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-2 text-right font-bold text-rose-600">
                          {evalResult.totalViolations}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Section 2: Top Ranked Problem Findings & SLA Overruns */}
            <div className="mb-8" style={{ pageBreakInside: 'avoid' }}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-2 mb-3">
                2. Prioritized Problem Findings &amp; SLA Overruns
              </h3>
              {highImpactProblems.length === 0 ? (
                <p className="text-xs text-emerald-600 italic">No prioritized problems detected. Process is 100% compliant.</p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600 font-semibold">
                      <th className="py-2 pr-2">Rank</th>
                      <th className="py-2 px-2">Severity</th>
                      <th className="py-2 px-2">Problem Finding</th>
                      <th className="py-2 px-2 text-right">Impact Score</th>
                      <th className="py-2 px-2 text-right">Affected Cases</th>
                      <th className="py-2 px-2 text-right">&Delta; Overrun</th>
                      <th className="py-2 pl-2">Responsible Resources</th>
                    </tr>
                  </thead>
                  <tbody>
                    {highImpactProblems.map((finding, idx) => (
                      <tr key={finding.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                        <td className="py-2 pr-2 font-bold text-slate-700">#{idx + 1}</td>
                        <td className="py-2 px-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              finding.severity === 'critical'
                                ? 'bg-rose-100 text-rose-700'
                                : finding.severity === 'major'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {finding.severity}
                          </span>
                        </td>
                        <td className="py-2 px-2 font-medium text-slate-900">
                          <div>{finding.title}</div>
                          {finding.description && (
                            <div className="text-[10px] text-slate-500 font-normal">{finding.description}</div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-bold text-slate-900">
                          {finding.impactScore.toFixed(1)}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {finding.affectedCaseCount}{' '}
                          <span className="text-[10px] text-slate-500">
                            ({finding.affectedCasePercentage.toFixed(1)}%)
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-medium">
                          {finding.deltaOverrunSeconds !== undefined && finding.deltaOverrunSeconds > 0 ? (
                            <span className="text-amber-600 font-bold">
                              +{formatDuration(finding.deltaOverrunSeconds)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 pl-2 text-slate-600 text-[11px]">
                          {finding.responsibleResources && finding.responsibleResources.length > 0
                            ? finding.responsibleResources.slice(0, 3).join(', ')
                            : 'Unassigned'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Section 3: Top Critical Non-Compliant Cases */}
            <div className="mb-8" style={{ pageBreakInside: 'avoid' }}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-2 mb-3">
                3. Top Critical Non-Compliant Cases
              </h3>
              {topDeviations.length === 0 ? (
                <p className="text-xs text-emerald-600 italic">No violations detected. All cases 100% compliant.</p>
              ) : (
                <div className="space-y-3">
                  {topDeviations.map((c) => {
                    const isAltRoute = c.overallVerdict === 'alternative_route_sop_compliant';
                    const safeFitness = (
                      typeof c.fitnessScore === 'number' && Number.isFinite(c.fitnessScore)
                        ? c.fitnessScore
                        : typeof c.fitness === 'number' && Number.isFinite(c.fitness)
                          ? c.fitness * 100
                          : 100
                    ).toFixed(1);
                    return (
                      <div key={c.caseId} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 text-xs">
                        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{c.caseId}</span>
                            {isAltRoute ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                Alternative Route • 100% SOP Compliant
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300">
                                SOP Rule Breach
                              </span>
                            )}
                          </div>
                          <span className={`font-bold ${isAltRoute ? 'text-amber-700' : 'text-rose-600'}`}>
                            {c.totalViolations} {isAltRoute ? 'Route Deviations' : 'Violations'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mb-1.5">
                          Fitness: {safeFitness}% • Duration: {formatDuration(c.durationSeconds)} • Events: {c.traceLength}
                        </div>
                        {(c.topologyStatus || c.ruleStatus) && (
                          <div className="text-[11px] text-slate-600 mb-2 flex flex-wrap gap-3">
                            {c.topologyStatus && (
                              <span>
                                <strong>Topological Route:</strong>{' '}
                                {c.topologyStatus.isAligned
                                  ? 'Aligned with Graph Baseline'
                                  : `Alternative Route (${c.topologyStatus.deviationsCount} deviations)`}
                              </span>
                            )}
                            {c.ruleStatus && (
                              <span>
                                <strong>Business Rules:</strong>{' '}
                                {c.ruleStatus.isCompliant
                                  ? '100% SOP Compliant'
                                  : `${c.ruleStatus.violationsCount} Rule Breach(es)`}
                              </span>
                            )}
                          </div>
                        )}
                        <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700">
                          {c.violations.slice(0, 3).map((v, i) => (
                            <li key={i}>{v.description}</li>
                          ))}
                          {c.violations.length > 3 && (
                            <li className="text-slate-400 italic">...and {c.violations.length - 3} more violation(s)</li>
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Document Footer */}
            <div className="border-t border-slate-300 pt-4 mt-8 flex items-center justify-between text-[10px] text-slate-500">
              <div className="flex items-center gap-2">
                <img src="/kiln-mark.png" alt="Kiln" className="w-3.5 h-3.5 object-contain opacity-80" />
                <span className="font-medium text-slate-600">Kiln Process Mining Desktop Studio • Enterprise SOP Audit</span>
              </div>
              <span className="font-semibold text-slate-400 tracking-wider">CONFIDENTIAL — FOR INTERNAL AUDIT USE ONLY</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AuditReportModal;
