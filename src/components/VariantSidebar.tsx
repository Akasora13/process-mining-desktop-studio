import React, { useMemo, useState } from 'react';
import {
  X,
  Sparkles,
  Layers,
  Clock,
  ChevronDown,
  ChevronRight,
  FilterX,
  Check,
  ArrowRight,
  Route,
  FileSpreadsheet,
} from 'lucide-react';
import type { TraceVariant } from '../types/processMining';

export interface VariantSidebarProps {
  variants: TraceVariant[];
  selectedVariantId: number | null;
  onSelectVariant: (id: number | null) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const VariantSidebar: React.FC<VariantSidebarProps> = ({
  variants,
  selectedVariantId,
  onSelectVariant,
  isOpen,
  onClose,
}) => {
  // Track which variant cards have their case inspector expanded
  const [expandedVariants, setExpandedVariants] = useState<Record<number, boolean>>({});

  // Ensure variants are sorted strictly descending by case count
  const sortedVariants = useMemo(() => {
    return [...variants].sort((a, b) => {
      const countDiff = b.case_count - a.case_count;
      if (countDiff !== 0) return countDiff;
      return a.id - b.id;
    });
  }, [variants]);

  const toggleCaseInspector = (variantId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedVariants((prev) => ({
      ...prev,
      [variantId]: !prev[variantId],
    }));
  };

  const handleCardClick = (variantId: number) => {
    if (selectedVariantId === variantId) {
      onSelectVariant(null);
    } else {
      onSelectVariant(variantId);
    }
  };

  return (
    <aside
      aria-label="Process Variants Drawer"
      aria-hidden={!isOpen}
      className={`fixed right-0 top-0 bottom-0 z-30 w-full sm:w-[380px] bg-slate-900/98 backdrop-blur-md border-l border-slate-800 shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      {/* Drawer Header */}
      <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-900/95">
        <div className="flex items-center gap-2.5">
          <Route className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              Process Variants
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                {variants.length}
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Sorted by case frequency volume
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectedVariantId !== null && (
            <button
              type="button"
              onClick={() => onSelectVariant(null)}
              className="px-2 py-1 rounded text-xs font-medium bg-amber-50 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
              title="Clear active variant canvas highlight"
            >
              <FilterX className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Clear Filter</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close variants drawer"
            aria-label="Close Variants Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Variant Cards List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 focus:outline-none">
        {sortedVariants.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-400 border border-dashed border-slate-800 rounded-xl">
            <FileSpreadsheet className="w-10 h-10 mb-2 text-slate-600" />
            <p className="text-sm font-medium text-slate-300">No Process Variants</p>
            <p className="text-xs text-slate-500 mt-1 max-w-[220px]">
              No variants match the current threshold filter criteria. Try resetting filters.
            </p>
          </div>
        ) : (
          sortedVariants.map((variant) => {
            const isSelected = selectedVariantId === variant.id;
            const isHappyPath = variant.id === 1;
            const isCasesExpanded = Boolean(expandedVariants[variant.id]);

            return (
              <div
                key={variant.id}
                role="button"
                tabIndex={0}
                onClick={() => handleCardClick(variant.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardClick(variant.id);
                  }
                }}
                className={`rounded-xl border transition-all text-left p-3.5 cursor-pointer relative group ${
                  isSelected
                    ? 'bg-emerald-950/25 border-emerald-500/80 shadow-lg shadow-emerald-950/50 ring-1 ring-emerald-500/40'
                    : 'bg-slate-800/40 border-slate-800 hover:bg-slate-800/70 hover:border-slate-700'
                }`}
              >
                {/* Header row: title and badges */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs text-slate-100 flex items-center gap-1.5">
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                      Variant #{variant.id}
                    </span>

                    {/* Happy Path Badge on Variant 1 */}
                    {isHappyPath && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-emerald-400" />
                        Happy Path
                      </span>
                    )}

                    {/* Highlighted active filter indicator */}
                    {isSelected && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        Highlighted
                      </span>
                    )}
                  </div>

                  {/* Percentage badge */}
                  <span className="text-xs font-mono font-semibold text-slate-200">
                    {variant.percentage.toFixed(1)}%
                  </span>
                </div>

                {/* Progress bar coverage */}
                <div className="w-full bg-slate-700/50 rounded-full h-1.5 mb-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isHappyPath
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : isSelected
                        ? 'bg-emerald-400'
                        : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(2, variant.percentage))}%` }}
                  />
                </div>

                {/* Metrics: Cases & Lead Time */}
                <div className="flex items-center justify-between text-xs text-slate-400 mb-3 bg-slate-900/40 rounded-lg p-2 border border-slate-800/60">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      <strong className="text-slate-200 font-semibold">{variant.case_count}</strong> cases
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Avg: <strong className="text-slate-200 font-semibold">{variant.human_avg_case_duration}</strong>
                    </span>
                  </div>
                </div>

                {/* Ordered Activity Chips (Execution Sequence) */}
                <div className="mb-3">
                  <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider mb-1.5">
                    Execution Sequence ({variant.activities.length} steps)
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {variant.activities.map((act, idx) => (
                      <React.Fragment key={`${act}-${idx}`}>
                        <span className="px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700/60 text-slate-300 text-[11px] font-medium max-w-[200px] truncate">
                          <span className="text-slate-500 mr-1">{idx + 1}.</span>
                          {act}
                        </span>
                        {idx < variant.activities.length - 1 && (
                          <ArrowRight className="w-2.5 h-2.5 text-slate-600 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Expandable Case Inspector */}
                <div className="border-t border-slate-800/80 pt-2">
                  <button
                    type="button"
                    onClick={(e) => toggleCaseInspector(variant.id, e)}
                    className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 font-medium py-1 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      {isCasesExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Case Inspector</span>
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {variant.sample_case_ids.length} sample IDs
                    </span>
                  </button>

                  {isCasesExpanded && (
                    <div className="mt-2 pt-2 border-t border-slate-800/40">
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {variant.sample_case_ids.map((caseId) => (
                          <span
                            key={caseId}
                            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[10px] font-mono hover:border-emerald-500/50 hover:text-emerald-300 transition-colors"
                            title={`Case ID: ${caseId}`}
                          >
                            {caseId}
                          </span>
                        ))}
                        {variant.case_count > variant.sample_case_ids.length && (
                          <span className="px-2 py-0.5 rounded bg-slate-800/60 text-slate-500 text-[10px] font-mono">
                            +{variant.case_count - variant.sample_case_ids.length} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

export default VariantSidebar;
