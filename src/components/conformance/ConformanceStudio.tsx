import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
  PanelLeftClose,
  PanelLeft,
  LayoutDashboard,
  BarChart3,
  Maximize2,
  Minimize2,
  Compass,
} from 'lucide-react';

import type {
  ConformanceRule,
  ConformanceAuditResult,
  RuleType,
  CaseAuditRecord,
  RuleViolation,
  WhitelistedException,
  BaselineVersionSnapshot,
  RankedProblemFinding,
} from '../../types/conformance';
import { isRuleActive } from '../../types/conformance';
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
import {
  buildDualPerspectiveCaseRecords,
  computeConformanceOverviewSummary,
  computeRankedProblemFindings,
  extractViolatingDestination,
} from '../../utils/conformanceAnalytics';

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
import { ConformanceOverviewDashboard } from './ConformanceOverviewDashboard';
import { RankedProblemTracker } from './RankedProblemTracker';

export type ConformanceViewMode = 'canvas' | 'overview' | 'problems';
export type PaneLayout = 'split' | 'diagnostics-fullscreen';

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
  onViewRawData?: (caseId?: string) => void;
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

  // Intermediate events
  const intermediateMatches = xml.matchAll(/<(?:\w+:)?(?:intermediateCatchEvent|intermediateThrowEvent)\s+[^>]*?\bid=["']([^"']+)["'][^>]*?(?:name=["']([^"']*)["'])?/gi);
  for (const m of intermediateMatches) {
    nodes.push({ id: m[1], kind: 'event', label: m[2] ? unescape(m[2]) : 'Event', eventSubKind: 'intermediate' });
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
  onViewRawData,
  whitelistedExceptions: propsWhitelistedExceptions,
  onWhitelistedExceptionsChange,
  baselineVersions: propsBaselineVersions,
  onBaselineVersionsChange,
}) => {
  const isDark = theme === 'dark';

  // ---------------------------------------------------------------------------
  // Resizable Conformance Left Sidebar & Slide-over Drawer Hooks
  // ---------------------------------------------------------------------------
  const {
    width: drawerWidth,
    isResizing: isDrawerResizing,
    startResizing: startDrawerResizing,
  } = useResizableWidth('pm_conformance_drawer_width', 640, 380, 960, 'left');

  const {
    width: sidebarWidth,
    isResizing: isSidebarResizing,
    startResizing: startSidebarResizing,
  } = useResizableWidth('kiln:conformance:sidebar-width', 280, 220, 460, 'right');

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kiln:conformance:sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kiln:conformance:sidebar-collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);

  const [viewMode, setViewMode] = useState<ConformanceViewMode>(() => {
    try {
      const saved = localStorage.getItem('kiln:conformance:view-mode');
      if (saved === 'canvas' || saved === 'overview' || saved === 'problems') {
        return saved as ConformanceViewMode;
      }
    } catch {}
    return 'canvas';
  });

  useEffect(() => {
    try {
      localStorage.setItem('kiln:conformance:view-mode', viewMode);
    } catch {}
  }, [viewMode]);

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
  // Feature 33: Canvas Case Inspection & Auto-Whitelist Toast State
  // ---------------------------------------------------------------------------
  const [canvasInspectedCaseId, setCanvasInspectedCaseId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    exceptionId: string;
  }>({
    visible: false,
    message: '',
    exceptionId: '',
  });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (events.length === 0 && !rawCsvContent && (!totalDatasetCases || totalDatasetCases === 0)) return;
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
    [events, rawCsvContent, caseCol, activityCol, timeCol, filterCriteria, onBpmnReplayResult, totalDatasetCases]
  );

  const executeBpmnReplay = useCallback(
    async (xml: string, overrideReferenceType?: 'bpmn' | 'synthesized_baseline') => {
      if (events.length === 0 && !rawCsvContent && (!totalDatasetCases || totalDatasetCases === 0)) return;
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
        const finalRes: BpmnReplayResult = overrideReferenceType
          ? {
              ...res,
              referenceType: overrideReferenceType,
              referenceName:
                overrideReferenceType === 'synthesized_baseline'
                  ? 'Synthesized Baseline Graph'
                  : res.referenceName,
            }
          : res;
        setBpmnReplayResult(finalRes);
        onBpmnReplayResult?.(finalRes);
      } catch (err) {
        console.error('BPMN replay failed:', err);
        setBpmnEvaluationError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsBpmnEvaluating(false);
      }
    },
    [events, rawCsvContent, caseCol, activityCol, timeCol, filterCriteria, onBpmnReplayResult, totalDatasetCases]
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
    } else if (type === 'synthesized_baseline') {
      const currentNodes = synthesizedGraph?.nodes || [];
      const currentEdges = synthesizedGraph?.edges || [];
      if (currentNodes.length > 0) {
        const processName = datasetName ? `${datasetName}_reference_model` : 'Process_Reference_Model';
        const xml = exportGraphToBpmnXml(currentNodes, currentEdges, processName);
        void executeBpmnReplay(xml, 'synthesized_baseline');
      }
    }
  };

  // Cross-pane callbacks
  const handleSelectDeviationEdge = useCallback((source: string, target: string) => {
    const match = bpmnReplayResult?.deviatingEdges.find(
      (e) => e.source === source && e.target === target
    );
    setSelectedDeviationEdge(match ?? { source, target, caseCount: 1, sampleCaseIds: [] });
  }, [bpmnReplayResult]);

  const handleSelectCaseTrace = useCallback((caseId: string) => {
    if (!caseId) {
      setSelectedCaseTrace(null);
      setCanvasInspectedCaseId(null);
      return;
    }
    const caseEvents = events.filter((e) => e.case_id === caseId);
    if (caseEvents.length > 0) {
      setSelectedCaseTrace(caseEvents.map((e) => e.activity));
    } else {
      setSelectedCaseTrace([caseId]);
    }
    setCanvasInspectedCaseId(caseId);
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
  const [hasUnsavedEditorChanges, setHasUnsavedEditorChanges] = useState<boolean>(false);
  useEffect(() => {
    if (viewMode !== 'canvas' && hasUnsavedEditorChanges) {
      setHasUnsavedEditorChanges(false);
    }
  }, [viewMode, hasUnsavedEditorChanges]);
  const [showUnsavedGuardModal, setShowUnsavedGuardModal] = useState<boolean>(false);
  const [discardDraftSignal, setDiscardDraftSignal] = useState<number>(0);
  const [saveDraftSignal, setSaveDraftSignal] = useState<number>(0);
  const [activeDrawer, setActiveDrawer] = useState<'rules' | 'cases' | 'diagnostics' | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [caseRosterFilterRuleId, setCaseRosterFilterRuleId] = useState<string>('all');
  const [investigatingProblem, setInvestigatingProblem] = useState<RankedProblemFinding | null>(null);
  const [investigationNotice, setInvestigationNotice] = useState<string | null>(null);
  const [synthesizedGraph, setSynthesizedGraph] = useState<{ nodes: BpmnLayoutNode[]; edges: BpmnLayoutEdge[] } | null>(null);
  const [drawerPreselectedActivity, setDrawerPreselectedActivity] = useState<string | null>(null);
  const [paneLayout, setPaneLayout] = useState<PaneLayout>('split');
  const [isDrawerMaximized, setIsDrawerMaximized] = useState<boolean>(false);
  const pendingAuditSwitchAfterSaveRef = useRef<boolean>(false);

  useEffect(() => {
    pendingAuditSwitchAfterSaveRef.current = false;
  }, [saveDraftSignal]);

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
      if (graph.nodes.length > 0) {
        const processName = datasetName ? `${datasetName}_reference_model` : 'Process_Reference_Model';
        const xml = exportGraphToBpmnXml(graph.nodes, graph.edges, processName);
        void executeBpmnReplay(xml, 'synthesized_baseline');
      }
    } catch (err) {
      console.error('Baseline synthesis failed:', err);
    }
  }, [events, rules, datasetName, executeBpmnReplay]);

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

  // Executive Overview Summary & Ranked Problem Findings
  const totalCasesCount = useMemo(() => {
    if (totalDatasetCases !== undefined && totalDatasetCases > 0) return totalDatasetCases;
    if (events.length > 0) return new Set(events.map((e) => e.case_id)).size;
    return 0;
  }, [totalDatasetCases, events]);

  const summary = useMemo(() => {
    const baseAuditResult: ConformanceAuditResult = auditResult ?? {
      overallFitness: 1.0,
      overallFitnessScore: 100.0,
      totalCases: totalCasesCount,
      compliantCases: totalCasesCount,
      compliantCasesCount: totalCasesCount,
      nonCompliantCases: 0,
      nonCompliantCasesCount: 0,
      activeRulesCount: rules.filter(isRuleActive).length,
      totalViolations: 0,
      totalViolationsCount: 0,
      ruleResults: [],
      ruleEvaluations: [],
      caseAuditRecords: [],
      caseRecords: [],
      warnings: [],
    };
    return computeConformanceOverviewSummary(baseAuditResult, events, rules, whitelistedExceptions);
  }, [auditResult, events, rules, whitelistedExceptions, totalCasesCount]);

  // Unified Dual-Perspective Case Records for Case Audit Roster & Forensic Inspector
  const effectiveCaseRecords = useMemo<CaseAuditRecord[]>(() => {
    return buildDualPerspectiveCaseRecords({
      events,
      auditResult,
      bpmnReplayResult,
      referenceType,
      whitelistedExceptions,
    });
  }, [auditResult, bpmnReplayResult, events, referenceType, whitelistedExceptions]);

  const rankedProblems = useMemo(() => {
    if (!auditResult && !bpmnReplayResult) return [];
    const baseAuditResult: ConformanceAuditResult = auditResult ?? {
      overallFitness: 1.0,
      overallFitnessScore: 100.0,
      totalCases: totalCasesCount,
      compliantCases: totalCasesCount,
      compliantCasesCount: totalCasesCount,
      nonCompliantCases: 0,
      nonCompliantCasesCount: 0,
      activeRulesCount: rules.filter(isRuleActive).length,
      totalViolations: 0,
      totalViolationsCount: 0,
      ruleResults: [],
      ruleEvaluations: [],
      caseAuditRecords: [],
      caseRecords: [],
      warnings: [],
    };
    return computeRankedProblemFindings(baseAuditResult, events, rules, whitelistedExceptions, {
      bpmnReplayResult,
    });
  }, [auditResult, events, rules, whitelistedExceptions, totalCasesCount, bpmnReplayResult]);

  const handleLocateOnCanvas = useCallback(
    (sourceActivity?: string, targetActivity?: string) => {
      setViewMode('canvas');
      setActiveDrawer(null);

      if (sourceActivity && targetActivity) {
        setSelectedDeviationEdge({
          source: sourceActivity,
          target: targetActivity,
          caseCount: 1,
          sampleCaseIds: [],
        });
      } else if (sourceActivity) {
        setSelectedCaseTrace([sourceActivity]);
      }
    },
    []
  );

  const handleViewCases = useCallback(
    (_caseIds: string[]) => {
      setCaseRosterFilterRuleId('all');
      setActiveDrawer('cases');
      setViewMode('canvas');
    },
    []
  );

  const handleInvestigateFinding = useCallback(
    (finding: RankedProblemFinding) => {
      setInvestigatingProblem(finding);
      setInvestigationNotice(null);

      // Case A: Model Alignment finding (BPMN / Golden Variant deviations lack a ruleId).
      // Declarative rules always carry a valid ruleId and must route to Case Audit Roster ('cases').
      const isModelAlignment =
        !finding.ruleId ||
        ((referenceType === 'bpmn' || referenceType === 'golden_variant') && !finding.ruleId);

      if (isModelAlignment) {
        setViewMode('canvas');
        setActiveDrawer('diagnostics');

        // Focus canvas edge if source & target exist
        if (finding.sourceActivity && finding.targetActivity) {
          setSelectedDeviationEdge({
            source: finding.sourceActivity,
            target: finding.targetActivity,
            caseCount: finding.affectedCaseCount,
            sampleCaseIds: finding.affectedCaseIds,
          });
        } else if (finding.sourceActivity || finding.id.startsWith('bpmn_unmapped_')) {
          // Unmapped activity: show alert banner and focus canvas trace if available
          if (finding.sourceActivity) {
            setSelectedCaseTrace([finding.sourceActivity]);
          }
          setInvestigationNotice(
            `Investigation: Activity '${finding.sourceActivity || finding.title}' is an unmapped procedure outside the Graph Baseline diagram. Note that SOP Business Rules are evaluated independently — check the case drawer for execution details.`
          );
        }
      } else {
        // Case B: SOP Declarative Rule finding
        setViewMode('canvas');
        setActiveDrawer('cases');
        setCaseRosterFilterRuleId(finding.ruleId || 'all');
        let resolvedTarget = finding.targetActivity;
        if (finding.ruleId) {
          const targetCounts = new Map<string, number>();
          for (const rec of effectiveCaseRecords) {
            for (const v of rec.violations || []) {
              if (v.ruleId === finding.ruleId) {
                const dest = extractViolatingDestination(v);
                if (dest) {
                  targetCounts.set(dest, (targetCounts.get(dest) || 0) + 1);
                }
              }
            }
          }
          if (targetCounts.size > 0) {
            const topTarget = Array.from(targetCounts.entries()).sort(
              (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
            )[0][0];
            if (topTarget) {
              resolvedTarget = topTarget;
            }
          }
        }
        if (finding.sourceActivity && resolvedTarget) {
          setSelectedDeviationEdge({
            source: finding.sourceActivity,
            target: resolvedTarget,
            caseCount: finding.affectedCaseCount,
            sampleCaseIds: finding.affectedCaseIds,
          });
        } else if (finding.sourceActivity) {
          setSelectedCaseTrace([finding.sourceActivity]);
        }
      }
    },
    [referenceType, effectiveCaseRecords]
  );

  const canvasInspectedActivities = useMemo<string[] | null>(() => {
    if (!canvasInspectedCaseId) return null;
    const list = events.filter((e) => e.case_id === canvasInspectedCaseId);
    list.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return list.map((e) => e.activity);
  }, [canvasInspectedCaseId, events]);

  const canvasInspectedViolationsCount = useMemo(() => {
    if (!canvasInspectedCaseId) return 0;
    const rec = effectiveCaseRecords.find(
      (c) => c.caseId === canvasInspectedCaseId
    );
    return rec?.violations?.length || 0;
  }, [canvasInspectedCaseId, effectiveCaseRecords]);

  const executeEvaluation = useCallback(
    async (customExceptions?: WhitelistedException[]) => {
      if (events.length === 0 || rules.length === 0) {
        setInternalResult(null);
        setEvaluationError(null);
        return;
      }
      setInternalLoading(true);
      setEvaluationError(null);
      try {
        const excToUse = customExceptions !== undefined ? customExceptions : whitelistedExceptions;
        const result = await evaluateConformance(events, rules, undefined, excToUse);
        setInternalResult(result);
      } catch (err) {
        console.error('Conformance evaluation failed:', err);
        setEvaluationError(err instanceof Error ? err.message : String(err));
      } finally {
        setInternalLoading(false);
      }
    },
    [events, rules, whitelistedExceptions]
  );

  useEffect(() => {
    if (externalAuditResult === undefined && referenceType === 'rules') {
      executeEvaluation();
    }
  }, [events, rules, externalAuditResult, executeEvaluation, referenceType, whitelistedExceptions]);

  // ---------------------------------------------------------------------------
  // Whitelist & Baseline Version Handlers
  // ---------------------------------------------------------------------------
  const handleAutoWhitelistViolation = useCallback(
    (target: {
      caseId?: string;
      ruleId?: string;
      sourceActivity?: string;
      targetActivity?: string;
      description?: string;
    }) => {
      const exceptionId = `exc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isDeviation = Boolean(target.sourceActivity && target.targetActivity);
      const isRule = Boolean(target.ruleId);
      const newExc: WhitelistedException = {
        id: exceptionId,
        type: isDeviation ? 'deviation' : isRule ? 'rule' : 'case',
        caseId: target.caseId,
        ruleId: target.ruleId,
        sourceActivity: target.sourceActivity,
        targetActivity: target.targetActivity,
        reason:
          target.description ||
          `Auto-whitelisted exception for ${target.ruleId || target.sourceActivity || target.caseId || 'violation'}`,
        approvedBy: 'Lead Auditor',
        approvedAt: new Date().toISOString(),
      };

      const next = [newExc, ...whitelistedExceptions];
      updateWhitelistedExceptions(next);
      void executeEvaluation(next);

      setToast({
        visible: true,
        message: target.caseId
          ? `Violation whitelisted for Case ${target.caseId}`
          : `Rule exception whitelisted globally`,
        exceptionId,
      });

      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setToast((prev) => ({ ...prev, visible: false }));
        toastTimerRef.current = null;
      }, 5000);
    },
    [whitelistedExceptions, updateWhitelistedExceptions, executeEvaluation]
  );

  const handleUndoWhitelist = useCallback(
    (exceptionId: string) => {
      const next = whitelistedExceptions.filter((e) => e.id !== exceptionId);
      updateWhitelistedExceptions(next);
      void executeEvaluation(next);
      setToast((prev) => ({ ...prev, visible: false }));
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    },
    [whitelistedExceptions, updateWhitelistedExceptions, executeEvaluation]
  );

  // Local draft adoption runs directly inside ReferenceModelCanvas (promoteTemporaryCaseNodeInDraft)
  // so no premature parent baseline mutation or replay occurs until Save & Re-Audit.
  const handleAdoptActivityToBaseline = useCallback((_activityName: string) => {}, []);

  const handleRevokeException = useCallback(
    (id: string) => {
      const next = whitelistedExceptions.filter((e) => e.id !== id);
      updateWhitelistedExceptions(next);
      void executeEvaluation(next);
    },
    [whitelistedExceptions, updateWhitelistedExceptions, executeEvaluation]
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
      void executeEvaluation(next);
    },
    [whitelistedExceptions, updateWhitelistedExceptions, executeEvaluation]
  );

  const handleWhitelistFinding = useCallback(
    (finding: RankedProblemFinding) => {
      handleAutoWhitelistViolation({
        ruleId: finding.ruleId,
        sourceActivity: finding.sourceActivity,
        targetActivity: finding.targetActivity,
        description: finding.title,
      });
    },
    [handleAutoWhitelistViolation]
  );

  const handleWhitelistCase = useCallback(
    (caseId: string) => {
      if (whitelistedExceptions.some((e) => e.type === 'case' && e.caseId === caseId)) return;
      handleAutoWhitelistViolation({
        caseId,
        description: `Forensic audit case exemption granted from audit roster for Case ${caseId}`,
      });
    },
    [whitelistedExceptions, handleAutoWhitelistViolation]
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
      void executeEvaluation();
      if (currentNodes.length > 0) {
        try {
          const processName = datasetName ? `${datasetName}_reference_model` : 'Process_Reference_Model';
          const xml = exportGraphToBpmnXml(currentNodes, currentEdges, processName);
          void executeBpmnReplay(xml, 'synthesized_baseline');
        } catch (err) {
          console.warn('Replay for integrated baseline failed:', err);
        }
      }
    },
    [referenceType, synthesizedGraph, bpmnGraph, executeEvaluation, datasetName, executeBpmnReplay]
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
    setCanvasInspectedCaseId(caseId);
    if (bpmnReplayResult) {
      const devEdge = bpmnReplayResult.deviatingEdges.find((e) =>
        e.sampleCaseIds.includes(caseId)
      );
      if (devEdge) setSelectedDeviationEdge(devEdge);
    }
  };
  const handleCloseInspector = () => setInspectingCaseId(null);

  const inspectingCaseRecord = useMemo<CaseAuditRecord | null>(() => {
    if (!inspectingCaseId) return null;
    return effectiveCaseRecords.find((c) => c.caseId === inspectingCaseId) || null;
  }, [inspectingCaseId, effectiveCaseRecords]);

  const inspectingCaseEvents = useMemo<EventRecord[]>(() => {
    if (!inspectingCaseId) return [];
    return events.filter((e) => e.case_id === inspectingCaseId);
  }, [inspectingCaseId, events]);

  // ---------------------------------------------------------------------------
  // Render: Empty Log (only when not on clean slate welcome hub)
  // ---------------------------------------------------------------------------
  if (events.length === 0 && !rawCsvContent && (!totalDatasetCases || totalDatasetCases === 0) && (referenceType !== 'rules' || rules.length > 0 || synthesizedGraph)) {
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
  const isZeroBaselineCleanSlate = referenceType === 'rules' && rules.length === 0 && !synthesizedGraph;
  const isCanvasSplitView = !isZeroBaselineCleanSlate && viewMode === 'canvas';
  const isRightPaneMaximized =
    !isDrawerOpen &&
    activeDrawer !== null &&
    (isDrawerMaximized || paneLayout === 'diagnostics-fullscreen');

  const topKpiStrip = (
    <div
      className={`flex flex-wrap items-center gap-3 sm:gap-4 px-3.5 py-1.5 rounded-2xl border shadow-lg backdrop-blur-md transition-all ${
        isDark
          ? 'bg-slate-900/90 border-slate-800/80 text-slate-100'
          : 'bg-white/90 border-slate-200/80 text-slate-800'
      }`}
    >
      {/* KPI 1: Model Alignment Fitness */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
        <div>
          <div className="text-[9px] uppercase font-bold tracking-wider text-slate-400 leading-tight">
            Model Fitness
          </div>
          <div className="text-xs sm:text-sm font-black tracking-tight text-blue-600 dark:text-blue-400">
            {bpmnReplayResult
              ? `${Math.round(bpmnReplayResult.overallFitness * 100)}%`
              : auditResult
              ? `${Math.round(auditResult.overallFitness * 100)}%`
              : '100%'}
          </div>
        </div>
      </div>

      <div className="h-5 w-px bg-slate-200 dark:bg-slate-800" />

      {/* KPI 2: Rule Compliance Score */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <div>
          <div className="text-[9px] uppercase font-bold tracking-wider text-slate-400 leading-tight">
            Rule Compliance
          </div>
          <div className="text-xs sm:text-sm font-black tracking-tight text-emerald-600 dark:text-emerald-400">
            {auditResult && auditResult.totalCases > 0
              ? `${Math.round((auditResult.compliantCases / auditResult.totalCases) * 100)}%`
              : '100%'}
          </div>
        </div>
      </div>

      <div className="h-5 w-px bg-slate-200 dark:bg-slate-800" />

      {/* KPI 3: Strict Compliant Cases */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
        <div>
          <div className="text-[9px] uppercase font-bold tracking-wider text-slate-400 leading-tight">
            Compliant Cases
          </div>
          <div className="text-xs sm:text-sm font-bold tracking-tight text-slate-700 dark:text-slate-300">
            {effectiveCaseRecords.length > 0
              ? `${effectiveCaseRecords.filter((c) => c.isCompliant).length} / ${effectiveCaseRecords.length}`
              : auditResult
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
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800" />
          <button
            type="button"
            onClick={() => setActiveDrawer('rules')}
            className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 text-[10px] font-bold flex items-center gap-1 hover:bg-rose-500/25 cursor-pointer shrink-0"
          >
            <AlertTriangle className="w-3 h-3" />
            {conflictWarnings.length} Conflict{conflictWarnings.length > 1 ? 's' : ''}
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 select-none">
      {/* ── Top Unified Command Bar (Minimal Consolidated Header) ───────────── */}
      <header
        className={`px-4 sm:px-6 py-2 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 z-30 transition-colors ${
          isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        {/* Left: Sidebar Toggle, Model Identity Chip & Viewport Switcher */}
        <div className="flex items-center gap-2.5">
          {/* Sidebar Toggle Button */}
          <button
            type="button"
            onClick={toggleSidebar}
            title={isSidebarCollapsed ? 'Expand Conformance Studio Navigation Sidebar' : 'Collapse Sidebar'}
            aria-label={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className={`p-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              isDark
                ? 'border-slate-800 bg-slate-800/80 hover:bg-slate-700 text-slate-300'
                : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            {isSidebarCollapsed ? (
              <PanelLeft className="w-4 h-4 text-cyan-400" />
            ) : (
              <PanelLeftClose className="w-4 h-4 text-cyan-400" />
            )}
          </button>

          {/* Active Model Identity Chip */}
          <div
            className={`hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
            title={`Active Reference Model: ${activeModelTitle}`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold truncate max-w-[160px]">{activeModelTitle}</span>
            <button
              type="button"
              onClick={() => setIsOnboardingOpen(true)}
              className="ml-1 text-[11px] font-bold text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer underline"
              title="Change or reconfigure reference model"
            >
              Change
            </button>
          </div>

          {/* Segmented View Switcher Control */}
          <div
            className={`p-0.5 rounded-xl border flex items-center ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode('canvas')}
              title="Reference Model Canvas View"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                viewMode === 'canvas'
                  ? isDark
                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Canvas</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              title="Executive Conformance Overview Dashboard"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                viewMode === 'overview'
                  ? isDark
                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('problems')}
              title="Ranked Problem & Urgency Tracker"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                viewMode === 'problems'
                  ? isDark
                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                    : 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              <span>Problems</span>
              {rankedProblems.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400">
                  {rankedProblems.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Right: Mode Toggle (Audit vs Editor), Baseline Version, Add Rule, Print PDF */}
        <div className="flex items-center gap-2">
          {viewMode === 'canvas' && (
            <div className="flex items-center gap-1.5 mr-1">
              <span
                className={`hidden xl:inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                  canvasMode === 'editor'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-300'
                    : isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                {canvasMode === 'editor' ? 'Editing Baseline Draft' : 'Read-Only Inspection'}
              </span>
              <div
                className={`p-0.5 rounded-xl border flex items-center ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (canvasMode === 'editor' && hasUnsavedEditorChanges) {
                      setShowUnsavedGuardModal(true);
                    } else {
                      setCanvasMode('audit');
                    }
                  }}
                  title="Read-only audit mode with compliance overlays"
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1 ${
                    canvasMode === 'audit'
                      ? isDark
                        ? 'bg-slate-800 text-sky-400 shadow-sm'
                        : 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Audit View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasMode('editor')}
                  title="Model editor mode for baseline graph and visual rule editing"
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1 ${
                    canvasMode === 'editor'
                      ? isDark
                        ? 'bg-slate-800 text-sky-400 shadow-sm'
                        : 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Model Editor</span>
                </button>
              </div>
            </div>
          )}

          {/* Baseline Version Chip */}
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

          {/* Add Rule Button */}
          <button
            type="button"
            onClick={() => handleOpenCreateRule()}
            title="Create a new declarative SOP rule"
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-xs cursor-pointer transition-colors flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Add Rule</span>
          </button>

          {/* Export PDF Report Button */}
          {auditResult && (
            <button
              type="button"
              onClick={() => setIsReportModalOpen(true)}
              className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title="Export Conformance PDF Audit Report"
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
        <div className="flex-1 flex flex-row h-full overflow-hidden relative">
          {/* ── Unified Left Navigation Sidebar (Resizable & Collapsible) ──── */}
          {isSidebarCollapsed ? (
            <aside
              style={{ width: 56 }}
              aria-label="Conformance Navigation Collapsed Sidebar"
              className={`shrink-0 border-r flex flex-col items-center py-4 space-y-4 z-20 select-none ${
                isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              {/* Overview Dashboard Icon */}
              <button
                type="button"
                onClick={() => setViewMode('overview')}
                title="Executive Overview Dashboard"
                className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                  viewMode === 'overview'
                    ? isDark
                      ? 'bg-cyan-500/20 text-cyan-400'
                      : 'bg-blue-50 text-blue-600'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>

              {/* Problems Icon */}
              <button
                type="button"
                onClick={() => setViewMode('problems')}
                title={`Ranked Problem Findings (${rankedProblems.length})`}
                className={`p-2.5 rounded-xl transition-colors relative cursor-pointer ${
                  viewMode === 'problems'
                    ? isDark
                      ? 'bg-rose-500/20 text-rose-400'
                      : 'bg-rose-50 text-rose-600'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                {rankedProblems.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5" />
                )}
              </button>

              <div className="w-6 h-px bg-slate-800 my-1" />

              {/* Canvas / Rules Matrix Icon */}
              <button
                type="button"
                onClick={() => {
                  setViewMode('canvas');
                  setActiveDrawer('rules');
                }}
                title={`SOP Rules Matrix (${rules.length})`}
                className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                  activeDrawer === 'rules' && viewMode === 'canvas'
                    ? isDark
                      ? 'bg-blue-500/20 text-blue-400'
                      : 'bg-blue-50 text-blue-600'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 text-blue-400" />
              </button>

              {/* Case Audit Roster Icon */}
              <button
                type="button"
                onClick={() => {
                  setCaseRosterFilterRuleId('all');
                  setInvestigatingProblem(null);
                  setInvestigationNotice(null);
                  setViewMode('canvas');
                  setActiveDrawer('cases');
                }}
                title={`Case Audit Roster (${summary.totalCases} cases)`}
                className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                  activeDrawer === 'cases' && viewMode === 'canvas'
                    ? isDark
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-emerald-50 text-emerald-600'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Users className="w-4 h-4 text-emerald-400" />
              </button>

              <div className="w-6 h-px bg-slate-800 my-1" />

              {/* Curated Whitelist Icon */}
              <button
                type="button"
                onClick={() => setIsWhitelistModalOpen(true)}
                title={`Curated Whitelist Exceptions (${whitelistedExceptions.length})`}
                className="p-2.5 rounded-xl text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-amber-500" />
              </button>

              {/* PDF Audit Report Icon */}
              {auditResult && (
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(true)}
                  title="Print Conformance PDF Audit Report"
                  className="p-2.5 rounded-xl text-slate-400 hover:text-blue-400 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-blue-500" />
                </button>
              )}
            </aside>
          ) : (
            <aside
              style={{ width: sidebarWidth }}
              aria-label="Conformance Navigation Sidebar"
              className={`shrink-0 border-r flex flex-col justify-between transition-all duration-150 z-20 relative select-none ${
                isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              {/* Drag handle on right edge */}
              <div
                onMouseDown={startSidebarResizing}
                className={`absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-30 group hover:bg-cyan-500/40 transition-colors ${
                  isSidebarResizing ? 'bg-cyan-500' : 'bg-transparent'
                }`}
                title="Drag to resize navigation sidebar"
              >
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 rounded bg-slate-400 dark:bg-slate-600 group-hover:bg-cyan-400 transition-colors" />
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-6">
                {/* Subheader 1: Analytics & Dashboard */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Analytics &amp; Dashboard</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewMode('overview')}
                    title="View executive compliance KPIs, SVG donut gauge, and category breakdown"
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      viewMode === 'overview'
                        ? isDark
                          ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-xs'
                          : 'bg-blue-50 text-blue-700 border border-blue-200 shadow-xs'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-cyan-400" />
                      <span>Overview Dashboard</span>
                    </div>
                    <span className="text-[10px] opacity-75 font-mono">{summary.caseComplianceRate.toFixed(0)}%</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('problems')}
                    title="Inspect prioritized compliance problems sorted by Composite Impact Score"
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      viewMode === 'problems'
                        ? isDark
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-xs'
                          : 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500" />
                      <span>Problem Findings</span>
                    </div>
                    {rankedProblems.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400">
                        {rankedProblems.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Subheader 2: SOP Standards & Rules */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
                    <span>SOP Standards &amp; Rules</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('canvas');
                      setActiveDrawer('rules');
                    }}
                    title="Open SOP Declarative Rules Matrix drawer"
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      activeDrawer === 'rules' && viewMode === 'canvas'
                        ? isDark
                          ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-blue-400" />
                      <span>SOP Rules Matrix</span>
                    </div>
                    <span className="text-[10px] opacity-75 font-mono">{rules.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenCreateRule()}
                    title="Add a new declarative SOP rule"
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:bg-slate-800/60 hover:text-cyan-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-blue-600'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Add New Rule</span>
                  </button>

                  {conflictWarnings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('canvas');
                        setActiveDrawer('rules');
                      }}
                      className="w-full px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 border border-rose-500/25 text-rose-400 flex items-center justify-between hover:bg-rose-500/20 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3 h-3 text-rose-500" />
                        <span>Contradiction Warning</span>
                      </div>
                      <span>{conflictWarnings.length}</span>
                    </button>
                  )}
                </div>

                {/* Subheader 3: Case Investigation */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Case Investigation</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCaseRosterFilterRuleId('all');
                      setInvestigatingProblem(null);
                      setInvestigationNotice(null);
                      setViewMode('canvas');
                      setActiveDrawer('cases');
                    }}
                    title="Open Case Audit Roster to inspect individual case traces"
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      activeDrawer === 'cases' && viewMode === 'canvas'
                        ? isDark
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-400" />
                      <span>Case Audit Roster</span>
                    </div>
                    <span className="text-[10px] opacity-75 font-mono">{summary.totalCases}</span>
                  </button>

                  {(referenceType === 'golden_variant' || referenceType === 'bpmn' || bpmnReplayResult) && (
                    <button
                      type="button"
                      onClick={() => {
                        setInvestigatingProblem(null);
                        setInvestigationNotice(null);
                        setViewMode('canvas');
                        setActiveDrawer('diagnostics');
                      }}
                      title="Open Model Alignment Diagnostics drawer"
                      className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        activeDrawer === 'diagnostics' && viewMode === 'canvas'
                          ? isDark
                            ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          : isDark
                          ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 text-indigo-400" />
                        <span>Model Alignment Diagnostics</span>
                      </div>
                    </button>
                  )}
                </div>

                {/* Subheader 4: Governance & Export */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Governance &amp; Export</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsVersionCommitModalOpen(true)}
                    title="Commit current baseline model state into an audited version snapshot"
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-indigo-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <GitCommit className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Commit Version</span>
                    </div>
                    <span className="text-[10px] font-mono text-indigo-400">v{currentVersionNumber}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsWhitelistModalOpen(true)}
                    title="Manage whitelisted process deviation exceptions"
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-amber-300'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-amber-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                      <span>Curated Whitelist</span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-400">{whitelistedExceptions.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSynthesizeBaseline}
                    title="Synthesize baseline model from 100% compliant cohort"
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-cyan-300'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-blue-600'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Synthesize Baseline</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportBpmnXml}
                    title="Export reference model as OMG BPMN 2.0 XML"
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-300 hover:bg-slate-800/80 hover:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-indigo-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Export BPMN 2.0</span>
                  </button>

                  {auditResult && (
                    <button
                      type="button"
                      onClick={() => setIsReportModalOpen(true)}
                      title="Print formal PDF Conformance Audit Report"
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                        isDark
                          ? 'text-slate-300 hover:bg-slate-800/80 hover:text-blue-300'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-blue-700'
                      }`}
                    >
                      <Printer className="w-3.5 h-3.5 text-blue-400" />
                      <span>Print Audit Report</span>
                    </button>
                  )}
                </div>
              </div>
            </aside>
          )}

          {/* ── Main Viewport Content Area ───────────────────────────────────── */}
          <div className="flex-1 relative h-full w-full overflow-hidden flex flex-col">
            {viewMode === 'overview' && (
              <ConformanceOverviewDashboard
                summary={summary}
                onNavigateToProblems={() => setViewMode('problems')}
                onNavigateToCanvas={() => setViewMode('canvas')}
                theme={theme}
              />
            )}

            {viewMode === 'problems' && (
              <RankedProblemTracker
                findings={rankedProblems}
                totalCases={summary.totalCases}
                onInvestigateFinding={handleInvestigateFinding}
                onLocateOnCanvas={handleLocateOnCanvas}
                onViewCases={handleViewCases}
                onWhitelistFinding={handleWhitelistFinding}
                theme={theme}
              />
            )}

            {viewMode === 'canvas' && (
              <div className="relative flex-1 w-full h-full overflow-hidden flex flex-row">
                {/* Left Split-Pane: Reference Model Canvas & In-Canvas Alerts */}
                <div
                  className={
                    isRightPaneMaximized
                      ? 'hidden'
                      : 'relative flex-1 min-w-0 h-full overflow-hidden'
                  }
                >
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

                  {/* Floating Canvas Investigation Notice (for unmapped activities outside diagram) */}
                  {investigationNotice && (
                    <div
                      role="status"
                      className="absolute top-18 left-6 right-6 z-30 p-3 rounded-xl border bg-slate-900/95 dark:bg-slate-900/95 border-cyan-500/40 text-cyan-200 flex items-center justify-between text-xs backdrop-blur-md shadow-xl max-w-xl mx-auto"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Compass className="w-4 h-4 shrink-0 text-cyan-400" />
                        <span className="break-words leading-relaxed">{investigationNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInvestigationNotice(null)}
                        className="p-1 rounded-lg hover:bg-cyan-500/20 text-cyan-400 transition-colors cursor-pointer shrink-0 ml-2"
                        aria-label="Dismiss notice"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Reference Flow Canvas */}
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
                      topLeftHud={topKpiStrip}
                      onSaveValidationFailed={() => {
                        pendingAuditSwitchAfterSaveRef.current = false;
                      }}
                      onSaveModel={async (nodes, edges) => {
                        const shouldSwitchToAudit = pendingAuditSwitchAfterSaveRef.current;
                        pendingAuditSwitchAfterSaveRef.current = false;
                        setSynthesizedGraph({ nodes, edges });
                        if (referenceType !== 'synthesized_baseline') {
                          setReferenceType('synthesized_baseline');
                        }
                        setHasUnsavedEditorChanges(false);
                        setShowUnsavedGuardModal(false);
                        if (nodes.length > 0) {
                          try {
                            const processName = datasetName ? `${datasetName}_reference_model` : 'Process_Reference_Model';
                            const xml = exportGraphToBpmnXml(nodes, edges, processName);
                            await executeBpmnReplay(xml, 'synthesized_baseline');
                          } catch (err) {
                            console.warn('Replay for saved baseline failed:', err);
                          }
                        }
                        void executeEvaluation();
                        if (shouldSwitchToAudit) {
                          setCanvasMode('audit');
                        }
                      }}
                      rules={rules}
                      auditResult={auditResult}
                      onNodeRuleClick={handleNodeRuleClick}
                      onAttachRuleToNode={
                        canvasMode === 'editor'
                          ? (act) => {
                              setDrawerPreselectedActivity(act);
                              handleOpenCreateRule();
                            }
                          : undefined
                      }
                      onSaveRule={canvasMode === 'editor' ? handleSaveRule : undefined}
                      onDeleteRule={canvasMode === 'editor' ? handleDeleteRule : undefined}
                      onIntegrateToBaseline={canvasMode === 'editor' ? handleIntegrateDeviationToBaseline : undefined}
                      allActivities={allActivities}
                      onOpenOnboarding={() => setIsOnboardingOpen(true)}
                      onSwitchToEditor={() => setCanvasMode('editor')}
                      inspectedCaseId={canvasInspectedCaseId}
                      inspectedCaseActivities={canvasInspectedActivities}
                      inspectedCaseViolationsCount={canvasInspectedViolationsCount}
                      onExitInspection={() => setCanvasInspectedCaseId(null)}
                      onAdoptActivityToBaseline={canvasMode === 'editor' ? handleAdoptActivityToBaseline : undefined}
                      onOpenTraceModal={() => {
                        if (canvasInspectedCaseId) {
                          setInspectingCaseId(canvasInspectedCaseId);
                        }
                      }}
                      onDirtyChange={setHasUnsavedEditorChanges}
                      discardDraftSignal={discardDraftSignal}
                      saveDraftSignal={saveDraftSignal}
                    />
                  </div>
                </div>

                {/* Right Split-Pane: RuleBuilderDrawer (Priority) or Active Diagnostics/Roster/Rules Drawer */}
                {isDrawerOpen ? (
                  <div
                    style={{ width: `${Math.min(Math.max(drawerWidth, 440), 620)}px` }}
                    className="relative h-full shrink-0 max-w-[55vw] flex flex-col bg-white/95 dark:bg-slate-900/95 shadow-2xl z-30"
                  >
                    <div
                      onMouseDown={startDrawerResizing}
                      className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 group hover:bg-indigo-500/40 transition-colors ${
                        isDrawerResizing ? 'bg-indigo-500' : 'bg-transparent'
                      }`}
                      title="Drag to resize drawer"
                    >
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 rounded bg-slate-300 dark:bg-slate-600 group-hover:bg-indigo-500 transition-colors" />
                    </div>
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
                      layoutMode="split"
                      showBackdrop={false}
                    />
                  </div>
                ) : activeDrawer ? (
                  <div
                    style={isRightPaneMaximized ? undefined : { width: `${drawerWidth}px` }}
                    className={
                      isRightPaneMaximized
                        ? 'relative flex-1 min-w-0 w-full h-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col'
                        : 'relative h-full shrink-0 max-w-[75vw] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col'
                    }
                  >
            {/* Splitter resize handle on left border (hidden when maximized) */}
            {!(isDrawerMaximized || paneLayout === 'diagnostics-fullscreen') && (
              <div
                onMouseDown={startDrawerResizing}
                className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 group hover:bg-indigo-500/40 transition-colors ${
                  isDrawerResizing ? 'bg-indigo-500' : 'bg-transparent'
                }`}
                title="Drag to resize drawer"
              >
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 rounded bg-slate-300 dark:bg-slate-600 group-hover:bg-indigo-500 transition-colors" />
              </div>
            )}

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
                {!investigatingProblem && caseRosterFilterRuleId !== 'all' && (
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
                    const next = !isDrawerMaximized;
                    setIsDrawerMaximized(next);
                    setPaneLayout(next ? 'diagnostics-fullscreen' : 'split');
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  title={isDrawerMaximized || paneLayout === 'diagnostics-fullscreen' ? 'Restore drawer size' : 'Maximize drawer'}
                  aria-label={isDrawerMaximized || paneLayout === 'diagnostics-fullscreen' ? 'Restore drawer size' : 'Maximize drawer'}
                >
                  {isDrawerMaximized || paneLayout === 'diagnostics-fullscreen' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawer(null);
                    setCaseRosterFilterRuleId('all');
                    setInvestigatingProblem(null);
                    setInvestigationNotice(null);
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  aria-label="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Active Contextual Investigation Banner */}
            {investigatingProblem && (
              <div className="mx-4 mt-3 p-2.5 px-3 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between text-xs text-cyan-300 shrink-0">
                <div className="flex items-center gap-2 overflow-hidden">
                  <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="font-semibold truncate">Investigation: {investigatingProblem.title}</span>
                  <span className="text-[11px] text-slate-400 font-mono shrink-0">
                    ({investigatingProblem.affectedCaseCount} cases)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInvestigatingProblem(null);
                    setInvestigationNotice(null);
                    setCaseRosterFilterRuleId('all');
                  }}
                  className="text-[11px] font-semibold text-cyan-400 hover:underline cursor-pointer shrink-0 ml-2"
                >
                  Reset Filter
                </button>
              </div>
            )}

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
                    investigatingProblem
                      ? (() => {
                          const allowedSet = new Set(investigatingProblem.affectedCaseIds);
                          return effectiveCaseRecords.filter((c) =>
                            allowedSet.has(c.caseId)
                          );
                        })()
                      : caseRosterFilterRuleId !== 'all'
                      ? effectiveCaseRecords.filter(
                          (c) =>
                            c.violations.some((v: RuleViolation) => v.ruleId === caseRosterFilterRuleId) ||
                            Boolean(c.violatedRuleIds?.includes(caseRosterFilterRuleId))
                        )
                      : effectiveCaseRecords
                  }
                  rules={rules}
                  onInspectTrace={handleInspectTrace}
                  onWhitelistCase={handleWhitelistCase}
                  onInspectOnCanvas={(caseId) => {
                    setCanvasInspectedCaseId(caseId);
                    setViewMode('canvas');
                    setActiveDrawer(null);
                  }}
                  onWhitelistViolation={(caseId, violation) => {
                    handleAutoWhitelistViolation({
                      caseId,
                      ruleId: violation.ruleId,
                      sourceActivity: violation.sourceActivity,
                      targetActivity: violation.targetActivity,
                      description: violation.description,
                    });
                  }}
                  isLoading={isLoading}
                  theme={theme}
                  datasetName={datasetName}
                />
              )}

              {activeDrawer === 'diagnostics' && (
                <div className="space-y-4">
                  <BpmnReplayDashboard
                    replayResult={bpmnReplayResult}
                    bpmnParseResult={bpmnParseResult}
                    sopAuditResult={auditResult}
                    onRunReplay={handleRunBpmnReplay}
                    isEvaluating={isBpmnEvaluating}
                    onSelectDeviationEdge={handleSelectDeviationEdge}
                    onFocusDeviatingEdge={onFocusDeviatingEdge}
                    onSelectCaseTrace={handleSelectCaseTrace}
                    onInspectCaseTrace={handleSelectCaseTrace}
                    onInspectRawData={onViewRawData}
                    onSelectGateway={handleSelectGateway}
                    initialTab={investigatingProblem ? 'roster' : undefined}
                    filterCaseIds={investigatingProblem ? investigatingProblem.affectedCaseIds : null}
                    theme={theme}
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
      )}
    </div>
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

      {!isCanvasSplitView && (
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
          layoutMode="overlay"
          showBackdrop={false}
        />
      )}

      <CaseTraceInspectorModal
        isOpen={inspectingCaseId !== null}
        onClose={handleCloseInspector}
        caseId={inspectingCaseId}
        caseRecord={inspectingCaseRecord}
        events={events}
        caseEvents={inspectingCaseEvents}
        rules={rules}
        theme={theme}
        onInspectOnCanvas={(caseId) => {
          setCanvasInspectedCaseId(caseId);
          setViewMode('canvas');
          setActiveDrawer(null);
        }}
        onViewRawData={onViewRawData}
        onWhitelistViolation={(caseId, violation) => {
          handleAutoWhitelistViolation({
            caseId,
            ruleId: violation.ruleId,
            sourceActivity: violation.sourceActivity,
            targetActivity: violation.targetActivity,
            description: violation.description,
          });
        }}
      />

      {auditResult && (
        <AuditReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          auditResult={auditResult}
          dualPerspectiveCases={effectiveCaseRecords}
          rules={rules}
          rankedProblems={rankedProblems}
          datasetName={datasetName}
          theme={theme}
        />
      )}

      {/* Unsaved Model Editor Changes Confirmation Modal */}
      {showUnsavedGuardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Unsaved Model Editor Changes</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  You have unsaved edits to the Graph Baseline draft. Save &amp; Re-Audit before switching back to Audit View, or discard your draft changes.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  pendingAuditSwitchAfterSaveRef.current = false;
                  setShowUnsavedGuardModal(false);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Stay in Editor
              </button>
              <button
                type="button"
                onClick={() => {
                  pendingAuditSwitchAfterSaveRef.current = false;
                  setDiscardDraftSignal((n) => n + 1);
                  setHasUnsavedEditorChanges(false);
                  setShowUnsavedGuardModal(false);
                  setCanvasMode('audit');
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                Discard Changes
              </button>
              <button
                type="button"
                onClick={() => {
                  pendingAuditSwitchAfterSaveRef.current = true;
                  setShowUnsavedGuardModal(false);
                  setSaveDraftSignal((n) => n + 1);
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                Save &amp; Re-Audit
              </button>
            </div>
          </div>
        </div>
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

      {/* Non-blocking Auto-Whitelist Toast with 1-Click Undo */}
      {toast.visible && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 text-white border border-emerald-500/50 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="text-xs font-semibold text-slate-100">{toast.message}</span>
          </div>

          <div className="h-4 w-px bg-slate-700 my-auto" />

          <button
            type="button"
            onClick={() => handleUndoWhitelist(toast.exceptionId)}
            className="px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer shadow-xs"
            title="Revert this exception"
          >
            Undo
          </button>

          <button
            type="button"
            onClick={() => setToast((prev) => ({ ...prev, visible: false }))}
            className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Dismiss toast"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ConformanceStudio;
