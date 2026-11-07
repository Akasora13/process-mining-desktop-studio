import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldCheck,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Users,
  Columns,
  Database,
  AlertTriangle,
  FileSpreadsheet,
  Sparkles,
} from 'lucide-react';

import type {
  ConformanceRule,
  ConformanceAuditResult,
  RuleType,
  CaseAuditRecord,
} from '../../types/conformance';
import type { EventRecord } from '../../types/processMining';
import { evaluateConformance } from '../../services/tauriApi';
import { validateRules } from '../../utils/ruleValidator';

import ZeroBaselineCleanSlate from './ZeroBaselineCleanSlate';
import AuditKpiStrip from './AuditKpiStrip';
import ConflictWarningBanner from './ConflictWarningBanner';
import RuleBuilderDrawer from './RuleBuilderDrawer';
import ActiveRulesMatrix from './ActiveRulesMatrix';
import CaseAuditRoster from './CaseAuditRoster';
import CaseTraceInspectorModal from './CaseTraceInspectorModal';

export type ConformanceSubView = 'split' | 'rules' | 'cases';

export interface ConformanceStudioProps {
  rules: ConformanceRule[];
  onRulesChange?: (rules: ConformanceRule[]) => void;
  auditResult?: ConformanceAuditResult | null;
  isLoading?: boolean;
  events: EventRecord[];
  allActivities: string[];
  datasetName?: string;
  totalDatasetCases?: number;
  theme?: 'dark' | 'light';
  onOpenUpload?: () => void;
  onLoadSample?: (sampleId: 'loan' | 'pizza') => void;
}

export const ConformanceStudio: React.FC<ConformanceStudioProps> = ({
  rules,
  onRulesChange,
  auditResult: externalAuditResult,
  isLoading: externalIsLoading,
  events,
  allActivities,
  datasetName = 'Current Dataset',
  totalDatasetCases,
  theme = 'light',
  onOpenUpload,
  onLoadSample,
}) => {
  const isDark = theme === 'dark';

  // ---------------------------------------------------------------------------
  // Internal State Management
  // ---------------------------------------------------------------------------
  const [internalResult, setInternalResult] = useState<ConformanceAuditResult | null>(null);
  const [internalLoading, setInternalLoading] = useState<boolean>(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [lastEvaluatedAt, setLastEvaluatedAt] = useState<Date | null>(null);

  // Sub-view toggle ('split' | 'rules' | 'cases')
  const [subView, setSubView] = useState<ConformanceSubView>('split');

  // Rule Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [editingRule, setEditingRule] = useState<ConformanceRule | null>(null);
  const [drawerPreselectedTemplate, setDrawerPreselectedTemplate] = useState<RuleType | null>(null);

  // Case Trace Inspector Modal State
  const [inspectingCaseId, setInspectingCaseId] = useState<string | null>(null);

  // Effective Audit Result & Loading Flag (Prefer external if supplied, fallback to internal)
  const auditResult = externalAuditResult !== undefined ? externalAuditResult : internalResult;
  const isLoading = externalIsLoading !== undefined ? externalIsLoading : internalLoading;

  // Real-time Static Contradiction Analysis
  const conflictWarnings = useMemo(() => {
    return validateRules(rules);
  }, [rules]);

  // ---------------------------------------------------------------------------
  // Reactive Audit Evaluation Engine
  // ---------------------------------------------------------------------------
  const executeEvaluation = useCallback(async () => {
    if (events.length === 0 || rules.length === 0) {
      setInternalResult(null);
      setEvaluationError(null);
      return;
    }

    setInternalLoading(true);
    setEvaluationError(null);

    try {
      const result = await evaluateConformance(events, rules);
      setInternalResult(result);
      setLastEvaluatedAt(new Date());
    } catch (err) {
      console.error('Conformance evaluation failed:', err);
      setEvaluationError(err instanceof Error ? err.message : String(err));
    } finally {
      setInternalLoading(false);
    }
  }, [events, rules]);

  // Run audit automatically whenever events or rules mutate (if not controlled externally)
  useEffect(() => {
    if (externalAuditResult === undefined) {
      executeEvaluation();
    }
  }, [events, rules, externalAuditResult, executeEvaluation]);

  // ---------------------------------------------------------------------------
  // Rule Action Handlers
  // ---------------------------------------------------------------------------
  const handleOpenCreateRule = (template?: RuleType) => {
    setEditingRule(null);
    setDrawerPreselectedTemplate(template || null);
    setIsDrawerOpen(true);
  };

  const handleOpenEditRule = (rule: ConformanceRule) => {
    setEditingRule(rule);
    setDrawerPreselectedTemplate(rule.ruleType);
    setIsDrawerOpen(true);
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setEditingRule(null);
    setDrawerPreselectedTemplate(null);
  };

  const handleSaveRule = (rule: ConformanceRule) => {
    const existingIndex = rules.findIndex((r) => r.id === rule.id);
    let nextRules: ConformanceRule[];

    if (existingIndex >= 0) {
      nextRules = [...rules];
      nextRules[existingIndex] = rule;
    } else {
      nextRules = [...rules, rule];
    }

    onRulesChange?.(nextRules);
    handleCloseDrawer();
  };

  const handleDeleteRule = (ruleId: string) => {
    const nextRules = rules.filter((r) => r.id !== ruleId);
    onRulesChange?.(nextRules);
  };

  const handleToggleRule = (ruleId: string) => {
    const nextRules = rules.map((r) => {
      if (r.id !== ruleId) return r;
      const currentActive = r.isEnabled !== undefined ? r.isEnabled : r.enabled !== false;
      const nextActive = !currentActive;
      return {
        ...r,
        enabled: nextActive,
        isEnabled: nextActive,
      };
    });
    onRulesChange?.(nextRules);
  };

  const handleDuplicateRule = (rule: ConformanceRule) => {
    const cloned: ConformanceRule = {
      ...rule,
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${rule.name} (Copy)`,
      createdAt: Date.now(),
    };
    onRulesChange?.([...rules, cloned]);
  };

  const handleApplyStarterRules = (starterRules: ConformanceRule[]) => {
    const nextRules = [...rules, ...starterRules];
    onRulesChange?.(nextRules);
  };

  // ---------------------------------------------------------------------------
  // Trace Inspection Modal Handlers
  // ---------------------------------------------------------------------------
  const handleInspectTrace = (caseId: string) => {
    setInspectingCaseId(caseId);
  };

  const handleCloseInspector = () => {
    setInspectingCaseId(null);
  };

  const inspectingCaseRecord = useMemo<CaseAuditRecord | null>(() => {
    if (!inspectingCaseId || !auditResult) return null;
    const records = auditResult.caseAuditRecords || auditResult.caseRecords || [];
    return records.find((c) => c.caseId === inspectingCaseId) || null;
  }, [inspectingCaseId, auditResult]);

  const inspectingCaseEvents = useMemo<EventRecord[]>(() => {
    if (!inspectingCaseId) return [];
    return events.filter((e) => e.case_id === inspectingCaseId);
  }, [inspectingCaseId, events]);

  // ---------------------------------------------------------------------------
  // Render: Empty Log State
  // ---------------------------------------------------------------------------
  if (events.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-full">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${
            isDark ? 'bg-slate-800 text-sky-400' : 'bg-sky-50 text-sky-600'
          }`}
        >
          <Database className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold mb-2 text-slate-900 dark:text-white">
          No Event Log Loaded
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
          Conformance checking evaluates declarative business rules against process traces. Import a
          CSV dataset or load a sample process to begin.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onLoadSample && (
            <button
              type="button"
              onClick={() => onLoadSample('loan')}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-sm cursor-pointer transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Load Banking Loan Sample
            </button>
          )}
          {onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors flex items-center gap-2 ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import Custom CSV
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render: Mode A — Zero-Baseline Clean Slate (rules.length === 0)
  // ---------------------------------------------------------------------------
  if (rules.length === 0) {
    return (
      <div className="flex-1 flex flex-col h-full overflow-y-auto">
        <ZeroBaselineCleanSlate
          allActivities={allActivities}
          onCreateRule={handleOpenCreateRule}
          onApplyStarterRules={handleApplyStarterRules}
          theme={theme}
        />

        <RuleBuilderDrawer
          isOpen={isDrawerOpen}
          onClose={handleCloseDrawer}
          onSaveRule={handleSaveRule}
          editingRule={editingRule}
          preselectedTemplate={drawerPreselectedTemplate}
          existingRules={rules}
          allActivities={allActivities}
          theme={theme}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render: Mode B — Active Conformance Studio Dashboard
  // ---------------------------------------------------------------------------
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* ---------------- Master Command Bar ---------------- */}
      <header
        className={`px-6 py-4 border-b flex flex-wrap items-center justify-between gap-4 shrink-0 transition-colors ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              isDark ? 'bg-blue-500/10 text-blue-400' : 'bg-blue-50 text-blue-600'
            }`}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900 dark:text-white">
                Conformance & SOP Audit Studio
              </h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20">
                v1.0
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span className="flex items-center gap-1">
                <Database className="w-3.5 h-3.5 text-slate-400" />
                {datasetName}
              </span>
              <span>•</span>
              <span>{events.length.toLocaleString()} events</span>
              <span>•</span>
              <span>
                {totalDatasetCases !== undefined
                  ? totalDatasetCases
                  : auditResult?.totalCases ?? 0}{' '}
                cases
              </span>
              {lastEvaluatedAt && (
                <>
                  <span>•</span>
                  <span className="text-[11px] text-slate-400">
                    Audit computed {lastEvaluatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls & Sub-view Switcher */}
        <div className="flex items-center gap-3">
          {/* Sub-view Segmented Selector */}
          <div
            className={`p-1 rounded-xl border flex items-center ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setSubView('split')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all flex items-center gap-1.5 ${
                subView === 'split'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              Split View
            </button>
            <button
              type="button"
              onClick={() => setSubView('rules')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all flex items-center gap-1.5 ${
                subView === 'rules'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Rules Matrix
            </button>
            <button
              type="button"
              onClick={() => setSubView('cases')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all flex items-center gap-1.5 ${
                subView === 'cases'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Case Roster
            </button>
          </div>

          {/* Re-evaluate Button */}
          <button
            type="button"
            disabled={isLoading}
            onClick={executeEvaluation}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors flex items-center gap-1.5 ${
              isDark
                ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
            title="Recalculate conformance across all active rules"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Auditing...' : 'Re-evaluate'}
          </button>

          {/* + Add Rule CTA Button */}
          <button
            type="button"
            onClick={() => handleOpenCreateRule()}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-sm cursor-pointer transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add Rule
          </button>
        </div>
      </header>

      {/* ---------------- Main Scrollable Dashboard Canvas ---------------- */}
      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Error Alert Banner if evaluation failed */}
        {evaluationError && (
          <div
            role="alert"
            className="p-4 rounded-xl border bg-rose-500/10 border-rose-500/30 text-rose-500 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs">
              <h4 className="font-bold">Conformance Evaluation Error</h4>
              <p className="mt-0.5">{evaluationError}</p>
            </div>
            <button
              type="button"
              onClick={executeEvaluation}
              className="text-xs font-semibold underline hover:no-underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* 1. Audit KPI Strip */}
        <AuditKpiStrip
          auditResult={auditResult}
          rules={rules}
          conflictWarnings={conflictWarnings}
          isLoading={isLoading}
          theme={theme}
        />

        {/* 2. Advisory Contradiction Banner (Rendered if conflicts exist) */}
        {conflictWarnings.length > 0 && (
          <ConflictWarningBanner
            warnings={conflictWarnings}
            rules={rules}
            onSelectRule={(ruleId) => {
              const target = rules.find((r) => r.id === ruleId);
              if (target) handleOpenEditRule(target);
            }}
            onToggleRule={handleToggleRule}
            theme={theme}
          />
        )}

        {/* 3. Sub-View Workspaces */}
        {subView === 'split' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <ActiveRulesMatrix
                rules={rules}
                ruleResults={auditResult?.ruleResults || auditResult?.ruleEvaluations || []}
                conflictWarnings={conflictWarnings}
                onToggleRule={handleToggleRule}
                onEditRule={handleOpenEditRule}
                onDeleteRule={handleDeleteRule}
                onDuplicateRule={handleDuplicateRule}
                onAddRule={() => handleOpenCreateRule()}
                isLoading={isLoading}
                theme={theme}
              />
            </div>
            <div className="lg:col-span-7">
              <CaseAuditRoster
                caseRecords={auditResult?.caseAuditRecords || auditResult?.caseRecords || []}
                rules={rules}
                onInspectTrace={handleInspectTrace}
                isLoading={isLoading}
                theme={theme}
                datasetName={datasetName}
              />
            </div>
          </div>
        )}

        {subView === 'rules' && (
          <div className="w-full">
            <ActiveRulesMatrix
              rules={rules}
              ruleResults={auditResult?.ruleResults || auditResult?.ruleEvaluations || []}
              conflictWarnings={conflictWarnings}
              onToggleRule={handleToggleRule}
              onEditRule={handleOpenEditRule}
              onDeleteRule={handleDeleteRule}
              onDuplicateRule={handleDuplicateRule}
              onAddRule={() => handleOpenCreateRule()}
              isLoading={isLoading}
              theme={theme}
            />
          </div>
        )}

        {subView === 'cases' && (
          <div className="w-full">
            <CaseAuditRoster
              caseRecords={auditResult?.caseAuditRecords || auditResult?.caseRecords || []}
              rules={rules}
              onInspectTrace={handleInspectTrace}
              isLoading={isLoading}
              theme={theme}
              datasetName={datasetName}
            />
          </div>
        )}
      </main>

      {/* ---------------- Slide-Over Rule Builder Drawer ---------------- */}
      <RuleBuilderDrawer
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        onSaveRule={handleSaveRule}
        editingRule={editingRule}
        preselectedTemplate={drawerPreselectedTemplate}
        existingRules={rules}
        allActivities={allActivities}
        theme={theme}
      />

      {/* ---------------- Case Trace Inspector Modal ---------------- */}
      <CaseTraceInspectorModal
        isOpen={inspectingCaseId !== null}
        onClose={handleCloseInspector}
        caseId={inspectingCaseId}
        caseRecord={inspectingCaseRecord}
        events={events}
        caseEvents={inspectingCaseEvents}
        rules={rules}
        theme={theme}
      />
    </div>
  );
};

export default ConformanceStudio;
