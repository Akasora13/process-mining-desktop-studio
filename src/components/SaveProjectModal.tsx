import React, { useState, useEffect, useRef } from 'react';
import { X, FolderDown, Loader2, AlertCircle, Database, Filter, Sliders } from 'lucide-react';
import { generateDefaultProjectName } from '../services/projectStorage';

export interface SaveProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (projectName: string) => Promise<void>;
  defaultName?: string;
  datasetName?: string;
  totalCases?: number;
  totalEvents?: number;
  activeFilterCount?: number;
  activityPct?: number;
  pathPct?: number;
}

export const SaveProjectModal: React.FC<SaveProjectModalProps> = ({
  isOpen,
  onClose,
  onSave,
  defaultName,
  datasetName = 'event_log.csv',
  totalCases = 0,
  totalEvents = 0,
  activeFilterCount = 0,
  activityPct = 1.0,
  pathPct = 1.0,
}) => {
  const [name, setName] = useState<string>(() => defaultName || generateDefaultProjectName(datasetName));
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevIsOpen, setPrevIsOpen] = useState<boolean>(isOpen);

  const inputRef = useRef<HTMLInputElement>(null);

  // Sync state during render when modal opens
  if (isOpen && !prevIsOpen) {
    setPrevIsOpen(true);
    setName(defaultName || generateDefaultProjectName(datasetName));
    setErrorMessage(null);
    setIsSaving(false);
  } else if (!isOpen && prevIsOpen) {
    setPrevIsOpen(false);
  }

  // Focus and select input text when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 50);
    }
  }, [isOpen]);

  // Keyboard navigation: Escape closes, Enter submits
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

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage('Project name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      await onSave(trimmed);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const isFormValid = name.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-project-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs select-none"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <FolderDown className="w-5 h-5" />
            </div>
            <div>
              <h2 id="save-project-title" className="text-sm font-bold text-white">
                Save Project Session
              </h2>
              <p className="text-xs text-slate-400">
                Export analytical state, raw data, filters, and thresholds to .pms
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleConfirm} className="p-6 space-y-5">
          {/* Project Name Input */}
          <div className="space-y-1.5">
            <label htmlFor="project-name-input" className="block text-xs font-semibold text-slate-200">
              Project Name
            </label>
            <input
              id="project-name-input"
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Enter project name..."
              disabled={isSaving}
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-colors"
            />
            {errorMessage && (
              <div className="flex items-center gap-1.5 text-rose-400 text-xs mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          {/* Analytical State Preview Grid */}
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 space-y-2.5 text-xs text-slate-400">
            <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
              Session Metrics Included:
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                <Database className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <div className="truncate">
                  <div className="text-slate-500 text-[10px]">Dataset</div>
                  <div className="text-slate-200 font-medium truncate" title={datasetName}>
                    {datasetName}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                <Filter className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div className="truncate">
                  <div className="text-slate-500 text-[10px]">Active Filters</div>
                  <div className="text-slate-200 font-medium">
                    {activeFilterCount > 0 ? `${activeFilterCount} active` : 'None'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <div className="truncate">
                  <div className="text-slate-500 text-[10px]">Total Log Volume</div>
                  <div className="text-slate-200 font-medium">
                    {totalCases.toLocaleString()} cases &bull; {totalEvents.toLocaleString()} events
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                <Sliders className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <div className="truncate">
                  <div className="text-slate-500 text-[10px]">Sliders</div>
                  <div className="text-slate-200 font-medium">
                    Act: {Math.round(activityPct * 100)}% &bull; Path: {Math.round(pathPct * 100)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isSaving}
              className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors flex items-center gap-2 shadow-sm shadow-emerald-950/40 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Project...</span>
                </>
              ) : (
                <>
                  <FolderDown className="w-3.5 h-3.5" />
                  <span>Save Project (.pms)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SaveProjectModal;
