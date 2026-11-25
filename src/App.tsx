import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from '@xyflow/react';
import type { Node, Edge, OnNodeDrag } from '@xyflow/react';
import { Loader2, AlertTriangle, X } from 'lucide-react';

import type {
  ProcessModelResult,
  MetricMode,
  DurationMetric,
  ParseCsvParams,
  PmsProjectFile,
  EventRecord,
  FilterCriteria,
} from './types/processMining';
import {
  parseAndComputeDfg,
  parseCsvToEvents,
  sliceEventLog,
  SAMPLE_DATASETS,
  ingestDatasetDuckDb,
  queryProcessModelDuckDb,
  queryAllEventsDuckDb,
} from './services/tauriApi';
import {
  serializeProject,
  deserializeProject,
  exportProjectToFile,
  importProjectFromFile,
  loadProjectModel,
} from './services/projectStorage';
import { calculateElkLayout } from './utils/elkLayout';
import type { ActivityNodeData, TransitionEdgeData } from './utils/elkLayout';
import {
  calculateSimulationBounds,
  advanceSimulationTime,
  getActiveTokensAtTime,
  enrichConcurrentSimulationTokens,
} from './utils/simulationEngine';

import CustomActivityNode from './components/CustomActivityNode';
import CustomTransitionEdge from './components/CustomTransitionEdge';
import HeaderBar from './components/HeaderBar';
import ControlToolbar from './components/ControlToolbar';
import StudioHubSidebar from './components/StudioHubSidebar';
import type { StudioTab } from './components/StudioHubSidebar';
import FloatingInspectorPopover from './components/FloatingInspectorPopover';
import SimulationTimelineController from './components/SimulationTimelineController';
import SimulationTokenOverlay from './components/SimulationTokenOverlay';
import UploadModal from './components/UploadModal';
import OnboardingHub from './components/OnboardingHub';
import SaveProjectModal from './components/SaveProjectModal';
import RawDataViewerModal from './components/RawDataViewerModal';
import type { AppViewMode } from './components/HeaderBar';
import type { ConformanceRule, ConformanceAuditResult } from './types/conformance';
import type { BpmnReplayResult } from './types/bpmn';
import { evaluateConformance } from './services/tauriApi';
import ConformanceStudio from './components/conformance/ConformanceStudio';

export type ActiveDataset =
  | {
      type: 'sample';
      sampleId: 'loan' | 'pizza';
      name: string;
      filename: string;
      rawCsv: string;
      caseCol: string;
      activityCol: string;
      timeCol: string;
      resourceCol?: string | string[];
    }
  | {
      type: 'custom';
      name: string;
      filename: string;
      rawCsv: string;
      filePath?: string;
      storageMode?: 'embedded' | 'external_path';
      caseCol: string;
      activityCol: string;
      timeCol: string;
      resourceCol?: string | string[];
    }
  | {
      type: 'project';
      name: string;
      filename: string;
      rawCsv: string;
      filePath?: string;
      storageMode?: 'embedded' | 'external_path';
      caseCol: string;
      activityCol: string;
      timeCol: string;
      resourceCol?: string | string[];
      projectFile: PmsProjectFile;
    };

/**
 * Main Process Mining Studio workspace component.
 * Must be rendered within a ReactFlowProvider.
 */
function ProcessMiningStudio() {
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  // Adaptive Dual Theme State ('dark' | 'light') with localStorage persistence
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('pms-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // fallback to default
    }
    return 'light';
  });

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('pms-theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
      } else {
        document.documentElement.classList.add('light');
        document.documentElement.classList.remove('dark');
      }
      localStorage.setItem('pms-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Core application model & data states
  const [model, setModel] = useState<ProcessModelResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Active dataset state (null by default on clean decoupled startup)
  const [currentDataset, setCurrentDataset] = useState<ActiveDataset | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [isDuckDbActive, setIsDuckDbActive] = useState<boolean>(false);

  // Raw & sliced event records backing the dataset
  const [rawEvents, setRawEvents] = useState<EventRecord[]>([]);
  const [filterCriteria, setFilterCriteria] = useState<FilterCriteria | undefined>(undefined);

  // Threshold filter state (0.0 - 1.0)
  const [activityPct, setActivityPct] = useState<number>(1.0);
  const [pathPct, setPathPct] = useState<number>(1.0);

  // Selection & metric mode state
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [metricMode, setMetricMode] = useState<MetricMode>('time');
  const [durationMetric, setDurationMetric] = useState<DurationMetric>('median');

  // UI Navigation, Drawers, Modals and Canvas lock state
  const [isHubOpen, setIsHubOpen] = useState<boolean>(true); // Fullscreen onboarding on startup
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [sidebarActiveTab, setSidebarActiveTab] = useState<StudioTab>('variants');
  const [isCanvasLocked, setIsCanvasLocked] = useState<boolean>(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedElement, setSelectedElement] = useState<{ type: 'node' | 'edge'; id: string } | null>(null);
  const [popoverPosition, setPopoverPosition] = useState<{ x: number; y: number } | null>(null);

  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [isRawDataOpen, setIsRawDataOpen] = useState<boolean>(false);
  const [rawDataInitialCaseId, setRawDataInitialCaseId] = useState<string | null>(null);
  const [initialUploadFile, setInitialUploadFile] = useState<{
    name: string;
    size: number;
    content: string;
  } | null>(null);

  // Simulation timeline & playback state
  const [isSimulationOpen, setIsSimulationOpen] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [simulationSpeed, setSimulationSpeed] = useState<0.5 | 1 | 2 | 5 | 10>(1);
  const [simulationTime, setSimulationTime] = useState<number>(0);

  // Iteration 3 Conformance Checking State
  const [activeView, setActiveView] = useState<AppViewMode>('discovery');
  const [conformanceRules, setConformanceRules] = useState<ConformanceRule[]>([]);
  const [conformanceResult, setConformanceResult] = useState<ConformanceAuditResult | null>(null);
  const [isConformanceLoading, setIsConformanceLoading] = useState<boolean>(false);
  const [bpmnReplayResult, setBpmnReplayResult] = useState<BpmnReplayResult | null>(null);

  // Effective canvas lock: locked if manually locked OR when simulation is open
  const isEffectiveCanvasLocked = isCanvasLocked || isSimulationOpen;

  // React Flow graph states
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<ActivityNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<TransitionEdgeData>>([]);

  // Manual node position caching & layout state preservation (Milestone 1, #9)
  const manualNodePositionsRef = useRef<Record<string, { x: number; y: number }>>({});
  const [layoutNonce, setLayoutNonce] = useState<number>(0);
  const shouldFitViewOnLayoutRef = useRef<boolean>(false);
  const selectedElementRef = useRef(selectedElement);
  selectedElementRef.current = selectedElement;
  const selectedEdgeIdRef = useRef(selectedEdgeId);
  selectedEdgeIdRef.current = selectedEdgeId;

  // Stable node and edge type registrations
  const nodeTypes = useMemo(
    () => ({
      customActivity: CustomActivityNode,
    }),
    []
  );

  const edgeTypes = useMemo(
    () => ({
      customTransition: CustomTransitionEdge,
    }),
    []
  );

  // Tracks initial mount and last queried parameters to prevent duplicate invocations
  const isInitialMount = useRef<boolean>(true);
  const lastQueriedRef = useRef<{
    activityPct: number;
    pathPct: number;
    datasetType: string;
    csvContent?: string;
    isDuckDbActive?: boolean;
  }>({
    activityPct: 1.0,
    pathPct: 1.0,
    datasetType: 'none',
  });

  // Extract all distinct activities from raw event log, variants, or process model
  const allActivities = useMemo(() => {
    const set = new Set<string>();
    if (rawEvents.length > 0) {
      for (const e of rawEvents) {
        set.add(e.activity);
      }
    } else if (model?.variants && model.variants.length > 0) {
      for (const v of model.variants) {
        if (Array.isArray(v.activities)) {
          for (const act of v.activities) {
            set.add(act);
          }
        }
      }
    } else if (model?.nodes) {
      for (const n of model.nodes) {
        if (n.label) {
          set.add(n.label);
        } else if (n.id) {
          set.add(n.id);
        }
      }
    }
    return Array.from(set).sort();
  }, [rawEvents, model]);

  // Dynamically compute sliced events based on active filters and selected variant
  const slicedEvents = useMemo(() => {
    if (!filterCriteria && selectedVariantId === null) {
      return rawEvents;
    }
    let filtered = rawEvents;
    if (filterCriteria) {
      filtered = sliceEventLog(filtered, filterCriteria);
    }
    if (selectedVariantId !== null && model) {
      const variant = model.variants.find((v) => v.id === selectedVariantId);
      if (variant) {
        const caseSet = new Set(variant.sample_case_ids);
        filtered = filtered.filter((e) => caseSet.has(e.case_id));
      }
    }
    return filtered;
  }, [rawEvents, filterCriteria, selectedVariantId, model]);

  // 1. Memoized strictly on model and BPMN concurrency pairs (independent of simulationTime)
  const enrichedSimulationTokens = useMemo(() => {
    const rawTokens = model?.simulationTokens || model?.simulation_tokens || [];
    return enrichConcurrentSimulationTokens(rawTokens, bpmnReplayResult?.concurrencyPairs);
  }, [model, bpmnReplayResult]);

  // Simulation bounds calculation from tokens (with multi-particle splitting for concurrency pairs)
  const simBounds = useMemo(() => {
    return calculateSimulationBounds(enrichedSimulationTokens);
  }, [enrichedSimulationTokens]);

  // Adjust simulation time when model bounds change
  const [prevMinTime, setPrevMinTime] = useState(simBounds.minTime);
  if (simBounds.minTime !== prevMinTime) {
    setPrevMinTime(simBounds.minTime);
    if (simBounds.minTime > 0) {
      setSimulationTime(simBounds.minTime);
    }
  }

  // 2. Active tokens at current simulated time (lightweight range-check only)
  const activeTokens = useMemo(() => {
    return getActiveTokensAtTime(enrichedSimulationTokens, simulationTime);
  }, [enrichedSimulationTokens, simulationTime]);

  // Simulation Animation Frame Loop
  const lastFrameTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      lastFrameTimeRef.current = null;
      return;
    }

    let animationFrameId: number;

    const tick = (timestamp: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = timestamp;
      }
      const deltaSeconds = (timestamp - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = timestamp;

      setSimulationTime((prevTime) => {
        const { nextTime, isFinished } = advanceSimulationTime(
          prevTime,
          deltaSeconds,
          simulationSpeed,
          simBounds.minTime,
          simBounds.maxTime,
          isLooping,
          true
        );
        if (isFinished && !isLooping) {
          setIsPlaying(false);
        }
        return nextTime;
      });

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, simulationSpeed, simBounds, isLooping]);

  // Conformance Studio Rule & Viewport Handlers
  const handleViewChange = useCallback(
    (nextView: AppViewMode) => {
      if (nextView === 'conformance' && isPlaying) {
        setIsPlaying(false);
      }
      setActiveView(nextView);
    },
    [isPlaying]
  );

  const [duckDbConformanceEvents, setDuckDbConformanceEvents] = useState<EventRecord[]>([]);

  // Reactive Conformance Audit Recalculation
  useEffect(() => {
    let isCancelled = false;

    async function runAudit() {
      let eventsToAudit = slicedEvents;

      if (isDuckDbActive) {
        try {
          setIsConformanceLoading(true);
          const duckEvents = await queryAllEventsDuckDb(filterCriteria);
          if (isCancelled) return;
          setDuckDbConformanceEvents(duckEvents);
          eventsToAudit = duckEvents;
        } catch (err) {
          console.error('Failed to query events from DuckDB for conformance:', err);
          if (!isCancelled) setIsConformanceLoading(false);
          return;
        }
      }

      if (eventsToAudit.length === 0 || conformanceRules.length === 0) {
        setConformanceResult(null);
        setIsConformanceLoading(false);
        return;
      }

      setIsConformanceLoading(true);
      try {
        const result = await evaluateConformance(eventsToAudit, conformanceRules);
        if (!isCancelled) {
          setConformanceResult(result);
        }
      } catch (err) {
        console.error('Conformance evaluation failed:', err);
      } finally {
        if (!isCancelled) {
          setIsConformanceLoading(false);
        }
      }
    }

    runAudit();

    return () => {
      isCancelled = true;
    };
  }, [slicedEvents, conformanceRules, isDuckDbActive, filterCriteria]);

  // Canvas Viewport Actions
  const handleFitView = useCallback(() => {
    fitView({ padding: 0.2, duration: 400 });
  }, [fitView]);

  const handleZoomIn = useCallback(() => {
    zoomIn({ duration: 250 });
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    zoomOut({ duration: 250 });
  }, [zoomOut]);

  const handleToggleLock = useCallback(() => {
    setIsCanvasLocked((prev) => !prev);
  }, []);

  // Element Selection & Inspector Popover Actions
  const handleSelectEdge = useCallback((edgeId: string, event?: React.MouseEvent) => {
    setSelectedEdgeId((prev) => (prev === edgeId ? null : edgeId));
    setSelectedElement({ type: 'edge', id: edgeId });
    if (event) {
      setPopoverPosition({ x: event.clientX, y: event.clientY });
    }
  }, []);

  // Interactive Focus Canvas on Deviating Edge (Milestone 3 Deliverable #4)
  const handleFocusDeviatingEdge = useCallback(
    (source: string, target: string) => {
      setActiveView('discovery');
      const edgeKey = `${source}->${target}`;
      const matchedEdge = edges.find(
        (e) =>
          (e.source === source && e.target === target) ||
          e.id === edgeKey ||
          e.id === `${source}-${target}`
      );
      if (matchedEdge) {
        setSelectedEdgeId(matchedEdge.id);
        setSelectedElement({ type: 'edge', id: matchedEdge.id });
      }
      requestAnimationFrame(() => {
        fitView({
          nodes: [{ id: source }, { id: target }],
          padding: 0.35,
          duration: 500,
        });
      });
    },
    [edges, fitView]
  );

  const handleEdgeClick = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      handleSelectEdge(edge.id, event);
    },
    [handleSelectEdge]
  );

  const handleNodeClick = useCallback(
    (event: React.MouseEvent, node: Node) => {
      setSelectedElement({ type: 'node', id: node.id });
      setPopoverPosition({ x: event.clientX, y: event.clientY });
    },
    []
  );

  const handlePaneClick = useCallback(() => {
    setPopoverPosition(null);
    setSelectedElement(null);
    setSelectedEdgeId(null);
  }, []);

  // Cache manual node drag positions (Milestone 1, #9)
  const handleNodeDragStop: OnNodeDrag<Node<ActivityNodeData>> = useCallback(
    (_event, node, allNodes) => {
      const targets = allNodes && allNodes.length > 0 ? allNodes : [node];
      for (const n of targets) {
        if (n.id && n.position) {
          manualNodePositionsRef.current[n.id] = { x: n.position.x, y: n.position.y };
        }
      }
    },
    []
  );

  // Reset layout to automated ELK hierarchy (Milestone 1, #9)
  const handleResetLayout = useCallback(() => {
    manualNodePositionsRef.current = {};
    shouldFitViewOnLayoutRef.current = true;
    setLayoutNonce((n) => n + 1);
  }, []);

  const handleViewInSidebar = useCallback((type: 'node' | 'edge', id: string) => {
    setSelectedElement({ type, id });
    if (type === 'edge') setSelectedEdgeId(id);
    setSidebarActiveTab('inspector');
    setIsSidebarOpen(true);
    setPopoverPosition(null);
  }, []);

  // Variant selection handler
  const handleSelectVariant = useCallback((variantId: number | null) => {
    setSelectedVariantId((prev) => (prev === variantId ? null : variantId));
  }, []);

  // Threshold slider change handlers
  const handleActivityPctChange = useCallback((pct: number) => {
    setActivityPct(pct);
  }, []);

  const handlePathPctChange = useCallback((pct: number) => {
    setPathPct(pct);
  }, []);

  // Slicing filter handlers
  const handleApplyFilterCriteria = useCallback(
    async (criteria: FilterCriteria) => {
      setFilterCriteria(criteria);
      if (!currentDataset) return;

      setLoading(true);
      setError(null);
      try {
        let result: ProcessModelResult;
        if (isDuckDbActive) {
          result = await queryProcessModelDuckDb({
            activityPct,
            pathPct,
            selectedVariant: selectedVariantId,
            filterCriteria: criteria,
          });
        } else {
          result = await parseAndComputeDfg({
            csvContent: currentDataset.rawCsv,
            caseCol: currentDataset.caseCol,
            activityCol: currentDataset.activityCol,
            timeCol: currentDataset.timeCol,
            resourceCol: currentDataset.resourceCol,
            activityPct,
            pathPct,
            selectedVariant: selectedVariantId,
            filterCriteria: criteria,
            smartSliders: true,
          });
        }
        setModel(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [currentDataset, activityPct, pathPct, selectedVariantId, isDuckDbActive]
  );

  const handleRemoveFilter = useCallback(
    async (key: keyof FilterCriteria, value?: string) => {
      if (!filterCriteria) return;
      const updated: FilterCriteria = { ...filterCriteria };
      if (key === 'mandatoryActivities' && value) {
        updated.mandatoryActivities = updated.mandatoryActivities?.filter((a) => a !== value);
        if (updated.mandatoryActivities?.length === 0) delete updated.mandatoryActivities;
      } else if (key === 'excludedActivities' && value) {
        updated.excludedActivities = updated.excludedActivities?.filter((a) => a !== value);
        if (updated.excludedActivities?.length === 0) delete updated.excludedActivities;
      } else if (key === 'startActivities' && value) {
        updated.startActivities = updated.startActivities?.filter((a) => a !== value);
        if (updated.startActivities?.length === 0) delete updated.startActivities;
      } else if (key === 'endActivities' && value) {
        updated.endActivities = updated.endActivities?.filter((a) => a !== value);
        if (updated.endActivities?.length === 0) delete updated.endActivities;
      } else if (key === 'minDurationSeconds') {
        delete updated.minDurationSeconds;
      } else if (key === 'maxDurationSeconds') {
        delete updated.maxDurationSeconds;
      } else if (key === 'caseIds') {
        delete updated.caseIds;
      } else if (key === 'dateRange') {
        delete updated.dateRange;
      }
      const finalCriteria = Object.keys(updated).length > 0 ? updated : undefined;
      await handleApplyFilterCriteria(finalCriteria || {});
    },
    [filterCriteria, handleApplyFilterCriteria]
  );

  const handleClearAllFilters = useCallback(async () => {
    await handleApplyFilterCriteria({});
  }, [handleApplyFilterCriteria]);

  const handleFilterByElement = useCallback(
    async (type: 'node' | 'edge', id: string, edgeCases?: string[]) => {
      const updated: FilterCriteria = { ...(filterCriteria || {}) };
      if (type === 'node') {
        const current = updated.mandatoryActivities ? [...updated.mandatoryActivities] : [];
        if (!current.includes(id)) {
          current.push(id);
        }
        updated.mandatoryActivities = current;
      } else {
        let caseList = edgeCases;
        if (!caseList || caseList.length === 0) {
          const detail = (model?.edgeDetails || model?.edge_details || []).find((e) => e.id === id);
          caseList = detail?.cases.map((c) => c.caseId) || [];
        }
        const distinct = Array.from(new Set(caseList));
        if (distinct.length > 0) {
          updated.caseIds = distinct;
        }
      }
      setPopoverPosition(null);
      await handleApplyFilterCriteria(updated);
    },
    [filterCriteria, model, handleApplyFilterCriteria]
  );

  // 1. Path A: Launch curated sample dataset
  const handleSelectSampleDataset = useCallback(async (sampleId: 'loan' | 'pizza') => {
    setLoading(true);
    setError(null);

    try {
      const config = SAMPLE_DATASETS[sampleId];
      const events = parseCsvToEvents(
        config.content,
        config.caseCol,
        config.activityCol,
        config.timeCol,
        config.resourceCol
      );

      const result = await parseAndComputeDfg({
        csvContent: config.content,
        caseCol: config.caseCol,
        activityCol: config.activityCol,
        timeCol: config.timeCol,
        resourceCol: config.resourceCol,
        activityPct: 1.0,
        pathPct: 1.0,
        selectedVariant: null,
        smartSliders: true,
      });

      manualNodePositionsRef.current = {};
      setRawEvents(events);
      setFilterCriteria(undefined);
      setSelectedVariantId(null);
      setSelectedElement(null);
      setSelectedEdgeId(null);
      setPopoverPosition(null);
      setActivityPct(1.0);
      setPathPct(1.0);
      setProjectName(config.name);
      setCurrentDataset({
        type: 'sample',
        sampleId,
        name: config.name,
        filename: config.filename,
        rawCsv: config.content,
        caseCol: config.caseCol,
        activityCol: config.activityCol,
        timeCol: config.timeCol,
        resourceCol: config.resourceCol,
      });

      setModel(result);
      setIsHubOpen(false);
      isInitialMount.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // 2. Path B: Upload custom CSV event log
  const handleUploadEventLog = useCallback(
    (droppedFile?: { name: string; size: number; content: string }) => {
      setInitialUploadFile(droppedFile ?? null);
      setIsUploadOpen(true);
    },
    []
  );

  const handleUploadSubmit = useCallback(
    async (params: ParseCsvParams & { additionalColumns?: string[] }) => {
      setLoading(true);
      setError(null);

      try {
        const name = initialUploadFile?.name || 'Custom Dataset';
        const hasNativePath = Boolean(params.filePath);

        if (hasNativePath && params.filePath) {
          // Path 1: Native DuckDB Ingestion (Enterprise direct disk stream)
          const diag = await ingestDatasetDuckDb({
            filePath: params.filePath,
            caseCol: params.caseCol,
            activityCol: params.activityCol,
            timeCol: params.timeCol,
            resourceCol: params.resourceCol,
            additionalCols: params.additionalCols || params.additionalColumns,
            datasetName: name,
          });

          if (!diag.isSuccess) {
            throw diag; // Propagate IngestionDiagnostic to UploadModal for rich error display
          }

          const result = await queryProcessModelDuckDb({
            activityPct: params.activityPct ?? 1.0,
            pathPct: params.pathPct ?? 1.0,
            selectedVariant: null,
            filterCriteria: undefined,
          });

          manualNodePositionsRef.current = {};
          setRawEvents([]); // Zero out React state to maintain <30MB heap
          setIsDuckDbActive(true);
          setFilterCriteria(undefined);
          setSelectedVariantId(null);
          setSelectedElement(null);
          setSelectedEdgeId(null);
          setPopoverPosition(null);
          setActivityPct(params.activityPct ?? 1.0);
          setPathPct(params.pathPct ?? 1.0);
          setProjectName(name);
          setCurrentDataset({
            type: 'custom',
            name,
            filename: initialUploadFile?.name || 'custom_dataset.csv',
            rawCsv: '',
            filePath: params.filePath,
            storageMode: 'external_path',
            caseCol: params.caseCol,
            activityCol: params.activityCol,
            timeCol: params.timeCol,
            resourceCol: params.resourceCol,
          });

          setModel(result);
          setIsUploadOpen(false);
          setIsHubOpen(false);
          setInitialUploadFile(null);
          isInitialMount.current = false;
        } else {
          // Path 2: Client-side / Web Fallback Ingestion
          const events = parseCsvToEvents(
            params.csvContent,
            params.caseCol,
            params.activityCol,
            params.timeCol,
            params.resourceCol
          );

          const result = await parseAndComputeDfg({
            ...params,
            smartSliders: true,
          });

          manualNodePositionsRef.current = {};
          setRawEvents(events);
          setIsDuckDbActive(false);
          setFilterCriteria(undefined);
          setSelectedVariantId(null);
          setSelectedElement(null);
          setSelectedEdgeId(null);
          setPopoverPosition(null);
          setActivityPct(params.activityPct ?? 1.0);
          setPathPct(params.pathPct ?? 1.0);
          setProjectName(name);
          setCurrentDataset({
            type: 'custom',
            name,
            filename: initialUploadFile?.name || 'custom_dataset.csv',
            rawCsv: params.csvContent,
            storageMode: 'embedded',
            caseCol: params.caseCol,
            activityCol: params.activityCol,
            timeCol: params.timeCol,
            resourceCol: params.resourceCol,
          });

          setModel(result);
          setIsUploadOpen(false);
          setIsHubOpen(false);
          setInitialUploadFile(null);
          isInitialMount.current = false;
        }
      } catch (err) {
        if (err && typeof err === 'object' && ('errorType' in err || 'recommendation' in err)) {
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [initialUploadFile]
  );

  // 3. Path C: Open saved .pms project
  const handleOpenProject = useCallback(async (project: PmsProjectFile) => {
    setLoading(true);
    setError(null);

    try {
      const isExternal =
        project.dataset.storageMode === 'external_path' || Boolean(project.dataset.datasetPath);
      const rawCsv = project.dataset.rawCsv || '';
      const events =
        !isExternal && rawCsv
          ? parseCsvToEvents(
              rawCsv,
              project.dataset.columnMapping.caseId,
              project.dataset.columnMapping.activity,
              project.dataset.columnMapping.timestamp,
              project.dataset.columnMapping.resource
            )
          : [];

      const { model: loadedModel } = await loadProjectModel(project);

      manualNodePositionsRef.current = {};
      setRawEvents(events);
      setIsDuckDbActive(isExternal);
      setFilterCriteria(project.filters);
      setActivityPct(project.uiState.activityPct);
      setPathPct(project.uiState.pathPct);
      setMetricMode((project.uiState.metricMode as MetricMode) || 'time');
      setDurationMetric(project.uiState.durationMetric);
      setSelectedVariantId(project.uiState.selectedVariantId);
      setSelectedElement(null);
      setSelectedEdgeId(null);
      setPopoverPosition(null);
      setProjectName(project.name);

      // Hydrate Conformance Rules from project file
      if (project.conformanceRules && Array.isArray(project.conformanceRules)) {
        setConformanceRules(project.conformanceRules);
      } else {
        setConformanceRules([]);
      }

      setCurrentDataset({
        type: 'project',
        name: project.name,
        filename: project.dataset.filename,
        rawCsv,
        filePath: project.dataset.datasetPath,
        storageMode: project.dataset.storageMode,
        caseCol: project.dataset.columnMapping.caseId,
        activityCol: project.dataset.columnMapping.activity,
        timeCol: project.dataset.columnMapping.timestamp,
        resourceCol: project.dataset.columnMapping.resource,
        projectFile: project,
      });

      setModel(loadedModel);
      setIsHubOpen(false);
      isInitialMount.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // Save Project Handler
  const handleSaveProject = useCallback(
    async (name: string) => {
      if (!currentDataset) return;

      const serialized = serializeProject({
        name,
        filename: currentDataset.filename,
        rawCsv: currentDataset.rawCsv,
        datasetPath: 'filePath' in currentDataset ? currentDataset.filePath : undefined,
        storageMode: 'storageMode' in currentDataset ? currentDataset.storageMode : undefined,
        columnMapping: {
          caseId: currentDataset.caseCol,
          activity: currentDataset.activityCol,
          timestamp: currentDataset.timeCol,
          resource: currentDataset.resourceCol,
        },
        filters: filterCriteria || {},
        uiState: {
          activityPct,
          pathPct,
          metricMode,
          durationMetric,
          selectedVariantId,
        },
        conformanceRules,
      });

      const project = deserializeProject(serialized);
      await exportProjectToFile(project);
      setProjectName(name);
    },
    [
      currentDataset,
      filterCriteria,
      activityPct,
      pathPct,
      metricMode,
      durationMetric,
      selectedVariantId,
      conformanceRules,
    ]
  );

  // Load .pms project from native/browser file dialog
  const handleLoadProjectClick = useCallback(async () => {
    try {
      const project = await importProjectFromFile();
      if (project) {
        await handleOpenProject(project);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [handleOpenProject]);

  // Reset sample dataset handler
  const handleReset = useCallback(async () => {
    manualNodePositionsRef.current = {};
    await handleSelectSampleDataset('loan');
  }, [handleSelectSampleDataset]);

  // Debounced Slider Recalculation (300ms debounce timer)
  useEffect(() => {
    if (isInitialMount.current || !currentDataset) {
      return;
    }

    const isSameAsLast =
      lastQueriedRef.current.activityPct === activityPct &&
      lastQueriedRef.current.pathPct === pathPct &&
      lastQueriedRef.current.datasetType === currentDataset.type &&
      lastQueriedRef.current.isDuckDbActive === isDuckDbActive &&
      (isDuckDbActive || lastQueriedRef.current.csvContent === currentDataset.rawCsv);

    if (isSameAsLast) {
      return;
    }

    let isCancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        let result: ProcessModelResult;
        if (isDuckDbActive) {
          result = await queryProcessModelDuckDb({
            activityPct,
            pathPct,
            selectedVariant: selectedVariantId,
            filterCriteria,
          });
        } else {
          result = await parseAndComputeDfg({
            csvContent: currentDataset.rawCsv,
            caseCol: currentDataset.caseCol,
            activityCol: currentDataset.activityCol,
            timeCol: currentDataset.timeCol,
            resourceCol: currentDataset.resourceCol,
            activityPct,
            pathPct,
            selectedVariant: selectedVariantId,
            filterCriteria,
            smartSliders: true,
          });
        }

        if (!isCancelled) {
          lastQueriedRef.current = {
            activityPct,
            pathPct,
            datasetType: currentDataset.type,
            csvContent: currentDataset.rawCsv,
            isDuckDbActive,
          };
          setModel(result);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [activityPct, pathPct, currentDataset, filterCriteria, isDuckDbActive, selectedVariantId]);

  // ELK Layout Calculation and Reactive State Update
  useEffect(() => {
    if (!model) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const currentModel = model;
    let isCancelled = false;

    const selectedVariant =
      selectedVariantId !== null
        ? currentModel.variants.find((v) => v.id === selectedVariantId)
        : null;
    const selectedVariantActivities = selectedVariant?.activities ?? null;

    async function computeLayout() {
      try {
        const layout = await calculateElkLayout(currentModel.nodes, currentModel.edges, {
          metricMode,
          durationMetric,
          selectedVariantActivities,
          arrowheadSize: 8,
          manualNodePositions: manualNodePositionsRef.current,
          deviatingEdges: bpmnReplayResult?.deviatingEdges,
          concurrencyPairs: bpmnReplayResult?.concurrencyPairs,
        });

        if (!isCancelled) {
          const selEl = selectedElementRef.current;
          const selEdge = selectedEdgeIdRef.current;

          setNodes(
            layout.nodes.map((node) => {
              const manual = manualNodePositionsRef.current[node.id];
              return {
                ...node,
                position: manual ? { ...manual } : node.position,
                selected: selEl?.type === 'node' && selEl.id === node.id,
              };
            })
          );
          setEdges(
            layout.edges.map((edge) => ({
              ...edge,
              selected: edge.id === selEdge,
              data: {
                ...edge.data,
                isSelected: edge.id === selEdge,
                onSelectEdge: handleSelectEdge,
              } as TransitionEdgeData,
            }))
          );

          if (shouldFitViewOnLayoutRef.current) {
            shouldFitViewOnLayoutRef.current = false;
            requestAnimationFrame(() => {
              fitView({ padding: 0.2, duration: 400 });
            });
          }
        }
      } catch (err) {
        console.error('Failed to compute ELK layout:', err);
      }
    }

    computeLayout();

    return () => {
      isCancelled = true;
    };
  }, [
    model,
    selectedVariantId,
    metricMode,
    durationMetric,
    layoutNonce,
    handleSelectEdge,
    setNodes,
    setEdges,
    fitView,
    bpmnReplayResult,
  ]);

  // Sync node selection without touching layout positions or triggering ELK
  useEffect(() => {
    setNodes((prevNodes) => {
      let changed = false;
      const next = prevNodes.map((node) => {
        const isSel = selectedElement?.type === 'node' && selectedElement.id === node.id;
        if (node.selected !== isSel) {
          changed = true;
          return { ...node, selected: isSel };
        }
        return node;
      });
      return changed ? next : prevNodes;
    });
  }, [selectedElement, setNodes]);

  // Sync edge selection without touching layout positions or triggering ELK
  useEffect(() => {
    setEdges((prevEdges) => {
      let changed = false;
      const next = prevEdges.map((edge) => {
        const isSel = edge.id === selectedEdgeId;
        if (edge.selected !== isSel || edge.data?.isSelected !== isSel) {
          changed = true;
          return {
            ...edge,
            selected: isSel,
            data: {
              ...edge.data,
              isSelected: isSel,
              onSelectEdge: handleSelectEdge,
            } as TransitionEdgeData,
          };
        }
        return edge;
      });
      return changed ? next : prevEdges;
    });
  }, [selectedEdgeId, handleSelectEdge, setEdges]);

  // Sync edge deviation and parallel concurrency annotations whenever bpmnReplayResult changes
  useEffect(() => {
    const deviatingMap = new Map<string, number>();
    if (bpmnReplayResult?.deviatingEdges) {
      for (const dev of bpmnReplayResult.deviatingEdges) {
        deviatingMap.set(`${dev.source}->${dev.target}`, dev.caseCount ?? 1);
        deviatingMap.set(`${dev.source}-${dev.target}`, dev.caseCount ?? 1);
      }
    }

    const parallelSet = new Set<string>();
    if (bpmnReplayResult?.concurrencyPairs) {
      for (const pair of bpmnReplayResult.concurrencyPairs) {
        if (pair.activityA && pair.activityB) {
          parallelSet.add(`${pair.activityA}->${pair.activityB}`);
          parallelSet.add(`${pair.activityB}->${pair.activityA}`);
          parallelSet.add(`${pair.activityA}-${pair.activityB}`);
          parallelSet.add(`${pair.activityB}-${pair.activityA}`);
        }
      }
    }

    setEdges((prevEdges) => {
      let changed = false;
      const next = prevEdges.map((edge) => {
        const edgeKey = `${edge.source}->${edge.target}`;
        const devCount =
          deviatingMap.get(edgeKey) ??
          deviatingMap.get(`${edge.source}-${edge.target}`) ??
          deviatingMap.get(edge.id);
        const isDeviating = devCount !== undefined && devCount > 0;
        const isParallel =
          parallelSet.has(edgeKey) ||
          parallelSet.has(`${edge.source}-${edge.target}`) ||
          parallelSet.has(edge.id);

        if (
          Boolean(edge.data?.isDeviating) !== isDeviating ||
          edge.data?.deviationCaseCount !== devCount ||
          Boolean(edge.data?.isParallel) !== isParallel
        ) {
          changed = true;
          return {
            ...edge,
            data: {
              ...edge.data,
              isDeviating,
              deviationCaseCount: devCount,
              isParallel,
            } as TransitionEdgeData,
          };
        }
        return edge;
      });
      return changed ? next : prevEdges;
    });
  }, [bpmnReplayResult, setEdges]);

  // Selected element lookups for Inspector Popover & Sidebar
  const selectedEdgeDetail = useMemo(() => {
    if (selectedElement?.type !== 'edge') return null;
    const details = model?.edgeDetails || model?.edge_details || [];
    return details.find((d) => d.id === selectedElement.id) || null;
  }, [selectedElement, model]);

  const selectedEdgeData = useMemo(() => {
    if (selectedElement?.type !== 'edge') return null;
    return model?.edges.find((e) => e.id === selectedElement.id) || null;
  }, [selectedElement, model]);

  const selectedNodeDetail = useMemo(() => {
    if (selectedElement?.type !== 'node') return null;
    const details = model?.nodeDetails || model?.node_details || [];
    return details.find((d) => d.id === selectedElement.id) || null;
  }, [selectedElement, model]);

  const selectedNodeData = useMemo(() => {
    if (selectedElement?.type !== 'node') return null;
    return model?.nodes.find((n) => n.id === selectedElement.id) || null;
  }, [selectedElement, model]);

  return (
    <div className={`flex flex-col h-screen w-screen overflow-hidden select-none font-sans transition-colors duration-150 ${
      theme === 'dark' ? 'bg-[#0b1329] text-slate-100 dark' : 'bg-[#f8fafc] text-slate-800 light'
    }`}>
      {/* Onboarding Hub (Fullscreen by default on startup or when switching datasets) */}
      {isHubOpen && (
        <OnboardingHub
          hasActiveDataset={currentDataset !== null}
          activeDatasetName={projectName || currentDataset?.name}
          onResumeActiveDataset={() => setIsHubOpen(false)}
          onUploadEventLog={handleUploadEventLog}
          onOpenProject={handleOpenProject}
          onSelectSampleDataset={handleSelectSampleDataset}
          isLoading={loading}
          errorMessage={error}
          onDismissError={() => setError(null)}
          theme={theme}
        />
      )}

      {/* Top Navigation & KPI Summary Header */}
      <HeaderBar
        activeView={activeView}
        onViewChange={handleViewChange}
        conformanceViolationCount={conformanceResult?.totalViolations ?? 0}
        summary={model?.summary ?? null}
        projectName={projectName}
        onImportClick={() => setIsUploadOpen(true)}
        onResetClick={handleReset}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isSidebarOpen={isSidebarOpen}
        isLoading={loading || isConformanceLoading}
        onSaveProjectClick={() => setIsSaveModalOpen(true)}
        onLoadProjectClick={handleLoadProjectClick}
        onViewRawDataClick={() => {
          setRawDataInitialCaseId(null);
          setIsRawDataOpen(true);
        }}
        onOpenHub={() => setIsHubOpen(true)}
        rawEventCount={rawEvents.length > 0 ? rawEvents.length : (model?.summary?.total_events ?? 0)}
        filterCriteria={filterCriteria}
        onRemoveFilter={handleRemoveFilter}
        onClearAllFilters={handleClearAllFilters}
        isSimulationOpen={isSimulationOpen}
        onToggleSimulation={() => setIsSimulationOpen((prev) => !prev)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main Viewport Container */}
      <div className="flex-1 relative flex overflow-hidden">
        {/* Process Discovery Viewport Panel */}
        <div
          id="view-discovery"
          role="tabpanel"
          aria-labelledby="tab-discovery"
          className={`flex-1 relative flex overflow-hidden ${
            activeView === 'discovery' ? 'flex' : 'hidden'
          }`}
        >
          {/* React Flow Canvas Container */}
          <div id="rf-canvas-container" className={`flex-1 relative h-full w-full ${theme === 'dark' ? 'bg-[#0b1329]' : 'bg-[#f8fafc]'}`}>
          {/* Floating Control Toolbar */}
          <div className="absolute top-4 left-4 z-10 pointer-events-none">
            <ControlToolbar
              activityPct={activityPct}
              pathPct={pathPct}
              metricMode={metricMode}
              durationMetric={durationMetric}
              isLocked={isEffectiveCanvasLocked}
              isSimulationLocked={isSimulationOpen}
              theme={theme}
              onActivityPctChange={handleActivityPctChange}
              onPathPctChange={handlePathPctChange}
              onMetricModeChange={setMetricMode}
              onDurationMetricChange={setDurationMetric}
              onFitView={handleFitView}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onToggleLock={handleToggleLock}
              onResetLayout={handleResetLayout}
            />
          </div>

          {/* Accessible Loading Overlay */}
          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 backdrop-blur-xs z-30 flex items-center justify-center select-none bg-slate-950/60"
            >
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-2xl bg-slate-900/90 border-slate-700/80 text-slate-200">
                <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
                <span className="text-xs font-medium">
                  Calculating Process Graph Layout...
                </span>
              </div>
            </div>
          )}

          {/* Dismissable Error Alert Banner */}
          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="absolute top-4 right-4 z-40 max-w-md p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs shadow-2xl flex items-start gap-3 backdrop-blur-md"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-rose-300">Process Mining Error</div>
                <div className="mt-0.5 text-rose-200/90 break-words">{error}</div>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="p-1 rounded-md text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Empty State Banner */}
          {model && model.nodes.length === 0 && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-400 pointer-events-none select-none z-10">
              <div
                className={`p-4 rounded-2xl border shadow-xl max-w-sm ${
                  theme === 'dark'
                    ? 'bg-slate-900/90 border-slate-800 text-slate-200'
                    : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-200/50'
                }`}
              >
                <p
                  className={`text-sm font-medium ${
                    theme === 'dark' ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  No Visible Activities
                </p>
                <p
                  className={`text-xs mt-1 ${
                    theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  No activities match the current filter thresholds. Increase activity threshold or reset sample dataset.
                </p>
              </div>
            </div>
          )}

          {/* Floating Element Inspector Popover */}
          <FloatingInspectorPopover
            theme={theme}
            position={popoverPosition}
            selectedType={selectedElement?.type ?? null}
            nodeData={selectedNodeData}
            nodeDetails={selectedNodeDetail}
            edgeData={selectedEdgeData}
            edgeDetails={selectedEdgeDetail}
            onClose={() => setPopoverPosition(null)}
            onViewInSidebar={handleViewInSidebar}
            onFilterCases={handleFilterByElement}
          />

          {/* Interactive React Flow Canvas */}
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={handleNodeDragStop}
            onEdgeClick={handleEdgeClick}
            onNodeClick={handleNodeClick}
            onPaneClick={handlePaneClick}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.1}
            maxZoom={2.5}
            panOnDrag={!isCanvasLocked}
            zoomOnScroll={!isCanvasLocked}
            zoomOnPinch={!isCanvasLocked}
            panOnScroll={false}
            nodesDraggable={!isCanvasLocked}
            elementsSelectable={true}
          >
            <Background
              color="transparent"
              className={theme === 'dark' ? '!bg-[#0b1329]' : '!bg-[#f8fafc]'}
            />
            {/* Note: React Flow attribution is strictly preserved per AGENTS.md invariant */}
            {/* Token Simulation Animation Overlay */}
            <SimulationTokenOverlay
              activeTokens={isSimulationOpen ? activeTokens : []}
              nodes={nodes}
              edges={edges}
            />
          </ReactFlow>

          {/* Floating In-Canvas Simulation Dock (Process Discovery) */}
          {activeView === 'discovery' && isSimulationOpen && (
            <SimulationTimelineController
              isPlaying={isPlaying}
              onTogglePlay={() => {
                if (!isPlaying && simulationTime >= simBounds.maxTime) {
                  setSimulationTime(simBounds.minTime);
                }
                setIsPlaying((p) => !p);
              }}
              onReset={() => {
                setIsPlaying(false);
                setSimulationTime(simBounds.minTime);
              }}
              currentTime={simulationTime}
              minTime={simBounds.minTime}
              maxTime={simBounds.maxTime}
              onSeek={setSimulationTime}
              speed={simulationSpeed}
              onChangeSpeed={setSimulationSpeed}
              isLooping={isLooping}
              onToggleLoop={() => setIsLooping((l) => !l)}
              activeTokenCount={activeTokens.length}
              onClose={() => setIsSimulationOpen(false)}
              theme={theme}
            />
          )}
        </div>

        {/* Studio Hub Multi-Tab Right Drawer */}
        <StudioHubSidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          activeTab={sidebarActiveTab}
          onTabChange={setSidebarActiveTab}
          summary={model?.summary}
          variants={model?.variants ?? []}
          selectedVariantId={selectedVariantId}
          onSelectVariant={handleSelectVariant}
          selectedElement={selectedElement}
          nodeData={selectedNodeData}
          nodeDetails={selectedNodeDetail}
          edgeData={selectedEdgeData}
          edgeDetails={selectedEdgeDetail}
          filterCriteria={filterCriteria}
          onApplyFilterCriteria={handleApplyFilterCriteria}
          allActivities={allActivities}
          onFilterCases={handleFilterByElement}
          theme={theme}
          events={slicedEvents}
        />
      </div>

      {/* Conformance Audit Studio Viewport Panel */}
      <div
        id="view-conformance"
        role="tabpanel"
        aria-labelledby="tab-conformance"
        className={`flex-1 relative flex flex-col overflow-hidden ${
          activeView === 'conformance' ? 'flex' : 'hidden'
        } ${theme === 'dark' ? 'bg-[#0b1329] text-slate-100' : 'bg-[#f8fafc] text-slate-800'}`}
      >
        <ConformanceStudio
          rules={conformanceRules}
          onRulesChange={setConformanceRules}
          auditResult={conformanceResult}
          isLoading={isConformanceLoading}
          events={isDuckDbActive ? duckDbConformanceEvents : slicedEvents}
          allActivities={allActivities}
          datasetName={projectName || currentDataset?.name || 'Current Dataset'}
          totalDatasetCases={model?.summary.total_cases}
          theme={theme}
          onOpenUpload={() => setIsUploadOpen(true)}
          onLoadSample={handleSelectSampleDataset}
          rawCsvContent={currentDataset?.rawCsv}
          caseCol={currentDataset?.caseCol}
          activityCol={currentDataset?.activityCol}
          timeCol={currentDataset?.timeCol}
          filterCriteria={filterCriteria}
          variants={model?.variants ?? []}
          onBpmnReplayResult={setBpmnReplayResult}
          onFocusDeviatingEdge={handleFocusDeviatingEdge}
          onViewRawData={(caseId) => {
            setRawDataInitialCaseId(caseId || null);
            setIsRawDataOpen(true);
          }}
        />
      </div>
    </div>

      {/* CSV File Upload Wizard Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => {
          setIsUploadOpen(false);
          setInitialUploadFile(null);
        }}
        onSubmit={handleUploadSubmit}
        initialFile={initialUploadFile}
        theme={theme}
      />

      {/* Save Project Modal */}
      <SaveProjectModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onSave={handleSaveProject}
        defaultName={projectName || currentDataset?.name}
        datasetName={currentDataset?.name}
        totalCases={model?.summary.total_cases ?? 0}
        totalEvents={model?.summary.total_events ?? 0}
        activeFilterCount={
          filterCriteria
            ? Object.values(filterCriteria).filter((v) => v !== undefined && (!Array.isArray(v) || v.length > 0)).length
            : 0
        }
        activityPct={activityPct}
        pathPct={pathPct}
      />

      {/* Raw Event Log Viewer Modal */}
      <RawDataViewerModal
        isOpen={isRawDataOpen}
        onClose={() => {
          setIsRawDataOpen(false);
          setRawDataInitialCaseId(null);
        }}
        initialCaseId={rawDataInitialCaseId}
        allEvents={isDuckDbActive ? [] : rawEvents}
        slicedEvents={isDuckDbActive ? [] : slicedEvents}
        isFiltered={
          isDuckDbActive
            ? Boolean(filterCriteria && Object.keys(filterCriteria).length > 0)
            : (rawEvents.length !== slicedEvents.length || Boolean(filterCriteria))
        }
        datasetName={projectName || currentDataset?.name || 'Current Dataset'}
        useServerPagination={isDuckDbActive}
        filterCriteria={filterCriteria}
      />
    </div>
  );
}

/**
 * Top-level application entry point wrapped in ReactFlowProvider.
 */
export default function App() {
  return (
    <ReactFlowProvider>
      <ProcessMiningStudio />
    </ReactFlowProvider>
  );
}
