import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  FileSearch,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  ListOrdered,
  X,
  User,
  ShieldCheck,
  ShieldPlus,
  Compass,
} from 'lucide-react';
import type {
  CaseAuditRecord,
  ConformanceRule,
  RuleViolation,
} from '../../types/conformance';
import { formatDuration } from '../../services/tauriApi';
import { escapeCsvCell } from '../../utils/conformanceAnalytics';

export interface CaseAuditRosterProps {
  caseRecords: CaseAuditRecord[];
  rules?: ConformanceRule[];
  onInspectTrace?: (caseId: string) => void;
  onInspectCase?: (caseRecord: CaseAuditRecord) => void;
  onWhitelistCase?: (caseId: string) => void;
  /** Feature 33 Extensions */
  onInspectOnCanvas?: (caseId: string) => void;
  onWhitelistViolation?: (caseId: string, violation: RuleViolation) => void;
  isLoading?: boolean;
  theme?: 'dark' | 'light';
  datasetName?: string;
}

export type SortField =
  | 'caseId'
  | 'traceLength'
  | 'durationSeconds'
  | 'totalViolations'
  | 'isCompliant'
  | 'fitness';

export type SortDirection = 'asc' | 'desc';

export const CaseAuditRoster: React.FC<CaseAuditRosterProps> = ({
  caseRecords,
  rules = [],
  onInspectTrace,
  onInspectCase,
  onWhitelistCase,
  onInspectOnCanvas,
  onWhitelistViolation,
  isLoading = false,
  theme = 'light',
  datasetName = 'Event Log',
}) => {
  const isDark = theme === 'dark';

  // Search & Filter State
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'compliant' | 'non_compliant'>('all');
  const [selectedRuleFilter, setSelectedRuleFilter] = useState<string>('all');

  // Sorting State: default to surfacing worst violators first (lowest fitness first)
  const [sortField, setSortField] = useState<SortField>('fitness');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Active hover/popover for multi-violation chips
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  // Map rule ID to rule name for fast lookup
  const ruleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rules) {
      map.set(r.id, r.name);
    }
    return map;
  }, [rules]);

  // Aggregate counts for filter tabs
  const totalCases = caseRecords.length;
  const compliantCount = useMemo(
    () => caseRecords.filter((c) => c.isCompliant).length,
    [caseRecords]
  );
  const nonCompliantCount = totalCases - compliantCount;

  // Filtered dataset
  const filteredRecords = useMemo(() => {
    return caseRecords.filter((record) => {
      // 1. Status Filter
      if (statusFilter === 'compliant' && !record.isCompliant) return false;
      if (statusFilter === 'non_compliant' && record.isCompliant) return false;

      // 2. Violated Rule Filter
      if (selectedRuleFilter !== 'all') {
        const violatedIds = record.violatedRuleIds || (record.violations || []).map((v) => v.ruleId);
        if (!violatedIds.includes(selectedRuleFilter)) return false;
      }

      // 3. Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!record.caseId.toLowerCase().includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [caseRecords, statusFilter, selectedRuleFilter, search]);

  // Sorted dataset
  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'caseId':
          comparison = a.caseId.localeCompare(b.caseId, undefined, { numeric: true });
          break;
        case 'traceLength':
          comparison = (a.traceLength || 0) - (b.traceLength || 0);
          break;
        case 'durationSeconds':
          comparison = (a.durationSeconds || 0) - (b.durationSeconds || 0);
          break;
        case 'totalViolations':
          comparison = (a.totalViolations || 0) - (b.totalViolations || 0);
          break;
        case 'isCompliant':
          comparison = (a.isCompliant ? 1 : 0) - (b.isCompliant ? 1 : 0);
          break;
        case 'fitness': {
          const fitA = a.fitnessScore !== undefined ? a.fitnessScore : (a.fitness !== undefined ? a.fitness * 100 : 100);
          const fitB = b.fitnessScore !== undefined ? b.fitnessScore : (b.fitness !== undefined ? b.fitness * 100 : 100);
          comparison = fitA - fitB;
          break;
        }
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
    return copy;
  }, [filteredRecords, sortField, sortDirection]);

  // Paginated window
  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (effectivePage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, effectivePage, pageSize]);

  // Handle Sort Toggle
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 opacity-40 ml-1 inline" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-500 ml-1 inline" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-500 ml-1 inline" />
    );
  };

  // Trigger inspection
  const handleInspect = (record: CaseAuditRecord) => {
    onInspectTrace?.(record.caseId);
    onInspectCase?.(record);
  };

  // CSV Export Handler
  const handleExportCsv = () => {
    const headers = [
      'Case ID',
      'Status',
      'Topological Route Status',
      'Business Rules Status',
      'Fitness Score (%)',
      'Total Violations',
      'Trace Length',
      'Duration (seconds)',
      'Duration (human)',
      'Violated Rules',
    ];

    const rows = sortedRecords.map((r) => {
      const violatedIds = r.violatedRuleIds || (r.violations || []).map((v) => v.ruleId);
      const fitnessPct = r.fitnessScore !== undefined ? r.fitnessScore : (r.fitness !== undefined ? r.fitness * 100 : 100);
      const statusLabel = r.isWhitelisted
        ? 'Whitelisted'
        : r.overallVerdict === 'alternative_route_sop_compliant'
          ? 'Alternative Route • SOP Compliant'
          : r.isCompliant
            ? 'Compliant'
            : r.ruleStatus && !r.ruleStatus.isCompliant
              ? 'SOP Violation'
              : 'Non-Compliant';
      const topoLabel = r.topologyStatus
        ? r.topologyStatus.isAligned
          ? 'Aligned'
          : `Alternative Route (${r.topologyStatus.deviationsCount} dev)`
        : 'N/A';
      const ruleLabel = r.ruleStatus
        ? r.ruleStatus.isCompliant
          ? '100% SOP Compliant'
          : `${r.ruleStatus.violationsCount} Rule Breach(es)`
        : r.isCompliant
          ? 'Compliant'
          : 'Non-Compliant';

      return [
        escapeCsvCell(r.caseId),
        escapeCsvCell(statusLabel),
        escapeCsvCell(topoLabel),
        escapeCsvCell(ruleLabel),
        fitnessPct.toFixed(1),
        r.totalViolations || 0,
        r.traceLength || 0,
        Math.round(r.durationSeconds || 0),
        escapeCsvCell(formatDuration(r.durationSeconds || 0)),
        escapeCsvCell(violatedIds.map((id) => ruleNameMap.get(id) || id).join('; ')),
      ];
    });

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeDataset = (datasetName || 'dataset').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    link.setAttribute('download', `${safeDataset}_case_audit_roster_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Roster Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">Case Audit Roster</h3>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${
                isDark
                  ? 'bg-slate-800 text-slate-300 border-slate-700'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {sortedRecords.length} of {totalCases} cases
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Trace-level compliance audit for {datasetName} with defect isolation and chronological timeline inspection
          </p>
        </div>

        {/* Export Button */}
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={sortedRecords.length === 0}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-xs'
          }`}
          title={`Export ${sortedRecords.length} cases to CSV`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter and Search Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Status Filter Tabs */}
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? isDark
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-blue-100 text-blue-800 border-blue-200'
                : isDark
                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            All Cases ({totalCases.toLocaleString()})
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('compliant');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
              statusFilter === 'compliant'
                ? isDark
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : isDark
                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Compliant ({compliantCount.toLocaleString()})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('non_compliant');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
              statusFilter === 'non_compliant'
                ? isDark
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-rose-100 text-rose-800 border-rose-300'
                : isDark
                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
            <span>Non-Compliant ({nonCompliantCount.toLocaleString()})</span>
          </button>
        </div>

        {/* Right: Search & Rule Dropdown */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Rule Filter Dropdown */}
          {rules.length > 0 && (
            <div className="w-48 sm:w-56">
              <select
                value={selectedRuleFilter}
                onChange={(e) => {
                  setSelectedRuleFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className={`w-full px-2.5 py-1.5 rounded-xl text-xs border outline-none cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-200'
                    : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <option value="all">All Violated Rules</option>
                {rules.map((r) => (
                  <option key={r.id} value={r.id}>
                    Violates: {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Search Input */}
          <div className="relative w-48 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search Case ID..."
              className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs border outline-none ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-100 focus:border-sky-500'
                  : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Table Container */}
      <div
        className={`rounded-xl border overflow-hidden shadow-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                  isDark
                    ? 'border-slate-800 bg-slate-950/60 text-slate-400'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <th
                  onClick={() => handleSort('caseId')}
                  className="py-3 px-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Case ID {getSortIcon('caseId')}
                </th>
                <th
                  onClick={() => handleSort('traceLength')}
                  className="py-3 px-3 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Length {getSortIcon('traceLength')}
                </th>
                <th
                  onClick={() => handleSort('durationSeconds')}
                  className="py-3 px-3 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Duration {getSortIcon('durationSeconds')}
                </th>
                <th
                  onClick={() => handleSort('totalViolations')}
                  className="py-3 px-3 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Violations {getSortIcon('totalViolations')}
                </th>
                <th
                  onClick={() => handleSort('isCompliant')}
                  className="py-3 px-3 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Status {getSortIcon('isCompliant')}
                </th>
                <th
                  onClick={() => handleSort('fitness')}
                  className="py-3 px-3 cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200 w-36"
                >
                  Fitness Score {getSortIcon('fitness')}
                </th>
                <th className="py-3 px-4">Violated Rules</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2" />
                    <p className="font-semibold text-sm">Evaluating Case Conformance...</p>
                    <p className="text-xs mt-1">Auditing trace events against active declarative rules</p>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="font-semibold text-sm">No cases match the selected audit criteria</p>
                    <p className="text-xs mt-1">Try switching to "All Cases" or clearing the search query.</p>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((record) => {
                  const rawFitness =
                    record.fitnessScore !== undefined
                      ? record.fitnessScore
                      : record.fitness !== undefined
                      ? record.fitness * 100
                      : 100;
                  const fitnessPct = Math.max(0, Math.min(100, Number.isFinite(rawFitness) ? rawFitness : 100));
                  const barColor =
                    fitnessPct >= 90
                      ? 'bg-emerald-500'
                      : fitnessPct >= 70
                      ? 'bg-amber-500'
                      : 'bg-rose-500';

                  const violatedIds = record.violatedRuleIds || (record.violations || []).map((v) => v.ruleId);
                  const isExpanded = expandedCaseId === record.caseId;

                  return (
                    <tr
                      key={record.caseId}
                      className={`transition-colors ${
                        isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* 1. Case ID */}
                      <td className="py-3 px-4 font-mono font-bold text-xs">
                        <div className="flex flex-col">
                          <span className="text-blue-600 dark:text-sky-400">{record.caseId}</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans flex items-center gap-1 mt-0.5">
                            <User className="w-3 h-3 text-slate-400" />
                            <span>{record.primaryResource || 'System / Unassigned'}</span>
                          </span>
                        </div>
                      </td>

                      {/* 2. Trace Length */}
                      <td className="py-3 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400 font-medium">
                        <div className="flex items-center gap-1">
                          <ListOrdered className="w-3.5 h-3.5 opacity-60" />
                          <span>{record.traceLength || 0} events</span>
                        </div>
                      </td>

                      {/* 3. Duration */}
                      <td className="py-3 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 opacity-60" />
                          <span>{formatDuration(record.durationSeconds || 0)}</span>
                        </div>
                      </td>

                      {/* 4. Violations Count */}
                      <td className="py-3 px-3 whitespace-nowrap font-semibold">
                        {(record.totalViolations || 0) === 0 ? (
                          <span className="text-emerald-500">0</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                            {record.totalViolations} defect{(record.totalViolations || 0) > 1 ? 's' : ''}
                          </span>
                        )}
                      </td>

                      {/* 5. Status Badge (Dual-Perspective 3-Tier) */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          {record.isWhitelisted ? (
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-500 border border-amber-500/30 inline-flex items-center gap-1"
                              title={`Whitelisted: ${record.whitelistReason || 'Exempted from penalty'}`}
                            >
                              <ShieldCheck className="w-3 h-3 text-amber-500" />
                              <span>Whitelisted</span>
                            </span>
                          ) : record.overallVerdict === 'alternative_route_sop_compliant' ? (
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 inline-flex items-center gap-1"
                              title="Case took a looping/alternative path against the Graph Baseline, while satisfying 100% of SOP Business Rules."
                            >
                              <AlertCircle className="w-3 h-3 text-amber-500" />
                              <span>Alternative Route • SOP Compliant</span>
                            </span>
                          ) : record.isCompliant ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              <span>Compliant</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 inline-flex items-center gap-1">
                              <AlertCircle className="w-3 h-3 text-rose-500" />
                              <span>
                                {record.ruleStatus && !record.ruleStatus.isCompliant
                                  ? 'SOP Violation'
                                  : 'Non-Compliant'}
                              </span>
                            </span>
                          )}

                          {(record.topologyStatus || record.ruleStatus) && (
                            <div className="flex items-center gap-1 text-[10px]">
                              {record.topologyStatus && (
                                <span
                                  className={`px-1.5 py-0.2 rounded border font-medium ${
                                    record.topologyStatus.isAligned
                                      ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                                  }`}
                                >
                                  Route: {record.topologyStatus.isAligned ? '✅' : '⚠️ Loop/Alt'}
                                </span>
                              )}
                              {record.ruleStatus && (
                                <span
                                  className={`px-1.5 py-0.2 rounded border font-medium ${
                                    record.ruleStatus.isCompliant
                                      ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                                  }`}
                                >
                                  Rules: {record.ruleStatus.isCompliant ? '✅ 100% SOP' : `❌ ${record.ruleStatus.violationsCount}`}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 6. Case Fitness Score */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="font-bold">{fitnessPct.toFixed(1)}%</span>
                          </div>
                          <div
                            className={`h-1.5 w-28 rounded-full overflow-hidden ${
                              isDark ? 'bg-slate-800' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, fitnessPct))}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 7. Violated Rules Chips */}
                      <td className="py-3 px-4">
                        {violatedIds.length === 0 ? (
                          <span className="text-slate-400 italic text-[11px]">None (100% SOP match)</span>
                        ) : (
                          <div className="flex items-center gap-1 flex-wrap relative">
                            {violatedIds.slice(0, 2).map((ruleId) => {
                              const rName = ruleNameMap.get(ruleId) || ruleId;
                              const matchingViolation = record.violations?.find((v) => v.ruleId === ruleId);
                              return (
                                <span
                                  key={ruleId}
                                  className="group/chip inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded border bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-500/30 truncate max-w-[140px]"
                                  title={rName}
                                >
                                  <span className="truncate">{rName}</span>
                                  {onWhitelistViolation && matchingViolation && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onWhitelistViolation(record.caseId, matchingViolation);
                                      }}
                                      className="opacity-0 group-hover/chip:opacity-100 hover:text-emerald-500 text-rose-400 p-0.5 rounded transition-opacity cursor-pointer shrink-0"
                                      title={`1-Click Whitelist ${rName} for Case ${record.caseId}`}
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              );
                            })}

                            {violatedIds.length > 2 && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCaseId(isExpanded ? null : record.caseId)
                                  }
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                                >
                                  +{violatedIds.length - 2} more
                                </button>

                                {/* Popover for additional violated rules */}
                                {isExpanded && (
                                  <div
                                    className={`absolute left-0 top-full mt-1 z-40 w-72 p-2 rounded-xl border shadow-2xl text-[11px] space-y-1 animate-in fade-in zoom-in-95 ${
                                      isDark
                                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                                        : 'bg-white border-slate-300 text-slate-800'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between font-bold text-slate-400 text-[10px] pb-1 border-b border-slate-200 dark:border-slate-800">
                                      <span>All Violated Rules ({violatedIds.length})</span>
                                      <button
                                        type="button"
                                        onClick={() => setExpandedCaseId(null)}
                                        className="text-slate-400 hover:text-slate-200 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <ul className="space-y-1 pt-1 max-h-48 overflow-y-auto">
                                      {record.violations && record.violations.length > 0 ? (
                                        record.violations.map((v, i) => (
                                          <li key={i} className="text-rose-500 dark:text-rose-400 flex items-center justify-between gap-1 text-[10px] p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800/60">
                                            <span className="truncate">• {ruleNameMap.get(v.ruleId) || v.ruleName || v.ruleId}</span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              {v.resource && (
                                                <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                  👤 {v.resource}
                                                </span>
                                              )}
                                              {onWhitelistViolation && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    onWhitelistViolation(record.caseId, v);
                                                  }}
                                                  className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 flex items-center gap-1 cursor-pointer transition-colors"
                                                  title="Pardon / Whitelist this violation"
                                                >
                                                  <ShieldCheck className="w-3 h-3" />
                                                  <span>Whitelist</span>
                                                </button>
                                              )}
                                            </div>
                                          </li>
                                        ))
                                      ) : (
                                        violatedIds.map((id) => (
                                          <li key={id} className="text-rose-500 dark:text-rose-400 truncate">
                                            • {ruleNameMap.get(id) || id}
                                          </li>
                                        ))
                                      )}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 8. Inspect Action & Whitelist Action */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 ml-auto">
                          {onInspectOnCanvas && (
                            <button
                              type="button"
                              onClick={() => onInspectOnCanvas(record.caseId)}
                              className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 flex items-center gap-1 transition-colors cursor-pointer"
                              title="Inspect Case on Conformance Canvas Overlay"
                            >
                              <Compass className="w-3.5 h-3.5 text-indigo-500" />
                              <span>Inspect on Canvas</span>
                            </button>
                          )}
                          {!record.isCompliant && !record.isWhitelisted && onWhitelistCase && (
                            <button
                              type="button"
                              onClick={() => onWhitelistCase(record.caseId)}
                              className="px-2 py-1 rounded-lg text-xs font-semibold border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 flex items-center gap-1 transition-colors cursor-pointer"
                              title="Add case to forensic whitelist"
                            >
                              <ShieldPlus className="w-3.5 h-3.5" />
                              <span>Whitelist</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleInspect(record)}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-slate-800 hover:bg-slate-700 text-sky-400 border-slate-700'
                                : 'bg-slate-100 hover:bg-slate-200 text-blue-700 border-slate-200 shadow-2xs'
                            }`}
                          >
                            <FileSearch className="w-3.5 h-3.5" />
                            <span>Inspect Trace</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div
          className={`px-4 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {/* Left: Showing Range */}
          <div className="text-slate-500 dark:text-slate-400">
            Showing{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {sortedRecords.length === 0 ? 0 : (effectivePage - 1) * pageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {Math.min(effectivePage * pageSize, sortedRecords.length)}
            </span>{' '}
            of{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {sortedRecords.length.toLocaleString()}
            </span>{' '}
            cases
          </div>

          {/* Right: Page Navigation & Page Size Selector */}
          <div className="flex items-center gap-3">
            {/* Page Size */}
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(parseInt(e.target.value, 10));
                  setCurrentPage(1);
                }}
                className={`px-2 py-1 rounded-lg border text-xs outline-none cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-200'
                    : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            {/* Page Buttons */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={effectivePage <= 1}
                onClick={() => setCurrentPage(1)}
                className={`p-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="First Page"
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={effectivePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className={`p-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Previous Page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <span className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Page {effectivePage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={effectivePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className={`p-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Next Page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={effectivePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className={`p-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Last Page"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CaseAuditRoster;
