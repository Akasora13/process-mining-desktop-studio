import React, { useState, useRef } from 'react';
import {
  ShieldCheck,
  PlusCircle,
  Sparkles,
  Zap,
  Landmark,
  ShoppingCart,
  Pizza,
  FileSpreadsheet,
  FileCode,
  Upload,
  Layers,
  ArrowRight,
  ChevronRight,
  FileText,
} from 'lucide-react';
import type { ConformanceRule, RuleType } from '../../types/conformance';
import type { TraceVariant } from '../../types/processMining';
import type { GoldenVariantReference } from '../../types/bpmn';
import { VariantFlowPreviewModal } from './VariantFlowPreviewModal';

export interface ZeroBaselineCleanSlateProps {
  allActivities?: string[];
  eventsCount?: number;
  variants?: TraceVariant[];
  onOpenRuleBuilder?: (preselectedTemplate?: RuleType) => void;
  onCreateRule?: (preselectedTemplate?: RuleType) => void;
  onApplyStarterRules?: (rules: ConformanceRule[]) => void;
  onSelectStarter?: (rules: ConformanceRule[]) => void;
  onSelectGoldenVariant?: (variant: GoldenVariantReference) => void;
  onUploadBpmnXml?: (xmlContent: string, fileName: string) => void;
  onLoadSampleBpmn?: () => void;
  onOpenUpload?: () => void;
  onLoadSample?: (sampleId: 'loan' | 'pizza') => void;
  theme?: 'dark' | 'light';
}

export const ZeroBaselineCleanSlate: React.FC<ZeroBaselineCleanSlateProps> = ({
  allActivities = [],
  eventsCount = 0,
  variants = [],
  onOpenRuleBuilder,
  onCreateRule,
  onApplyStarterRules,
  onSelectStarter,
  onSelectGoldenVariant,
  onUploadBpmnXml,
  onLoadSampleBpmn,
  onOpenUpload,
  onLoadSample,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedPreviewVariant, setSelectedPreviewVariant] = useState<TraceVariant | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const triggerOpenRuleBuilder = (template?: RuleType) => {
    if (onCreateRule) onCreateRule(template);
    else if (onOpenRuleBuilder) onOpenRuleBuilder(template);
  };

  const triggerApplyStarter = (rules: ConformanceRule[]) => {
    if (onSelectStarter) onSelectStarter(rules);
    else if (onApplyStarterRules) onApplyStarterRules(rules);
  };

  const formatVariantPercentage = (percentage?: number): string => {
    if (typeof percentage !== 'number' || !Number.isFinite(percentage)) return '0%';
    const scaled = percentage > 0 && percentage <= 1.0 ? percentage * 100 : percentage;
    return `${scaled.toFixed(0)}%`;
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string' && onUploadBpmnXml) {
        onUploadBpmnXml(content, file.name);
      }
    };
    reader.onerror = (err) => {
      console.error('Failed reading BPMN file:', err);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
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
      const content = event.target?.result;
      if (typeof content === 'string' && onUploadBpmnXml) {
        onUploadBpmnXml(content, file.name);
      }
    };
    reader.onerror = (err) => {
      console.error('Failed reading BPMN file:', err);
    };
    reader.readAsText(file);
  };

  // -------------------------------------------------------------------------
  // Preset 1: Banking Loan SOP Starter
  // -------------------------------------------------------------------------
  const handleApplyBankingLoanSop = () => {
    const rules: ConformanceRule[] = [
      {
        id: `loan-${Date.now()}-1`,
        name: 'Credit Assessment is mandatory',
        ruleType: 'mandatory',
        sourceActivity: 'Credit Assessment',
        activityA: 'Credit Assessment',
        minOccurrences: 1,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Every loan application must undergo formal credit risk assessment.',
      },
      {
        id: `loan-${Date.now()}-2`,
        name: 'Approve Application directly followed by Generate Loan Agreement',
        ruleType: 'directly_follows',
        sourceActivity: 'Approve Application',
        targetActivity: 'Generate Loan Agreement',
        activityA: 'Approve Application',
        activityB: 'Generate Loan Agreement',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Agreement generation must immediately succeed loan approval.',
      },
      {
        id: `loan-${Date.now()}-3`,
        name: 'Verify Identity & Documents must precede Disburse Funds',
        ruleType: 'eventually_follows',
        sourceActivity: 'Verify Identity & Documents',
        targetActivity: 'Disburse Funds',
        activityA: 'Verify Identity & Documents',
        activityB: 'Disburse Funds',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Identity verification is a non-negotiable prerequisite to disbursement.',
      },
      {
        id: `loan-${Date.now()}-4`,
        name: 'Manual Underwriting Bypass is strictly forbidden',
        ruleType: 'forbidden',
        sourceActivity: 'Manual Underwriting Bypass',
        activityA: 'Manual Underwriting Bypass',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Zero-tolerance policy against unvetted manual officer overrides.',
      },
      {
        id: `loan-${Date.now()}-5`,
        name: 'Submit Application to Disburse Funds SLA <= 48 Hours',
        ruleType: 'sla_max_duration',
        sourceActivity: 'Submit Application',
        targetActivity: 'Disburse Funds',
        activityA: 'Submit Application',
        activityB: 'Disburse Funds',
        maxDurationSeconds: 172800, // 48h
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'End-to-end turnaround time SLA guarantee for retail customers.',
      },
    ];
    triggerApplyStarter(rules);
  };

  // -------------------------------------------------------------------------
  // Preset 2: P2P Three-Way Match SOP Starter
  // -------------------------------------------------------------------------
  const handleApplyP2pSop = () => {
    const rules: ConformanceRule[] = [
      {
        id: `p2p-${Date.now()}-1`,
        name: 'Vendor Due Diligence is mandatory',
        ruleType: 'mandatory',
        sourceActivity: 'Vendor Due Diligence',
        activityA: 'Vendor Due Diligence',
        minOccurrences: 1,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Vendors must be vetted prior to issuance of procurement contracts.',
      },
      {
        id: `p2p-${Date.now()}-2`,
        name: 'Receive Goods directly followed by Perform 3-Way Match',
        ruleType: 'directly_follows',
        sourceActivity: 'Receive Goods',
        targetActivity: 'Perform 3-Way Match',
        activityA: 'Receive Goods',
        activityB: 'Perform 3-Way Match',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Three-way matching must be performed immediately upon physical goods receipt.',
      },
      {
        id: `p2p-${Date.now()}-3`,
        name: 'Create Purchase Order must precede Receive Goods',
        ruleType: 'eventually_follows',
        sourceActivity: 'Create Purchase Order',
        targetActivity: 'Receive Goods',
        activityA: 'Create Purchase Order',
        activityB: 'Receive Goods',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Enforce no-PO no-pay compliance across all enterprise business units.',
      },
      {
        id: `p2p-${Date.now()}-4`,
        name: 'Maverick Off-Contract Purchase is strictly forbidden',
        ruleType: 'forbidden',
        sourceActivity: 'Maverick Off-Contract Purchase',
        activityA: 'Maverick Off-Contract Purchase',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Off-catalog unauthorized spending is strictly prohibited.',
      },
      {
        id: `p2p-${Date.now()}-5`,
        name: 'Receive Goods to Release Payment <= 14 Days',
        ruleType: 'sla_max_duration',
        sourceActivity: 'Receive Goods',
        targetActivity: 'Release Payment',
        activityA: 'Receive Goods',
        activityB: 'Release Payment',
        maxDurationSeconds: 1209600, // 14d
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Payment terms compliance SLA to capture early supplier discounts.',
      },
    ];
    triggerApplyStarter(rules);
  };

  // -------------------------------------------------------------------------
  // Preset 3: Quick-Service Order-to-Delivery SOP Starter
  // -------------------------------------------------------------------------
  const handleApplyPizzaSop = () => {
    const rules: ConformanceRule[] = [
      {
        id: `qsr-${Date.now()}-1`,
        name: 'Confirm Order & Payment is mandatory',
        ruleType: 'mandatory',
        sourceActivity: 'Confirm Order & Payment',
        activityA: 'Confirm Order & Payment',
        minOccurrences: 1,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Order confirmation is mandatory for all retail orders.',
      },
      {
        id: `qsr-${Date.now()}-2`,
        name: 'Bake in Stone Oven directly followed by Quality Inspection',
        ruleType: 'directly_follows',
        sourceActivity: 'Bake in Stone Oven',
        targetActivity: 'Quality Inspection',
        activityA: 'Bake in Stone Oven',
        activityB: 'Quality Inspection',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Quality check must immediately succeed baking before packaging.',
      },
      {
        id: `qsr-${Date.now()}-3`,
        name: 'Order Placed Online must precede Order Delivered',
        ruleType: 'eventually_follows',
        sourceActivity: 'Order Placed Online',
        targetActivity: 'Order Delivered',
        activityA: 'Order Placed Online',
        activityB: 'Order Delivered',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Standard lifecycle ordering from creation to fulfillment.',
      },
      {
        id: `qsr-${Date.now()}-4`,
        name: 'Driver Delivery Failure is strictly forbidden',
        ruleType: 'forbidden',
        sourceActivity: 'Driver Delivery Failure',
        activityA: 'Driver Delivery Failure',
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Zero delivery failure tolerance policy.',
      },
      {
        id: `qsr-${Date.now()}-5`,
        name: 'Order Placed to Delivered SLA <= 45 Minutes',
        ruleType: 'sla_max_duration',
        sourceActivity: 'Order Placed Online',
        targetActivity: 'Order Delivered',
        activityA: 'Order Placed Online',
        activityB: 'Order Delivered',
        maxDurationSeconds: 2700, // 45m
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: 'Hot and fresh delivery guarantee SLA.',
      },
    ];
    triggerApplyStarter(rules);
  };

  // -------------------------------------------------------------------------
  // Preset 4: Adaptive Auto-Preset from Loaded Dataset
  // -------------------------------------------------------------------------
  const handleApplyAdaptiveAutoPreset = () => {
    if (allActivities.length < 2) {
      handleApplyBankingLoanSop();
      return;
    }
    const firstAct = allActivities[0];
    const lastAct = allActivities[allActivities.length - 1];
    const secondAct = allActivities[1];

    const rules: ConformanceRule[] = [
      {
        id: `auto-${Date.now()}-1`,
        name: `Mandatory: ${firstAct}`,
        ruleType: 'mandatory',
        sourceActivity: firstAct,
        activityA: firstAct,
        minOccurrences: 1,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: `Baseline existence constraint auto-configured for ${firstAct}.`,
      },
      {
        id: `auto-${Date.now()}-2`,
        name: `${firstAct} must precede ${lastAct}`,
        ruleType: 'eventually_follows',
        sourceActivity: firstAct,
        targetActivity: lastAct,
        activityA: firstAct,
        activityB: lastAct,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: `Chronological lifecycle precedence from start to terminal activity.`,
      },
      {
        id: `auto-${Date.now()}-3`,
        name: `${firstAct} directly followed by ${secondAct}`,
        ruleType: 'directly_follows',
        sourceActivity: firstAct,
        targetActivity: secondAct,
        activityA: firstAct,
        activityB: secondAct,
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: `Strict initial sequence check between initial operational steps.`,
      },
      {
        id: `auto-${Date.now()}-4`,
        name: `${firstAct} to ${lastAct} Lead Time <= 24 Hours`,
        ruleType: 'sla_max_duration',
        sourceActivity: firstAct,
        targetActivity: lastAct,
        activityA: firstAct,
        activityB: lastAct,
        maxDurationSeconds: 86400, // 24h
        enabled: true,
        isEnabled: true,
        createdAt: Date.now(),
        description: `Benchmark case throughput SLA derived from discovered log boundaries.`,
      },
    ];
    triggerApplyStarter(rules);
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 space-y-8 animate-fade-in">
      {/* Hero Header Section */}
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-blue-500/10 text-blue-500 dark:text-blue-400 border border-blue-500/20">
          <Sparkles className="w-3.5 h-3.5" />
          In-Canvas Conformance Studio
        </div>

        <h1
          className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Select Your Process Baseline Method
        </h1>

        <p
          className={`text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto ${
            isDark ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          Compare actual workflows against declarative SOP rules, dominant empirical variants, or formal BPMN 2.0 process models.
        </p>
      </div>

      {/* Context-Aware Zero-Log State Banner */}
      {eventsCount === 0 && (
        <div
          role="region"
          aria-label="Zero Log Dataset Notice"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 transition-all ${
            isDark
              ? 'bg-amber-950/25 border-amber-800/50 text-amber-200'
              : 'bg-amber-50/90 border-amber-200 text-amber-900 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-500 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold">No Active Event Log Dataset</h4>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-amber-300/80' : 'text-amber-800/80'}`}>
                Import your process log CSV file or load a sample dataset to explore variants and audit conformance immediately.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto justify-end">
            {onOpenUpload && (
              <button
                type="button"
                onClick={onOpenUpload}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer active:scale-98 ${
                  isDark
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 shadow-xs'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                <span>📁 Import Custom CSV</span>
              </button>
            )}
            {onLoadSample && (
              <button
                type="button"
                onClick={() => onLoadSample('loan')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 active:scale-98 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>⚡ Load Banking Loan Sample</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Balanced 3-Pillar Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* ── Pillar 1: SOP Declarative Rules ──────────────────────────── */}
        <div
          data-testid="pillar-sop-rules"
          className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
            isDark
              ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
              : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20">
                Zero-Graph Setup
              </span>
            </div>

            <div>
              <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Declarative SOP Rules
              </h3>
              <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Audit operational boundaries, forbidden steps, and SLA duration thresholds directly against logs without a graphical model.
              </p>
            </div>

            {/* Quick Presets Section */}
            <div className="space-y-2 pt-1">
              <div className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                1-Click Preset Bundles
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleApplyBankingLoanSop}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer hover:scale-[1.02] ${
                    isDark ? 'bg-slate-950/60 border-slate-800 hover:border-blue-500/50' : 'bg-slate-50 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-500">
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Banking Loan</span>
                  </div>
                  <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    5 rules: KYC, Risk, 48h SLA
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleApplyP2pSop}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer hover:scale-[1.02] ${
                    isDark ? 'bg-slate-950/60 border-slate-800 hover:border-emerald-500/50' : 'bg-slate-50 border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-500">
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>P2P 3-Way</span>
                  </div>
                  <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    5 rules: PO, Match, 14d SLA
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleApplyPizzaSop}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer hover:scale-[1.02] ${
                    isDark ? 'bg-slate-950/60 border-slate-800 hover:border-amber-500/50' : 'bg-slate-50 border-slate-200 hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-amber-500">
                    <Pizza className="w-3.5 h-3.5" />
                    <span>Order-to-Delivery</span>
                  </div>
                  <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    5 rules: QA, 45m SLA
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleApplyAdaptiveAutoPreset}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer hover:scale-[1.02] ${
                    isDark ? 'bg-slate-950/60 border-slate-800 hover:border-purple-500/50' : 'bg-slate-50 border-slate-200 hover:border-purple-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-purple-500">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Preset</span>
                  </div>
                  <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {allActivities.length > 0 ? `${allActivities.length} activities` : 'Adaptive from log'}
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={() => triggerOpenRuleBuilder()}
            className="w-full mt-6 py-3 rounded-xl font-semibold text-xs text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Create New Rule</span>
          </button>
        </div>

        {/* ── Pillar 2: Golden Variant Baseline ────────────────────────── */}
        <div
          data-testid="pillar-golden-variant"
          className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
            isDark
              ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
              : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <Sparkles className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20">
                Empirical &amp; Fastest
              </span>
            </div>

            <div>
              <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Golden Reference Variant
              </h3>
              <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Designate the most dominant actual execution path as your reference baseline without manual diagramming.
              </p>
            </div>

            {/* Discovered Variants List */}
            {variants && variants.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                <div className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Top 3 Detected Variants ({variants.length} total)
                </div>
                {variants.slice(0, 3).map((v, idx) => (
                  <div
                    key={v.id}
                    className={`p-3 rounded-xl border text-xs transition-all ${
                      isDark ? 'bg-slate-950/60 border-slate-800 hover:border-slate-700' : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded font-mono font-bold text-[10px] bg-amber-500/15 text-amber-500 border border-amber-500/25">
                          #{idx + 1} Variant {v.id}
                        </span>
                        <span className={`font-semibold text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          {v.case_count.toLocaleString()} cases · {formatVariantPercentage(v.percentage)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPreviewVariant(v);
                          setIsPreviewOpen(true);
                        }}
                        className="text-[11px] text-blue-500 hover:text-blue-400 font-medium cursor-pointer underline flex items-center gap-0.5"
                      >
                        <span>Preview Flow</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Step flow breadcrumbs */}
                    <div
                      className={`text-[11px] font-mono truncate py-1 px-2 rounded mb-2 ${
                        isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                      title={v.activities?.join(' ➔ ') || ''}
                    >
                      {v.activities && v.activities.length > 0 ? v.activities.join(' ➔ ') : '(Empty Activities)'}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onSelectGoldenVariant?.({
                          variantId: v.id,
                          variantName: `Golden Variant #${v.id}`,
                          activities: v.activities || [],
                          caseCount: v.case_count,
                          percentage: v.percentage,
                        })
                      }
                      className="w-full py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Use as Reference</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={`p-6 rounded-xl border border-dashed flex flex-col items-center justify-center text-center space-y-2 ${
                  isDark ? 'border-slate-800 bg-slate-950/30 text-slate-400' : 'border-slate-200 bg-slate-50/50 text-slate-500'
                }`}
              >
                <Layers className="w-8 h-8 opacity-40 mb-1" />
                <p className="text-xs font-medium">No variants detected yet</p>
                <p className="text-[11px] max-w-[200px] leading-relaxed opacity-75">
                  Load an event log dataset to automatically extract dominant actual process execution paths.
                </p>
                {onLoadSample && eventsCount === 0 && (
                  <button
                    type="button"
                    onClick={() => onLoadSample('loan')}
                    className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 cursor-pointer shadow-xs"
                  >
                    Load Banking Sample
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Pillar 3: BPMN 2.0 Ingestion ─────────────────────────────── */}
        <div
          data-testid="pillar-bpmn-ingestion"
          className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
            isDark
              ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-xl'
              : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <FileCode className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">
                Formal Standard
              </span>
            </div>

            <div>
              <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Ingest BPMN 2.0 Model
              </h3>
              <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Import industry-standard BPMN diagrams (.bpmn / .xml) and execute Petri net token replay to mathematically detect workflow deviations.
              </p>
            </div>

            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              accept=".bpmn,.xml"
              className="hidden"
              onChange={handleFileInputChange}
            />

            {/* Drop Zone / Upload Button */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload BPMN 2.0 File (.bpmn, .xml)"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`p-4 rounded-xl border border-dashed text-center cursor-pointer transition-all hover:scale-[1.01] flex flex-col items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                isDragging
                  ? isDark
                    ? 'border-purple-400 bg-purple-900/40 scale-[1.02]'
                    : 'border-purple-500 bg-purple-100 scale-[1.02]'
                  : isDark
                  ? 'border-purple-500/30 bg-purple-950/10 hover:border-purple-400/50'
                  : 'border-purple-300 bg-purple-50/50 hover:border-purple-400'
              }`}
            >
              <Upload className={`w-6 h-6 transition-colors ${isDragging ? 'text-purple-400 scale-110' : 'text-purple-500'}`} />
              <div className="text-xs font-bold text-purple-600 dark:text-purple-400">
                {isDragging ? 'Drop file to upload...' : 'Upload BPMN 2.0 File (.bpmn, .xml)'}
              </div>
              <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Camunda, Signavio, or standard BPMN 2.0 XML formats
              </p>
            </div>

            {/* Built-in Sample Model Button */}
            {onLoadSampleBpmn && (
              <button
                type="button"
                onClick={onLoadSampleBpmn}
                className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                  isDark
                    ? 'border-slate-800 bg-slate-800/60 hover:bg-slate-800 text-slate-200 hover:border-slate-700'
                    : 'border-slate-200 bg-slate-100/80 hover:bg-slate-200/80 text-slate-800'
                }`}
              >
                <FileText className="w-4 h-4 text-purple-500" />
                <span>📄 Load Sample Model (loan_model.bpmn)</span>
              </button>
            )}

            {/* Feature Tags */}
            <div className="pt-2">
              <div className={`text-[10px] font-semibold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Petri Net Replay Capabilities
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Parallel Gateways [AND]', 'Petri Net Replay', 'Automated Deviations'].map((tag) => (
                  <span
                    key={tag}
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${
                      isDark
                        ? 'bg-slate-800/50 text-slate-300 border-slate-700'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Variant Flow Preview Modal */}
      {selectedPreviewVariant && (
        <VariantFlowPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => {
            setIsPreviewOpen(false);
            setSelectedPreviewVariant(null);
          }}
          variant={selectedPreviewVariant}
          onAdopt={(gv) => {
            onSelectGoldenVariant?.(gv);
            setIsPreviewOpen(false);
            setSelectedPreviewVariant(null);
          }}
          theme={theme}
        />
      )}
    </div>
  );
};

export default ZeroBaselineCleanSlate;
