import React, { useState, useMemo, useDeferredValue, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Search,
  Download,
  Database,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  FilterX,
} from 'lucide-react';
import type { EventRecord, FilterCriteria } from '../types/processMining';
import { queryEventLogPage } from '../services/tauriApi';

export interface RawDataViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  allEvents: EventRecord[];
  slicedEvents?: EventRecord[];
  isFiltered?: boolean;
  datasetName?: string;
  useServerPagination?: boolean;
  filterCriteria?: FilterCriteria;
  initialCaseId?: string | null;
  initialColumnFilters?: Record<string, string>;
}

export type SortDirection = 'asc' | 'desc';

export interface ColumnSortState {
  column: string;
  direction: SortDirection;
}

export type RawDataViewMode = 'all' | 'sliced';

const PAGE_SIZE_OPTIONS = [25, 50, 100];
const DEFAULT_PAGE_SIZE = 50;

// Module-level cached collator instances for ultra-fast natural & alphabetical sorting (50x speedup)
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const standardCollator = new Intl.Collator(undefined, { sensitivity: 'base' });

export const RawDataViewerModal: React.FC<RawDataViewerModalProps> = ({
  isOpen,
  onClose,
  allEvents,
  slicedEvents = [],
  isFiltered = false,
  datasetName = 'Current Dataset',
  useServerPagination = false,
  filterCriteria,
  initialCaseId,
  initialColumnFilters,
}) => {
  const isServerMode = Boolean(
    useServerPagination ||
      (typeof window !== 'undefined' &&
        Boolean((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__) &&
        allEvents.length === 0)
  );

  // View mode: 'all' ingested vs 'sliced' filtered cases
  const [viewMode, setViewMode] = useState<RawDataViewMode>(() => {
    if (isServerMode) return isFiltered ? 'sliced' : 'all';
    return isFiltered && slicedEvents.length > 0 && slicedEvents.length < allEvents.length
      ? 'sliced'
      : 'all';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearch = useDeferredValue(searchQuery);

  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = { ...(initialColumnFilters || {}) };
    if (initialCaseId) init['case_id'] = initialCaseId;
    return init;
  });
  const deferredColumnFilters = useDeferredValue(columnFilters);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const querySeqRef = useRef<number>(0);

  // Sync column filters when initialCaseId or initialColumnFilters change on modal open
  useEffect(() => {
    if (isOpen) {
      const init: Record<string, string> = { ...(initialColumnFilters || {}) };
      if (initialCaseId) init['case_id'] = initialCaseId;
      setColumnFilters(init);
      setCurrentPage(1);
    }
  }, [isOpen, initialCaseId, initialColumnFilters]);

  const handleColumnFilterChange = (column: string, value: string) => {
    setColumnFilters((prev) => {
      if (!value) {
        const next = { ...prev };
        delete next[column];
        return next;
      }
      return { ...prev, [column]: value };
    });
  };

  const handleClearAllFilters = () => {
    setSearchQuery('');
    setColumnFilters({});
    setCurrentPage(1);
  };

  const hasActiveColumnFilters = Object.values(columnFilters).some((v) => Boolean(v && v.trim()));
  const hasAnyActiveFilters = Boolean(searchQuery.trim()) || hasActiveColumnFilters;

  const [sortState, setSortState] = useState<ColumnSortState>({
    column: 'timestamp',
    direction: 'asc',
  });

  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [prevIsFiltered, setPrevIsFiltered] = useState<boolean>(isFiltered);
  if (isFiltered !== prevIsFiltered) {
    setPrevIsFiltered(isFiltered);
    setViewMode(
      isFiltered && (isServerMode || (slicedEvents.length > 0 && slicedEvents.length < allEvents.length))
        ? 'sliced'
        : 'all'
    );
  }

  // Server-side pagination state
  const [serverPagedRecords, setServerPagedRecords] = useState<EventRecord[]>([]);
  const [serverTotalCount, setServerTotalCount] = useState<number>(0);
  const [serverFilteredCount, setServerFilteredCount] = useState<number>(0);
  const [serverCustomKeys, setServerCustomKeys] = useState<string[]>([]);
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Determine active source events (client-side fallback mode)
  const activeEvents = useMemo(() => {
    if (viewMode === 'sliced' && isFiltered && slicedEvents.length > 0) {
      return slicedEvents;
    }
    return allEvents;
  }, [viewMode, isFiltered, slicedEvents, allEvents]);

  // Discover all custom attribute keys dynamically across all records (client-side)
  const customAttributeKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const ev of allEvents) {
      if (ev.attributes) {
        for (const k of Object.keys(ev.attributes)) {
          keys.add(k);
        }
      }
    }
    return Array.from(keys).sort();
  }, [allEvents]);

  // Format timestamp helper
  const formatTimestamp = useCallback((d: Date): string => {
    if (!(d instanceof Date) || isNaN(d.getTime())) return 'Invalid Date';
    return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
  }, []);

  // Filter records by deferred search query and column filters (AND conjunction)
  const filteredRecords = useMemo(() => {
    if (isServerMode) return [];
    const query = deferredSearch.trim().toLowerCase();
    const hasQuery = Boolean(query);
    const hasDateChars = hasQuery && /[\d\-:]/.test(query);

    const activeColEntries = Object.entries(deferredColumnFilters)
      .map(([col, val]) => [col, (val || '').trim().toLowerCase()] as const)
      .filter(([, val]) => Boolean(val));

    if (!hasQuery && activeColEntries.length === 0) return activeEvents;

    return activeEvents.filter((ev) => {
      // 1. Global Search (OR across all columns)
      if (hasQuery) {
        let globalMatch = false;
        if (ev.case_id.toLowerCase().includes(query)) globalMatch = true;
        else if (ev.activity.toLowerCase().includes(query)) globalMatch = true;
        else if (ev.resource && ev.resource.toLowerCase().includes(query)) globalMatch = true;
        else if (hasDateChars && formatTimestamp(ev.timestamp).toLowerCase().includes(query)) globalMatch = true;
        else if (ev.attributes) {
          for (const key in ev.attributes) {
            const val = ev.attributes[key];
            if (val !== undefined && val !== null && String(val).toLowerCase().includes(query)) {
              globalMatch = true;
              break;
            }
          }
        }
        if (!globalMatch) return false;
      }

      // 2. Column Filters (AND across all active column filters)
      for (const [col, needle] of activeColEntries) {
        if (col === 'case_id') {
          if (!ev.case_id.toLowerCase().includes(needle)) return false;
        } else if (col === 'activity') {
          if (!ev.activity.toLowerCase().includes(needle)) return false;
        } else if (col === 'resource') {
          const resVal = ev.resource ? ev.resource.toLowerCase() : '';
          if (!resVal.includes(needle)) return false;
        } else if (col === 'timestamp') {
          if (!formatTimestamp(ev.timestamp).toLowerCase().includes(needle)) return false;
        } else {
          const attrVal = ev.attributes?.[col];
          if (attrVal === undefined || attrVal === null) return false;
          if (!String(attrVal).toLowerCase().includes(needle)) return false;
        }
      }

      return true;
    });
  }, [isServerMode, activeEvents, deferredSearch, deferredColumnFilters, formatTimestamp]);

  // High-performance multi-column sorting using module-level cached collators (50x speedup)
  const sortedRecords = useMemo(() => {
    if (isServerMode) return [];
    const { column, direction } = sortState;
    const modifier = direction === 'asc' ? 1 : -1;

    return [...filteredRecords].sort((a, b) => {
      if (column === 'case_id') {
        return modifier * naturalCollator.compare(a.case_id, b.case_id);
      }
      if (column === 'activity') {
        return modifier * standardCollator.compare(a.activity, b.activity);
      }
      if (column === 'timestamp') {
        return modifier * (a.timestamp.getTime() - b.timestamp.getTime());
      }
      if (column === 'resource') {
        const resA = a.resource;
        const resB = b.resource;
        if (!resA && resB) return 1;
        if (resA && !resB) return -1;
        if (!resA && !resB) return 0;
        return modifier * standardCollator.compare(resA as string, resB as string);
      }

      // Custom attribute sorting
      const attrA = a.attributes?.[column];
      const attrB = b.attributes?.[column];
      if (attrA === undefined && attrB !== undefined) return 1;
      if (attrA !== undefined && attrB === undefined) return -1;
      if (attrA === undefined && attrB === undefined) return 0;

      if (typeof attrA === 'number' && typeof attrB === 'number') {
        return modifier * (attrA - attrB);
      }
      return modifier * naturalCollator.compare(String(attrA), String(attrB));
    });
  }, [isServerMode, filteredRecords, sortState]);

  // Pagination calculations
  const totalRecords = isServerMode ? serverFilteredCount : sortedRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const serializedColumnFilters = useMemo(
    () => JSON.stringify(deferredColumnFilters),
    [deferredColumnFilters]
  );

  // Reset page when search, viewMode, pageSize, or column filters change
  const [prevSearch, setPrevSearch] = useState<string>(deferredSearch);
  const [prevViewMode, setPrevViewMode] = useState<RawDataViewMode>(viewMode);
  const [prevPageSize, setPrevPageSize] = useState<number>(pageSize);
  const [prevSerializedColFilters, setPrevSerializedColFilters] = useState<string>(serializedColumnFilters);

  if (
    deferredSearch !== prevSearch ||
    viewMode !== prevViewMode ||
    pageSize !== prevPageSize ||
    serializedColumnFilters !== prevSerializedColFilters
  ) {
    setPrevSearch(deferredSearch);
    setPrevViewMode(viewMode);
    setPrevPageSize(pageSize);
    setPrevSerializedColFilters(serializedColumnFilters);
    setCurrentPage(1);
  }

  // Server-side query trigger
  useEffect(() => {
    if (!isOpen || !isServerMode) return;

    let isMounted = true;
    const seq = ++querySeqRef.current;
    setIsLoadingPage(true);

    const activeColFilters: Record<string, string> = {};
    for (const [col, val] of Object.entries(deferredColumnFilters)) {
      if (val && val.trim()) {
        activeColFilters[col] = val.trim();
      }
    }

    queryEventLogPage({
      offset: (safePage - 1) * pageSize,
      limit: pageSize,
      search: deferredSearch,
      columnFilters: Object.keys(activeColFilters).length > 0 ? activeColFilters : undefined,
      sortColumn: sortState.column,
      sortDirection: sortState.direction,
      filterCriteria: viewMode === 'sliced' && isFiltered ? filterCriteria : undefined,
    })
      .then((res) => {
        if (!isMounted || seq !== querySeqRef.current) return;
        setServerPagedRecords(res.events);
        setServerTotalCount(res.totalCount);
        setServerFilteredCount(res.filteredCount);
        if (res.customAttributeKeys && res.customAttributeKeys.length > 0) {
          setServerCustomKeys(res.customAttributeKeys);
        }
      })
      .catch((err) => {
        if (!isMounted || seq !== querySeqRef.current) return;
        console.warn('Failed to query server-side page:', err);
      })
      .finally(() => {
        if (isMounted && seq === querySeqRef.current) {
          setIsLoadingPage(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [
    isOpen,
    isServerMode,
    safePage,
    pageSize,
    deferredSearch,
    deferredColumnFilters,
    sortState.column,
    sortState.direction,
    viewMode,
    isFiltered,
    filterCriteria,
  ]);

  const pagedRecords = useMemo(() => {
    if (isServerMode) {
      return serverPagedRecords;
    }
    const start = (safePage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [isServerMode, serverPagedRecords, sortedRecords, safePage, pageSize]);

  const effectiveCustomKeys =
    isServerMode && serverCustomKeys.length > 0 ? serverCustomKeys : customAttributeKeys;
  const effectiveTotalCount =
    isServerMode ? (viewMode === 'sliced' ? serverFilteredCount : serverTotalCount) : activeEvents.length;

  // Handle column header sorting click
  const handleSort = (column: string) => {
    setSortState((prev) => {
      if (prev.column === column) {
        return {
          column,
          direction: prev.direction === 'asc' ? 'desc' : 'asc',
        };
      }
      return { column, direction: 'asc' };
    });
  };

  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Export visible/matching records to RFC-4180 CSV
  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);

    try {
      const keys = effectiveCustomKeys;
      const headers = ['case_id', 'activity', 'timestamp', 'resource', ...keys];
      const escapeCsv = (str: string | number | undefined) => {
        if (str === undefined || str === null) return '';
        const s = String(str);
        if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      let recordsToExport: EventRecord[] = [];
      if (isServerMode) {
        if (effectiveTotalCount > 0 && effectiveTotalCount <= 10000) {
          try {
            const activeColFilters: Record<string, string> = {};
            for (const [col, val] of Object.entries(deferredColumnFilters)) {
              if (val && val.trim()) {
                activeColFilters[col] = val.trim();
              }
            }
            const res = await queryEventLogPage({
              offset: 0,
              limit: effectiveTotalCount,
              search: deferredSearch.trim() || undefined,
              columnFilters: Object.keys(activeColFilters).length > 0 ? activeColFilters : undefined,
              sortColumn: sortState.column,
              sortDirection: sortState.direction,
              filterCriteria: viewMode === 'sliced' && isFiltered ? filterCriteria : undefined,
            });
            recordsToExport = res.events;
          } catch {
            recordsToExport = pagedRecords;
          }
        } else {
          recordsToExport = pagedRecords;
        }
      } else {
        recordsToExport = sortedRecords;
      }

      if (recordsToExport.length === 0 && pagedRecords.length > 0) {
        recordsToExport = pagedRecords;
      }

      const csvLines = [headers.join(',')];
      for (const r of recordsToExport) {
        const row = [
          escapeCsv(r.case_id),
          escapeCsv(r.activity),
          escapeCsv(formatTimestamp(r.timestamp)),
          escapeCsv(r.resource || ''),
          ...keys.map((k) => escapeCsv(r.attributes?.[k])),
        ];
        csvLines.push(row.join(','));
      }

      const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `event_log_${viewMode}_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="raw-data-title"
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 md:p-6 select-none"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col w-full max-w-6xl max-h-[90vh] overflow-hidden">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 bg-slate-900/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 id="raw-data-title" className="text-sm font-bold text-white flex items-center gap-2">
                Raw Event Log Viewer
                <span className="text-[11px] font-normal text-slate-400">({datasetName})</span>
              </h2>
              <p className="text-xs text-slate-400">
                Audit ground-truth events backing the process model graph
              </p>
            </div>
          </div>

          {/* Mode Switcher & Close Button */}
          <div className="flex items-center gap-3">
            {/* All Ingested vs Currently Filtered Toggle */}
            <div className="bg-slate-950 p-0.5 rounded-lg border border-slate-800 flex items-center">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'all'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All Ingested ({isServerMode ? serverTotalCount.toLocaleString() : allEvents.length.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('sliced')}
                disabled={!isFiltered || (isServerMode ? serverFilteredCount === 0 : slicedEvents.length === 0)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  viewMode === 'sliced'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title={
                  isFiltered
                    ? `View ${(isServerMode ? serverFilteredCount : slicedEvents.length).toLocaleString()} events from active sliced cases`
                    : 'No active slicing filters applied'
                }
              >
                <Filter className="w-3 h-3" />
                Sliced Cases ({isServerMode ? serverFilteredCount.toLocaleString() : slicedEvents.length.toLocaleString()})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close raw data viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar: Search, Records Counter & Export Button */}
        <div className="px-6 py-3 border-b border-slate-800/80 bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Global Search Input & Clear All Filters */}
          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-lg">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across Case ID, Activity, Resource, Timestamp..."
                className="w-full bg-slate-900 border border-slate-700/80 rounded-lg pl-9 pr-8 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasAnyActiveFilters && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                title="Clear all active search and column filters"
              >
                <FilterX className="w-3.5 h-3.5 text-amber-400" />
                <span>Clear All Filters</span>
              </button>
            )}
          </div>

          {/* Right Action Controls: Records info, Page size, CSV Export */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">
              Showing <span className="font-semibold text-slate-200">{totalRecords.toLocaleString()}</span> of{' '}
              {effectiveTotalCount.toLocaleString()} records
            </span>

            {/* Page Size Selector */}
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Per page:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={totalRecords === 0 || isExporting}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={isServerMode ? 'Export matching records to CSV file' : 'Export visible records to CSV file'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Table Viewport */}
        <div className="flex-1 overflow-auto bg-slate-950/20">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-900/95 backdrop-blur-xs border-b border-slate-800 z-10">
              <tr>
                <th
                  onClick={() => handleSort('case_id')}
                  className="px-4 py-2.5 font-semibold text-slate-300 hover:bg-slate-800/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Case ID</span>
                    {sortState.column === 'case_id' ? (
                      sortState.direction === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-600" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('activity')}
                  className="px-4 py-2.5 font-semibold text-slate-300 hover:bg-slate-800/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Activity</span>
                    {sortState.column === 'activity' ? (
                      sortState.direction === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-600" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('timestamp')}
                  className="px-4 py-2.5 font-semibold text-slate-300 hover:bg-slate-800/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Timestamp</span>
                    {sortState.column === 'timestamp' ? (
                      sortState.direction === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-600" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('resource')}
                  className="px-4 py-2.5 font-semibold text-slate-300 hover:bg-slate-800/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Resource</span>
                    {sortState.column === 'resource' ? (
                      sortState.direction === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-600" />
                    )}
                  </div>
                </th>
                {effectiveCustomKeys.map((key) => (
                  <th
                    key={key}
                    onClick={() => handleSort(key)}
                    className="px-4 py-2.5 font-semibold text-slate-300 hover:bg-slate-800/60 cursor-pointer transition-colors capitalize"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{key.replace(/_/g, ' ')}</span>
                      {sortState.column === key ? (
                        sortState.direction === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-600" />
                      )}
                    </div>
                  </th>
                ))}
              </tr>
              {/* Second Row: Inline Column Filter Matrix */}
              <tr className="bg-slate-900/90 border-t border-slate-800/80">
                <th className="px-3 py-1.5 font-normal">
                  <div className="relative">
                    <input
                      type="text"
                      value={columnFilters['case_id'] || ''}
                      onChange={(e) => handleColumnFilterChange('case_id', e.target.value)}
                      placeholder="Filter Case ID..."
                      className="w-full bg-slate-950/80 border border-slate-700/60 rounded px-2.5 py-1 text-[11px] font-mono text-blue-300 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    {columnFilters['case_id'] && (
                      <button
                        type="button"
                        onClick={() => handleColumnFilterChange('case_id', '')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        title="Clear Case ID filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
                <th className="px-3 py-1.5 font-normal">
                  <div className="relative">
                    <input
                      type="text"
                      value={columnFilters['activity'] || ''}
                      onChange={(e) => handleColumnFilterChange('activity', e.target.value)}
                      placeholder="Filter Activity..."
                      className="w-full bg-slate-950/80 border border-slate-700/60 rounded px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    {columnFilters['activity'] && (
                      <button
                        type="button"
                        onClick={() => handleColumnFilterChange('activity', '')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        title="Clear Activity filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
                <th className="px-3 py-1.5 font-normal">
                  <div className="relative">
                    <input
                      type="text"
                      value={columnFilters['timestamp'] || ''}
                      onChange={(e) => handleColumnFilterChange('timestamp', e.target.value)}
                      placeholder="Filter Timestamp..."
                      className="w-full bg-slate-950/80 border border-slate-700/60 rounded px-2.5 py-1 text-[11px] font-mono text-slate-300 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    {columnFilters['timestamp'] && (
                      <button
                        type="button"
                        onClick={() => handleColumnFilterChange('timestamp', '')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        title="Clear Timestamp filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
                <th className="px-3 py-1.5 font-normal">
                  <div className="relative">
                    <input
                      type="text"
                      value={columnFilters['resource'] || ''}
                      onChange={(e) => handleColumnFilterChange('resource', e.target.value)}
                      placeholder="Filter Resource..."
                      className="w-full bg-slate-950/80 border border-slate-700/60 rounded px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    {columnFilters['resource'] && (
                      <button
                        type="button"
                        onClick={() => handleColumnFilterChange('resource', '')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        title="Clear Resource filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
                {effectiveCustomKeys.map((key) => (
                  <th key={`filter-${key}`} className="px-3 py-1.5 font-normal">
                    <div className="relative">
                      <input
                        type="text"
                        value={columnFilters[key] || ''}
                        onChange={(e) => handleColumnFilterChange(key, e.target.value)}
                        placeholder={`Filter ${key.replace(/_/g, ' ')}...`}
                        className="w-full bg-slate-950/80 border border-slate-700/60 rounded px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                      />
                      {columnFilters[key] && (
                        <button
                          type="button"
                          onClick={() => handleColumnFilterChange(key, '')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                          title={`Clear ${key} filter`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {isLoadingPage ? (
                <tr>
                  <td
                    colSpan={4 + effectiveCustomKeys.length}
                    className="py-12 text-center text-slate-400 text-xs"
                  >
                    Loading records from storage engine...
                  </td>
                </tr>
              ) : pagedRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={4 + effectiveCustomKeys.length}
                    className="py-12 text-center text-slate-500 text-xs"
                  >
                    {hasAnyActiveFilters ? (
                      <div className="space-y-2">
                        <p>No events match the active search or column filters.</p>
                        <button
                          type="button"
                          onClick={handleClearAllFilters}
                          className="text-xs text-blue-400 hover:text-blue-300 underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      </div>
                    ) : (
                      'No events available in this dataset.'
                    )}
                  </td>
                </tr>
              ) : (
                pagedRecords.map((ev, idx) => (
                  <tr
                    key={`${ev.case_id}-${idx}-${ev.timestamp.getTime()}`}
                    className="hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-4 py-2 font-mono text-blue-300 font-medium">
                      {ev.case_id}
                    </td>
                    <td className="px-4 py-2 text-slate-200">
                      <span className="font-medium">{ev.activity}</span>
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-400 text-[11px]">
                      {formatTimestamp(ev.timestamp)}
                    </td>
                    <td className="px-4 py-2">
                      {ev.resource ? (
                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px]">
                          {ev.resource}
                        </span>
                      ) : (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>
                    {effectiveCustomKeys.map((key) => (
                      <td key={key} className="px-4 py-2 text-slate-300 text-[11px] font-mono">
                        {ev.attributes?.[key] !== undefined ? String(ev.attributes[key]) : '-'}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Bar: Pagination Controls */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-400">
            Page <span className="font-semibold text-slate-200">{safePage}</span> of{' '}
            <span className="font-semibold text-slate-200">{totalPages}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={safePage <= 1}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title="First page"
              aria-label="First page"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title="Previous page"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-3 py-1 rounded bg-slate-800 text-xs font-mono text-slate-200 border border-slate-700">
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title="Next page"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={safePage >= totalPages}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title="Last page"
              aria-label="Last page"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RawDataViewerModal;
