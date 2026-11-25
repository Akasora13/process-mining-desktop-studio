import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  Table,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import type { ParseCsvParams, IngestionDiagnostic } from '../types/processMining';
import { parseCsvRows } from '../services/tauriApi';

export interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: ParseCsvParams & { additionalColumns?: string[]; filePath?: string }) => Promise<void>;
  initialFile?: {
    name: string;
    size: number;
    content: string;
  } | null;
  theme?: 'dark' | 'light';
}

// Delimiter options
const DELIMITERS = [
  { label: 'Comma (,)', value: ',' },
  { label: 'Semicolon (;)', value: ';' },
  { label: 'Tab (\\t)', value: '\t' },
  { label: 'Pipe (|)', value: '|' },
];

const CASE_CANDIDATES = [
  'case_id',
  'caseid',
  'case_number',
  'case',
  'id',
  'order_id',
  'order_no',
  'orderid',
  'trace_id',
  'process_instance_id',
  'instance_id',
];

const ACTIVITY_CANDIDATES = [
  'activity',
  'activity_name',
  'event_name',
  'step',
  'task',
  'operation_name',
  'concept:name',
  'operation',
  'action',
];

const TIMESTAMP_CANDIDATES = [
  'timestamp',
  'time',
  'date',
  'datetime',
  'event_time',
  'complete_timestamp',
  'start_time',
  'end_time',
];

const RESOURCE_CANDIDATES = [
  'resource',
  'user',
  'agent',
  'operator',
  'org:resource',
  'assignee',
  'role',
];

const ATTRIBUTE_CANDIDATES = [
  'loan_amount',
  'amount',
  'cost',
  'price',
  'value',
  'order_value',
  'department',
  'dept',
  'team',
  'branch',
  'station',
  'channel',
  'type',
  'priority',
  'status',
  'category',
  'risk_score',
  'score',
  'rate',
  'revenue',
  'customer',
  'region',
  'country',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sniffDelimiter(text: string): string {
  const clean = text.replace(/^\uFEFF/, '').trimStart();
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let maxCount = 0;

  for (const delim of candidates) {
    let count = 0;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === delim) count++;
    }
    if (count > maxCount) {
      maxCount = count;
      best = delim;
    }
  }
  return best;
}

function autoMatchColumn(headers: string[], candidates: string[]): string {
  for (const cand of candidates) {
    const exact = headers.find((h) => h.trim().toLowerCase() === cand.toLowerCase());
    if (exact) return exact;
  }

  for (const cand of candidates) {
    const candNorm = cand.toLowerCase().replace(/[-_\s]/g, '');
    const partial = headers.find((h) =>
      h.toLowerCase().replace(/[-_\s]/g, '').includes(candNorm)
    );
    if (partial) return partial;
  }

  return '';
}

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialFile,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [csvContent, setCsvContent] = useState<string>('');
  const [delimiter, setDelimiter] = useState<string>(',');

  // Column mapping states
  const [caseCol, setCaseCol] = useState<string>('');
  const [activityCol, setActivityCol] = useState<string>('');
  const [timeCol, setTimeCol] = useState<string>('');
  const [resourceCols, setResourceCols] = useState<string[]>([]);
  const [additionalCols, setAdditionalCols] = useState<string[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nativePath, setNativePath] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<IngestionDiagnostic | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  // Reset internal states when modal closes
  const handleReset = useCallback(() => {
    setFileName('');
    setFileSize(0);
    setCsvContent('');
    setDelimiter(',');
    setCaseCol('');
    setActivityCol('');
    setTimeCol('');
    setResourceCols([]);
    setAdditionalCols([]);
    setErrorMessage(null);
    setNativePath(null);
    setDiagnostic(null);
    setIsSubmitting(false);
  }, []);

  const handleProcessFileContent = useCallback(
    (text: string, name: string, size: number) => {
      setErrorMessage(null);
      setFileName(name);
      setFileSize(size);
      setCsvContent(text);

      const detected = sniffDelimiter(text);
      setDelimiter(detected);

      try {
        const rows = parseCsvRows(text, detected);
        if (rows.length === 0) {
          setErrorMessage('Uploaded file is empty or cannot be parsed.');
          return;
        }

        const headers = rows[0].map((h) => h.trim());
        const matchedCase = autoMatchColumn(headers, CASE_CANDIDATES);
        const matchedAct = autoMatchColumn(headers, ACTIVITY_CANDIDATES);
        const matchedTime = autoMatchColumn(headers, TIMESTAMP_CANDIDATES);

        const matchedResList: string[] = [];
        for (const cand of RESOURCE_CANDIDATES) {
          const matched = autoMatchColumn(headers, [cand]);
          if (
            matched &&
            !matchedResList.includes(matched) &&
            matched !== matchedCase &&
            matched !== matchedAct &&
            matched !== matchedTime
          ) {
            matchedResList.push(matched);
          }
        }

        const resolvedCase = matchedCase || headers[0] || '';
        const resolvedAct = matchedAct || (headers.length > 1 ? headers[1] : '');
        const resolvedTime = matchedTime || (headers.length > 2 ? headers[2] : '');

        // Discover non-core column candidates from CSV headers
        const coreAssigned = [resolvedCase, resolvedAct, resolvedTime];
        const nonCoreCandidates = headers.filter(
          (h) => !coreAssigned.includes(h) && !matchedResList.includes(h)
        );

        // Detect attribute candidates based on business terms or preserve non-core columns
        const autoMatchedAttrs = nonCoreCandidates.filter((h) => {
          const norm = h.toLowerCase().replace(/[-_\s]/g, '');
          return ATTRIBUTE_CANDIDATES.some((cand) =>
            norm.includes(cand.replace(/[-_\s]/g, ''))
          );
        });

        const initialSelected = autoMatchedAttrs.length > 0 ? autoMatchedAttrs : nonCoreCandidates;

        setCaseCol(resolvedCase);
        setActivityCol(resolvedAct);
        setTimeCol(resolvedTime);
        setResourceCols(matchedResList);
        setAdditionalCols(initialSelected);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMessage(`CSV Parsing error: ${msg}`);
      }
    },
    []
  );

  // Pre-load file if provided via initialFile (e.g. dropped onto OnboardingHub)
  const [prevInitialFile, setPrevInitialFile] = useState(initialFile);
  if (isOpen && initialFile && initialFile !== prevInitialFile) {
    setPrevInitialFile(initialFile);
    handleProcessFileContent(initialFile.content, initialFile.name, initialFile.size);
  } else if (!isOpen && prevInitialFile) {
    setPrevInitialFile(null);
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if ((file as any).path) {
      setNativePath((file as any).path);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      handleProcessFileContent(content, file.name, file.size);
    };
    reader.onerror = () => {
      setErrorMessage('Failed to read selected file.');
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if ((file as any).path) {
      setNativePath((file as any).path);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      handleProcessFileContent(content, file.name, file.size);
    };
    reader.onerror = () => {
      setErrorMessage('Failed to read dropped file.');
    };
    reader.readAsText(file);
  };

  // Re-parse headers and rows when delimiter or CSV content changes
  const { headers, previewRows, totalRowCount } = useMemo(() => {
    if (!csvContent) {
      return { headers: [] as string[], previewRows: [] as string[][], totalRowCount: 0 };
    }
    try {
      const rows = parseCsvRows(csvContent, delimiter);
      if (rows.length === 0) {
        return { headers: [] as string[], previewRows: [] as string[][], totalRowCount: 0 };
      }
      return {
        headers: rows[0],
        previewRows: rows.slice(1, 6), // top 5 rows
        totalRowCount: rows.length - 1,
      };
    } catch {
      return { headers: [] as string[], previewRows: [] as string[][], totalRowCount: 0 };
    }
  }, [csvContent, delimiter]);

  // Validation
  const hasFile = Boolean(csvContent.trim());
  const hasMandatoryCols = Boolean(caseCol && activityCol && timeCol);
  const hasDuplicates =
    Boolean(caseCol && activityCol && caseCol === activityCol) ||
    Boolean(caseCol && timeCol && caseCol === timeCol) ||
    Boolean(activityCol && timeCol && activityCol === timeCol);

  // Sanitize additional columns against current headers and core assignments
  const sanitizedAdditionalCols = useMemo(() => {
    return additionalCols.filter(
      (c) =>
        headers.includes(c) &&
        c !== caseCol &&
        c !== activityCol &&
        c !== timeCol &&
        !resourceCols.includes(c)
    );
  }, [additionalCols, headers, caseCol, activityCol, timeCol, resourceCols]);

  // Available unmapped candidates for the attribute dropdown
  const availableAttributeCandidates = useMemo(() => {
    return headers.filter(
      (h) =>
        h !== caseCol &&
        h !== activityCol &&
        h !== timeCol &&
        !resourceCols.includes(h) &&
        !sanitizedAdditionalCols.includes(h)
    );
  }, [headers, caseCol, activityCol, timeCol, resourceCols, sanitizedAdditionalCols]);

  const isValid = hasFile && hasMandatoryCols && !hasDuplicates;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setDiagnostic(null);

    try {
      await onSubmit({
        csvContent,
        filePath: nativePath || undefined,
        caseCol,
        activityCol,
        timeCol,
        resourceCol: resourceCols.length > 0 ? resourceCols : undefined,
        additionalCols: sanitizedAdditionalCols.length > 0 ? sanitizedAdditionalCols : undefined,
        ...(sanitizedAdditionalCols.length > 0 ? { additionalColumns: sanitizedAdditionalCols } : {}),
        activityPct: 1.0,
        pathPct: 1.0,
        selectedVariant: null,
      });
      handleReset();
      onClose();
    } catch (err: any) {
      if (err && typeof err === 'object' && ('errorType' in err || 'recommendation' in err)) {
        setDiagnostic(err as IngestionDiagnostic);
        setErrorMessage(err.message || 'CSV Ingestion Failed');
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMessage(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  // Find column indices for preview table
  const caseIdx = headers.indexOf(caseCol);
  const actIdx = headers.indexOf(activityCol);
  const timeIdx = headers.indexOf(timeCol);
  const resIndices = resourceCols.map((rc) => headers.indexOf(rc)).filter((idx) => idx !== -1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm select-none"
    >
      <div
        className={`rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border ${
          isDark
            ? 'bg-slate-900 border-slate-700/80 text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className={`h-16 px-6 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h2 id="upload-modal-title" className={`text-sm font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                Import Event Log CSV
              </h2>
              <p className="text-xs text-slate-400">
                Ingest CSV, TSV, or TXT file and map columns to process mining schema
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Actionable Error Diagnostics Card */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <strong className="font-semibold text-rose-200">
                      {diagnostic?.errorType ? diagnostic.errorType : 'Import Error'}
                    </strong>
                    {diagnostic?.lineNumber !== undefined && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px]">
                        Line {diagnostic.lineNumber}
                      </span>
                    )}
                    {diagnostic?.columnName && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px]">
                        Column: {diagnostic.columnName}
                      </span>
                    )}
                  </div>
                  <div className="text-rose-300 leading-relaxed">{errorMessage}</div>
                </div>
              </div>
              {diagnostic?.recommendation && (
                <div className="mt-2 pt-2 border-t border-rose-500/20 text-rose-200 text-[11px] bg-rose-950/30 p-2.5 rounded-lg flex items-start gap-1.5">
                  <span className="font-semibold text-amber-300 shrink-0">Tip:</span>
                  <span>{diagnostic.recommendation}</span>
                </div>
              )}
            </div>
          )}

          {/* Drag & Drop File Zone */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Select or Drop File
            </label>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer ${
                isDragging
                  ? 'border-blue-500 bg-blue-500/10'
                  : hasFile
                  ? isDark
                    ? 'border-slate-700 bg-slate-800/30 hover:border-slate-600'
                    : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                  : isDark
                  ? 'border-slate-700 hover:border-slate-600 bg-slate-800/20'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                onChange={handleFileInputChange}
                className="hidden"
              />

              {hasFile ? (
                <div className="flex items-center justify-center gap-3">
                  <div className="p-2.5 rounded-lg bg-blue-500/20 text-blue-400">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div className="text-left">
                    <div className={`text-sm font-semibold flex items-center gap-2 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {fileName}
                      <CheckCircle2 className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="text-xs text-slate-400">
                      {formatBytes(fileSize)} &bull; {totalRowCount.toLocaleString()} event rows detected
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className={`ml-auto px-3 py-1 text-xs rounded-lg border transition-colors ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 shadow-xs'
                    }`}
                  >
                    Change File
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-2">
                  <UploadCloud className="w-10 h-10 text-slate-400 mb-2" />
                  <p className={`text-sm font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                    Click to browse or drag &amp; drop event log file
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports .csv, .tsv, .txt (Max ~50 MB)
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Delimiter & Column Mapping Wizard */}
          {hasFile && (
            <div className={`space-y-4 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Delimiter &amp; Schema Mapping
                </span>

                {/* Delimiter Selector */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Delimiter:</span>
                  <select
                    value={delimiter}
                    onChange={(e) => setDelimiter(e.target.value)}
                    className={`border text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    {DELIMITERS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Column Mapping Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Case ID Column */}
                <div className={`border rounded-xl p-3 ${isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
                  <label className={`block text-xs font-medium mb-1.5 flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span>
                      Case ID <span className="text-rose-400">*</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Unique process trace</span>
                  </label>
                  <select
                    value={caseCol}
                    onChange={(e) => setCaseCol(e.target.value)}
                    className={`w-full border text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="">-- Select Case Column --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Activity Column */}
                <div className={`border rounded-xl p-3 ${isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
                  <label className={`block text-xs font-medium mb-1.5 flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span>
                      Activity <span className="text-rose-400">*</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Event step or task</span>
                  </label>
                  <select
                    value={activityCol}
                    onChange={(e) => setActivityCol(e.target.value)}
                    className={`w-full border text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="">-- Select Activity Column --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Timestamp Column */}
                <div className={`border rounded-xl p-3 ${isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
                  <label className={`block text-xs font-medium mb-1.5 flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span>
                      Timestamp <span className="text-rose-400">*</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Date &amp; time of event</span>
                  </label>
                  <select
                    value={timeCol}
                    onChange={(e) => setTimeCol(e.target.value)}
                    className={`w-full border text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="">-- Select Timestamp Column --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Resource Columns (Optional, Multi-Select) */}
                <div className={`border rounded-xl p-3 ${isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
                  <label className={`block text-xs font-medium mb-1.5 flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span>Resource Columns</span>
                    <span className="text-[10px] text-slate-400">Optional (User, Role, Station)</span>
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value && !resourceCols.includes(e.target.value)) {
                        setResourceCols([...resourceCols, e.target.value]);
                      }
                    }}
                    className={`w-full border text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="">+ Add Resource Column...</option>
                    {headers
                      .filter((h) => h !== caseCol && h !== activityCol && h !== timeCol && !resourceCols.includes(h))
                      .map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                  </select>
                  {resourceCols.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {resourceCols.map((col) => (
                        <span
                          key={col}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-blue-950/80 text-blue-300 border border-blue-500/40"
                        >
                          <span>{col}</span>
                          <button
                            type="button"
                            onClick={() => setResourceCols(resourceCols.filter((c) => c !== col))}
                            className="text-blue-400 hover:text-blue-100 cursor-pointer ml-0.5"
                            title={`Remove ${col}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Additional Attributes (Multi-Select) */}
              <div className={`border rounded-xl p-3.5 space-y-2.5 ${isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between">
                  <label className={`block text-xs font-medium flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    <span>Additional Attributes</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Multi-select custom business dimensions (e.g. Loan Amount, Department, Role)
                    </span>
                  </label>
                  {availableAttributeCandidates.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const combined = Array.from(new Set([...additionalCols, ...availableAttributeCandidates]));
                          setAdditionalCols(combined);
                        }}
                        className="text-[10px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                      >
                        + Select All ({availableAttributeCandidates.length})
                      </button>
                      {sanitizedAdditionalCols.length > 0 && (
                        <>
                          <span className="text-slate-500 text-[10px]">&bull;</span>
                          <button
                            type="button"
                            onClick={() => setAdditionalCols([])}
                            className="text-[10px] text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                          >
                            Clear All
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value && !additionalCols.includes(e.target.value)) {
                        setAdditionalCols([...additionalCols, e.target.value]);
                      }
                    }}
                    disabled={availableAttributeCandidates.length === 0}
                    className={`flex-1 border text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-sky-500 disabled:opacity-50 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="">
                      {availableAttributeCandidates.length > 0
                        ? '+ Add Attribute Column...'
                        : 'No additional candidate columns available'}
                    </option>
                    {availableAttributeCandidates.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  {sanitizedAdditionalCols.length > 0 && (
                    <span
                      className={`text-xs font-mono font-medium px-2 py-1 rounded-lg border shrink-0 ${
                        isDark
                          ? 'text-sky-400 bg-sky-950/60 border-sky-800/40'
                          : 'text-sky-800 bg-sky-100 border-sky-300'
                      }`}
                    >
                      {sanitizedAdditionalCols.length} selected
                    </span>
                  )}
                </div>

                {sanitizedAdditionalCols.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {sanitizedAdditionalCols.map((col) => (
                      <span
                        key={col}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border shadow-xs ${
                          isDark
                            ? 'bg-sky-950/80 text-sky-300 border-sky-500/40'
                            : 'bg-sky-100 text-sky-800 border-sky-300'
                        }`}
                      >
                        <span className="font-mono text-[11px]">{col}</span>
                        <button
                          type="button"
                          onClick={() => setAdditionalCols(additionalCols.filter((c) => c !== col))}
                          className="text-sky-400 hover:text-sky-200 cursor-pointer ml-1"
                          title={`Remove ${col}`}
                          aria-label={`Remove attribute ${col}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 italic">
                    No custom attributes selected. Any unmapped non-core columns will be excluded unless added here.
                  </p>
                )}
              </div>

              {/* Validation helper warnings */}
              {hasDuplicates && (
                <div className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Case ID, Activity, and Timestamp must be mapped to distinct columns.</span>
                </div>
              )}

              {!hasMandatoryCols && (
                <div className="text-xs text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Please select all mandatory columns marked with an asterisk (*).</span>
                </div>
              )}

              {/* Data Preview Table */}
              <div className="pt-2">
                <div className={`flex items-center gap-1.5 mb-2 text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <Table className="w-3.5 h-3.5 text-slate-400" />
                  <span>Schema Data Preview (Top Rows)</span>
                </div>

                <div
                  className={`border rounded-xl overflow-x-auto max-h-48 ${
                    isDark ? 'border-slate-700/80 bg-slate-950/60' : 'border-slate-200 bg-white'
                  }`}
                >
                  <table className={`w-full text-left text-xs divide-y ${isDark ? 'text-slate-300 divide-slate-800' : 'text-slate-700 divide-slate-200'}`}>
                    <thead
                      className={`text-[11px] uppercase tracking-wider ${
                        isDark ? 'bg-slate-800/80 text-slate-400' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <tr>
                        <th className="px-3 py-2 font-medium">Case ID</th>
                        <th className="px-3 py-2 font-medium">Activity</th>
                        <th className="px-3 py-2 font-medium">Timestamp</th>
                        <th className="px-3 py-2 font-medium">Resource(s)</th>
                        {sanitizedAdditionalCols.map((col) => (
                          <th key={col} className="px-3 py-2 font-medium text-sky-400 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                      {previewRows.length === 0 ? (
                        <tr>
                          <td colSpan={4 + sanitizedAdditionalCols.length} className="px-3 py-4 text-center text-slate-500">
                            No preview rows available
                          </td>
                        </tr>
                      ) : (
                        previewRows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={`font-mono text-[11px] ${
                              isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3 py-1.5 text-sky-400 whitespace-nowrap">
                              {caseIdx !== -1 && row[caseIdx] ? row[caseIdx] : '-'}
                            </td>
                            <td className={`px-3 py-1.5 whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {actIdx !== -1 && row[actIdx] ? row[actIdx] : '-'}
                            </td>
                            <td className="px-3 py-1.5 text-blue-400 whitespace-nowrap">
                              {timeIdx !== -1 && row[timeIdx] ? row[timeIdx] : '-'}
                            </td>
                            <td className="px-3 py-1.5 text-slate-400 whitespace-nowrap">
                              {resIndices.length > 0
                                ? resIndices
                                    .map((idx) => row[idx])
                                    .filter(Boolean)
                                    .join(', ') || '-'
                                : '-'}
                            </td>
                            {sanitizedAdditionalCols.map((col) => {
                              const idx = headers.indexOf(col);
                              return (
                                <td key={col} className={`px-3 py-1.5 whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                  {idx !== -1 && row[idx] !== undefined && row[idx] !== '' ? row[idx] : '-'}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div className={`pt-4 border-t flex items-center justify-end gap-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700'
                  : 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
              }`}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!isValid || isSubmitting}
              className="px-5 py-2 rounded-lg text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 shadow-sm shadow-blue-950/40 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Parsing Process Model...</span>
                </>
              ) : (
                <>
                  <span>Import &amp; Analyze</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UploadModal;
