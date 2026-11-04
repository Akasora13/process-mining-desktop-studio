/**
 * Studio Hub Right Sidebar for Process Mining Desktop Studio.
 * Unified 4-tab analytical drawer:
 * 1. [KPI]: Global Process Summary & Execution Health.
 * 2. [Variants]: Process Trace Variants ranked by volume, Happy Path badge, & trace highlight.
 * 3. [Inspector]: Contextual deep-dive for selected Node or Edge with full Case Roster.
 * 4. [Filters]: Multi-dimensional Slicing Engine (Activity Crop CONTAINS/EXCLUDES, Date Range, Case Search).
 */

import React, { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import {
  X,
  Layers,
  Route,
  Search,
  Filter,
  Sparkles,
  Clock,
  Activity,
  Zap,
  GitFork,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FilterX,
  Check,
  RotateCcw,
} from 'lucide-react';
import type {
  ProcessMiningSummary,
  TraceVariant,
  DfgNode,
  DfgEdge,
  NodeDetailMetrics,
  EdgeDetailMetrics,
  FilterCriteria,
  AttributeDistribution,
} from '../types/processMining';

export type StudioTab = 'kpi' | 'variants' | 'inspector' | 'filters';

export interface StudioHubSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  summary: ProcessMiningSummary | null | undefined;
  variants: TraceVariant[];
  selectedVariantId: number | null;
  onSelectVariant: (id: number | null) => void;
  selectedElement: { type: 'node' | 'edge'; id: string } | null;
  nodeData?: DfgNode | null;
  nodeDetails?: NodeDetailMetrics | null;
  edgeData?: DfgEdge | null;
  edgeDetails?: EdgeDetailMetrics | null;
  filterCriteria?: FilterCriteria;
  onApplyFilterCriteria: (criteria: FilterCriteria) => void;
  allActivities: string[];
  onFilterCases?: (type: 'node' | 'edge', id: string, caseIds?: string[]) => void;
  theme?: 'dark' | 'light';
}

export const StudioHubSidebar: React.FC<StudioHubSidebarProps> = ({
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  summary,
  variants,
  selectedVariantId,
  onSelectVariant,
  selectedElement,
  nodeData,
  nodeDetails,
  edgeData,
  edgeDetails,
  filterCriteria,
  onApplyFilterCriteria,
  allActivities,
  onFilterCases,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  // Draggable horizontal resizing state (320px to 720px, default 420px)
  const [sidebarWidth, setSidebarWidth] = useState<number>(420);
  const isResizingRef = useRef(false);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const newWidth = window.innerWidth - moveEvent.clientX;
      setSidebarWidth(Math.max(320, Math.min(720, newWidth)));
    };

    const handleMouseUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, []);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  // Local state for expandable variant cards
  const [expandedVariants, setExpandedVariants] = useState<Record<number, boolean>>({});

  // Local state for Case Roster search inside Inspector tab
  const [caseRosterSearch, setCaseRosterSearch] = useState<string>('');

  // Local state for Filters tab inputs
  const [localMandatory, setLocalMandatory] = useState<string[]>(
    filterCriteria?.mandatoryActivities || []
  );
  const [localExcluded, setLocalExcluded] = useState<string[]>(
    filterCriteria?.excludedActivities || []
  );
  const [localStartAct, setLocalStartAct] = useState<string>(
    filterCriteria?.startActivities?.[0] || ''
  );
  const [localEndAct, setLocalEndAct] = useState<string>(
    filterCriteria?.endActivities?.[0] || ''
  );
  const [localMinDuration, setLocalMinDuration] = useState<string>(
    filterCriteria?.minDurationSeconds !== undefined ? String(filterCriteria.minDurationSeconds) : ''
  );
  const [localMaxDuration, setLocalMaxDuration] = useState<string>(
    filterCriteria?.maxDurationSeconds !== undefined ? String(filterCriteria.maxDurationSeconds) : ''
  );
  const [localCaseSearch, setLocalCaseSearch] = useState<string>(
    filterCriteria?.caseIds?.join(', ') || ''
  );

  // Adjust local filter state when filterCriteria prop changes during render
  const [prevCriteria, setPrevCriteria] = useState(filterCriteria);
  if (filterCriteria !== prevCriteria) {
    setPrevCriteria(filterCriteria);
    setLocalMandatory(filterCriteria?.mandatoryActivities || []);
    setLocalExcluded(filterCriteria?.excludedActivities || []);
    setLocalStartAct(filterCriteria?.startActivities?.[0] || '');
    setLocalEndAct(filterCriteria?.endActivities?.[0] || '');
    setLocalMinDuration(filterCriteria?.minDurationSeconds !== undefined ? String(filterCriteria.minDurationSeconds) : '');
    setLocalMaxDuration(filterCriteria?.maxDurationSeconds !== undefined ? String(filterCriteria.maxDurationSeconds) : '');
    setLocalCaseSearch(filterCriteria?.caseIds?.join(', ') || '');
  }

  // Sort variants descending by case count
  const sortedVariants = useMemo(() => {
    return [...variants].sort((a, b) => {
      const countDiff = b.case_count - a.case_count;
      if (countDiff !== 0) return countDiff;
      return a.id - b.id;
    });
  }, [variants]);

  // Discovered dynamic attribute column keys across all cases for current transition edge
  const dynamicAttributeKeys = useMemo(() => {
    const keys = new Set<string>();
    if (edgeDetails?.cases) {
      for (const c of edgeDetails.cases) {
        if (c.attributes) {
          for (const k of Object.keys(c.attributes)) {
            keys.add(k);
          }
        }
      }
    }
    return Array.from(keys).sort();
  }, [edgeDetails]);

  // Filtered cases for the Inspector's Case Roster
  const filteredCaseRoster = useMemo(() => {
    if (!edgeDetails || !edgeDetails.cases) return [];
    if (!caseRosterSearch.trim()) return edgeDetails.cases;
    const query = caseRosterSearch.toLowerCase().trim();
    return edgeDetails.cases.filter((c) => {
      if (c.caseId.toLowerCase().includes(query)) return true;
      if (c.resource && c.resource.toLowerCase().includes(query)) return true;
      if (c.attributes) {
        for (const val of Object.values(c.attributes)) {
          if (String(val).toLowerCase().includes(query)) return true;
        }
      }
      return false;
    });
  }, [edgeDetails, caseRosterSearch]);

  // Edge attribute distribution metrics
  const edgeAttributeDistributions = useMemo<AttributeDistribution[]>(() => {
    if (edgeDetails?.attributes && edgeDetails.attributes.length > 0) {
      return edgeDetails.attributes;
    }
    const edgeDataAttrs = (edgeData as unknown as { attributes?: AttributeDistribution[] })?.attributes;
    if (edgeDataAttrs && Array.isArray(edgeDataAttrs) && edgeDataAttrs.length > 0) {
      return edgeDataAttrs;
    }
    if (!edgeDetails?.cases || edgeDetails.cases.length === 0) return [];
    const map = new Map<string, Map<string, number>>();
    for (const c of edgeDetails.cases) {
      if (c.attributes) {
        for (const [k, v] of Object.entries(c.attributes)) {
          let vMap = map.get(k);
          if (!vMap) {
            vMap = new Map();
            map.set(k, vMap);
          }
          const vStr = String(v);
          vMap.set(vStr, (vMap.get(vStr) || 0) + 1);
        }
      }
    }
    const res: AttributeDistribution[] = [];
    for (const [k, vMap] of map.entries()) {
      const dist = Array.from(vMap.entries())
        .map(([val, count]) => ({
          value: val,
          count,
          percentage: edgeDetails.cases.length > 0 ? (count / edgeDetails.cases.length) * 100 : 0,
        }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
      res.push({
        name: k,
        key: k,
        uniqueCount: dist.length,
        distribution: dist,
      });
    }
    return res.sort((a, b) => a.name.localeCompare(b.name));
  }, [edgeDetails, edgeData]);

  // Node attribute distribution metrics
  const nodeAttributeDistributions = useMemo<AttributeDistribution[]>(() => {
    if (nodeDetails?.attributes && nodeDetails.attributes.length > 0) {
      return nodeDetails.attributes;
    }
    const nodeDataAttrs = (nodeData as unknown as { attributes?: AttributeDistribution[] })?.attributes;
    if (nodeDataAttrs && Array.isArray(nodeDataAttrs) && nodeDataAttrs.length > 0) {
      return nodeDataAttrs;
    }
    return [];
  }, [nodeDetails, nodeData]);

  const renderAdditionalAttributesCard = (attrs: AttributeDistribution[], contextLabel: string) => {
    if (!attrs || attrs.length === 0) {
      return (
        <div
          className={`p-3 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div
            className={`flex items-center justify-between text-xs font-semibold ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-slate-500" />
              <span>Additional Attributes (0)</span>
            </span>
            <span className="text-[10px] font-normal text-slate-500">None Recorded</span>
          </div>
          <p className="text-[11px] text-slate-500 italic">
            No custom attributes mapped for this {contextLabel}.
          </p>
        </div>
      );
    }

    return (
      <div
        className={`p-3 rounded-xl border space-y-2.5 ${
          isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-between text-xs font-semibold ${
            isDark ? 'text-slate-200' : 'text-slate-800'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span>Additional Attributes ({attrs.length})</span>
          </span>
          <span className="text-[10px] font-normal text-sky-400">Distribution Breakdown</span>
        </div>

        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {attrs.map((attr) => (
            <div
              key={attr.name || attr.key}
              className={`p-2.5 rounded-lg border text-[11px] space-y-2 ${
                isDark ? 'bg-slate-900 border-slate-800/80' : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-semibold truncate flex items-center gap-1.5 ${
                    isDark ? 'text-slate-200' : 'text-slate-800'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                  <span className="truncate">{attr.name || attr.key}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-medium shrink-0 border ${
                    isDark
                      ? 'bg-sky-950/80 text-sky-300 border-sky-800/50'
                      : 'bg-sky-100 text-sky-800 border-sky-300'
                  }`}
                >
                  {attr.uniqueCount} unique values
                </span>
              </div>

              {attr.summary && (
                <div
                  className={`grid grid-cols-4 gap-1 text-[10px] font-mono p-1.5 rounded border ${
                    isDark ? 'bg-slate-950/60 border-slate-800/60' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Min</span>
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{attr.summary.min}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Max</span>
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{attr.summary.max}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Med</span>
                    <span className="text-sky-400 font-semibold">{attr.summary.median}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Avg</span>
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{attr.summary.mean.toFixed(1)}</span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-0.5">
                {attr.distribution.slice(0, 8).map((d) => {
                  const pct = d.percentage !== undefined ? d.percentage : 0;
                  return (
                    <div key={d.value} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span
                          className={`truncate max-w-[200px] ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                          title={d.value}
                        >
                          {d.value}
                        </span>
                        <span className={`font-mono font-medium shrink-0 ml-2 ${isDark ? 'text-sky-300' : 'text-sky-600'}`}>
                          {d.count.toLocaleString()}x ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className={`w-full h-1 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                        <div
                          className="bg-sky-500 h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {attr.distribution.length > 8 && (
                  <div className="text-[10px] text-slate-500 text-right pt-0.5">
                    +{attr.distribution.length - 8} more values
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterCriteria?.mandatoryActivities?.length) count++;
    if (filterCriteria?.excludedActivities?.length) count++;
    if (filterCriteria?.startActivities?.length) count++;
    if (filterCriteria?.endActivities?.length) count++;
    if (filterCriteria?.dateRange) count++;
    if (filterCriteria?.caseIds?.length) count++;
    if (filterCriteria?.minDurationSeconds !== undefined) count++;
    if (filterCriteria?.maxDurationSeconds !== undefined) count++;
    return count;
  }, [filterCriteria]);

  const handleApplyFilters = () => {
    const caseIds = localCaseSearch
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const minDur = localMinDuration ? parseFloat(localMinDuration) : undefined;
    const maxDur = localMaxDuration ? parseFloat(localMaxDuration) : undefined;

    const updated: FilterCriteria = {
      ...filterCriteria,
      mandatoryActivities: localMandatory.length > 0 ? localMandatory : undefined,
      excludedActivities: localExcluded.length > 0 ? localExcluded : undefined,
      startActivities: localStartAct ? [localStartAct] : undefined,
      endActivities: localEndAct ? [localEndAct] : undefined,
      minDurationSeconds: Number.isFinite(minDur) ? minDur : undefined,
      maxDurationSeconds: Number.isFinite(maxDur) ? maxDur : undefined,
      caseIds: caseIds.length > 0 ? caseIds : undefined,
    };
    onApplyFilterCriteria(updated);
  };

  const handleResetFilters = () => {
    setLocalMandatory([]);
    setLocalExcluded([]);
    setLocalStartAct('');
    setLocalEndAct('');
    setLocalMinDuration('');
    setLocalMaxDuration('');
    setLocalCaseSearch('');
    onApplyFilterCriteria({});
  };

  const toggleMandatory = (act: string) => {
    setLocalMandatory((prev) =>
      prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
    );
  };

  const toggleExcluded = (act: string) => {
    setLocalExcluded((prev) =>
      prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
    );
  };

  const toggleVariantExpand = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedVariants((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside
      aria-label="Studio Hub Sidebar"
      aria-hidden={!isOpen}
      style={{ width: isOpen ? `${sidebarWidth}px` : undefined }}
      className={`absolute right-0 top-0 bottom-0 z-30 backdrop-blur-md border-l shadow-2xl flex flex-col transition-transform duration-200 ease-in-out ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      } ${
        isDark
          ? 'bg-slate-900/98 border-slate-800 text-slate-100'
          : 'bg-white/98 border-slate-200 text-slate-800'
      }`}
    >
      {/* Draggable Resizing Handle on Left Edge */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize Sidebar"
        onMouseDown={handleResizeStart}
        className="absolute -left-1.5 top-0 bottom-0 w-3 cursor-ew-resize group z-40 flex items-center justify-center hover:bg-sky-500/10 active:bg-sky-500/20 transition-colors"
        title="Drag left/right to resize sidebar (320px - 720px)"
      >
        <div className="w-1 h-8 rounded-full bg-slate-700 group-hover:bg-sky-400 group-active:bg-sky-300 transition-colors" />
      </div>

      {/* Sidebar Header with 4-Tab Navigation */}
      <div
        className={`h-16 px-4 border-b flex items-center justify-between shrink-0 ${
          isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}
      >
        {/* Navigation Tabs */}
        <nav
          className={`flex items-center gap-1 p-1 rounded-xl border ${
            isDark ? 'bg-slate-950/80 border-slate-800/80' : 'bg-slate-100 border-slate-200'
          }`}
          role="tablist"
        >
          {/* Tab 1: KPI */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kpi'}
            onClick={() => onTabChange('kpi')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'kpi'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 border border-sky-500/30 font-semibold shadow-sm'
                  : 'bg-white text-blue-600 border border-blue-300 font-semibold shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>KPI</span>
          </button>

          {/* Tab 2: Variants */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'variants'}
            onClick={() => onTabChange('variants')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'variants'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 border border-sky-500/30 font-semibold shadow-sm'
                  : 'bg-white text-blue-600 border border-blue-300 font-semibold shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            <span>Variants</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                isDark ? 'bg-slate-800 text-slate-300 border border-slate-700/60' : 'bg-slate-200 text-slate-700 border border-slate-300'
              }`}
            >
              {variants.length}
            </span>
          </button>

          {/* Tab 3: Inspector */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inspector'}
            onClick={() => onTabChange('inspector')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'inspector'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 border border-sky-500/30 font-semibold shadow-sm'
                  : 'bg-white text-blue-600 border border-blue-300 font-semibold shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Inspector</span>
            {selectedElement && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            )}
          </button>

          {/* Tab 4: Filters */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'filters'}
            onClick={() => onTabChange('filters')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'filters'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 border border-sky-500/30 font-semibold shadow-sm'
                  : 'bg-white text-blue-600 border border-blue-300 font-semibold shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-400 border border-sky-500/30 font-mono font-semibold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </nav>

        {/* Close Drawer Button */}
        <button
          type="button"
          onClick={onClose}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isDark
              ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
          }`}
          aria-label="Close Studio Hub Drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Tab View Content Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ===================================================================== */}
        {/* TAB 1: KPI SUMMARY                                                    */}
        {/* ===================================================================== */}
        {activeTab === 'kpi' && (
          <div className="space-y-4">
            <div>
              <h3 className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Process Health & Ingestion KPIs
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Aggregated statistics across all active process cases
              </p>
            </div>

            {/* 4 Primary KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div
                className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-blue-400 mb-1">
                  <Layers className="w-4 h-4" />
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                    Total Cases
                  </span>
                </div>
                <div className={`text-xl font-bold font-mono ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  {summary ? summary.total_cases.toLocaleString() : '-'}
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-amber-400 mb-1">
                  <Zap className="w-4 h-4" />
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                    Total Events
                  </span>
                </div>
                <div className={`text-xl font-bold font-mono ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  {summary ? summary.total_events.toLocaleString() : '-'}
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-sky-400 mb-1">
                  <Activity className="w-4 h-4" />
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                    Activities
                  </span>
                </div>
                <div className={`text-xl font-bold font-mono ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  {summary ? summary.total_activities.toLocaleString() : '-'}
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-indigo-400 mb-1">
                  <GitFork className="w-4 h-4" />
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                    Trace Variants
                  </span>
                </div>
                <div className={`text-xl font-bold font-mono ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  {summary ? summary.total_variants.toLocaleString() : '-'}
                </div>
              </div>
            </div>

            {/* Average Lead Time Card */}
            <div
              className={`p-3.5 rounded-xl border shadow-lg ${
                isDark
                  ? 'bg-gradient-to-br from-slate-800/80 to-slate-900/80 border-slate-700/70'
                  : 'bg-gradient-to-br from-blue-50/80 to-sky-50/80 border-blue-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2 text-sky-400">
                  <Clock className="w-4 h-4" />
                  <span className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    Average End-to-End Lead Time
                  </span>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  Cycle Time
                </span>
              </div>
              <div className={`text-2xl font-bold font-mono mt-1 ${isDark ? 'text-sky-300' : 'text-sky-600'}`}>
                {summary && summary.human_avg_case_duration ? summary.human_avg_case_duration : '0s'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Measured from first registered activity to case completion
              </p>
            </div>

            {/* Ingestion & Invariant Notice */}
            <div
              className={`p-3 rounded-xl border text-[11px] space-y-1.5 ${
                isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <div className={`font-semibold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Deterministic Slicing Active</span>
              </div>
              <p>
                Metrics reflect currently filtered records in memory. Durations prioritize median calculations to resist pause and weekend outliers.
              </p>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 2: PROCESS TRACE VARIANTS                                        */}
        {/* ===================================================================== */}
        {activeTab === 'variants' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Execution Patterns
                </h3>
                <p className="text-[11px] text-slate-500">
                  Click a variant to highlight its execution path
                </p>
              </div>
              {selectedVariantId !== null && (
                <button
                  type="button"
                  onClick={() => onSelectVariant(null)}
                  className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer border ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-amber-400 border-amber-500/30'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 shadow-xs'
                  }`}
                  title="Clear active variant canvas highlight"
                >
                  <FilterX className={`w-3 h-3 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {sortedVariants.map((variant, index) => {
                const isSelected = selectedVariantId === variant.id;
                const isHappyPath = index === 0;
                const isExpanded = Boolean(expandedVariants[variant.id]);

                return (
                  <div
                    key={variant.id}
                    onClick={() => onSelectVariant(isSelected ? null : variant.id)}
                    className={`rounded-xl border p-3 transition-all cursor-pointer select-none ${
                      isSelected
                        ? `border-blue-500 ring-1 ring-blue-500/40 shadow-md shadow-blue-950/40 ${
                            isDark ? 'bg-slate-800/90' : 'bg-blue-50/90'
                          }`
                        : isDark
                        ? 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  >
                    {/* Header Row: Variant badge, Happy Path badge, & case count */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`font-semibold text-xs ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                          Variant #{variant.id}
                        </span>
                        {isHappyPath && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                            <Sparkles className="w-2.5 h-2.5 text-sky-400" />
                            Happy Path
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                          {variant.case_count} cases
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          ({variant.percentage.toFixed(1)}%)
                        </span>
                      </div>
                    </div>

                    {/* Progress distribution bar */}
                    <div className={`w-full h-1.5 rounded-full overflow-hidden mb-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-200'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isHappyPath
                            ? 'bg-gradient-to-r from-blue-600 to-sky-400'
                            : 'bg-slate-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(4, variant.percentage))}%` }}
                      />
                    </div>

                    {/* Sequence flow pills */}
                    <div className="flex flex-wrap items-center gap-1 mb-2">
                      {variant.activities.map((act, stepIdx) => (
                        <React.Fragment key={`${variant.id}-${act}-${stepIdx}`}>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] truncate max-w-[170px] border ${
                              isDark
                                ? 'bg-slate-900/90 border-slate-700/70 text-slate-200'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                            title={act}
                          >
                            {act}
                          </span>
                          {stepIdx < variant.activities.length - 1 && (
                            <ArrowRight className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    {/* Footer: Lead time & Case inspector toggle */}
                    <div
                      className={`flex items-center justify-between text-[11px] pt-2 border-t ${
                        isDark ? 'text-slate-400 border-slate-700/40' : 'text-slate-500 border-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        Avg: {variant.human_avg_case_duration}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => toggleVariantExpand(variant.id, e)}
                        className="text-[10px] font-medium text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide Cases' : `View ${variant.sample_case_ids.length} Cases`}</span>
                        {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                      </button>
                    </div>

                    {/* Expanded Case IDs list */}
                    {isExpanded && (
                      <div
                        className={`mt-2 pt-2 border-t space-y-1 animate-in fade-in duration-150 ${
                          isDark ? 'border-slate-800' : 'border-slate-200'
                        }`}
                      >
                        <div className="text-[10px] text-slate-500 font-mono mb-1">
                          Sample Case IDs:
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-1">
                          {variant.sample_case_ids.map((cid) => (
                            <span
                              key={cid}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                                isDark
                                  ? 'bg-slate-950 text-slate-300 border-slate-800'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {cid}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 3: ELEMENT INSPECTOR                                             */}
        {/* ===================================================================== */}
        {activeTab === 'inspector' && (
          <div className="space-y-4">
            {!selectedElement ? (
              <div
                className={`text-center py-12 px-4 rounded-xl border ${
                  isDark ? 'bg-slate-950/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <Search className="w-8 h-8 mx-auto mb-2 text-slate-500" />
                <div className={`font-semibold text-xs ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>No Element Selected</div>
                <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
                  Click any activity node or transition edge on the canvas to inspect its duration profile, case roster, and performers.
                </p>
              </div>
            ) : selectedElement.type === 'edge' ? (
              /* EDGE INSPECTOR DETAILS */
              <div className="space-y-4">
                <div
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    isDark ? 'bg-slate-800/70 border-slate-700/70' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Transition Edge Inspector</span>
                    {edgeDetails?.severity === 'bottleneck' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Critical Bottleneck
                      </span>
                    ) : edgeDetails?.severity === 'moderate' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Moderate Delay
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        Normal Speed
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-sm font-bold min-w-0 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      <span className="truncate">{edgeData?.source}</span>
                      <ArrowRight className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="truncate">{edgeData?.target}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const caseIds = edgeDetails?.cases.map((c) => c.caseId) || [];
                        onFilterCases?.('edge', edgeData?.id || '', caseIds);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs border ${
                        isDark
                          ? 'text-sky-300 bg-sky-950/80 border-sky-500/40 hover:bg-sky-900/60'
                          : 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100'
                      }`}
                      title="Filter cases traversing this transition edge"
                    >
                      <Filter className="w-3 h-3" />
                      <span>Filter Cases</span>
                    </button>
                  </div>
                </div>

                {/* Duration Profile Table */}
                <div
                  className={`p-3 rounded-xl border space-y-2 ${
                    isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className={`flex items-center justify-between text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-sky-400" />
                      Duration Distribution
                    </span>
                    <span className="text-[10px] font-normal text-sky-400">Median Prioritized</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className={`p-2 rounded-lg border ${isDark ? 'bg-slate-900 border-sky-500/40' : 'bg-white border-sky-300 shadow-xs'}`}>
                      <div className="text-[9px] uppercase tracking-wider text-sky-400 font-bold">
                        Median Lead Time
                      </div>
                      <div className={`text-base font-bold font-mono mt-0.5 ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
                        {edgeDetails?.humanMedianDuration || edgeData?.human_median_duration || '0s'}
                      </div>
                    </div>
                    <div className={`p-2 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                        Mean (Average)
                      </div>
                      <div className={`text-sm font-semibold font-mono mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {edgeDetails?.humanMeanDuration || edgeData?.human_mean_duration || '0s'}
                      </div>
                    </div>
                    <div className={`p-2 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                        Min (Fastest)
                      </div>
                      <div className={`text-sm font-medium font-mono mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {edgeDetails?.humanMinDuration || '0s'}
                      </div>
                    </div>
                    <div className={`p-2 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                        Max (Slowest)
                      </div>
                      <div className={`text-sm font-medium font-mono mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {edgeDetails?.humanMaxDuration || '0s'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Attributes Card */}
                {renderAdditionalAttributesCard(edgeAttributeDistributions, 'transition edge')}

                {/* Complete Searchable Case Roster Table with Dynamic Attribute Columns */}
                <div
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      Case Roster ({filteredCaseRoster.length} {filteredCaseRoster.length === 1 ? 'case' : 'cases'})
                    </div>
                    {dynamicAttributeKeys.length > 0 && (
                      <span className="text-[10px] text-sky-400 font-mono">
                        +{dynamicAttributeKeys.length} attribute {dynamicAttributeKeys.length === 1 ? 'col' : 'cols'}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search Case ID, Performer, or Attributes..."
                      value={caseRosterSearch}
                      onChange={(e) => setCaseRosterSearch(e.target.value)}
                      className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                        isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                  </div>
                  <div
                    className={`overflow-x-auto rounded-xl border max-h-72 ${
                      isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <table className={`w-full text-left text-xs whitespace-nowrap divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                      <thead
                        className={`text-[10px] uppercase tracking-wider sticky top-0 z-10 ${
                          isDark ? 'bg-slate-900/95 text-slate-400' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <tr>
                          <th className="px-3 py-2 font-semibold">Case ID</th>
                          <th className="px-3 py-2 font-semibold">Lead Time</th>
                          <th className="px-3 py-2 font-semibold">End Time</th>
                          <th className="px-3 py-2 font-semibold">Resource</th>
                          {dynamicAttributeKeys.map((attr) => (
                            <th key={attr} className="px-3 py-2 font-semibold text-sky-400">
                              {attr}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className={`divide-y font-mono text-[11px] ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                        {filteredCaseRoster.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4 + dynamicAttributeKeys.length}
                              className="px-3 py-6 text-center text-slate-500 font-sans"
                            >
                              No matching cases found
                            </td>
                          </tr>
                        ) : (
                          filteredCaseRoster.map((c, i) => (
                            <tr
                              key={`${c.caseId}-${i}`}
                              className={`transition-colors ${
                                isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className={`px-3 py-1.5 font-semibold ${isDark ? 'text-slate-200' : 'text-slate-900'}`}>{c.caseId}</td>
                              <td className="px-3 py-1.5 text-sky-400 font-semibold">{c.durationSeconds}s</td>
                              <td className="px-3 py-1.5 text-slate-400 font-sans text-[10px]">{c.endTime}</td>
                              <td className={`px-3 py-1.5 font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{c.resource || '-'}</td>
                              {dynamicAttributeKeys.map((attr) => (
                                <td key={attr} className={`px-3 py-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                  {c.attributes?.[attr] !== undefined ? String(c.attributes[attr]) : '-'}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* NODE INSPECTOR DETAILS */
              nodeData && (
                <div className="space-y-4">
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      isDark ? 'bg-slate-800/70 border-slate-700/70' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 flex items-center justify-between">
                      <span>Activity Node Inspector</span>
                      {nodeData.is_start ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                          Start Activity
                        </span>
                      ) : nodeData.is_end ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          End Activity
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'}`}>
                          Intermediate Step
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className={`text-base font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{nodeData.label}</div>
                      <button
                        type="button"
                        onClick={() => onFilterCases?.('node', nodeData.label || nodeData.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs border ${
                          isDark
                            ? 'text-sky-300 bg-sky-950/80 border-sky-500/40 hover:bg-sky-900/60'
                            : 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100'
                        }`}
                        title="Filter cases containing this activity"
                      >
                        <Filter className="w-3 h-3" />
                        <span>Filter Cases</span>
                      </button>
                    </div>
                  </div>

                  {/* Volume Metrics */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                        Total Invocations
                      </div>
                      <div className={`text-lg font-bold font-mono mt-0.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {nodeData.absolute_frequency.toLocaleString()}x
                      </div>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                        Case Coverage
                      </div>
                      <div className={`text-lg font-bold font-mono mt-0.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {nodeDetails ? `${nodeDetails.casePct.toFixed(1)}%` : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Predecessors & Successors */}
                  {nodeDetails && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className={`p-2.5 rounded-xl border space-y-1 ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className={`font-semibold flex items-center justify-between ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <span>Predecessors</span>
                          <span className="text-[10px] text-slate-500">{nodeDetails.inDegree}</span>
                        </div>
                        <div className="space-y-1 max-h-24 overflow-y-auto">
                          {nodeDetails.predecessors.map((p) => (
                            <div
                              key={p}
                              className={`p-1 rounded text-[11px] truncate ${
                                isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-700 border border-slate-200'
                              }`}
                            >
                              {p}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className={`p-2.5 rounded-xl border space-y-1 ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className={`font-semibold flex items-center justify-between ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <span>Successors</span>
                          <span className="text-[10px] text-slate-500">{nodeDetails.outDegree}</span>
                        </div>
                        <div className="space-y-1 max-h-24 overflow-y-auto">
                          {nodeDetails.successors.map((s) => (
                            <div
                              key={s}
                              className={`p-1 rounded text-[11px] truncate ${
                                isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-700 border border-slate-200'
                              }`}
                            >
                              {s}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Resource Breakdown */}
                  {nodeDetails && nodeDetails.resources.length > 0 && (
                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        <span>Assigned Resources ({nodeDetails.resources.length})</span>
                        <span className="text-[10px] text-slate-400 font-normal">Count &amp; Share</span>
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {(() => {
                          const totalResCount = nodeDetails.resources.reduce((sum, r) => sum + r.count, 0) || 1;
                          return nodeDetails.resources.map((r) => {
                            const pct = ((r.count / totalResCount) * 100).toFixed(1);
                            return (
                              <div
                                key={r.name}
                                className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                                  isDark ? 'bg-slate-900 border-slate-800/80' : 'bg-white border-slate-200 shadow-xs'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className={`font-medium truncate max-w-[180px] ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                    {r.name}
                                  </span>
                                  <span className="font-mono text-sky-400 font-semibold">{r.count}x ({pct}%)</span>
                                </div>
                                <div className={`w-full h-1 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                                  <div
                                    className="bg-sky-500 h-full rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Additional Attributes Card */}
                  {renderAdditionalAttributesCard(nodeAttributeDistributions, 'activity node')}
                </div>
              )
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 4: MULTI-DIMENSIONAL SLICING FILTERS                              */}
        {/* ===================================================================== */}
        {activeTab === 'filters' && (
          <div className="space-y-4">
            <div>
              <h3 className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Case Slicing Engine
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Pre-filter event logs across operational dimensions
              </p>
            </div>

            {/* Mandatory Activities (CONTAINS) */}
            <div
              className={`p-3 rounded-xl border space-y-2 ${
                isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className={`text-xs font-semibold flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                <span>Mandatory Activities (CONTAINS)</span>
                <span className={`text-[10px] font-mono ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>
                  {localMandatory.length} selected
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Only retain cases that executed all checked activities
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {allActivities.map((act) => {
                  const checked = localMandatory.includes(act);
                  return (
                    <label
                      key={`mand-${act}`}
                      className={`flex items-center gap-2 p-1.5 rounded text-xs cursor-pointer select-none transition-colors focus-within:ring-2 focus-within:ring-blue-500 ${
                        isDark
                          ? 'bg-slate-900/70 hover:bg-slate-900 text-slate-300'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMandatory(act)}
                        className="sr-only"
                      />
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors border ${
                          checked
                            ? isDark
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#1e3a8a] border-[#1e3a8a] text-white'
                            : isDark
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 text-white stroke-[2.5]" />}
                      </div>
                      <span className="truncate">{act}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Excluded Activities (EXCLUDES) */}
            <div
              className={`p-3 rounded-xl border space-y-2 ${
                isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className={`text-xs font-semibold flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                <span>Exclude Activities (EXCLUDES)</span>
                <span className={`text-[10px] font-mono ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>
                  {localExcluded.length} selected
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Drop any cases that executed any of these activities (e.g. drop rework)
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {allActivities.map((act) => {
                  const checked = localExcluded.includes(act);
                  return (
                    <label
                      key={`excl-${act}`}
                      className={`flex items-center gap-2 p-1.5 rounded text-xs cursor-pointer select-none transition-colors focus-within:ring-2 focus-within:ring-blue-500 ${
                        isDark
                          ? 'bg-slate-900/70 hover:bg-slate-900 text-slate-300'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExcluded(act)}
                        className="sr-only"
                      />
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors border ${
                          checked
                            ? isDark
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#1e3a8a] border-[#1e3a8a] text-white'
                            : isDark
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 text-white stroke-[2.5]" />}
                      </div>
                      <span className="truncate">{act}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Process Endpoints (STARTS_WITH / ENDS_WITH) */}
            <div
              className={`p-3 rounded-xl border space-y-2.5 ${
                isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Process Endpoints (STARTS_WITH / ENDS_WITH)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Start Activity</label>
                  <select
                    value={localStartAct}
                    onChange={(e) => setLocalStartAct(e.target.value)}
                    className={`w-full px-2 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <option value="">Any Start</option>
                    {allActivities.map((act) => (
                      <option key={`start-${act}`} value={act}>
                        {act}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">End Activity</label>
                  <select
                    value={localEndAct}
                    onChange={(e) => setLocalEndAct(e.target.value)}
                    className={`w-full px-2 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <option value="">Any End</option>
                    {allActivities.map((act) => (
                      <option key={`end-${act}`} value={act}>
                        {act}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Throughput Lead Time Range (seconds) */}
            <div
              className={`p-3 rounded-xl border space-y-2 ${
                isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Throughput Cycle Time (Seconds)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Min Duration (s)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Min Secs"
                    value={localMinDuration}
                    onChange={(e) => setLocalMinDuration(e.target.value)}
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Max Duration (s)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Max Secs"
                    value={localMaxDuration}
                    onChange={(e) => setLocalMaxDuration(e.target.value)}
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Case ID Search */}
            <div
              className={`p-3 rounded-xl border space-y-2 ${
                isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Filter by Case IDs (Comma-separated)
              </div>
              <input
                type="text"
                placeholder="e.g. CASE-101, CASE-104"
                value={localCaseSearch}
                onChange={(e) => setLocalCaseSearch(e.target.value)}
                className={`w-full px-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-sky-500 ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
            </div>

            {/* Apply & Reset Buttons */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyFilters}
                className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-md shadow-blue-950/40 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Slicing Filters</span>
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-200 bg-slate-800 hover:bg-slate-700'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
                }`}
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

export default StudioHubSidebar;
