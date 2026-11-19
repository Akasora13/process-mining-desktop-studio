import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldCheck,
  Plus,
  SlidersHorizontal,
  Users,
  Columns,
  Database,
  AlertTriangle,
  FileSpreadsheet,
  Sparkles,
  Printer,
  RefreshCw,
  X,
  Download,
  GitCommit,
} from 'lucide-react';

import type {
  ConformanceRule,
  ConformanceAuditResult,
  RuleType,
  CaseAuditRecord,
  RuleViolation,
  WhitelistedException,
  BaselineVersionSnapshot,
} from '../../types/conformance';
import type { EventRecord, FilterCriteria, TraceVariant } from '../../types/processMining';
import type {
  ReferenceModelType,
  BpmnReplayResult,
  BpmnParseResult,
  GoldenVariantReference,
  StructuralDeviationEdge,
} from '../../types/bpmn';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../../utils/bpmnLayout';
import { evaluateConformance } from '../../services/tauriApi';
import {
  evaluateBpmnConformance,
  evaluateGoldenVariantConformance,
  parseBpmnModel,
  loadSampleBpmnModel,
  exportGraphToBpmnXml,
} from '../../services/bpmnService';
import { synthesizeBaselineModelFromCompliantTraces } from '../../services/conformanceEngine';
import { validateRules } from '../../utils/ruleValidator';
import { useResizableWidth } from '../../hooks/useResizableWidth';

import ZeroBaselineCleanSlate from './ZeroBaselineCleanSlate';
import ConflictWarningBanner from './ConflictWarningBanner';
import RuleBuilderDrawer from './RuleBuilderDrawer';
import ActiveRulesMatrix from './ActiveRulesMatrix';
import CaseAuditRoster from './CaseAuditRoster';
import CaseTraceInspectorModal from './CaseTraceInspectorModal';
import AuditReportModal from './AuditReportModal';
import BpmnReplayDashboard from './BpmnReplayDashboard';
import ReferenceModelCanvas from './ReferenceModelCanvas';
import ConformanceOnboardingModal from './ConformanceOnboardingModal';
import { WhitelistCuratorModal } from './WhitelistCuratorModal';
import { VersionCommitModal } from './VersionCommitModal';
import { VersionHistoryPopover } from './VersionHistoryPopover';

export type PaneLayout = 'split' | 'canvas-fullscreen' | 'diagnostics-fullscreen';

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
  // Milestone 2 Extensions
  rawCsvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  filterCriteria?: FilterCriteria;
  variants?: TraceVariant[];
  onBpmnReplayResult?: (result: BpmnReplayResult | null) => void;
  onFocusDeviatingEdge?: (source: string, target: string) => void;
  // Item 15 Governance Extensions
  whitelistedExceptions?: WhitelistedException[];
  onWhitelistedExceptionsChange?: (exceptions: WhitelistedException[]) => void;
  baselineVersions?: BaselineVersionSnapshot[];
  onBaselineVersionsChange?: (versions: BaselineVersionSnapshot[]) => void;
}

// ---------------------------------------------------------------------------
// Helper: Extract layout nodes & edges from BPMN 2.0 XML
// ---------------------------------------------------------------------------
function extractBpmnGraph(xml: string): { nodes: BpmnLayoutNode[]; edges: BpmnLayoutEdge[] } {
  const nodes: BpmnLayoutNode[] = [];
  const edges: BpmnLayoutEdge[] = [];

  const unescape = (str: string) =>
    str.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

  // Start events
  const startMatches = xml.matchAll(/<(?:\w+:)?startEvent\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of startMatches) {
    nodes.push({ id: m[1], kind: 'event', label: m[2] ? unescape(m[2]) : 'Start', eventSubKind: 'start' });
  }

  // Tasks
  const taskMatches = xml.matchAll(/<(?:\w+:)?(?:task|userTask|serviceTask|sendTask|receiveTask|manualTask|businessRuleTask|scriptTask)\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of taskMatches) {
    nodes.push({ id: m[1], kind: 'task', label: m[2] ? unescape(m[2]) : m[1] });
  }

  // Parallel gateways
  const parMatches = xml.matchAll(/<(?:\w+:)?parallelGateway\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of parMatches) {
    nodes.push({ id: m[1], kind: 'gateway', label: m[2] ? unescape(m[2]) : '+', gatewaySubKind: 'parallel' });
  }

  // Exclusive gateways
  const xorMatches = xml.matchAll(/<(?:\w+:)?exclusiveGateway\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of xorMatches) {
    nodes.push({ id: m[1], kind: 'gateway', label: m[2] ? unescape(m[2]) : '×', gatewaySubKind: 'exclusive' });
  }

  // End events
  const endMatches = xml.matchAll(/<(?:\w+:)?endEvent\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of endMatches) {
    nodes.push({ id: m[1], kind: 'event', label: m[2] ? unescape(m[2]) : 'End', eventSubKind: 'end' });
  }

  // Sequence flows
  const flowMatches = xml.matchAll(/<(?:\w+:)?sequenceFlow\s+[^>]*?\bid=["']([^"']+)["'][^>]*?\bsourceRef=["']([^"']+)["'][^>]*?\btargetRef=["']([^"']+)["']/gi);
  for (const m of flowMatches) {
    edges.push({ id: m[1], source: m[2], target: m[3] });
  }

  return { nodes, edges };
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
  rawCsvContent,
  caseCol,
  activityCol,
  timeCol,
  filterCriteria,
  variants: inputVariants,
  onBpmnReplayResult,
  onFocusDeviatingEdge,
  whitelistedExceptions: propsWhitelistedExceptions,
  onWhitelistedExceptionsChange,
  baselineVersions: propsBaselineVersions,
  onBaselineVersionsChange,
}) => {
  const isDark = theme === 'dark';

  // ---------------------------------------------------------------------------
  // Resizable Conformance Drawer Hook
  // ---------------------------------------------------------------------------
  const {
    width: drawerWidth,
    isResizing: isDrawerResizing,
    startResizing: startDrawerResizing,
  } = useResizableWidth('pm_conformance_drawer_width', 640, 380, 960, 'left');

  // ---------------------------------------------------------------------------
  // Governance & Forensic Whitelisting State
  // ---------------------------------------------------------------------------
  const [internalWhitelistedExceptions, setInternalWhitelistedExceptions] = useState<WhitelistedException[]>([]);
  const whitelistedExceptions = useMemo(() => {
    return propsWhitelistedExceptions !== undefined ? propsWhitelistedExceptions : internalWhitelistedExceptions;
  }, [propsWhitelistedExceptions, internalWhitelistedExceptions]);

  const updateWhitelistedExceptions = useCallback(
    (next: WhitelistedException[]) => {
      if (onWhitelistedExceptionsChange) {
        onWhitelistedExceptionsChange(next);
      } else {
        setInternalWhitelistedExceptions(next);
      }
    },
    [onWhitelistedExceptionsChange]
  );

  const [internalBaselineVersions, setInternalBaselineVersions] = useState<BaselineVersionSnapshot[]>([]);
  const baselineVersions = useMemo(() => {
    return propsBaselineVersions !== undefined ? propsBaselineVersions : internalBaselineVersions;
  }, [propsBaselineVersions, internalBaselineVersions]);

  const updateBaselineVersions = useCallback(
    (next: BaselineVersionSnapshot[]) => {
      if (onBaselineVersionsChange) {
        onBaselineVersionsChange(next);
      } else {
        setInternalBaselineVersions(next);
      }
    },
    [onBaselineVersionsChange]
  );

  const [isWhitelistModalOpen, setIsWhitelistModalOpen] = useState(false);
  const [isVersionCommitModalOpen, setIsVersionCommitModalOpen] = useState(false);
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const [currentVersionNumber, setCurrentVersionNumber] = useState<number>(() => {
    if (baselineVersions.length > 0) {
      return Math.max(...baselineVersions.map((v) => v.versionNumber));
    }
    return 1;
  });

  // Keep current version number in sync if baselineVersions changes
  useEffect(() => {
    if (baselineVersions.length > 0) {
      const maxVer = Math.max(...baselineVersions.map((v) => v.versionNumber));
      setCurrentVersionNumber((prev) => (prev > maxVer ? prev : maxVer));
    }
  }, [baselineVersions]);

  // ---------------------------------------------------------------------------
  // 3-Way Reference Model State
  // ---------------------------------------------------------------------------
  const [referenceType, setReferenceType] = useState<ReferenceModelType>('rules');

  // Golden Variant State
  const [selectedGoldenVariant, setSelectedGoldenVariant] = useState<GoldenVariantReference | null>(null);

  // BPMN XML State
  const [loadedBpmnXml, setLoadedBpmnXml] = useState<string | null>(null);
  const [bpmnParseResult, setBpmnParseResult] = useState<BpmnParseResult | null>(null);
  const [bpmnReplayResult, setBpmnReplayResult] = useState<BpmnReplayResult | null>(null);
  const [isBpmnEvaluating, setIsBpmnEvaluating] = useState<boolean>(false);
  const [bpmnEvaluationError, setBpmnEvaluationError] = useState<string | null>(null);

  // Cross-pane shared state
  const [selectedDeviationEdge, setSelectedDeviationEdge] = useState<StructuralDeviationEdge | null>(null);
  const [selectedCaseTrace, setSelectedCaseTrace] = useState<string[] | null>(null);
  const [highlightedGatewayId, setHighlightedGatewayId] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Discovered Trace Variants (for Golden Variant 1-click selection)
  // ---------------------------------------------------------------------------
  const discoveredVariants = useMemo<TraceVariant[]>(() => {
    if (inputVariants && inputVariants.length > 0) return inputVariants;
    if (!events || events.length === 0) return [];

    const caseMap = new Map<string, string[]>();
    for (const ev of events) {
      if (!caseMap.has(ev.case_id)) caseMap.set(ev.case_id, []);
      caseMap.get(ev.case_id)!.push(ev.activity);
    }

    const sigMap = new Map<string, { activities: string[]; caseIds: string[] }>();
    for (const [caseId, acts] of caseMap.entries()) {
      const sig = acts.join(' -> ');
      const existing = sigMap.get(sig) || { activities: acts, caseIds: [] };
      existing.caseIds.push(caseId);
      sigMap.set(sig, existing);
    }

    const sorted = Array.from(sigMap.values()).sort((a, b) => b.caseIds.length - a.caseIds.length);
    const totalCases = caseMap.size;

    return sorted.map((item, idx) => ({
      id: idx + 1,
      activities: item.activities,
      case_count: item.caseIds.length,
      percentage: totalCases > 0 ? (item.caseIds.length / totalCases) * 100 : 0,
      sample_case_ids: item.caseIds.slice(0, 5),
      avg_case_duration_seconds: 0,
      human_avg_case_duration: '0s',
    }));
  }, [inputVariants, events]);

  const variants = discoveredVariants;

  // ---------------------------------------------------------------------------
  // BPMN & Golden Variant Evaluation Handlers
  // ---------------------------------------------------------------------------
  const executeGoldenVariantReplay = useCallback(
    async (variant: GoldenVariantReference) => {
      if (events.length === 0) return;
      setIsBpmnEvaluating(true);
      setBpmnEvaluationError(null);

      try {
        const res = await evaluateGoldenVariantConformance({
          csvContent: rawCsvContent,
          caseCol,
          activityCol,
          timeCol,
          variantActivities: variant.activities,
          filterCriteria,
        });
        setBpmnReplayResult(res);
        onBpmnReplayResult?.(res);
      } catch (err) {
        console.error('Golden variant replay failed:', err);
        setBpmnEvaluationError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsBpmnEvaluating(false);
      }
    },
    [events, rawCsvContent, caseCol, activityCol, timeCol, filterCriteria, onBpmnReplayResult]
  );

  const executeBpmnReplay = useCallback(
    async (xml: string) => {
      if (events.length === 0) return;
      setIsBpmnEvaluating(true);
      setBpmnEvaluationError(null);

      try {
        const parsed = await parseBpmnModel(xml);
        setBpmnParseResult(parsed);

        const res = await evaluateBpmnConformance({
          csvContent: rawCsvContent,
          caseCol,
          activityCol,
          timeCol,
          bpmnXml: xml,
          filterCriteria,
        });
        setBpmnReplayResult(res);
        onBpmnReplayResult?.(res);
      } catch (err) {
        console.error('BPMN replay failed:', err);
        setBpmnEvaluationError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsBpmnEvaluating(false);
      }
    },
    [events, rawCsvContent, caseCol, activityCol, timeCol, filterCriteria, onBpmnReplayResult]
  );

  // Two-stage BPMN: parse without running replay, then run on demand
  const parseBpmnOnly = useCallback(async (xml: string) => {
    try {
      const parsed = await parseBpmnModel(xml);
      setBpmnParseResult(parsed);
      setBpmnReplayResult(null); // clear previous result to show preview banner
      if (parsed.tasks.length === 0 && (!parsed.gateways || parsed.gateways.length === 0)) {
        setBpmnEvaluationError('BPMN model does not contain any tasks or gateways.');
      } else {
        setBpmnEvaluationError(null);
      }
    } catch (err) {
      console.error('BPMN parse failed:', err);
      setBpmnEvaluationError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleSelectGoldenVariant = (variant: GoldenVariantReference) => {
    setSelectedGoldenVariant(variant);
    setSelectedDeviationEdge(null);
    setSelectedCaseTrace(null);
    setHighlightedGatewayId(null);
    setReferenceType('golden_variant');
    executeGoldenVariantReplay(variant);
  };

  const handleUploadBpmnXml = (xmlContent: string, _fileName: string) => {
    setLoadedBpmnXml(xmlContent);
    setBpmnReplayResult(null);
    setReferenceType('bpmn');
    parseBpmnOnly(xmlContent);
  };

  const handleLoadSampleBpmn = async () => {
    try {
      const sampleXml = await loadSampleBpmnModel();
      setLoadedBpmnXml(sampleXml);
      setBpmnReplayResult(null);
      setReferenceType('bpmn');
      parseBpmnOnly(sampleXml);
    } catch (err) {
      console.error('Failed to load sample BPMN:', err);
      setBpmnEvaluationError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRunBpmnReplay = () => {
    if (loadedBpmnXml) executeBpmnReplay(loadedBpmnXml);
  };

  const handleChangeReferenceType = (type: ReferenceModelType) => {
    setReferenceType(type);
    setSelectedDeviationEdge(null);
    setSelectedCaseTrace(null);
    setHighlightedGatewayId(null);

    if (type === 'golden_variant') {
      if (selectedGoldenVariant) {
        executeGoldenVariantReplay(selectedGoldenVariant);
      } else if (discoveredVariants.length > 0) {
        const topVariant = discoveredVariants[0];
        const gvRef: GoldenVariantReference = {
          variantId: topVariant.id,
          variantName: `Variant ${topVariant.id} (Happy Path)`,
          activities: topVariant.activities,
          caseCount: topVariant.case_count,
          percentage: topVariant.percentage,
        };
        setSelectedGoldenVariant(gvRef);
        executeGoldenVariantReplay(gvRef);
      }
    } else if (type === 'bpmn') {
      if (loadedBpmnXml) {
        parseBpmnOnly(loadedBpmnXml);
      } else {
        handleLoadSampleBpmn();
      }
    }
  };

  // Cross-pane callbacks
  const handleSelectDeviationEdge = useCallback((source: string, target: string) => {
    const match = bpmnReplayResult?.deviatingEdges.find(
      (e) => e.source === source && e.target === target
    );
    setSelectedDeviationEdge(match ?? { source, target, caseCount: 1, sampleCaseIds: [] });
    onFocusDeviatingEdge?.(source, target);
  }, [bpmnReplayResult, onFocusDeviatingEdge]);

  const handleSelectCaseTrace = useCallback((caseId: string) => {
    const caseEvents = events.filter((e) => e.case_id === caseId);
    if (caseEvents.length > 0) {
      setSelectedCaseTrace(caseEvents.map((e) => e.activity));
    } else {
      setSelectedCaseTrace([caseId]);
    }
  }, [events]);

  const handleSelectGateway = useCallback((gatewayId: string) => {
    setHighlightedGatewayId(gatewayId);
  }, []);

  // ---------------------------------------------------------------------------
  // SOP Rule Engine State
  // ---------------------------------------------------------------------------
  const [internalResult, setInternalResult] = useState<ConformanceAuditResult | null>(null);
  const [internalLoading, setInternalLoading] = useState<boolean>(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [editingRule, setEditingRule] = useState<ConformanceRule | null>(null);
  const [drawerPreselectedTemplate, setDrawerPreselectedTemplate] = useState<RuleType | null>(null);
  const [inspectingCaseId, setInspectingCaseId] = useState<string | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);

  // Unified Conformance Studio State (Feature 28)
  const [canvasMode, setCanvasMode] = useState<'audit' | 'editor'>('audit');
  const [activeDrawer, setActiveDrawer] = useState<'rules' | 'cases' | 'diagnostics' | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [caseRosterFilterRuleId, setCaseRosterFilterRuleId] = useState<string>('all');
  const [synthesizedGraph, setSynthesizedGraph] = useState<{ nodes: BpmnLayoutNode[]; edges: BpmnLayoutEdge[] } | null>(null);
  const [drawerPreselectedActivity, setDrawerPreselectedActivity] = useState<string | null>(null);
  const [paneLayout, setPaneLayout] = useState<PaneLayout>('split');

  // ---------------------------------------------------------------------------
  // BPMN Graph Parsing for ReferenceModelCanvas
  // ---------------------------------------------------------------------------
  const bpmnGraph = useMemo(() => {
    if (referenceType === 'bpmn' && loadedBpmnXml) {
      return extractBpmnGraph(loadedBpmnXml);
    }
    return { nodes: [], edges: [] };
  }, [referenceType, loadedBpmnXml]);

  // Active trace combining selected case trace and highlighted gateway
  const activeTrace = useMemo(() => {
    if (highlightedGatewayId) {
      return [...(selectedCaseTrace ?? []), highlightedGatewayId];
    }
    return selectedCaseTrace;
  }, [selectedCaseTrace, highlightedGatewayId]);

  const activeModelTitle = useMemo(() => {
    if (referenceType === 'synthesized_baseline') return 'Synthesized Baseline Graph';
    if (referenceType === 'rules') return `SOP Rules (${rules.length} active)`;
    if (referenceType === 'golden_variant') return `Golden Variant #${selectedGoldenVariant?.variantId || 1}`;
    if (referenceType === 'bpmn') return bpmnParseResult?.processName || (loadedBpmnXml ? 'BPMN 2.0 Model' : 'BPMN 2.0 Model');
    return 'No Reference Model';
  }, [referenceType, rules.length, selectedGoldenVariant, bpmnParseResult, loadedBpmnXml]);

  const handleSynthesizeBaseline = useCallback(() => {
    try {
      const graph = synthesizeBaselineModelFromCompliantTraces(events, rules);
      setSynthesizedGraph({ nodes: graph.nodes, edges: graph.edges });
      setReferenceType('synthesized_baseline');
    } catch (err) {
      console.error('Baseline synthesis failed:', err);
    }
  }, [events, rules]);

  const handleExportBpmnXml = useCallback(() => {
    const currentNodes =
      referenceType === 'synthesized_baseline' && synthesizedGraph?.nodes
        ? synthesizedGraph.nodes
        : bpmnGraph.nodes.length > 0
        ? bpmnGraph.nodes
        : [];
    const currentEdges =
      referenceType === 'synthesized_baseline' && synthesizedGraph?.edges
        ? synthesizedGraph.edges
        : bpmnGraph.edges.length > 0
        ? bpmnGraph.edges
        : [];

    if (currentNodes.length === 0) return;
    const processName = datasetName ? `${datasetName}_reference_model` : 'Process_Reference_Model';
    const xml = exportGraphToBpmnXml(currentNodes, currentEdges, processName);
    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${processName.replace(/\s+/g, '_')}.bpmn`;
    a.click();
    URL.revokeObjectURL(url);
  }, [referenceType, synthesizedGraph, bpmnGraph, datasetName]);

  const handleNodeRuleClick = useCallback((rule: ConformanceRule) => {
    setCaseRosterFilterRuleId(rule.id);
    setActiveDrawer('cases');
  }, []);

  const availableAttributes = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      if (ev.attributes) {
        for (const k of Object.keys(ev.attributes)) set.add(k);
      }
      for (const [k, v] of Object.entries(ev)) {
        if (!['case_id', 'caseId', 'activity', 'timestamp', 'attributes', 'resource'].includes(k)) {
          if (typeof v === 'string' || typeof v === 'number') set.add(k);
        }
      }
    }
    return Array.from(set).sort();
  }, [events]);

  const auditResult = externalAuditResult !== undefined ? externalAuditResult : internalResult;
  const isLoading = externalIsLoading !== undefined ? externalIsLoading : internalLoading;
  const conflictWarnings = useMemo(() => validateRules(rules), [rules]);

  const executeEvaluation = useCallback(async () => {
    if (events.length === 0 || rules.length === 0) {
      setInternalResult(null);
      setEvaluationError(null);
      return;
    }
    setInternalLoading(true);
    setEvaluationError(null);
    try {
      const result = await evaluateConformance(events, rules, undefined, whitelistedExceptions);
      setInternalResult(result);
    } catch (err) {
      console.error('Conformance evaluation failed:', err);
      setEvaluationError(err instanceof Error ? err.message : String(err));
    } finally {
      setInternalLoading(false);
    }
  }, [events, rules, whitelistedExceptions]);

  useEffect(() => {
    if (externalAuditResult === undefined && referenceType === 'rules') {
      executeEvaluation();
    }
  }, [events, rules, externalAuditResult, executeEvaluation, referenceType, whitelistedExceptions]);

  // ---------------------------------------------------------------------------
  // Whitelist & Baseline Version Handlers
  // ---------------------------------------------------------------------------
  const handleRevokeException = useCallback(
    (id: string) => {
      const next = whitelistedExceptions.filter((e) => e.id !== id);
      updateWhitelistedExceptions(next);
    },
    [whitelistedExceptions, updateWhitelistedExceptions]
  );

  const handleAddException = useCallback(
    (exc: Omit<WhitelistedException, 'id' | 'approvedAt'>) => {
      const newExc: WhitelistedException = {
        ...exc,
        id: `exc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        approvedAt: new Date().toISOString(),
      };
      const next = [...whitelistedExceptions, newExc];
      updateWhitelistedExceptions(next);
    },
    [whitelistedExceptions, updateWhitelistedExceptions]
  );

  const handleWhitelistCase = useCallback(
    (caseId: string) => {
      if (whitelistedExceptions.some((e) => e.type === 'case' && e.caseId === caseId)) return;
      const newExc: WhitelistedException = {
        id: `exc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'case',
        caseId,
        reason: 'Forensic audit case exemption granted from audit roster',
        approvedBy: 'Compliance Auditor',
        approvedAt: new Date().toISOString(),
      };
      const next = [...whitelistedExceptions, newExc];
      updateWhitelistedExceptions(next);
    },
    [whitelistedExceptions, updateWhitelistedExceptions]
  );

  const handleCommitVersionSnapshot = useCallback(
    ({ name, description, committedBy }: { name: string; description: string; committedBy: string }) => {
      const nextVer = (baselineVersions.length > 0 ? Math.max(...baselineVersions.map((v) => v.versionNumber)) : 0) + 1;
      const currentNodes =
        referenceType === 'synthesized_baseline' && synthesizedGraph?.nodes
          ? synthesizedGraph.nodes
          : bpmnGraph.nodes;
      const currentEdges =
        referenceType === 'synthesized_baseline' && synthesizedGraph?.edges
          ? synthesizedGraph.edges
          : bpmnGraph.edges;

      const snapshot: BaselineVersionSnapshot = {
        id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        versionNumber: nextVer,
        name,
        description,
        committedAt: new Date().toISOString(),
        committedBy,
        referenceType,
        modelGraph: {
          nodes: currentNodes.map((n) => ({ id: n.id, label: n.label, kind: n.kind })),
          edges: currentEdges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
        },
        rules: [...rules],
        whitelistedExceptions: [...whitelistedExceptions],
      };

      const nextVersions = [...baselineVersions, snapshot];
      updateBaselineVersions(nextVersions);
      setCurrentVersionNumber(nextVer);
    },
    [baselineVersions, referenceType, synthesizedGraph, bpmnGraph, rules, whitelistedExceptions, updateBaselineVersions]
  );

  const handleRollbackVersion = useCallback(
    (version: BaselineVersionSnapshot) => {
      if (version.rules && onRulesChange) {
        onRulesChange(version.rules);
      }
      if (version.whitelistedExceptions) {
        updateWhitelistedExceptions(version.whitelistedExceptions);
      }
      if (version.modelGraph) {
        const restoredNodes: BpmnLayoutNode[] = (version.modelGraph.nodes || []).map((n) => ({
          id: n.id,
          label: n.label,
          kind: (n.kind as any) || 'task',
        }));
        const restoredEdges: BpmnLayoutEdge[] = (version.modelGraph.edges || []).map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
        }));
        setSynthesizedGraph({ nodes: restoredNodes, edges: restoredEdges });
        setReferenceType('synthesized_baseline');
      }
      setCurrentVersionNumber(version.versionNumber);
      setIsVersionHistoryOpen(false);
    },
    [onRulesChange, updateWhitelistedExceptions]
  );

  const handleIntegrateDeviationToBaseline = useCallback(
    (source: string, target: string) => {
      const currentNodes =
        referenceType === 'synthesized_baseline' && synthesizedGraph?.nodes
          ? [...synthesizedGraph.nodes]
          : bpmnGraph.nodes.length > 0
          ? [...bpmnGraph.nodes]
          : [];
      const currentEdges =
        referenceType === 'synthesized_baseline' && synthesizedGraph?.edges
          ? [...synthesizedGraph.edges]
          : bpmnGraph.edges.length > 0
          ? [...bpmnGraph.edges]
          : [];

      const sanitize = (s: string) => s.replace(/[^a-zA-Z0-9_]/g, '_');

      // Ensure source node exists
      let srcNode = currentNodes.find(
        (n) => n.id === source || n.label.trim().toLowerCase() === source.trim().toLowerCase()
      );
      if (!srcNode) {
        const id = `task_${sanitize(source)}_${Date.now().toString(36).slice(2, 6)}`;
        srcNode = { id, label: source, kind: 'task' };
        currentNodes.push(srcNode);
      }

      // Ensure target node exists
      let tgtNode = currentNodes.find(
        (n) => n.id === target || n.label.trim().toLowerCase() === target.trim().toLowerCase()
      );
      if (!tgtNode) {
        const id = `task_${sanitize(target)}_${Date.now().toString(36).slice(2, 6)}`;
        tgtNode = { id, label: target, kind: 'task' };
        currentNodes.push(tgtNode);
      }

      // Add edge if not already present
      const exists = currentEdges.some(
        (e) => (e.source === srcNode!.id || e.source === source) && (e.target === tgtNode!.id || e.target === target)
      );
      if (!exists) {
        currentEdges.push({
          id: `flow_${srcNode.id}_${tgtNode.id}_${Date.now()}`,
          source: srcNode.id,
          target: tgtNode.id,
        });
      }

      setSynthesizedGraph({ nodes: currentNodes, edges: currentEdges });
      if (referenceType !== 'synthesized_baseline') {
        setReferenceType('synthesized_baseline');
      }
      executeEvaluation();
    },
    [referenceType, synthesizedGraph, bpmnGraph, executeEvaluation]
  );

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
    const idx = rules.findIndex((r) => r.id === rule.id);
    const next = idx >= 0 ? rules.map((r, i) => (i === idx ? rule : r)) : [...rules, rule];
    onRulesChange?.(next);
    handleCloseDrawer();
  };
  const handleDeleteRule = (ruleId: string) => onRulesChange?.(rules.filter((r) => r.id !== ruleId));
  const handleToggleRule = (ruleId: string) => {
    onRulesChange?.(
      rules.map((r) => {
        if (r.id !== ruleId) return r;
        const cur = r.isEnabled !== undefined ? r.isEnabled : r.enabled !== false;
        return { ...r, enabled: !cur, isEnabled: !cur };
      })
    );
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
    onRulesChange?.([...rules, ...starterRules]);
  };

  const handleInspectTrace = (caseId: string) => {
    setInspectingCaseId(caseId);
    if (bpmnReplayResult && onFocusDeviatingEdge) {
      const devEdge = bpmnReplayResult.deviatingEdges.find((e) =>
        e.sampleCaseIds.includes(caseId)
      );
      if (devEdge) onFocusDeviatingEdge(devEdge.source, devEdge.target);
    }
  };
  const handleCloseInspector = () => setInspectingCaseId(null);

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
  // Render: Empty Log (only when not on clean slate welcome hub)
  // ---------------------------------------------------------------------------
  if (events.length === 0 && (referenceType !== 'rules' || rules.length > 0 || synthesizedGraph)) {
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
          Conformance checking evaluates business rules or aligns process models against traces.
          Import a CSV dataset or load a sample process to begin.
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
  // Render Main Layout
  // ---------------------------------------------------------------------------
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 select-none">
      {/* ── Top Unified Command Bar ────────────────────────────────────────── */}
      <header
        className={`px-4 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 z-30 transition-colors ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        {/* Left: Mode Toggle & Model Identity Chip */}
        <div className="flex items-center gap-3">
          {/* Mode Switcher: Audit View vs Model Editor */}
          <div
            className={`p-0.5 rounded-xl border flex items-center ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setCanvasMode('audit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                canvasMode === 'audit'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Audit View
            </button>
            <button
              type="button"
              onClick={() => setCanvasMode('editor')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                canvasMode === 'editor'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              Model Editor
            </button>
          </div>

          {/* Active Model Identity Chip */}
          <div
            className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold truncate max-w-[180px]">{activeModelTitle}</span>
            <button
              type="button"
              onClick={() => setIsOnboardingOpen(true)}
              className="ml-1 text-[11px] font-bold text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer underline"
            >
              Change
            </button>
          </div>

          {/* Baseline Version Chip & History Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsVersionHistoryOpen((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 ${
                isDark
                  ? 'border-indigo-900/60 bg-indigo-950/40 hover:bg-indigo-900/50 text-indigo-300'
                  : 'border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700'
              }`}
              title="View Baseline Version Snapshots & Rollback"
            >
              <GitCommit className="w-3.5 h-3.5 text-indigo-500" />
              <span>v{currentVersionNumber}</span>
              <span className="text-[10px] opacity-75 font-normal">(Active)</span>
            </button>
            <VersionHistoryPopover
              isOpen={isVersionHistoryOpen}
              onClose={() => setIsVersionHistoryOpen(false)}
              versions={baselineVersions}
              currentVersionNumber={currentVersionNumber}
              onRollback={handleRollbackVersion}
              onOpenCommitModal={() => setIsVersionCommitModalOpen(true)}
              theme={theme}
            />
          </div>

          {/* Commit Baseline Snapshot Button */}
          <button
            type="button"
            onClick={() => setIsVersionCommitModalOpen(true)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 ${
              isDark
                ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Freeze current baseline state into an audited version snapshot"
          >
            <GitCommit className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline">Commit Baseline</span>
          </button>

          {/* Whitelisted Exceptions Curator Button */}
          <button
            type="button"
            onClick={() => setIsWhitelistModalOpen(true)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 ${
              whitelistedExceptions.length > 0
                ? isDark
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                  : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                : isDark
                ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Curate whitelisted audit exceptions without fitness penalties"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
            <span>Whitelist ({whitelistedExceptions.length})</span>
          </button>
        </div>

        {/* Center / Right Actions */}
        <div className="flex items-center gap-2">
          {/* Synthesize Baseline Button */}
          <button
            type="button"
            onClick={handleSynthesizeBaseline}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-xs cursor-pointer transition-all flex items-center gap-1.5"
            title="Synthesize workflow DAG from 100% compliant cohort"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Synthesize Baseline
          </button>

          {/* Export BPMN XML Button */}
          <button
            type="button"
            onClick={handleExportBpmnXml}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors flex items-center gap-1.5 ${
              isDark
                ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Export reference model as OMG BPMN 2.0 XML"
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            Export BPMN
          </button>

          {/* Drawer Toggles */}
          <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === 'rules' ? null : 'rules')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeDrawer === 'rules'
                  ? isDark
                    ? 'bg-blue-950/80 border border-blue-500 text-blue-300'
                    : 'bg-blue-50 border border-blue-400 text-blue-700'
                  : isDark
                  ? 'border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-750'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-500" />
              SOP Rules ({rules.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setCaseRosterFilterRuleId('all');
                setActiveDrawer(activeDrawer === 'cases' ? null : 'cases');
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeDrawer === 'cases'
                  ? isDark
                    ? 'bg-emerald-950/80 border border-emerald-500 text-emerald-300'
                    : 'bg-emerald-50 border border-emerald-400 text-emerald-700'
                  : isDark
                  ? 'border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-750'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-500" />
              Case Roster
            </button>

            {(referenceType === 'bpmn' || referenceType === 'golden_variant' || bpmnReplayResult) && (
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === 'diagnostics' ? null : 'diagnostics')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeDrawer === 'diagnostics'
                    ? isDark
                      ? 'bg-indigo-950/80 border border-indigo-500 text-indigo-300'
                      : 'bg-indigo-50 border border-indigo-400 text-indigo-700'
                    : isDark
                    ? 'border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-750'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
                Diagnostics
              </button>
            )}
          </div>

          {/* Quick Add Rule */}
          <button
            type="button"
            onClick={() => handleOpenCreateRule()}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-xs cursor-pointer transition-colors flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rule
          </button>

          {/* Export PDF Report */}
          {auditResult && (
            <button
              type="button"
              onClick={() => setIsReportModalOpen(true)}
              className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title="Export Conformance PDF Report"
            >
              <Printer className="w-4 h-4 text-blue-500" />
            </button>
          )}
        </div>
      </header>

      {/* ── Main Viewport: Clean Slate or Fullscreen Canvas ─────────────── */}
      {referenceType === 'rules' && rules.length === 0 && !synthesizedGraph ? (
        <div className="flex-1 flex flex-col h-full overflow-y-auto">
          <ZeroBaselineCleanSlate
            allActivities={allActivities}
            eventsCount={events.length}
            variants={variants}
            onCreateRule={handleOpenCreateRule}
            onApplyStarterRules={handleApplyStarterRules}
            onSelectStarter={handleApplyStarterRules}
            onSelectGoldenVariant={handleSelectGoldenVariant}
            onUploadBpmnXml={handleUploadBpmnXml}
            onLoadSampleBpmn={handleLoadSampleBpmn}
            onOpenUpload={onOpenUpload}
            onLoadSample={onLoadSample}
            theme={theme}
          />
        </div>
      ) : (
        <div className="relative flex-1 w-full h-full overflow-hidden">
        {(evaluationError || bpmnEvaluationError) && (
          <div
            role="alert"
            className="absolute top-2 left-6 right-6 z-30 p-2.5 rounded-xl border bg-rose-500/10 border-rose-500/30 text-rose-500 flex items-center justify-between text-xs backdrop-blur-md"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{evaluationError || bpmnEvaluationError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                executeEvaluation();
                if (loadedBpmnXml) executeBpmnReplay(loadedBpmnXml);
              }}
              className="font-bold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Floating Glassmorphic Top KPI Strip */}
        <div className="absolute top-4 left-6 right-6 z-20 pointer-events-none flex justify-center">
          <div
            className={`pointer-events-auto flex items-center gap-4 sm:gap-6 px-4 py-2 rounded-2xl border shadow-lg backdrop-blur-md transition-all ${
              isDark
                ? 'bg-slate-900/90 border-slate-800/80 text-slate-100'
                : 'bg-white/90 border-slate-200/80 text-slate-800'
            }`}
          >
            {/* KPI 1: Model Alignment Fitness */}
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-blue-500" />
              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Model Fitness
                </div>
                <div className="text-sm font-black tracking-tight text-blue-600 dark:text-blue-400">
                  {bpmnReplayResult
                    ? `${Math.round(bpmnReplayResult.overallFitness * 100)}%`
                    : auditResult
                    ? `${Math.round(auditResult.overallFitness * 100)}%`
                    : '100%'}
                </div>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

            {/* KPI 2: Rule Compliance Score */}
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Rule Compliance
                </div>
                <div className="text-sm font-black tracking-tight text-emerald-600 dark:text-emerald-400">
                  {auditResult && auditResult.totalCases > 0
                    ? `${Math.round((auditResult.compliantCases / auditResult.totalCases) * 100)}%`
                    : '100%'}
                </div>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

            {/* KPI 3: Strict Compliant Cases */}
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500" />
              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Compliant Cases
                </div>
                <div className="text-sm font-bold tracking-tight text-slate-700 dark:text-slate-300">
                  {auditResult
                    ? `${auditResult.compliantCases} / ${auditResult.totalCases}`
                    : bpmnReplayResult
                    ? `${bpmnReplayResult.compliantCases} / ${bpmnReplayResult.totalCases}`
                    : `${events.length > 0 ? (totalDatasetCases ?? new Set(events.map((e) => e.case_id)).size) : 0} Cases`}
                </div>
              </div>
            </div>

            {/* Conflict Warnings Pill */}
            {conflictWarnings.length > 0 && (
              <>
                <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
                <button
                  type="button"
                  onClick={() => setActiveDrawer('rules')}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 text-[10px] font-bold flex items-center gap-1 hover:bg-rose-500/25 cursor-pointer"
                >
                  <AlertTriangle className="w-3 h-3" />
                  {conflictWarnings.length} Conflict{conflictWarnings.length > 1 ? 's' : ''}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Fullscreen Reference Flow Canvas */}
        <div className="w-full h-full">
          <ReferenceModelCanvas
            goldenVariant={referenceType === 'golden_variant' ? selectedGoldenVariant : null}
            bpmnNodes={
              referenceType === 'synthesized_baseline'
                ? synthesizedGraph?.nodes || []
                : referenceType === 'bpmn'
                ? bpmnGraph.nodes
                : undefined
            }
            bpmnEdges={
              referenceType === 'synthesized_baseline'
                ? synthesizedGraph?.edges || []
                : referenceType === 'bpmn'
                ? bpmnGraph.edges
                : undefined
            }
            selectedDeviation={selectedDeviationEdge}
            selectedCaseTrace={activeTrace}
            theme={theme}
            isEditMode={canvasMode === 'editor'}
            onSaveModel={(nodes, edges) => {
              setSynthesizedGraph({ nodes, edges });
              if (referenceType !== 'synthesized_baseline') {
                setReferenceType('synthesized_baseline');
              }
              executeEvaluation();
            }}
            rules={rules}
            auditResult={auditResult}
            onNodeRuleClick={handleNodeRuleClick}
            onAttachRuleToNode={(act) => {
              setDrawerPreselectedActivity(act);
              handleOpenCreateRule();
            }}
            onSaveRule={handleSaveRule}
            onDeleteRule={handleDeleteRule}
            onIntegrateToBaseline={handleIntegrateDeviationToBaseline}
            allActivities={allActivities}
            onOpenOnboarding={() => setIsOnboardingOpen(true)}
            onSwitchToEditor={() => setCanvasMode('editor')}
          />
        </div>

        {/* Slide-over Drawers (Right side) with Horizontal Resizable Splitter */}
        {activeDrawer && (
          <div
            style={{ width: `${drawerWidth}px` }}
            className="absolute inset-y-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-all max-w-[90vw]"
          >
            {/* Splitter resize handle on left border */}
            <div
              onMouseDown={startDrawerResizing}
              className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 group hover:bg-indigo-500/40 transition-colors ${
                isDrawerResizing ? 'bg-indigo-500' : 'bg-transparent'
              }`}
              title="Drag to resize drawer"
            >
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 rounded bg-slate-300 dark:bg-slate-600 group-hover:bg-indigo-500 transition-colors" />
            </div>

            {/* Drawer Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                {activeDrawer === 'rules' && <SlidersHorizontal className="w-4 h-4 text-blue-500" />}
                {activeDrawer === 'cases' && <Users className="w-4 h-4 text-emerald-500" />}
                {activeDrawer === 'diagnostics' && <RefreshCw className="w-4 h-4 text-indigo-500" />}
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activeDrawer === 'rules' && 'SOP Declarative Rules'}
                  {activeDrawer === 'cases' &&
                    (caseRosterFilterRuleId !== 'all'
                      ? `Cases Breaching Rule: ${rules.find((r) => r.id === caseRosterFilterRuleId)?.name || caseRosterFilterRuleId}`
                      : 'Case Audit Roster')}
                  {activeDrawer === 'diagnostics' && 'Model Alignment Diagnostics'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {caseRosterFilterRuleId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setCaseRosterFilterRuleId('all')}
                    className="text-[11px] font-semibold text-blue-500 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawer(null);
                    setCaseRosterFilterRuleId('all');
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  aria-label="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeDrawer === 'rules' && (
                <div className="space-y-4">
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

              {activeDrawer === 'cases' && (
                <CaseAuditRoster
                  caseRecords={
                    caseRosterFilterRuleId !== 'all' && auditResult
                      ? (auditResult.caseAuditRecords || auditResult.caseRecords || []).filter(
                          (c) =>
                            c.violations.some((v: RuleViolation) => v.ruleId === caseRosterFilterRuleId) ||
                            c.violatedRuleIds.includes(caseRosterFilterRuleId)
                        )
                      : auditResult?.caseAuditRecords || auditResult?.caseRecords || []
                  }
                  rules={rules}
                  onInspectTrace={handleInspectTrace}
                  onWhitelistCase={handleWhitelistCase}
                  isLoading={isLoading}
                  theme={theme}
                  datasetName={datasetName}
                />
              )}

              {(activeDrawer === 'diagnostics' || referenceType === 'golden_variant' || referenceType === 'bpmn') && (
                <div className="space-y-4">
                  <div className="flex items-center justify-end gap-1.5 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPaneLayout('canvas-fullscreen')}
                      className={`px-2 py-1 rounded text-xs ${paneLayout === 'canvas-fullscreen' ? 'font-bold bg-blue-50 dark:bg-blue-900/40 text-blue-600' : 'text-slate-400'}`}
                    >
                      canvas-fullscreen
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaneLayout('split')}
                      className={`px-2 py-1 rounded text-xs ${paneLayout === 'split' ? 'font-bold bg-blue-50 dark:bg-blue-900/40 text-blue-600' : 'text-slate-400'}`}
                    >
                      split
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaneLayout('diagnostics-fullscreen')}
                      className={`px-2 py-1 rounded text-xs ${paneLayout === 'diagnostics-fullscreen' ? 'font-bold bg-blue-50 dark:bg-blue-900/40 text-blue-600' : 'text-slate-400'}`}
                    >
                      Expand Data (diagnostics-fullscreen)
                    </button>
                  </div>
                  <BpmnReplayDashboard
                    replayResult={bpmnReplayResult}
                    bpmnParseResult={bpmnParseResult}
                    onRunReplay={handleRunBpmnReplay}
                    isEvaluating={isBpmnEvaluating}
                    onSelectDeviationEdge={handleSelectDeviationEdge}
                    onSelectCaseTrace={handleSelectCaseTrace}
                    onSelectGateway={handleSelectGateway}
                    theme={theme}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── Modals & Drawers ────────────────────────────────────────────────── */}
      <ConformanceOnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onStartRuleBased={() => {
          handleChangeReferenceType('rules');
          setIsOnboardingOpen(false);
          setActiveDrawer('rules');
        }}
        onApplyStarterRules={(preset) => {
          const starter =
            preset === 'loan'
              ? [
                  {
                    id: 'starter_1',
                    name: 'Mandatory: Application Submitted',
                    ruleType: 'mandatory' as RuleType,
                    activityA: allActivities[0] || 'Application Submitted',
                    enabled: true,
                    createdAt: Date.now(),
                  },
                ]
              : [];
          handleApplyStarterRules(starter);
          setReferenceType('rules');
          setIsOnboardingOpen(false);
          setActiveDrawer('rules');
        }}
        onUploadBpmnXml={(xml, fileName) => {
          handleUploadBpmnXml(xml, fileName);
          setReferenceType('bpmn');
          setIsOnboardingOpen(false);
        }}
        onLoadSampleBpmn={() => {
          handleLoadSampleBpmn();
          setReferenceType('bpmn');
          setIsOnboardingOpen(false);
        }}
        variants={discoveredVariants}
        onSelectGoldenVariant={(gv) => {
          handleSelectGoldenVariant(gv);
          setReferenceType('golden_variant');
          setIsOnboardingOpen(false);
        }}
        theme={theme}
      />

      <RuleBuilderDrawer
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        onSaveRule={handleSaveRule}
        editingRule={editingRule}
        preselectedTemplate={drawerPreselectedTemplate}
        preselectedActivity={drawerPreselectedActivity}
        existingRules={rules}
        allActivities={allActivities}
        availableAttributes={availableAttributes}
        theme={theme}
      />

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

      {auditResult && (
        <AuditReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          auditResult={auditResult}
          rules={rules}
          datasetName={datasetName}
          theme={theme}
        />
      )}

      {/* Forensic Whitelist Curator Modal */}
      <WhitelistCuratorModal
        isOpen={isWhitelistModalOpen}
        onClose={() => setIsWhitelistModalOpen(false)}
        exceptions={whitelistedExceptions}
        onRevokeException={handleRevokeException}
        onAddException={handleAddException}
        theme={theme}
      />

      {/* Baseline Version Commit Snapshot Modal */}
      <VersionCommitModal
        isOpen={isVersionCommitModalOpen}
        onClose={() => setIsVersionCommitModalOpen(false)}
        onCommit={handleCommitVersionSnapshot}
        nextVersionNumber={
          (baselineVersions.length > 0 ? Math.max(...baselineVersions.map((v) => v.versionNumber)) : 0) + 1
        }
        referenceType={referenceType}
        currentRules={rules}
        nodeCount={
          referenceType === 'synthesized_baseline' && synthesizedGraph?.nodes
            ? synthesizedGraph.nodes.length
            : bpmnGraph.nodes.length
        }
        edgeCount={
          referenceType === 'synthesized_baseline' && synthesizedGraph?.edges
            ? synthesizedGraph.edges.length
            : bpmnGraph.edges.length
        }
        whitelistedExceptions={whitelistedExceptions}
        theme={theme}
      />
    </div>
  );
};

export default ConformanceStudio;
