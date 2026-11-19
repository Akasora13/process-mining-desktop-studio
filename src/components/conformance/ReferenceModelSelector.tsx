import React, { useRef } from 'react';
import {
  ShieldCheck,
  Star,
  FileCode,
  Upload,
  Sparkles,
  CheckCircle2,
  GitFork,
} from 'lucide-react';
import type { ReferenceModelType, GoldenVariantReference } from '../../types/bpmn';
import type { TraceVariant } from '../../types/processMining';

export interface ReferenceModelSelectorProps {
  referenceType: ReferenceModelType;
  onChangeReferenceType: (type: ReferenceModelType) => void;
  // Golden Variant support
  variants?: TraceVariant[];
  selectedGoldenVariant?: GoldenVariantReference | null;
  onSelectGoldenVariant?: (variant: GoldenVariantReference) => void;
  // BPMN XML support
  loadedBpmnModelName?: string | null;
  loadedBpmnTaskCount?: number;
  loadedBpmnConcurrencyCount?: number;
  onUploadBpmnXml?: (xmlContent: string, fileName: string) => void;
  onLoadSampleBpmn?: () => void;
  isEvaluating?: boolean;
  theme?: 'dark' | 'light';
}

export const ReferenceModelSelector: React.FC<ReferenceModelSelectorProps> = ({
  referenceType,
  onChangeReferenceType,
  variants = [],
  selectedGoldenVariant,
  onSelectGoldenVariant,
  loadedBpmnModelName,
  loadedBpmnTaskCount,
  loadedBpmnConcurrencyCount,
  onUploadBpmnXml,
  onLoadSampleBpmn,
  isEvaluating = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) onUploadBpmnXml?.(content, file.name);
    };
    reader.readAsText(file);
    // Reset so re-selecting the same file still fires onChange
    e.target.value = '';
  };

  const wrapper = isDark
    ? 'bg-slate-900/60 border-slate-800'
    : 'bg-slate-50 border-slate-200';

  // ── Type-switcher tab helpers ────────────────────────────────────────────
  const tabCls = (active: boolean, accent: string) =>
    active
      ? `${accent} shadow-xs`
      : isDark
      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100';

  return (
    <div className={`border-b transition-colors ${wrapper}`}>
      {/* ── Top bar: exactly ~44px ─────────────────────────────────────── */}
      <div
        className="px-4 flex items-center justify-between gap-3 flex-wrap"
        style={{ minHeight: 44 }}
      >
        {/* 3-Way Switcher */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/50 dark:border-slate-700/60 shadow-xs">
          {/* Option A: Rule Builder */}
          <button
            type="button"
            onClick={() => onChangeReferenceType('rules')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${tabCls(
              referenceType === 'rules',
              isDark
                ? 'bg-blue-600 text-white'
                : 'bg-white text-blue-700'
            )}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            SOP Rules
            <span
              className={`text-[9px] px-1.5 py-px rounded ${
                referenceType === 'rules'
                  ? isDark
                    ? 'bg-blue-700/80 text-blue-100'
                    : 'bg-blue-50 text-blue-700'
                  : isDark
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              A
            </span>
          </button>

          {/* Option B: Golden Variant */}
          <button
            type="button"
            onClick={() => onChangeReferenceType('golden_variant')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${tabCls(
              referenceType === 'golden_variant',
              isDark
                ? 'bg-amber-600 text-white'
                : 'bg-white text-amber-700'
            )}`}
          >
            <Star className="w-3.5 h-3.5" />
            Golden Variant
            <span
              className={`text-[9px] px-1.5 py-px rounded ${
                referenceType === 'golden_variant'
                  ? isDark
                    ? 'bg-amber-700/80 text-amber-100'
                    : 'bg-amber-50 text-amber-700'
                  : isDark
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              B
            </span>
          </button>

          {/* Option C: BPMN 2.0 XML */}
          <button
            type="button"
            onClick={() => onChangeReferenceType('bpmn')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${tabCls(
              referenceType === 'bpmn',
              isDark
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-emerald-700'
            )}`}
          >
            <FileCode className="w-3.5 h-3.5" />
            BPMN 2.0 XML
            <span
              className={`text-[9px] px-1.5 py-px rounded ${
                referenceType === 'bpmn'
                  ? isDark
                    ? 'bg-emerald-700/80 text-emerald-100'
                    : 'bg-emerald-50 text-emerald-700'
                  : isDark
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              C
            </span>
          </button>
        </div>

        {/* Status / Evaluating badge */}
        <div className="flex items-center gap-2">
          {referenceType === 'golden_variant' && selectedGoldenVariant && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <CheckCircle2 className="w-3 h-3" />
              <span>
                Active:{' '}
                <strong className="font-semibold">{selectedGoldenVariant.variantName}</strong>
              </span>
            </div>
          )}

          {referenceType === 'bpmn' && loadedBpmnModelName && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="w-3 h-3" />
              <span>
                <strong className="font-semibold">{loadedBpmnModelName}</strong>
                {loadedBpmnTaskCount !== undefined && ` · ${loadedBpmnTaskCount}t`}
                {Boolean(loadedBpmnConcurrencyCount) && ` · ⚡${loadedBpmnConcurrencyCount}p`}
              </span>
            </div>
          )}

          {isEvaluating && (
            <div className="flex items-center gap-1.5 text-xs text-blue-500 animate-pulse">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
              <span>Evaluating...</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Golden Variant: horizontal pill strip ─────────────────────── */}
      {referenceType === 'golden_variant' && (
        <div
          className={`px-4 py-1.5 border-t flex items-center gap-2 flex-wrap ${
            isDark
              ? 'bg-slate-900/40 border-slate-800/80'
              : 'bg-amber-50/40 border-amber-100'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <GitFork className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-medium">Select variant:</span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap overflow-x-auto">
            {variants.length === 0 ? (
              <span className="text-xs text-slate-400 italic">No variants discovered yet</span>
            ) : (
              variants.slice(0, 8).map((v, idx) => {
                const isSelected = selectedGoldenVariant?.variantId === v.id;
                const isHappy = idx === 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      onSelectGoldenVariant?.({
                        variantId: v.id,
                        variantName: isHappy
                          ? `Variant ${v.id} (Happy Path)`
                          : `Variant ${v.id}`,
                        activities: v.activities,
                        caseCount: v.case_count,
                        percentage: v.percentage,
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
                    }`}
                  >
                    {isHappy && <Sparkles className="w-3 h-3" />}
                    <span>V{v.id}{isHappy ? ' ★' : ''}</span>
                    <span className={`opacity-70 font-normal`}>
                      {v.percentage.toFixed(0)}%
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ── BPMN: compact upload strip ────────────────────────────────── */}
      {referenceType === 'bpmn' && (
        <div
          className={`px-4 py-1.5 border-t flex items-center gap-2 flex-wrap ${
            isDark
              ? 'bg-slate-900/40 border-slate-800/80'
              : 'bg-emerald-50/40 border-emerald-100'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <FileCode className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-medium">BPMN 2.0 XML:</span>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".bpmn,.xml"
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
              isDark
                ? 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 shadow-xs'
            }`}
          >
            <Upload className="w-3 h-3" />
            Upload .bpmn
          </button>

          <button
            type="button"
            onClick={onLoadSampleBpmn}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3 h-3" />
            Load Sample
          </button>
        </div>
      )}
    </div>
  );
};

export default ReferenceModelSelector;
