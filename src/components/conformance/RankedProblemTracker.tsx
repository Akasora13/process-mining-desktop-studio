import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Clock,
  RotateCcw,
  FastForward,
  Activity,
  Search,
  Filter,
  Download,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  Info,
} from 'lucide-react';
import type { RankedProblemFinding, ProblemCategory, ProblemSeverity } from '../../types/conformance';
import { formatDuration } from '../../services/tauriApi';
import { exportFindingsToCsv } from '../../utils/conformanceAnalytics';

export interface RankedProblemTrackerProps {
  findings: RankedProblemFinding[];
  totalCases: number;
  onLocateOnCanvas?: (sourceActivity?: string, targetActivity?: string) => void;
  onViewCases?: (caseIds: string[]) => void;
  onInvestigateFinding?: (finding: RankedProblemFinding) => void;
  onWhitelistFinding: (finding: RankedProblemFinding) => void;
  onExportCsv?: () => void;
  theme?: 'dark' | 'light';
}

export const RankedProblemTracker: React.FC<RankedProblemTrackerProps> = ({
  findings,
  totalCases,
  onLocateOnCanvas,
  onViewCases,
  onInvestigateFinding,
  onWhitelistFinding,
  onExportCsv,
  theme: _theme = 'dark',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [showWhitelisted, setShowWhitelisted] = useState(false);

  // Celebratory checks
  const is100PercentCompliant = findings.length === 0;
  const isAllWhitelisted = findings.length > 0 && findings.every((f) => f.isWhitelisted);

  // Filtered findings
  const filteredFindings = useMemo(() => {
    return findings.filter((finding) => {
      // Whitelist filter
      if (!showWhitelisted && finding.isWhitelisted) {
        return false;
      }

      // Category filter
      if (selectedCategory !== 'all' && finding.category !== selectedCategory) {
        return false;
      }

      // Severity filter
      if (selectedSeverity !== 'all' && finding.severity !== selectedSeverity) {
        return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesTitle = finding.title.toLowerCase().includes(query);
        const matchesDesc = finding.description.toLowerCase().includes(query);
        const matchesRule = finding.ruleId?.toLowerCase().includes(query);
        const matchesSource = finding.sourceActivity?.toLowerCase().includes(query);
        const matchesTarget = finding.targetActivity?.toLowerCase().includes(query);
        const matchesCase = finding.affectedCaseIds.some((id) => id.toLowerCase().includes(query));
        const matchesResource = finding.responsibleResources.some((r) => r.toLowerCase().includes(query));

        if (
          !matchesTitle &&
          !matchesDesc &&
          !matchesRule &&
          !matchesSource &&
          !matchesTarget &&
          !matchesCase &&
          !matchesResource
        ) {
          return false;
        }
      }

      return true;
    });
  }, [findings, searchQuery, selectedCategory, selectedSeverity, showWhitelisted]);

  const handleCsvDownload = () => {
    if (onExportCsv) {
      onExportCsv();
      return;
    }
    const csvContent = exportFindingsToCsv(findings, totalCases);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `conformance_ranked_problems_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getCategoryIcon = (category: ProblemCategory) => {
    switch (category) {
      case 'sla_breach':
        return <Clock className="w-3.5 h-3.5 text-amber-500" />;
      case 'skipped_mandatory':
        return <FastForward className="w-3.5 h-3.5 text-rose-500" />;
      case 'forbidden_transition':
        return <AlertTriangle className="w-3.5 h-3.5 text-purple-400" />;
      case 'excessive_rework':
        return <RotateCcw className="w-3.5 h-3.5 text-sky-400" />;
      case 'structural_deviation':
      default:
        return <Activity className="w-3.5 h-3.5 text-indigo-400" />;
    }
  };

  const getCategoryBadge = (category: ProblemCategory) => {
    const icon = getCategoryIcon(category);
    switch (category) {
      case 'sla_breach':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            {icon}
            SLA Breach
          </span>
        );
      case 'skipped_mandatory':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            {icon}
            Skipped Mandatory
          </span>
        );
      case 'forbidden_transition':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/30">
            {icon}
            Forbidden Transition
          </span>
        );
      case 'excessive_rework':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/30">
            {icon}
            Excessive Rework
          </span>
        );
      case 'structural_deviation':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
            {icon}
            Structural Deviation
          </span>
        );
    }
  };

  const getSeverityBadge = (severity: ProblemSeverity) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">
            Critical
          </span>
        );
      case 'major':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
            Major
          </span>
        );
      case 'minor':
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30">
            Minor
          </span>
        );
    }
  };

  const getRankBadge = (index: number) => {
    if (index === 0) {
      return (
        <span className="w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-xs bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20">
          #1
        </span>
      );
    }
    if (index === 1) {
      return (
        <span className="w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-xs bg-gradient-to-br from-slate-200 to-slate-400 text-slate-950 shadow-md shadow-slate-300/20">
          #2
        </span>
      );
    }
    if (index === 2) {
      return (
        <span className="w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-xs bg-gradient-to-br from-amber-600 to-amber-800 text-amber-100 shadow-md shadow-amber-700/20">
          #3
        </span>
      );
    }
    return (
      <span className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs bg-slate-800 text-slate-400 border border-slate-700">
        #{index + 1}
      </span>
    );
  };

  const whitelistedCount = findings.filter((f) => f.isWhitelisted).length;

  return (
    <div
      role="region"
      aria-label="Ranked Problem and Urgency Tracker"
      className="flex-1 h-full overflow-y-auto p-6 space-y-6"
    >
      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-700/50">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2.5 tracking-tight">
            <AlertTriangle className="w-6 h-6 text-rose-500" />
            Ranked Problem &amp; Urgency Tracker
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Prioritized compliance triage based on Composite Impact Scoring, SLA delta overruns, and resource attribution.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCsvDownload}
          title="Export RFC 4180 CSV spreadsheet containing all discovered findings"
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shadow-sm self-start md:self-auto"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          <span>Export Findings CSV</span>
        </button>
      </div>

      {/* Multi-Facet Filtering & Search Bar */}
      <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60 backdrop-blur-md space-y-3 shadow-lg">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search problem title, activity name, rule ID, case ID, resource..."
              aria-label="Search problem findings"
              className="w-full pl-9 pr-4 py-2 text-xs rounded-lg bg-slate-800/80 border border-slate-700/80 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 transition-colors"
            />
          </div>

          {/* Whitelist Toggle */}
          <label className="flex items-center gap-2 text-xs text-slate-300 font-medium cursor-pointer select-none px-3 py-2 rounded-lg bg-slate-800/50 border border-slate-700/60 hover:bg-slate-800 transition-colors">
            <input
              type="checkbox"
              checked={showWhitelisted}
              onChange={(e) => setShowWhitelisted(e.target.checked)}
              className="rounded border-slate-700 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
            />
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span>Show Whitelisted Exceptions ({whitelistedCount})</span>
          </label>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" />
              Category:
            </span>
            {[
              { id: 'all', label: 'All Categories' },
              { id: 'sla_breach', label: 'SLA Breach' },
              { id: 'skipped_mandatory', label: 'Skipped Mandatory' },
              { id: 'forbidden_transition', label: 'Forbidden' },
              { id: 'excessive_rework', label: 'Rework' },
              { id: 'structural_deviation', label: 'Deviation' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Severity Filter Pills */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">Severity:</span>
            {[
              { id: 'all', label: 'All' },
              { id: 'critical', label: 'Critical' },
              { id: 'major', label: 'Major' },
              { id: 'minor', label: 'Minor' },
            ].map((sev) => (
              <button
                key={sev.id}
                type="button"
                onClick={() => setSelectedSeverity(sev.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  selectedSeverity === sev.id
                    ? 'bg-slate-700 text-white shadow-sm font-semibold'
                    : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {sev.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Celebratory State: 100% Compliant */}
      {is100PercentCompliant && (
        <div
          role="status"
          aria-label="Process is 100 percent compliant"
          className="p-8 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 backdrop-blur-md text-center flex flex-col items-center justify-center space-y-3 shadow-xl"
        >
          <div className="p-3.5 rounded-2xl bg-emerald-500/20 text-emerald-400 ring-8 ring-emerald-500/5">
            <Sparkles className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            🎉 Perfect Process Conformance (100% Compliant)
          </h3>
          <p className="text-xs text-emerald-300/80 max-w-md">
            All case traces comply with SOP rules, mandatory transition sequences, and SLA duration targets with zero deviations or violations detected.
          </p>
        </div>
      )}

      {/* Celebratory State: All Whitelisted */}
      {!is100PercentCompliant && isAllWhitelisted && !showWhitelisted && (
        <div
          role="status"
          aria-label="All deviations have been whitelisted"
          className="p-8 rounded-2xl border border-cyan-500/30 bg-cyan-950/20 backdrop-blur-md text-center flex flex-col items-center justify-center space-y-3 shadow-xl"
        >
          <div className="p-3.5 rounded-2xl bg-cyan-500/20 text-cyan-400 ring-8 ring-cyan-500/5">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            🛡️ All Deviations Approved (Curated Whitelist)
          </h3>
          <p className="text-xs text-cyan-300/80 max-w-md">
            All detected deviations have been approved in the governance exception whitelist. Enable &ldquo;Show
            Whitelisted Exceptions&rdquo; for forensic auditing.
          </p>
          <button
            type="button"
            onClick={() => setShowWhitelisted(true)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
          >
            Show Whitelisted Exceptions ({whitelistedCount})
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {!is100PercentCompliant && (!isAllWhitelisted || showWhitelisted) && filteredFindings.length === 0 && (
        <div className="p-8 rounded-2xl border border-slate-800 bg-slate-900/40 text-center flex flex-col items-center justify-center space-y-2">
          <Info className="w-6 h-6 text-slate-500" />
          <h4 className="text-sm font-semibold text-slate-300">No Findings Match Filters</h4>
          <p className="text-xs text-slate-500">
            Try adjusting your search query or changing category / severity filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setSelectedSeverity('all');
            }}
            className="mt-2 text-xs text-cyan-400 hover:underline"
          >
            Reset All Filters
          </button>
        </div>
      )}

      {/* Ranked Problem Findings List */}
      <div className="space-y-4">
        {filteredFindings.map((finding, index) => {
          const isDurationRule =
            finding.category === 'sla_breach' ||
            (finding.slaTargetSeconds !== undefined && finding.slaTargetSeconds > 0);

          return (
            <div
              key={finding.id}
              className={`rounded-2xl border transition-all duration-200 shadow-lg ${
                finding.isWhitelisted
                  ? 'border-slate-800 bg-slate-900/40 opacity-75'
                  : finding.severity === 'critical'
                  ? 'border-rose-500/30 bg-slate-900/80 hover:border-rose-500/50'
                  : finding.severity === 'major'
                  ? 'border-amber-500/30 bg-slate-900/80 hover:border-amber-500/50'
                  : 'border-slate-700/60 bg-slate-900/80 hover:border-slate-600'
              } p-5 space-y-4`}
            >
              {/* Card Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  {getRankBadge(index)}
                  {getSeverityBadge(finding.severity)}
                  {getCategoryBadge(finding.category)}

                  {finding.isWhitelisted && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      <Shield className="w-3 h-3" />
                      Whitelisted Exception
                    </span>
                  )}
                </div>

                {/* Impact Score Pill */}
                <div
                  title="Composite Impact Score = Severity Weight × Affected Case % × Delay Factor"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-800/90 border border-slate-700 text-xs font-bold self-start sm:self-auto"
                >
                  <span className="text-slate-400 text-[10px] uppercase tracking-wider">Impact:</span>
                  <span
                    className={
                      finding.impactScore >= 50
                        ? 'text-rose-400'
                        : finding.impactScore >= 20
                        ? 'text-amber-400'
                        : 'text-cyan-400'
                    }
                  >
                    {finding.impactScore.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <div>
                <h3 className="text-sm font-bold text-white">{finding.title}</h3>
                {finding.description && (
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{finding.description}</p>
                )}
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-800/40 border border-slate-800/80 text-xs">
                {/* Affected Cases */}
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Affected Cases
                  </span>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-bold text-white">
                      {finding.affectedCaseCount}{' '}
                      <span className="text-slate-400 font-normal">
                        ({finding.affectedCasePercentage.toFixed(1)}%)
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-500">of {totalCases}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-700/80 mt-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-500"
                      style={{ width: `${Math.max(0, Math.min(100, finding.affectedCasePercentage))}%` }}
                    />
                  </div>
                </div>

                {/* Duration / SLA Metrics */}
                {isDurationRule ? (
                  <div className="col-span-1 sm:col-span-1 lg:col-span-2 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        SLA Target
                      </span>
                      <div className="mt-1 font-bold text-slate-200">
                        {formatDuration(finding.slaTargetSeconds ?? 0)}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Median Actual
                      </span>
                      <div className="mt-1 font-bold text-slate-200">
                        {formatDuration(finding.actualMedianSeconds ?? 0)}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        &Delta; Overrun
                      </span>
                      <div className="mt-1 font-extrabold text-amber-400">
                        + {formatDuration(finding.deltaOverrunSeconds ?? 0)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="col-span-1 sm:col-span-1 lg:col-span-2 flex items-center text-slate-400">
                    <span className="text-[11px] italic">
                      Structural rule violation (no SLA time threshold configured)
                    </span>
                  </div>
                )}
              </div>

              {/* Resource Attribution Chips */}
              {finding.responsibleResources && finding.responsibleResources.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <User className="w-3 h-3 text-slate-400" />
                    Responsible Resources:
                  </span>
                  {finding.responsibleResources.map((res) => (
                    <span
                      key={res}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-300 border border-slate-700/80"
                    >
                      <span>👤</span>
                      <span>{res}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Action Drill-Down Bar */}
              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={finding.affectedCaseCount === 0}
                    onClick={() => {
                      if (onInvestigateFinding) {
                        onInvestigateFinding(finding);
                      } else if (onViewCases) {
                        onViewCases(finding.affectedCaseIds);
                      } else if (onLocateOnCanvas) {
                        onLocateOnCanvas(finding.sourceActivity, finding.targetActivity);
                      }
                    }}
                    title={`Investigate root causes and inspect the ${finding.affectedCaseCount} affected cases in context`}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors shadow-xs ${
                      finding.affectedCaseCount === 0
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer'
                    }`}
                  >
                    <span className="text-xs mr-0.5 select-none" aria-hidden="true">🔍</span>
                    <span>Investigate Problem ({finding.affectedCaseCount} Cases)</span>
                  </button>
                </div>

                {/* Whitelist Action */}
                {!finding.isWhitelisted && (
                  <button
                    type="button"
                    onClick={() => onWhitelistFinding(finding)}
                    title="1-Click Auto-Whitelist this finding as a formal governance exception"
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer shadow-xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Whitelist Exception</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
