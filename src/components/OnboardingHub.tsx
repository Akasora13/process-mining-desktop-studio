import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FolderOpen,
  Sparkles,
  ArrowRight,
  Landmark,
  UtensilsCrossed,
  X,
  AlertCircle,
  Loader2,
  FileText,
} from 'lucide-react';
import type { PmsProjectFile } from '../types/processMining';
import { deserializeProject } from '../services/projectStorage';
import { SAMPLE_DATASETS } from '../services/tauriApi';

export interface OnboardingHubProps {
  hasActiveDataset?: boolean;
  activeDatasetName?: string;
  onResumeActiveDataset?: () => void;
  onUploadEventLog: (droppedFile?: { name: string; size: number; content: string }) => void;
  onOpenProject: (project: PmsProjectFile) => void;
  onSelectSampleDataset: (sampleId: 'loan' | 'pizza') => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  theme?: 'dark' | 'light';
}

export const OnboardingHub: React.FC<OnboardingHubProps> = ({
  hasActiveDataset = false,
  activeDatasetName = 'Active Workspace',
  onResumeActiveDataset,
  onUploadEventLog,
  onOpenProject,
  onSelectSampleDataset,
  isLoading = false,
  errorMessage = null,
  onDismissError,
  theme = 'light',
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const pmsInputRef = useRef<HTMLInputElement>(null);

  const isDark = theme === 'dark';

  // Drag-and-drop handlers for Card 1
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      onUploadEventLog({
        name: file.name,
        size: file.size,
        content,
      });
    };
    reader.onerror = () => {
      setLocalError('Failed to read dropped file.');
    };
    reader.readAsText(file);
  };

  // CSV file input handler for Card 1
  const handleCsvInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      onUploadEventLog({
        name: file.name,
        size: file.size,
        content,
      });
      if (csvInputRef.current) csvInputRef.current.value = '';
    };
    reader.onerror = () => {
      setLocalError('Failed to read selected CSV file.');
    };
    reader.readAsText(file);
  };

  // PMS file input handler for Card 2
  const handlePmsInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      try {
        const project = deserializeProject(content);
        setLocalError(null);
        onOpenProject(project);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLocalError(`Invalid Project File: ${msg}`);
      } finally {
        if (pmsInputRef.current) pmsInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setLocalError('Failed to read selected .pms project file.');
    };
    reader.readAsText(file);
  };

  const activeError = errorMessage || localError;

  return (
    <div
      className={`fixed inset-0 z-40 overflow-y-auto select-none flex flex-col justify-between transition-colors ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'
      }`}
    >
      {/* Active Workspace Top Banner (rendered when workspace is loaded in background) */}
      {hasActiveDataset && (
        <div
          className={`px-6 py-2.5 flex items-center justify-between text-xs shrink-0 backdrop-blur-xs border-b ${
            isDark
              ? 'bg-slate-900/95 border-blue-900/60 text-slate-300'
              : 'bg-blue-50/95 border-blue-200 text-blue-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
            <span>
              Active Workspace:{' '}
              <strong className={isDark ? 'text-white font-semibold' : 'text-blue-900 font-semibold'}>
                {activeDatasetName}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {onResumeActiveDataset && (
              <button
                type="button"
                onClick={onResumeActiveDataset}
                className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              >
                <span>Resume Session</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onResumeActiveDataset && (
              <button
                type="button"
                onClick={onResumeActiveDataset}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isDark
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-blue-100'
                }`}
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Center Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 max-w-6xl w-full mx-auto">
        {/* Error Notification */}
        {activeError && (
          <div className="w-full max-w-3xl mb-6 bg-rose-950/80 border border-rose-800/80 rounded-xl px-4 py-3 flex items-center justify-between text-rose-200 text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{activeError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                onDismissError?.();
              }}
              className="p-1 rounded text-rose-400 hover:text-white hover:bg-rose-900 transition-colors cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Brand & Header Section */}
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
          <div className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl p-2.5 shadow-xl mb-2 border transition-all ${
            isDark
              ? 'bg-slate-800/90 border-slate-700/80 shadow-sky-950/40 ring-1 ring-sky-500/20'
              : 'bg-white border-slate-200/90 shadow-slate-200/80 ring-1 ring-slate-100'
          }`}>
            <img src="/kiln-mark.png" alt="Kiln Process Mining" className="w-full h-full object-contain" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className={`text-2xl md:text-3xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Kiln Process Mining
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-500 dark:text-sky-400 border border-sky-500/20">
              Studio v2.2
            </span>
          </div>
          <p className={`text-xs md:text-sm leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Desktop-native process discovery, bottleneck diagnostics, token simulation replay &amp; multi-dimensional case slicing.
          </p>
        </div>

        {/* 3 Main Action Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
          {/* Card 1: Upload Event Log */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-2xl p-6 flex flex-col justify-between transition-all duration-200 border ${
              isDragging
                ? 'border-blue-500 ring-2 ring-blue-500/30 shadow-2xl shadow-blue-950/40 scale-[1.01] ' +
                  (isDark ? 'bg-slate-900' : 'bg-blue-50/50')
                : isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-lg'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                    isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  CSV • TSV • PSV • TXT
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Upload Event Log</h3>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Import raw process logs. Automatically detect delimiters and map Case ID, Activity, Timestamp, and Resource.
                </p>
              </div>

              {/* Drag and Drop Zone Indicator */}
              <div
                className={`border border-dashed rounded-xl p-4 text-center space-y-1 ${
                  isDark ? 'border-slate-700/80 bg-slate-950/40' : 'border-slate-300 bg-slate-50'
                }`}
              >
                <FileText className="w-5 h-5 text-slate-400 mx-auto" />
                <div className={`text-[11px] font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Drag and drop file here
                </div>
                <div className="text-[10px] text-slate-500">Supports up to 50 MB</div>
              </div>
            </div>

            <div className={`mt-6 pt-4 border-t ${isDark ? 'border-slate-800/80' : 'border-slate-200'}`}>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.tsv,.psv,.txt"
                onChange={handleCsvInputChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => {
                  if (csvInputRef.current) csvInputRef.current.click();
                  else onUploadEventLog();
                }}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors flex items-center justify-center gap-2 shadow-sm shadow-blue-950/40 cursor-pointer disabled:opacity-50"
              >
                <span>Select Log File</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 2: Open Saved Project (.pms) */}
          <div
            className={`rounded-2xl p-6 flex flex-col justify-between transition-all duration-200 border ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-lg'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                    isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  .pms Project File
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Open Saved Project</h3>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Resume an analytical session from a <code className="text-blue-500 font-mono">.pms</code> project file. Restores raw event logs, column mappings, active slice filters, and slider thresholds.
                </p>
              </div>

              <div
                className={`border rounded-xl p-3 text-[11px] space-y-1.5 ${
                  isDark ? 'bg-slate-950/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>Self-Contained Architecture:</div>
                <div className="text-[10px] text-slate-500 leading-normal">
                  No missing files - includes embedded ground truth dataset, metrics configuration, and schema validation.
                </div>
              </div>
            </div>

            <div className={`mt-6 pt-4 border-t ${isDark ? 'border-slate-800/80' : 'border-slate-200'}`}>
              <input
                ref={pmsInputRef}
                type="file"
                accept=".pms,.json"
                onChange={handlePmsInputChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => pmsInputRef.current?.click()}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors flex items-center justify-center gap-2 shadow-sm shadow-blue-950/40 cursor-pointer disabled:opacity-50"
              >
                <span>Browse Projects...</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 3: Explore Sample Data */}
          <div
            className={`rounded-2xl p-6 flex flex-col justify-between transition-all duration-200 border ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-lg'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Sparkles className="w-6 h-6" />
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                    isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  Interactive Demos
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Explore Sample Data</h3>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Launch curated business logs with pre-configured bottlenecks, rework loops, and variant diversity.
                </p>
              </div>

              {/* 1-Click Launch Tiles */}
              <div className="space-y-2.5">
                {/* Loan Sample */}
                <div
                  className={`border rounded-xl p-3 flex items-center justify-between transition-colors ${
                    isDark
                      ? 'bg-slate-950/50 border-slate-800 hover:border-blue-500/40'
                      : 'bg-slate-50 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 shrink-0">
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {SAMPLE_DATASETS.loan.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {SAMPLE_DATASETS.loan.caseCount} cases &bull; {SAMPLE_DATASETS.loan.eventCount} events &bull; Banking
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectSampleDataset('loan')}
                    disabled={isLoading}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white'
                        : 'bg-slate-200 hover:bg-blue-600 text-slate-700 hover:text-white'
                    }`}
                  >
                    Launch
                  </button>
                </div>

                {/* Pizza Sample */}
                <div
                  className={`border rounded-xl p-3 flex items-center justify-between transition-colors ${
                    isDark
                      ? 'bg-slate-950/50 border-slate-800 hover:border-blue-500/40'
                      : 'bg-slate-50 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
                      <UtensilsCrossed className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {SAMPLE_DATASETS.pizza.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {SAMPLE_DATASETS.pizza.caseCount} cases &bull; {SAMPLE_DATASETS.pizza.eventCount} events &bull; Logistics
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectSampleDataset('pizza')}
                    disabled={isLoading}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white'
                        : 'bg-slate-200 hover:bg-blue-600 text-slate-700 hover:text-white'
                    }`}
                  >
                    Launch
                  </button>
                </div>
              </div>
            </div>

            <div className={`mt-4 pt-3 border-t text-[10px] text-slate-500 text-center ${isDark ? 'border-slate-800/80' : 'border-slate-200'}`}>
              1-click instant demo models &bull; zero setup required
            </div>
          </div>
        </div>
      </div>

      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center gap-3 shadow-2xl">
            <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
            <div className="text-xs font-semibold text-slate-200">Processing Event Log...</div>
            <div className="text-[11px] text-slate-500">Computing Directly-Follows Graph &amp; Variants</div>
          </div>
        </div>
      )}

      {/* Footer Branding */}
      <footer className={`py-4 border-t text-center text-[11px] shrink-0 ${isDark ? 'border-slate-900 text-slate-600' : 'border-slate-200 text-slate-500'}`}>
        Process Mining Desktop Studio &bull; Powered by Tauri v2 &bull; Rust &bull; React Flow &bull; ELK.js
      </footer>
    </div>
  );
};

export default OnboardingHub;
