import React, { useRef, useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  FileCode,
  Star,
  Upload,
  Sparkles,
  CheckCircle2,
  Workflow,
  Plus,
  Eye,
} from 'lucide-react';
import type { GoldenVariantReference } from '../../types/bpmn';
import type { TraceVariant } from '../../types/processMining';
import { VariantFlowPreviewModal } from './VariantFlowPreviewModal';

export interface ConformanceOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Journey 1: Declarative SOP Rules
  onStartRuleBased: () => void;
  onApplyStarterRules?: (presetId: 'loan' | 'pizza') => void;
  // Journey 2: BPMN 2.0 XML Ingestion
  onUploadBpmnXml: (xmlContent: string, fileName: string) => void;
  onLoadSampleBpmn: () => void;
  // Journey 3: Golden Variant Discovery
  variants: TraceVariant[];
  onSelectGoldenVariant: (variant: GoldenVariantReference) => void;
  theme?: 'dark' | 'light';
}

export const ConformanceOnboardingModal: React.FC<ConformanceOnboardingModalProps> = ({
  isOpen,
  onClose,
  onStartRuleBased,
  onApplyStarterRules,
  onUploadBpmnXml,
  onLoadSampleBpmn,
  variants = [],
  onSelectGoldenVariant,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewVariant, setPreviewVariant] = useState<TraceVariant | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) onUploadBpmnXml(content, file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />

        {/* Modal Dialog */}
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-modal-title"
          className={`relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-6 sm:p-8 z-10 transition-all ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className={`absolute top-5 right-5 p-2 rounded-xl transition-colors cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
            aria-label="Close onboarding modal"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="text-center max-w-xl mx-auto mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Conformance Studio Setup
            </div>
            <h2 id="onboarding-modal-title" className="text-2xl font-bold tracking-tight">
              Choose Your Reference Baseline
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
              Conformance checking compares real-world process execution traces against an expected standard.
              Select how you would like to define your reference model.
            </p>
          </div>

          {/* 3 Balanced Journey Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Journey 1: Declarative SOP Rules */}
            <div
              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800 hover:border-indigo-500/40'
                  : 'bg-slate-50/80 border-slate-200 hover:border-indigo-300'
              }`}
            >
              <div>
                <div className="w-11 h-11 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold">Declarative SOP Rules</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                  Enforce sequence rules, existence requirements, loop limits, and SLA durations without needing a diagram.
                </p>
                <ul className="text-xs space-y-2 text-slate-600 dark:text-slate-300 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>No upfront diagram needed</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Loop limit (Max Nx) & SLA rules</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Synthesize baseline DAG on-demand</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onStartRuleBased}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Define Rules from Scratch
                </button>
                {onApplyStarterRules && (
                  <button
                    type="button"
                    onClick={() => onApplyStarterRules('loan')}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      isDark
                        ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
                        : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Load Banking Loan SOP
                  </button>
                )}
              </div>
            </div>

            {/* Journey 2: BPMN 2.0 XML Ingestion */}
            <div
              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800 hover:border-purple-500/40'
                  : 'bg-slate-50/80 border-slate-200 hover:border-purple-300'
              }`}
            >
              <div>
                <div className="w-11 h-11 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center mb-4">
                  <FileCode className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold">BPMN 2.0 XML Model</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                  Ingest standard process models exported from Camunda, Signavio, or Celonis for Petri Net alignment.
                </p>
                <ul className="text-xs space-y-2 text-slate-600 dark:text-slate-300 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span>Token-based Petri Net replay</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span>AND / XOR gateway concurrency</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span>Structural deviation overlays</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".bpmn,.xml"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload .bpmn / .xml File
                </button>
                <button
                  type="button"
                  onClick={onLoadSampleBpmn}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    isDark
                      ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
                      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <Workflow className="w-3.5 h-3.5 text-purple-500" />
                  Load Sample BPMN Model
                </button>
              </div>
            </div>

            {/* Journey 3: Golden Variant Discovery */}
            <div
              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800 hover:border-amber-500/40'
                  : 'bg-slate-50/80 border-slate-200 hover:border-amber-300'
              }`}
            >
              <div>
                <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-4">
                  <Star className="w-6 h-6 fill-amber-500/20" />
                </div>
                <h3 className="text-base font-bold">Golden Variant</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                  Adopt the most frequent, empirical execution path directly from your data as the reference benchmark.
                </p>
                <ul className="text-xs space-y-2 text-slate-600 dark:text-slate-300 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>1-Click empirical baseline</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Discovered from actual traces</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Interactive step-by-step preview</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {variants.slice(0, 2).map((v) => (
                  <div
                    key={v.id}
                    className={`p-2 rounded-xl border flex items-center justify-between gap-1.5 ${
                      isDark
                        ? 'border-slate-700 bg-slate-800/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="truncate flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">Variant #{v.id}</div>
                      <div className="text-[10px] text-amber-500 font-medium">
                        {v.percentage?.toFixed(1)}% ({v.case_count} cases)
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Preview Flow Button */}
                      <button
                        type="button"
                        onClick={() => setPreviewVariant(v)}
                        className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                          isDark
                            ? 'border-slate-700 hover:bg-slate-700 text-slate-300'
                            : 'border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                        title="Preview step-by-step activity flow"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {/* Adopt Button */}
                      <button
                        type="button"
                        onClick={() =>
                          onSelectGoldenVariant({
                            variantId: v.id,
                            variantName: `Variant #${v.id} (Happy Path)`,
                            activities: v.activities,
                            caseCount: v.case_count,
                            percentage: v.percentage,
                          })
                        }
                        className="py-1 px-2.5 rounded-lg text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 transition-colors cursor-pointer shadow-xs"
                      >
                        Adopt
                      </button>
                    </div>
                  </div>
                ))}
                {variants.length === 0 && (
                  <div className="text-center py-2 text-xs text-slate-400">
                    No trace variants detected
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div className="text-center mt-6 text-xs text-slate-400">
            💡 You can modify your reference model or switch between Audit View and Model Editor at any time.
          </div>
        </div>
      </div>

      {/* Preview Modal for Golden Variant */}
      <VariantFlowPreviewModal
        isOpen={!!previewVariant}
        onClose={() => setPreviewVariant(null)}
        variant={previewVariant}
        onAdopt={(goldenRef) => {
          setPreviewVariant(null);
          onSelectGoldenVariant(goldenRef);
        }}
        theme={theme}
      />
    </>
  );
};

export default ConformanceOnboardingModal;
