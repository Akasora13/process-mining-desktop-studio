import React from 'react';
import {
  Star,
  X,
  ArrowRight,
  Activity,
  Layers,
  Percent,
  PlayCircle,
  StopCircle,
} from 'lucide-react';
import type { TraceVariant } from '../../types/processMining';
import type { GoldenVariantReference } from '../../types/bpmn';

export interface VariantFlowPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  variant: TraceVariant | null;
  onAdopt: (variant: GoldenVariantReference) => void;
  theme?: 'dark' | 'light';
}

export const VariantFlowPreviewModal: React.FC<VariantFlowPreviewModalProps> = ({
  isOpen,
  onClose,
  variant,
  onAdopt,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  if (!isOpen || !variant) return null;

  const handleAdopt = () => {
    onAdopt({
      variantId: variant.id,
      variantName: `Variant #${variant.id} (Happy Path)`,
      activities: variant.activities,
      caseCount: variant.case_count,
      percentage: variant.percentage,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Star className="w-5 h-5 fill-amber-500/20" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">Golden Variant Flow Preview</h2>
                <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  Variant #{variant.id}
                </span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Verify the execution path before synthesizing this variant into your conformance baseline
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-200' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-700'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metrics Strip */}
        <div
          className={`px-6 py-3 border-b grid grid-cols-3 gap-3 text-center text-xs ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50/60 border-slate-100'
          }`}
        >
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Volume</span>
            </div>
            <span className="font-bold text-sm">{variant.case_count.toLocaleString()} Cases</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <Percent className="w-3.5 h-3.5" />
              <span>Log Coverage</span>
            </div>
            <span className="font-bold text-sm text-amber-500">{variant.percentage.toFixed(1)}%</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <Activity className="w-3.5 h-3.5" />
              <span>Length</span>
            </div>
            <span className="font-bold text-sm">{variant.activities.length} Activities</span>
          </div>
        </div>

        {/* Activity Sequence Flow */}
        <div className="p-6 max-h-72 overflow-y-auto">
          <label className="block text-xs font-semibold mb-3 text-slate-700 dark:text-slate-300">
            Step-by-Step Activity Progression:
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {/* Start Event Indicator */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <PlayCircle className="w-3.5 h-3.5" />
              <span>Start</span>
            </div>

            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />

            {/* Activities List */}
            {variant.activities.map((act, idx) => (
              <React.Fragment key={`${act}-${idx}`}>
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium shadow-xs transition-colors ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-mono font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="truncate max-w-[180px]">{act}</span>
                </div>

                {idx < variant.activities.length - 1 ? (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {/* End Event Indicator */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>End</span>
                    </div>
                  </>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className={`px-6 py-4 border-t flex items-center justify-between ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'
          }`}
        >
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Adopting will synthesize a baseline DAG model representing this exact execution flow.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              onClick={handleAdopt}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <Star className="w-3.5 h-3.5 fill-white" />
              <span>Adopt as Golden Baseline</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
