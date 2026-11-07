import React from 'react';
import {
  ShieldCheck,
  PlusCircle,
  ArrowRight,
  Sparkles,
  Landmark,
  ShoppingCart,
  Clock,
  Ban,
  CheckCircle2,
  FileCheck2,
  Timer,
  Zap,
  Pizza,
} from 'lucide-react';
import type { ConformanceRule, RuleType } from '../../types/conformance';

export interface ZeroBaselineCleanSlateProps {
  allActivities?: string[];
  onOpenRuleBuilder?: (preselectedTemplate?: RuleType) => void;
  onCreateRule?: (preselectedTemplate?: RuleType) => void;
  onApplyStarterRules?: (rules: ConformanceRule[]) => void;
  onSelectStarter?: (rules: ConformanceRule[]) => void;
  theme?: 'dark' | 'light';
}

export const ZeroBaselineCleanSlate: React.FC<ZeroBaselineCleanSlateProps> = ({
  allActivities = [],
  onOpenRuleBuilder,
  onCreateRule,
  onApplyStarterRules,
  onSelectStarter,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  const triggerOpenRuleBuilder = (template?: RuleType) => {
    if (onCreateRule) onCreateRule(template);
    else if (onOpenRuleBuilder) onOpenRuleBuilder(template);
  };

  const triggerApplyStarter = (rules: ConformanceRule[]) => {
    if (onSelectStarter) onSelectStarter(rules);
    else if (onApplyStarterRules) onApplyStarterRules(rules);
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
        description: `Benchmark case throughput SLA derived from discovered log boundaries.`,
      },
    ];
    triggerApplyStarter(rules);
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 space-y-10 animate-fade-in">
      {/* Hero Value Proposition Section */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-600/20 text-cyan-500 dark:text-cyan-400 border border-cyan-500/30 shadow-lg shadow-cyan-950/20">
          <ShieldCheck className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-sky-500/10 text-sky-500 dark:text-sky-400 border border-sky-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            Zero-Baseline Conformance Checking
          </div>

          <h1
            className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            Declarative SOP &amp; Business Rule Auditing
          </h1>

          <p
            className={`text-sm sm:text-base font-medium leading-relaxed ${
              isDark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            Audit trace execution against declarative standard operating procedures (SOPs)
            without requiring external BPMN models.
          </p>

          <p
            className={`text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Traditional conformance tools require uploading rigid BPMN 2.0 XML or Petri net models that
            drift from reality. With declarative rules, you audit exact operational boundaries,
            forbidden actions, and turnaround SLAs directly against your discovered event log.
          </p>
        </div>

        {/* Primary CTA Buttons */}
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => triggerOpenRuleBuilder()}
            className="px-6 py-3 rounded-xl font-semibold text-sm text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-lg shadow-blue-600/25 transition-all flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-5 h-5" />
            + Define First Rule
          </button>

          <button
            type="button"
            onClick={handleApplyBankingLoanSop}
            className={`px-5 py-3 rounded-xl font-semibold text-sm border transition-all flex items-center gap-2 cursor-pointer ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 shadow-sm'
            }`}
          >
            <Zap className="w-4 h-4 text-amber-400" />
            1-Click Loan SOP Preset
          </button>
        </div>
      </div>

      {/* 5 Educational Rule Cards Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2
              className={`text-base font-bold tracking-tight ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              5 Core Declarative Rule Templates
            </h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Combine positive requirements, strict sequences, negative constraints, and SLA boundaries.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Directly Follows */}
          <div
            className={`p-5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <ArrowRight className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  Strict Succession
                </span>
              </div>

              <div>
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Directly Follows (A → B)
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Activity B must immediately follow Activity A with zero intervening steps.
                </p>
              </div>

              {/* Graphical Diagram */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-mono ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[11px]">
                  [ A ]
                </span>
                <span className="text-cyan-400 font-bold">──▶</span>
                <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[11px]">
                  [ B ]
                </span>
              </div>

              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Example:</strong>{' '}
                "Approve Application" directly followed by "Generate Loan Agreement".
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerOpenRuleBuilder('directly_follows')}
              className={`mt-4 pt-3 border-t text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-cyan-400 hover:text-cyan-300'
                  : 'border-slate-100 text-blue-600 hover:text-blue-700'
              }`}
            >
              <span>+ Use Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 2: Eventually Follows */}
          <div
            className={`p-5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  Precedence
                </span>
              </div>

              <div>
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Eventually Follows (A ┄┄▶ B)
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Activity A must occur prior to Activity B. Intervening steps are fully permitted.
                </p>
              </div>

              {/* Graphical Diagram */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-mono ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[11px]">
                  [ A ]
                </span>
                <span className="text-blue-400 text-[10px]">┄(···)┄▶</span>
                <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[11px]">
                  [ B ]
                </span>
              </div>

              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Example:</strong>{' '}
                "Verify Identity & Documents" must precede "Disburse Funds".
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerOpenRuleBuilder('eventually_follows')}
              className={`mt-4 pt-3 border-t text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-blue-400 hover:text-blue-300'
                  : 'border-slate-100 text-blue-600 hover:text-blue-700'
              }`}
            >
              <span>+ Use Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: Mandatory Existence */}
          <div
            className={`p-5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Mandatory Step
                </span>
              </div>

              <div>
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Mandatory Existence (A ∈ T)
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Activity A must be executed at least once (or N times) in every compliant trace.
                </p>
              </div>

              {/* Graphical Diagram */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-mono ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Activity A Required (≥ 1)</span>
                </div>
              </div>

              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Example:</strong>{' '}
                "Credit Assessment" mandatory in all loan applications.
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerOpenRuleBuilder('mandatory')}
              className={`mt-4 pt-3 border-t text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-emerald-400 hover:text-emerald-300'
                  : 'border-slate-100 text-emerald-600 hover:text-emerald-700'
              }`}
            >
              <span>+ Use Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 4: Forbidden Activity */}
          <div
            className={`p-5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <Ban className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  Zero Tolerance
                </span>
              </div>

              <div>
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Forbidden Activity (A ∉ T)
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Activity A must never occur in any case trace. Every occurrence triggers a violation.
                </p>
              </div>

              {/* Graphical Diagram */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-mono ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px]">
                  <Ban className="w-3.5 h-3.5" />
                  <span>Activity A Prohibited</span>
                </div>
              </div>

              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Example:</strong>{' '}
                "Manual Underwriting Bypass" is strictly forbidden.
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerOpenRuleBuilder('forbidden')}
              className={`mt-4 pt-3 border-t text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-rose-400 hover:text-rose-300'
                  : 'border-slate-100 text-rose-600 hover:text-rose-700'
              }`}
            >
              <span>+ Use Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 5: SLA Max Duration */}
          <div
            className={`p-5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.01] md:col-span-2 lg:col-span-2 ${
              isDark
                ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700 shadow-lg'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  <Timer className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  Turnaround SLA
                </span>
              </div>

              <div>
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  SLA Max Duration (Δt(A, B) ≤ T_max)
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  The elapsed stage duration between Activity A and subsequent Activity B must not exceed
                  a specified time threshold.
                </p>
              </div>

              {/* Graphical Diagram */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-mono ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="px-2 py-1 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30 text-[11px]">
                  [ A ]
                </span>
                <div className="flex items-center gap-1 text-purple-400 text-[11px]">
                  <span>──</span>
                  <Clock className="w-3 h-3" />
                  <span className="font-bold">≤ T_max</span>
                  <span>──▶</span>
                </div>
                <span className="px-2 py-1 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30 text-[11px]">
                  [ B ]
                </span>
              </div>

              <div className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Example:</strong>{' '}
                "Submit Application" to "Disburse Funds" turnaround time must not exceed 48 Hours.
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerOpenRuleBuilder('sla_max_duration')}
              className={`mt-4 pt-3 border-t text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-purple-400 hover:text-purple-300'
                  : 'border-slate-100 text-purple-600 hover:text-purple-700'
              }`}
            >
              <span>+ Use Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 1-Click Starter Template Presets */}
      <div className="space-y-4 pt-2">
        <div>
          <h2
            className={`text-base font-bold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            1-Click Starter SOP Packages
          </h2>
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Load realistic, battle-tested standard operating procedure bundles into your workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Preset 1: Loan */}
          <div
            onClick={handleApplyBankingLoanSop}
            className={`p-4 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/60 border-slate-800 hover:border-blue-500/50'
                : 'bg-white border-slate-200 hover:border-blue-400 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Banking Loan SOP
                </h4>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  5 rules: KYC, Credit Risk, 48h SLA
                </p>
              </div>
            </div>
            <p className={`text-[11px] mt-3 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Full retail banking audit bundle matching credit assessment, underwriting approvals, and disbursement lead times.
            </p>
          </div>

          {/* Preset 2: P2P */}
          <div
            onClick={handleApplyP2pSop}
            className={`p-4 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/60 border-slate-800 hover:border-blue-500/50'
                : 'bg-white border-slate-200 hover:border-blue-400 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  P2P 3-Way Match
                </h4>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  5 rules: Vendor KYC, PO, 14d SLA
                </p>
              </div>
            </div>
            <p className={`text-[11px] mt-3 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Procure-to-Pay compliance auditing PO authorization, 3-way matching, and payment terms SLA.
            </p>
          </div>

          {/* Preset 3: QSR */}
          <div
            onClick={handleApplyPizzaSop}
            className={`p-4 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/60 border-slate-800 hover:border-blue-500/50'
                : 'bg-white border-slate-200 hover:border-blue-400 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Pizza className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Order-to-Delivery
                </h4>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  5 rules: Kitchen, QA, 45m SLA
                </p>
              </div>
            </div>
            <p className={`text-[11px] mt-3 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Food service order fulfillment auditing stone oven baking, QA inspection, and customer delivery lead time.
            </p>
          </div>

          {/* Preset 4: Adaptive Auto-Preset */}
          <div
            onClick={handleApplyAdaptiveAutoPreset}
            className={`p-4 rounded-xl border transition-all cursor-pointer hover:scale-[1.01] ${
              isDark
                ? 'bg-slate-900/60 border-slate-800 hover:border-purple-500/50'
                : 'bg-white border-slate-200 hover:border-purple-400 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Dataset Auto-Preset
                </h4>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {allActivities.length > 0 ? `${allActivities.length} activities discovered` : 'Adaptive log baseline'}
                </p>
              </div>
            </div>
            <p className={`text-[11px] mt-3 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Automatically infers mandatory start activity, lifecycle precedence, and 24h lead time from active log.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ZeroBaselineCleanSlate;
