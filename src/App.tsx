import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import { Loader2, AlertTriangle, X } from 'lucide-react';

import type {
  ProcessModelResult,
  MetricMode,
  DurationMetric,
  ParseCsvParams,
} from './types/processMining';
import { loadSampleDataset, parseAndComputeDfg } from './services/tauriApi';
import { calculateElkLayout } from './utils/elkLayout';
import type { ActivityNodeData, TransitionEdgeData } from './utils/elkLayout';
import CustomActivityNode from './components/CustomActivityNode';
import CustomTransitionEdge from './components/CustomTransitionEdge';
import HeaderBar from './components/HeaderBar';
import ControlToolbar from './components/ControlToolbar';
import VariantSidebar from './components/VariantSidebar';
import UploadModal from './components/UploadModal';

type DatasetState =
  | { type: 'sample' }
  | {
      type: 'custom';
      csvContent: string;
      caseCol: string;
      activityCol: string;
      timeCol: string;
    };

/**
 * Main Process Mining Studio workspace component.
 * Must be rendered within a ReactFlowProvider.
 */
function ProcessMiningStudio() {
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  // Core application state
  const [model, setModel] = useState<ProcessModelResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Threshold filter state (0.0 - 1.0)
  const [activityPct, setActivityPct] = useState<number>(1.0);
  const [pathPct, setPathPct] = useState<number>(1.0);

  // Selection & metric mode state
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [metricMode, setMetricMode] = useState<MetricMode>('frequency');
  const [durationMetric, setDurationMetric] = useState<DurationMetric>('median');

  // UI Drawer and Modal states
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);

  // Active dataset state
  const [currentDataset, setCurrentDataset] = useState<DatasetState>({ type: 'sample' });

  // React Flow graph states
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<ActivityNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<TransitionEdgeData>>([]);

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
  }>({
    activityPct: 1.0,
    pathPct: 1.0,
    datasetType: 'sample',
  });

  // Canvas zoom and fit view actions
  const handleFitView = useCallback(() => {
    fitView({ duration: 300, padding: 0.2 });
  }, [fitView]);

  const handleZoomIn = useCallback(() => {
    zoomIn({ duration: 300 });
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    zoomOut({ duration: 300 });
  }, [zoomOut]);

  // Instant local slider update handlers
  const handleActivityPctChange = useCallback((val: number) => {
    setActivityPct(val);
  }, []);

  const handlePathPctChange = useCallback((val: number) => {
    setPathPct(val);
  }, []);

  // Variant selection toggle handler
  const handleSelectVariant = useCallback((id: number | null) => {
    setSelectedVariantId(id);
  }, []);

  // Dataset reset action: restores sample dataset and 100% threshold sliders
  const handleReset = useCallback(async () => {
    setActivityPct(1.0);
    setPathPct(1.0);
    setSelectedVariantId(null);
    setMetricMode('frequency');
    setDurationMetric('median');
    setCurrentDataset({ type: 'sample' });

    lastQueriedRef.current = {
      activityPct: 1.0,
      pathPct: 1.0,
      datasetType: 'sample',
    };

    setLoading(true);
    setError(null);

    try {
      const result = await loadSampleDataset({
        activityPct: 1.0,
        pathPct: 1.0,
        selectedVariant: null,
      });
      setModel(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // CSV upload submit handler
  const handleUploadSubmit = useCallback(async (params: ParseCsvParams) => {
    setLoading(true);
    setError(null);
    setSelectedVariantId(null);
    setActivityPct(1.0);
    setPathPct(1.0);
    setCurrentDataset({
      type: 'custom',
      csvContent: params.csvContent,
      caseCol: params.caseCol,
      activityCol: params.activityCol,
      timeCol: params.timeCol,
    });

    lastQueriedRef.current = {
      activityPct: 1.0,
      pathPct: 1.0,
      datasetType: 'custom',
      csvContent: params.csvContent,
    };

    try {
      const result = await parseAndComputeDfg(params);
      setModel(result);
      setIsUploadOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // 1. Initial dataset load on mount
  useEffect(() => {
    let isCancelled = false;

    async function loadInitialData() {
      setLoading(true);
      setError(null);

      try {
        const result = await loadSampleDataset({
          activityPct: 1.0,
          pathPct: 1.0,
          selectedVariant: null,
        });

        if (!isCancelled) {
          setModel(result);
          isInitialMount.current = false;
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err instanceof Error ? err.message : String(err));
          isInitialMount.current = false;
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadInitialData();

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Debounced Slider Recalculation (300ms debounce timer)
  useEffect(() => {
    if (isInitialMount.current) {
      return;
    }

    const isSameAsLast =
      lastQueriedRef.current.activityPct === activityPct &&
      lastQueriedRef.current.pathPct === pathPct &&
      lastQueriedRef.current.datasetType === currentDataset.type &&
      lastQueriedRef.current.csvContent ===
        (currentDataset.type === 'custom' ? currentDataset.csvContent : undefined);

    if (isSameAsLast) {
      return;
    }

    let isCancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        let result: ProcessModelResult;
        if (currentDataset.type === 'sample') {
          result = await loadSampleDataset({
            activityPct,
            pathPct,
            selectedVariant: null,
          });
        } else {
          result = await parseAndComputeDfg({
            csvContent: currentDataset.csvContent,
            caseCol: currentDataset.caseCol,
            activityCol: currentDataset.activityCol,
            timeCol: currentDataset.timeCol,
            activityPct,
            pathPct,
            selectedVariant: null,
          });
        }

        if (!isCancelled) {
          lastQueriedRef.current = {
            activityPct,
            pathPct,
            datasetType: currentDataset.type,
            csvContent:
              currentDataset.type === 'custom'
                ? currentDataset.csvContent
                : undefined,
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
  }, [activityPct, pathPct, currentDataset]);

  // 3. ELK Layout Calculation and Reactive State Update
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
        });

        if (!isCancelled) {
          setNodes(layout.nodes);
          setEdges(layout.edges);
        }
      } catch (err) {
        console.error('Failed to compute ELK layout:', err);
      }
    }

    computeLayout();

    return () => {
      isCancelled = true;
    };
  }, [model, selectedVariantId, metricMode, durationMetric, setNodes, setEdges]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 select-none">
      {/* Top Navigation & KPI Summary Header */}
      <HeaderBar
        summary={model?.summary ?? null}
        onImportClick={() => setIsUploadOpen(true)}
        onResetClick={handleReset}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isSidebarOpen={isSidebarOpen}
        isLoading={loading}
      />

      {/* Main Viewport Container */}
      <div className="flex-1 relative flex overflow-hidden">
        {/* React Flow Canvas Container */}
        <div className="flex-1 relative h-full w-full">
          {/* Floating Control Toolbar */}
          <div className="absolute top-4 left-4 z-10 pointer-events-none">
            <ControlToolbar
              activityPct={activityPct}
              pathPct={pathPct}
              metricMode={metricMode}
              durationMetric={durationMetric}
              onActivityPctChange={handleActivityPctChange}
              onPathPctChange={handlePathPctChange}
              onMetricModeChange={setMetricMode}
              onDurationMetricChange={setDurationMetric}
              onFitView={handleFitView}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
            />
          </div>

          {/* Accessible Loading Overlay */}
          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs z-30 flex items-center justify-center select-none"
            >
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 shadow-2xl">
                <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" />
                <span className="text-xs font-medium text-slate-200">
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
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl max-w-sm">
                <p className="text-sm font-medium text-slate-200">No Visible Activities</p>
                <p className="text-xs text-slate-400 mt-1">
                  No activities match the current filter thresholds. Increase activity threshold or reset sample dataset.
                </p>
              </div>
            </div>
          )}

          {/* Interactive React Flow Canvas */}
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.1}
            maxZoom={2.5}
          >
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#334155" />
            <Controls className="!bg-slate-900 !border !border-slate-800 !rounded-xl !shadow-xl [&>button]:!bg-slate-900 [&>button]:!border-slate-800 [&>button]:!fill-slate-300 [&>button:hover]:!bg-slate-800" />
            <MiniMap
              nodeStrokeColor="#64748b"
              nodeColor="#334155"
              maskColor="rgba(15, 23, 42, 0.7)"
              className="!bg-slate-900 !border !border-slate-800 !rounded-xl !shadow-xl"
            />
          </ReactFlow>
        </div>

        {/* Process Variants Drawer */}
        <VariantSidebar
          variants={model?.variants ?? []}
          selectedVariantId={selectedVariantId}
          onSelectVariant={handleSelectVariant}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />
      </div>

      {/* CSV File Upload Wizard Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSubmit={handleUploadSubmit}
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
