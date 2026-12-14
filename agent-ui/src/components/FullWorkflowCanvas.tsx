import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  NodeToolbar,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Expand,
  GitBranch,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Scan,
  Server,
  Shrink,
  Sparkles,
  User,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { SelectedServerInfo } from '@/components/WorkflowGraph';

export type { SelectedServerInfo };

export interface ResourceReadInfo {
  server: string;
  uri: string;
  data: unknown;
}

export interface PromptLoadedInfo {
  server: string;
  name: string;
  description?: string;
  text: string;
}

export interface WorkflowTurnData {
  id: string;
  prompt: string;
  answer: string;
  loading: boolean;
  routed?: {
    productName?: string;
    strategy?: string;
    reason?: string;
    routerReason?: string;
    routerPrompt?: string | null;
    model?: string;
    readOnlyMode?: boolean | null;
    availableTools?: string[];
    selectedServers?: SelectedServerInfo[];
  };
  resourcesRead?: ResourceReadInfo[];
  promptsLoaded?: PromptLoadedInfo[];
  toolCalls: Array<{ toolCallId?: string; toolName?: string; args?: unknown }>;
  toolResults: Array<{ toolCallId?: string; toolName?: string; result?: unknown }>;
  error?: string;
  durationMs?: number;
}

export const SHOWCASE_TURNS: Array<{
  key: string;
  label: string;
  badge: string;
  turn: WorkflowTurnData;
}> = [
  {
    key: 'multi-llm-cross-product',
    label: 'Showcase: 3 LLM Calls (Cross-Product + SLA)',
    badge: '3 LLM Boxes',
    turn: {
      id: 'showcase-3-llm',
      prompt: 'Check today’s failed pricing batch and confirm if we breached the EOD settlement SLA cutoff.',
      answer:
        '**BOND-BATCH-2026-004** (`BOND_EOD_PRICING`) failed with `ERR_MISSING_YIELD_CURVE` (6 failed trades). Because the EOD Fixed Income SLA cutoff is **18:30 EST**, operations should escalate to `#bond-ops-escalation`.',
      loading: false,
      durationMs: 4820,
      routed: {
        productName: 'BOND',
        strategy: 'llm-router',
        routerReason: 'Ambiguous cross-desk wording required Qwen3 classifier to select BOND + COMMON.',
        routerPrompt: 'Classify product from query: BOND | CDS | LOAN | ALL -> BOND',
        model: 'qwen3:8b',
        readOnlyMode: true,
        selectedServers: [
          {
            name: 'COMMON',
            mcpUrl: 'http://localhost:8084/mcp',
            role: 'common',
            readOnlyMode: true,
            mcpEnabled: true,
            availableTools: ['get_market_calendar', 'get_sla_thresholds', 'list_platform_capabilities'],
          },
          {
            name: 'BOND',
            mcpUrl: 'http://localhost:8081/mcp',
            role: 'product',
            readOnlyMode: true,
            mcpEnabled: true,
            availableTools: [
              'get_batch_status',
              'list_batches',
              'list_failed_batches',
              'investigate_batch_failure',
              'get_trade_data_summary',
              'get_result_summary',
            ],
          },
        ],
      },
      resourcesRead: [
        {
          server: 'BOND',
          uri: 'batch://service/overview',
          data: {
            productName: 'BOND',
            instanceId: 'bond-service-8081',
            readOnlyMode: true,
            totalBatches: 5,
            statusCounts: { FAILED: 1, PARTIAL_FAILURE: 1, RUNNING: 1, COMPLETED: 2 },
          },
        },
        {
          server: 'COMMON',
          uri: 'ops://sla/thresholds',
          data: { bondEodCutoffEst: '18:30', escalationChannel: '#bond-ops-escalation' },
        },
      ],
      promptsLoaded: [
        {
          server: 'COMMON',
          name: 'cross_product_triage_prompt',
          text: '1) Inspect failed batches on the product MCP without inventing IDs. 2) Call get_sla_thresholds from Common Ops MCP. 3) Cite exact error codes and EST cutoffs.',
        },
        {
          server: 'BOND',
          name: 'investigate_failure_runbook',
          text: 'Use investigate_batch_failure for root cause and bounded failed trade samples.',
        },
      ],
      toolCalls: [
        { toolCallId: 'sc-1', toolName: 'investigate_batch_failure', args: { batchId: 'BOND-BATCH-2026-004' } },
        { toolCallId: 'sc-2', toolName: 'get_sla_thresholds', args: {} },
      ],
      toolResults: [
        {
          toolCallId: 'sc-1',
          toolName: 'investigate_batch_failure',
          result: {
            productName: 'BOND',
            instanceId: 'bond-service-8081',
            readOnlyMode: true,
            data: {
              batchId: 'BOND-BATCH-2026-004',
              status: 'FAILED',
              errorCode: 'ERR_MISSING_YIELD_CURVE',
              failedRecords: 6,
              totalRecords: 40,
            },
          },
        },
        {
          toolCallId: 'sc-2',
          toolName: 'get_sla_thresholds',
          result: {
            productName: 'COMMON',
            data: { bondEodCutoffEst: '18:30', escalationChannel: '#bond-ops-escalation' },
          },
        },
      ],
    },
  },
  {
    key: 'keyword-cds-write',
    label: 'Showcase: Keyword Route + Read-Write Trigger',
    badge: '2 LLM Boxes',
    turn: {
      id: 'showcase-cds-rw',
      prompt: 'Trigger a CDS_MARGIN_CALC batch on CDS.',
      answer: 'Triggered **CDS-BATCH-2026-009** (`CDS_MARGIN_CALC`) in Dev/UAT Read-Write mode.',
      loading: false,
      durationMs: 2640,
      routed: {
        productName: 'CDS',
        strategy: 'keyword',
        routerReason: 'Matched deterministic product code & batch type for CDS.',
        routerPrompt: null,
        model: 'qwen3:8b',
        readOnlyMode: false,
        selectedServers: [
          {
            name: 'COMMON',
            mcpUrl: 'http://localhost:8084/mcp',
            role: 'common',
            readOnlyMode: true,
            mcpEnabled: true,
            availableTools: ['get_market_calendar', 'get_sla_thresholds', 'list_platform_capabilities'],
          },
          {
            name: 'CDS',
            mcpUrl: 'http://localhost:8082/mcp',
            role: 'product',
            readOnlyMode: false,
            mcpEnabled: true,
            availableTools: ['get_batch_status', 'list_batches', 'trigger_batch'],
          },
        ],
      },
      resourcesRead: [
        {
          server: 'CDS',
          uri: 'batch://service/overview',
          data: { productName: 'CDS', instanceId: 'cds-service-8082', readOnlyMode: false, totalBatches: 3 },
        },
      ],
      promptsLoaded: [
        {
          server: 'CDS',
          name: 'batch_status_check',
          text: 'Verify supported batch types before invoking trigger_batch in Read-Write mode.',
        },
      ],
      toolCalls: [
        {
          toolCallId: 'sc-3',
          toolName: 'trigger_batch',
          args: { batchType: 'CDS_MARGIN_CALC', triggeredBy: 'operator-ui' },
        },
      ],
      toolResults: [
        {
          toolCallId: 'sc-3',
          toolName: 'trigger_batch',
          result: {
            productName: 'CDS',
            instanceId: 'cds-service-8082',
            readOnlyMode: false,
            data: { batchId: 'CDS-BATCH-2026-009', status: 'RUNNING', batchType: 'CDS_MARGIN_CALC' },
          },
        },
      ],
    },
  },
];

type NodeTone = 'active' | 'done' | 'info' | 'dim' | 'danger';
type StageKey = 'routing' | 'mcp' | 'execution';

interface WorkflowCardData extends Record<string, unknown> {
  title: string;
  subtitle: string;
  tone: NodeTone;
  icon: string;
  selected?: boolean;
  expanded?: boolean;
  details?: string[];
  badgeText?: string;
  onToggleExpand?: (id: string) => void;
  onInspect?: (id: string) => void;
}

interface StageGroupData extends Record<string, unknown> {
  stageKey: StageKey;
  title: string;
  subtitle: string;
  collapsed: boolean;
  onToggleStage: (key: StageKey) => void;
}

function WorkflowNodeCard({ id, data }: { id: string; data: WorkflowCardData }) {
  const toneStyles: Record<NodeTone, string> = {
    active: 'border-amber-400 bg-amber-500/15 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.2)]',
    done: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-100',
    info: 'border-cyan-500/70 bg-cyan-500/15 text-cyan-100',
    dim: 'border-zinc-700 bg-zinc-900/90 text-zinc-400 opacity-75',
    danger: 'border-rose-500/80 bg-rose-500/15 text-rose-100',
  };

  const renderIcon = () => {
    if (data.tone === 'active') return <Loader2 className="h-4 w-4 animate-spin text-amber-300" />;
    switch (data.icon) {
      case 'user':
        return <User className="h-4 w-4 text-emerald-300" />;
      case 'router':
        return <GitBranch className="h-4 w-4 text-cyan-300" />;
      case 'server':
        return <Server className="h-4 w-4 text-cyan-300" />;
      case 'context':
        return <BookOpen className="h-4 w-4 text-amber-300" />;
      case 'llm':
        return <Cpu className="h-4 w-4 text-violet-300" />;
      case 'tool':
        return <Wrench className="h-4 w-4 text-emerald-300" />;
      case 'answer':
        return <CheckCircle2 className="h-4 w-4 text-emerald-300" />;
      default:
        return <Database className="h-4 w-4 text-zinc-300" />;
    }
  };

  const hasDetails = Boolean(data.details && data.details.length > 0);

  return (
    <>
      <NodeToolbar isVisible={Boolean(data.selected)} position={Position.Bottom} offset={8} className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900/95 px-1.5 py-1 shadow-lg whitespace-nowrap">
        {hasDetails && data.onToggleExpand && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleExpand?.(id);
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-cyan-300 hover:bg-zinc-800 cursor-pointer"
          >
            {data.expanded ? <Shrink className="h-3 w-3" /> : <Expand className="h-3 w-3" />}
            {data.expanded ? 'Collapse' : 'Expand'}
          </button>
        )}
        {data.onInspect && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onInspect?.(id);
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-zinc-800 cursor-pointer"
          >
            Inspect
          </button>
        )}
      </NodeToolbar>
      <div
        className={`w-[235px] rounded-xl border px-3 py-2.5 text-left transition-all ${toneStyles[data.tone]} ${
          data.selected ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-zinc-950' : ''
        }`}
      >
        <Handle type="target" position={Position.Left} className="!bg-zinc-500 !w-2 !h-2" />
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {renderIcon()}
            <span className="text-xs font-semibold truncate">{data.title}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {data.badgeText && (
              <span className="rounded bg-zinc-950/70 border border-zinc-700/80 px-1.5 py-0.5 text-[9px] font-mono text-zinc-300">
                {data.badgeText}
              </span>
            )}
            {hasDetails && data.onToggleExpand && (
              <button
                type="button"
                title={data.expanded ? 'Collapse details' : 'Expand details'}
                onClick={(e) => {
                  e.stopPropagation();
                  data.onToggleExpand?.(id);
                }}
                className="rounded p-0.5 hover:bg-zinc-800/80 text-zinc-300 cursor-pointer"
              >
                {data.expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 text-[11px] opacity-80 truncate">{data.subtitle}</p>
        {data.expanded && hasDetails && (
          <div className="mt-2 pt-2 border-t border-zinc-700/60 space-y-1 text-[10px] font-mono text-zinc-200">
            {data.details!.map((line, idx) => (
              <div key={idx} className="truncate opacity-90">
                • {line}
              </div>
            ))}
          </div>
        )}
        <Handle type="source" position={Position.Right} className="!bg-zinc-500 !w-2 !h-2" />
      </div>
    </>
  );
}

function StageGroupNode({ data }: { data: StageGroupData }) {
  return (
    <div className="h-full w-full rounded-2xl border border-dashed border-zinc-700/80 bg-zinc-900/35 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">{data.title}</span>
          <span className="text-[10px] text-zinc-500">{data.subtitle}</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onToggleStage(data.stageKey);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:border-cyan-500/60 hover:text-cyan-300 cursor-pointer"
        >
          {data.collapsed ? <Expand className="h-3 w-3" /> : <Shrink className="h-3 w-3" />}
          {data.collapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>
    </div>
  );
}

const nodeTypes = {
  workflowCard: WorkflowNodeCard,
  stageGroup: StageGroupNode,
};

function FullWorkflowCanvasInner({
  turn,
  renderSummary,
  showcaseMode,
  onSelectMode,
  selectedShowcaseKey,
  onSelectShowcaseKey,
}: {
  turn: WorkflowTurnData | null;
  renderSummary: (payload: unknown) => React.ReactNode;
  showcaseMode: 'live' | 'showcase';
  onSelectMode: (mode: 'live' | 'showcase') => void;
  selectedShowcaseKey: string;
  onSelectShowcaseKey: (key: string) => void;
}) {
  const { fitView, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const [selectedNodeId, setSelectedNodeId] = useState<string>('context');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showInspectorInFullscreen, setShowInspectorInFullscreen] = useState<boolean>(false);
  const openInspector = (id: string) => {
    setSelectedNodeId(id);
    if (isFullscreen) {
      setShowInspectorInFullscreen(true);
    }
  };
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({
    context: true,
    'qwen-select': false,
  });
  const [collapsedStages, setCollapsedStages] = useState<Record<StageKey, boolean>>({
    routing: false,
    mcp: false,
    execution: false,
  });

  const activeTurn = useMemo(() => {
    if (showcaseMode === 'showcase') {
      return SHOWCASE_TURNS.find((s) => s.key === selectedShowcaseKey)?.turn || SHOWCASE_TURNS[0].turn;
    }
    return turn;
  }, [showcaseMode, selectedShowcaseKey, turn]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitView({ duration: 300, padding: 0.14 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isFullscreen, collapsedStages, showcaseMode, selectedShowcaseKey, activeTurn?.id, fitView]);

  const toggleCardExpand = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleStage = (key: StageKey) => {
    setCollapsedStages((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAll = () => {
    setCollapsedStages({ routing: false, mcp: false, execution: false });
    const nextCards: Record<string, boolean> = {};
    ['query', 'router', 'branch-code', 'branch-llm', 'context', 'qwen-select', 'qwen-answer'].forEach(
      (k) => (nextCards[k] = true)
    );
    setExpandedCards(nextCards);
  };

  const collapseAll = () => {
    setCollapsedStages({ routing: true, mcp: true, execution: true });
    setExpandedCards({});
  };

  const { nodes, edges } = useMemo(() => {
    if (!activeTurn) {
      return { nodes: [] as Node[], edges: [] as Edge[] };
    }

    const routed = activeTurn.routed;
    const strategy = routed?.strategy;
    const isLlmRouter = strategy === 'llm-router';
    const servers: SelectedServerInfo[] =
      routed?.selectedServers && routed.selectedServers.length > 0
        ? routed.selectedServers
        : routed?.productName
        ? [
            {
              name: routed.productName,
              mcpUrl: '',
              role: 'product',
              readOnlyMode: routed.readOnlyMode,
              availableTools: routed.availableTools || [],
              mcpEnabled: true,
            },
          ]
        : [];

    const toolsDone = activeTurn.toolCalls.length > 0 && activeTurn.toolResults.length >= activeTurn.toolCalls.length;
    const hasAnswer = Boolean(activeTurn.answer);
    const resources = activeTurn.resourcesRead || [];
    const prompts = activeTurn.promptsLoaded || [];

    const n: Node[] = [
      {
        id: 'query',
        type: 'workflowCard',
        position: { x: 20, y: 175 },
        data: {
          title: 'User Query',
          subtitle: activeTurn.prompt.slice(0, 32) + (activeTurn.prompt.length > 32 ? '...' : ''),
          tone: 'done',
          icon: 'user',
          selected: selectedNodeId === 'query',
          expanded: Boolean(expandedCards['query']),
          details: [activeTurn.prompt.slice(0, 56)],
          onToggleExpand: toggleCardExpand,
          onInspect: openInspector,
        },
      },
    ];
    const e: Edge[] = [];

    // Stage 1: Routing (Expandable Group)
    const routingCollapsed = collapsedStages.routing;
    if (routingCollapsed) {
      n.push({
        id: 'stage-routing-summary',
        type: 'workflowCard',
        position: { x: 300, y: 175 },
        data: {
          title: 'Stage 1: Routing (Collapsed)',
          subtitle: routed ? `${strategy} → ${routed.productName}` : 'Routing...',
          badgeText: isLlmRouter ? 'LLM #1' : 'CODE',
          tone: routed ? 'info' : 'active',
          icon: isLlmRouter ? 'llm' : 'router',
          selected: selectedNodeId === 'router',
          expanded: Boolean(expandedCards['stage-routing-summary']),
          details: [
            `Strategy: ${strategy || 'pending'}`,
            routed?.routerReason || routed?.reason || 'Deterministic or LLM route',
          ],
          onToggleExpand: toggleCardExpand,
          onInspect: () => setSelectedNodeId('router'),
        },
      });
      e.push({
        id: 'e-q-rsum',
        source: 'query',
        target: 'stage-routing-summary',
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: '#10b981' },
      });
    } else {
      n.push(
        {
          id: 'group-routing',
          type: 'stageGroup',
          position: { x: 285, y: 30 },
          style: { width: 535, height: 340 },
          data: {
            stageKey: 'routing',
            title: 'Stage 1: 3-Tier Routing',
            subtitle: isLlmRouter ? 'LLM #1 invoked' : 'Zero-LLM code route',
            collapsed: false,
            onToggleStage: toggleStage,
          },
        },
        {
          id: 'router',
          type: 'workflowCard',
          parentId: 'group-routing',
          extent: 'parent',
          position: { x: 18, y: 145 },
          data: {
            title: '3-Tier Product Router',
            subtitle: routed ? `Strategy: ${strategy}` : 'Classifying...',
            tone: routed ? 'info' : 'active',
            icon: 'router',
            selected: selectedNodeId === 'router',
            expanded: Boolean(expandedCards['router']),
            details: [routed?.routerReason || routed?.reason || 'Evaluating explicit -> keyword -> Qwen3'],
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        },
        {
          id: 'branch-code',
          type: 'workflowCard',
          parentId: 'group-routing',
          extent: 'parent',
          position: { x: 280, y: 55 },
          data: {
            title: 'Code Router',
            subtitle: 'explicit / keyword match',
            badgeText: 'TIER 1-2',
            tone: routed ? (!isLlmRouter ? 'done' : 'dim') : 'dim',
            icon: 'router',
            selected: selectedNodeId === 'branch-code',
            expanded: Boolean(expandedCards['branch-code']),
            details: ['Deterministic product & batch prefix match'],
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        },
        {
          id: 'branch-llm',
          type: 'workflowCard',
          parentId: 'group-routing',
          extent: 'parent',
          position: { x: 280, y: 215 },
          data: {
            title: 'Qwen3 (Route MCP)',
            subtitle: 'LLM #1 Classifier (/no_think)',
            badgeText: 'LLM #1',
            tone: routed ? (isLlmRouter ? 'done' : 'dim') : 'active',
            icon: 'llm',
            selected: selectedNodeId === 'branch-llm',
            expanded: Boolean(expandedCards['branch-llm']),
            details: [routed?.routerPrompt || 'Skipped when Code Router matches'],
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        }
      );
      e.push(
        {
          id: 'e-q-r',
          source: 'query',
          target: 'router',
          animated: !routed,
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: '#10b981' },
        },
        {
          id: 'e-r-code',
          source: 'router',
          target: 'branch-code',
          animated: Boolean(routed && !isLlmRouter),
          markerEnd: { type: MarkerType.ArrowClosed },
          style: {
            stroke: routed && !isLlmRouter ? '#06b6d4' : '#3f3f46',
            strokeDasharray: isLlmRouter ? '4 4' : undefined,
          },
        },
        {
          id: 'e-r-llm',
          source: 'router',
          target: 'branch-llm',
          animated: Boolean(!routed || isLlmRouter),
          markerEnd: { type: MarkerType.ArrowClosed },
          style: {
            stroke: isLlmRouter ? '#a78bfa' : '#3f3f46',
            strokeDasharray: !isLlmRouter ? '4 4' : undefined,
          },
        }
      );
    }

    const routingExitId = routingCollapsed
      ? 'stage-routing-summary'
      : isLlmRouter
      ? 'branch-llm'
      : 'branch-code';

    // Stage 2: MCP Discovery & Context (Expandable Group)
    const mcpCollapsed = collapsedStages.mcp;
    const mcpStartX = routingCollapsed ? 600 : 865;

    if (mcpCollapsed) {
      n.push({
        id: 'stage-mcp-summary',
        type: 'workflowCard',
        position: { x: mcpStartX, y: 175 },
        data: {
          title: 'Stage 2: MCP Context (Collapsed)',
          subtitle: `${servers.length} servers • ${resources.length} res • ${prompts.length} prompts`,
          badgeText: 'MCP',
          tone: 'done',
          icon: 'context',
          selected: selectedNodeId === 'context',
          expanded: Boolean(expandedCards['stage-mcp-summary']),
          details: [
            `Servers: ${servers.map((s) => s.name).join(', ') || 'none'}`,
            ...resources.map((r) => `res: ${r.uri}`),
            ...prompts.map((p) => `prompt: ${p.name}`),
          ],
          onToggleExpand: toggleCardExpand,
          onInspect: () => setSelectedNodeId('context'),
        },
      });
      e.push({
        id: 'e-rexit-mcpsum',
        source: routingExitId,
        target: 'stage-mcp-summary',
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: '#06b6d4' },
      });
    } else {
      n.push({
        id: 'group-mcp',
        type: 'stageGroup',
        position: { x: mcpStartX, y: 30 },
        style: { width: 540, height: 340 },
        data: {
          stageKey: 'mcp',
          title: 'Stage 2: MCP Binding & Context',
          subtitle: `${servers.length} servers • resources/read • prompts/get`,
          collapsed: false,
          onToggleStage: toggleStage,
        },
      });

      const serverStartY = 155 - ((Math.max(servers.length, 1) - 1) * 110) / 2;
      servers.forEach((srv, idx) => {
        const sid = `server-${srv.name}`;
        n.push({
          id: sid,
          type: 'workflowCard',
          parentId: 'group-mcp',
          extent: 'parent',
          position: { x: 18, y: serverStartY + idx * 110 },
          data: {
            title: `${srv.name} (${srv.role === 'common' ? 'Common' : 'Product'})`,
            subtitle: srv.mcpEnabled
              ? `${(srv.availableTools || []).length} tools • ${srv.readOnlyMode ? 'RO' : 'RW'}`
              : 'MCP Disabled (404)',
            badgeText: srv.mcpEnabled ? (srv.readOnlyMode ? 'RO' : 'RW') : 'OFF',
            tone: !srv.mcpEnabled ? 'danger' : 'info',
            icon: 'server',
            selected: selectedNodeId === sid,
            expanded: Boolean(expandedCards[sid]),
            details: (srv.availableTools || []).slice(0, 4),
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        });
        e.push({
          id: `e-branch-${sid}`,
          source: routingExitId,
          target: sid,
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: srv.mcpEnabled ? '#06b6d4' : '#f43f5e' },
        });
        e.push({
          id: `e-${sid}-ctx`,
          source: sid,
          target: 'context',
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: srv.mcpEnabled ? '#06b6d4' : '#3f3f46' },
        });
      });

      n.push({
        id: 'context',
        type: 'workflowCard',
        parentId: 'group-mcp',
        extent: 'parent',
        position: { x: 285, y: 145 },
        data: {
          title: 'MCP Resources & Prompts',
          subtitle: `${resources.length} resources • ${prompts.length} prompts`,
          badgeText: 'CONTEXT',
          tone: resources.length > 0 || prompts.length > 0 ? 'done' : 'info',
          icon: 'context',
          selected: selectedNodeId === 'context',
          expanded: Boolean(expandedCards['context']),
          details: [
            ...resources.map((r) => `res: [${r.server}] ${r.uri}`),
            ...prompts.map((p) => `prompt: [${p.server}] ${p.name}`),
          ],
          onToggleExpand: toggleCardExpand,
          onInspect: openInspector,
        },
      });
    }

    const mcpExitId = mcpCollapsed ? 'stage-mcp-summary' : 'context';
    const execStartX = mcpStartX + (mcpCollapsed ? 290 : 585);
    const llmSelectLabel = isLlmRouter ? 'LLM #2' : 'LLM #1';
    const llmAnswerLabel = isLlmRouter ? 'LLM #3' : 'LLM #2';

    // Stage 3: Multi-Turn LLM + Tool Execution Loop (Expandable Group)
    const execCollapsed = collapsedStages.execution;
    if (execCollapsed) {
      n.push({
        id: 'stage-exec-summary',
        type: 'workflowCard',
        position: { x: execStartX, y: 175 },
        data: {
          title: 'Stage 3: LLM + Tool Loop (Collapsed)',
          subtitle: `${activeTurn.toolCalls.length} tool(s) • ${activeTurn.durationMs ?? '...'} ms`,
          badgeText: isLlmRouter ? 'LLM #2→#3' : 'LLM #1→#2',
          tone: hasAnswer ? 'done' : activeTurn.error ? 'danger' : 'active',
          icon: 'answer',
          selected: selectedNodeId === 'qwen-answer',
          expanded: Boolean(expandedCards['stage-exec-summary']),
          details: activeTurn.toolCalls.map((tc) => `tool: ${tc.toolName}`),
          onToggleExpand: toggleCardExpand,
          onInspect: () => setSelectedNodeId('qwen-answer'),
        },
      });
      e.push({
        id: 'e-mcp-execsum',
        source: mcpExitId,
        target: 'stage-exec-summary',
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: '#10b981' },
      });
    } else {
      const toolList =
        activeTurn.toolCalls.length > 0
          ? activeTurn.toolCalls
          : [{ toolCallId: 'none', toolName: 'No Tool Called', args: {} }];
      const groupHeight = Math.max(340, toolList.length * 120 + 80);

      n.push(
        {
          id: 'group-exec',
          type: 'stageGroup',
          position: { x: execStartX, y: 30 },
          style: { width: 815, height: groupHeight },
          data: {
            stageKey: 'execution',
            title: 'Stage 3: Multi-Turn LLM & Tool Loop',
            subtitle: `${toolList.length} tool call(s) • multiple LLM turns`,
            collapsed: false,
            onToggleStage: toggleStage,
          },
        },
        {
          id: 'qwen-select',
          type: 'workflowCard',
          parentId: 'group-exec',
          extent: 'parent',
          position: { x: 18, y: groupHeight / 2 - 42 },
          data: {
            title: 'Qwen3 Turn 1 (Select)',
            subtitle: routed?.model || 'qwen3:8b',
            badgeText: llmSelectLabel,
            tone: activeTurn.loading && activeTurn.toolCalls.length === 0 && !hasAnswer ? 'active' : 'done',
            icon: 'llm',
            selected: selectedNodeId === 'qwen-select',
            expanded: Boolean(expandedCards['qwen-select']),
            details: [
              `Bound tools: ${servers.reduce((acc, s) => acc + (s.availableTools?.length || 0), 0)}`,
              `Selected: ${activeTurn.toolCalls.map((t) => t.toolName).join(', ') || 'none'}`,
            ],
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        }
      );

      e.push({
        id: 'e-ctx-q1',
        source: mcpExitId,
        target: 'qwen-select',
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: '#10b981' },
      });

      const toolStartY = groupHeight / 2 - 42 - ((toolList.length - 1) * 115) / 2;
      toolList.forEach((tc, idx) => {
        const tid = `tool-${idx}`;
        const hasResult = activeTurn.toolResults.some((tr) => tr.toolCallId === tc.toolCallId);
        n.push({
          id: tid,
          type: 'workflowCard',
          parentId: 'group-exec',
          extent: 'parent',
          position: { x: 290, y: toolStartY + idx * 115 },
          data: {
            title: tc.toolName || 'Tool',
            subtitle: tc.toolCallId === 'none' ? 'Policy / Direct' : hasResult ? 'Returned JSON' : 'Executing...',
            badgeText: 'MCP CALL',
            tone: tc.toolCallId === 'none' ? 'dim' : hasResult ? 'done' : 'active',
            icon: 'tool',
            selected: selectedNodeId === tid,
            expanded: Boolean(expandedCards[tid]),
            details: [JSON.stringify(tc.args || {})],
            onToggleExpand: toggleCardExpand,
            onInspect: openInspector,
          },
        });
        e.push({
          id: `e-q1-${tid}`,
          source: 'qwen-select',
          target: tid,
          animated: activeTurn.loading && !hasResult && tc.toolCallId !== 'none',
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: tc.toolCallId === 'none' ? '#52525b' : '#10b981' },
        });
        e.push({
          id: `e-${tid}-q2`,
          source: tid,
          target: 'qwen-answer',
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: hasResult ? '#10b981' : '#52525b' },
        });
      });

      n.push({
        id: 'qwen-answer',
        type: 'workflowCard',
        parentId: 'group-exec',
        extent: 'parent',
        position: { x: 560, y: groupHeight / 2 - 42 },
        data: {
          title: 'Qwen3 Turn 2 → Answer',
          subtitle: activeTurn.durationMs !== undefined ? `${activeTurn.durationMs} ms` : 'Synthesizing...',
          badgeText: llmAnswerLabel,
          tone: toolsDone && activeTurn.loading && !hasAnswer ? 'active' : hasAnswer ? 'done' : activeTurn.error ? 'danger' : 'dim',
          icon: 'answer',
          selected: selectedNodeId === 'qwen-answer',
          expanded: Boolean(expandedCards['qwen-answer']),
          details: [activeTurn.answer ? activeTurn.answer.slice(0, 64) + '...' : 'Pending synthesis'],
          onToggleExpand: toggleCardExpand,
          onInspect: openInspector,
        },
      });
    }

    return { nodes: n, edges: e };
  }, [activeTurn, selectedNodeId, expandedCards, collapsedStages]);

  const showRightInspector = !isFullscreen || showInspectorInFullscreen;
  const containerClass = isFullscreen
    ? 'fixed inset-0 z-50 bg-zinc-950 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3'
    : 'h-full min-h-[420px] grid grid-cols-1 lg:grid-cols-12 gap-4';

  return (
    <div className={containerClass}>
      {/* Left: Spacious React Flow 13 Canvas */}
      <div className={`${showRightInspector ? 'lg:col-span-8' : 'lg:col-span-12'} rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden relative`}>
        {!activeTurn ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
            <Sparkles className="h-8 w-8 text-cyan-400" />
            <p className="text-sm text-zinc-200 font-medium">
              Run a query in Agent Chat &amp; Trace, or switch to the Flow Showcase!
            </p>
            <button
              type="button"
              onClick={() => onSelectMode('showcase')}
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
            >
              Launch 3-LLM Flow Showcase
            </button>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            forceColorMode="dark"
            minZoom={0.15}
            maxZoom={2.5}
            fitView
            onNodeClick={(_, node) => {
              if (!node.id.startsWith('group-')) {
                setSelectedNodeId(
                  node.id === 'stage-routing-summary'
                    ? 'router'
                    : node.id === 'stage-mcp-summary'
                    ? 'context'
                    : node.id === 'stage-exec-summary'
                    ? 'qwen-answer'
                    : node.id
                );
              }
            }}
          >
            <Panel position="top-left" className="!left-2 !right-2 !top-2 !m-0 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/95 p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => onSelectMode('live')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    showcaseMode === 'live'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Live Turn
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('showcase')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                    showcaseMode === 'showcase'
                      ? 'bg-violet-500/20 text-violet-200 border border-violet-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="h-3 w-3" /> Flow Showcase
                </button>
                {showcaseMode === 'showcase' && (
                  <select
                    value={selectedShowcaseKey}
                    onChange={(e) => onSelectShowcaseKey(e.target.value)}
                    className="h-7 rounded-md border border-zinc-700 bg-zinc-950 px-2 text-[11px] text-zinc-200 max-w-[230px]"
                  >
                    {SHOWCASE_TURNS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                )}
                <span className="h-4 w-px bg-zinc-800 mx-0.5" />
                <button
                  type="button"
                  onClick={expandAll}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200 hover:border-cyan-500/50 cursor-pointer"
                >
                  <Expand className="h-3 w-3 text-cyan-400" /> Expand All
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200 hover:border-cyan-500/50 cursor-pointer"
                >
                  <Shrink className="h-3 w-3 text-zinc-400" /> Collapse All
                </button>
              </div>

              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/95 p-1 shadow-xl">
                  <button
                    type="button"
                    title="Zoom Out"
                    onClick={() => zoomOut({ duration: 200 })}
                    className="rounded px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Zoom In"
                    onClick={() => zoomIn({ duration: 200 })}
                    className="rounded px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="100% Zoom"
                    onClick={() => zoomTo(1, { duration: 250 })}
                    className="rounded px-2 py-1 text-[11px] font-mono text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    title="Fit Graph to Screen"
                    onClick={() => fitView({ duration: 250, padding: 0.12 })}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    <Scan className="h-3.5 w-3.5 text-emerald-400" /> Fit
                  </button>
                </div>

                {isFullscreen && (
                  <button
                    type="button"
                    onClick={() => setShowInspectorInFullscreen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/95 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-cyan-500/50 shadow-xl cursor-pointer"
                  >
                    {showInspectorInFullscreen ? (
                      <PanelRightClose className="h-3.5 w-3.5 text-cyan-400" />
                    ) : (
                      <PanelRightOpen className="h-3.5 w-3.5 text-cyan-400" />
                    )}
                    {showInspectorInFullscreen ? 'Hide Inspector' : 'Node Inspector'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsFullscreen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-zinc-900/95 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/15 shadow-xl cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {isFullscreen ? 'Exit Full Screen (Esc)' : 'Expand Full Screen'}
                </button>
              </div>
            </Panel>

            <Background variant={BackgroundVariant.Dots} color="#27272a" gap={18} />
            <Controls className="!bg-zinc-900 !border-zinc-700 [&>button]:!bg-zinc-900 [&>button]:!border-zinc-700 [&>button]:!text-zinc-200 [&>button:hover]:!bg-zinc-800" />
            <MiniMap nodeColor="#10b981" maskColor="rgba(9,9,11,0.75)" />
          </ReactFlow>
        )}
      </div>

      {/* Right: Detailed Node Inspector */}
      {showRightInspector && (
      <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 overflow-y-auto space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Node Inspector</span>
            <h3 className="text-sm font-semibold text-zinc-100">{selectedNodeId}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {showcaseMode === 'showcase' && <Badge variant="warning">Showcase</Badge>}
            <Badge variant="info">{activeTurn?.routed?.strategy || 'pending'}</Badge>
          </div>
        </div>

        {activeTurn && (
          <>
            {selectedNodeId === 'query' && (
              <div className="text-xs text-zinc-200 space-y-2">
                <p className="text-zinc-400">Operator Prompt:</p>
                <pre className="rounded bg-zinc-950 p-2.5 whitespace-pre-wrap border border-zinc-800">{activeTurn.prompt}</pre>
              </div>
            )}

            {(selectedNodeId === 'router' || selectedNodeId === 'branch-code' || selectedNodeId === 'branch-llm') && (
              <div className="text-xs space-y-2">
                <p className="text-zinc-300">
                  <span className="text-zinc-400">Strategy:</span> <code className="text-cyan-300">{activeTurn.routed?.strategy}</code>
                </p>
                <p className="text-zinc-300">{activeTurn.routed?.routerReason || activeTurn.routed?.reason}</p>
                {activeTurn.routed?.routerPrompt && (
                  <pre className="rounded bg-zinc-950 p-2 text-[11px] text-amber-200 whitespace-pre-wrap border border-zinc-800">
                    {activeTurn.routed.routerPrompt}
                  </pre>
                )}
              </div>
            )}

            {selectedNodeId.startsWith('server-') && activeTurn.routed?.selectedServers && (
              (() => {
                const name = selectedNodeId.replace('server-', '');
                const srv = activeTurn.routed.selectedServers.find((s) => s.name === name);
                if (!srv) return null;
                return (
                  <div className="space-y-2 text-xs">
                    <p><span className="text-zinc-400">Server:</span> <strong>{srv.name}</strong> ({srv.role})</p>
                    <p><span className="text-zinc-400">MCP URL:</span> <code className="text-zinc-200">{srv.mcpUrl}</code></p>
                    <p><span className="text-zinc-400">Mode:</span> {srv.mcpEnabled ? (srv.readOnlyMode ? 'Read-Only' : 'Read-Write') : 'MCP Disabled (404)'}</p>
                    <div>
                      <p className="text-zinc-400 mb-1">tools/list ({(srv.availableTools || []).length}) — green = called:</p>
                      <div className="flex flex-wrap gap-1">
                        {(srv.availableTools || []).map((t) => (
                          <Badge
                            key={t}
                            variant={activeTurn.toolCalls.some((tc) => tc.toolName === t) ? 'success' : 'default'}
                          >
                            {t}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()
            )}

            {selectedNodeId === 'context' && (
              <div className="space-y-3 text-xs">
                <div>
                  <p className="text-zinc-400 font-semibold mb-1">MCP Resources Read ({(activeTurn.resourcesRead || []).length})</p>
                  {(activeTurn.resourcesRead || []).map((r, i) => (
                    <details key={`${r.server}-${r.uri}-${i}`} open={i === 0} className="rounded border border-zinc-800 bg-zinc-950 p-2 mb-1.5">
                      <summary className="cursor-pointer text-cyan-300 font-mono text-[11px]">
                        [{r.server}] {r.uri}
                      </summary>
                      <pre className="mt-1.5 max-h-48 overflow-auto text-[11px] text-zinc-300">
                        {JSON.stringify(r.data, null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
                <div>
                  <p className="text-zinc-400 font-semibold mb-1">MCP Prompts Loaded ({(activeTurn.promptsLoaded || []).length})</p>
                  {(activeTurn.promptsLoaded || []).map((p, i) => (
                    <details key={`${p.server}-${p.name}-${i}`} open={i === 0} className="rounded border border-zinc-800 bg-zinc-950 p-2 mb-1.5">
                      <summary className="cursor-pointer text-emerald-300 font-mono text-[11px]">
                        [{p.server}] {p.name}
                      </summary>
                      <p className="mt-1 text-[11px] text-zinc-300 whitespace-pre-wrap">{p.text}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {selectedNodeId === 'qwen-select' && (
              <div className="text-xs space-y-2">
                <p className="text-zinc-300">Model: <code className="text-violet-300">{activeTurn.routed?.model || 'qwen3:8b'}</code></p>
                <p className="text-zinc-400">Selected {activeTurn.toolCalls.length} MCP tool call(s):</p>
                <ul className="list-disc pl-4 text-emerald-300 space-y-1">
                  {activeTurn.toolCalls.map((tc, i) => (
                    <li key={i}>{tc.toolName}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedNodeId.startsWith('tool-') && (
              (() => {
                const idx = Number(selectedNodeId.replace('tool-', ''));
                const tc = activeTurn.toolCalls[idx];
                if (!tc) return null;
                const res = activeTurn.toolResults.find((tr) => tr.toolCallId === tc.toolCallId);
                return (
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-emerald-300">{tc.toolName}</p>
                    <div>
                      <span className="text-[11px] uppercase text-zinc-500">Arguments</span>
                      <pre className="mt-1 rounded bg-zinc-950 p-2 text-[11px] border border-zinc-800 overflow-x-auto">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                    {res && (
                      <div className="space-y-2">
                        {renderSummary(res.result)}
                        <details>
                          <summary className="cursor-pointer text-[11px] text-zinc-500">Raw JSON</summary>
                          <pre className="mt-1 max-h-48 overflow-auto rounded bg-zinc-950 p-2 text-[11px] text-cyan-200">
                            {JSON.stringify(res.result, null, 2)}
                          </pre>
                        </details>
                      </div>
                    )}
                  </div>
                );
              })()
            )}

            {selectedNodeId === 'qwen-answer' && (
              <div className="text-xs space-y-2">
                <p className="text-zinc-400">Final Synthesized Answer ({activeTurn.durationMs ?? '...'} ms):</p>
                <pre className="rounded bg-zinc-950 p-2.5 whitespace-pre-wrap border border-zinc-800 text-zinc-200">
                  {activeTurn.answer || activeTurn.error || 'Pending...'}
                </pre>
              </div>
            )}
          </>
        )}
      </div>
      )}
    </div>
  );
}

export function FullWorkflowCanvas(props: {
  turn: WorkflowTurnData | null;
  renderSummary: (payload: unknown) => React.ReactNode;
}) {
  const [showcaseMode, setShowcaseMode] = useState<'live' | 'showcase'>(props.turn ? 'live' : 'showcase');
  const [selectedShowcaseKey, setSelectedShowcaseKey] = useState<string>(SHOWCASE_TURNS[0].key);

  useEffect(() => {
    if (props.turn && props.turn.loading) {
      setShowcaseMode('live');
    }
  }, [props.turn?.id, props.turn?.loading]);

  return (
    <ReactFlowProvider>
      <FullWorkflowCanvasInner
        {...props}
        showcaseMode={showcaseMode}
        onSelectMode={setShowcaseMode}
        selectedShowcaseKey={selectedShowcaseKey}
        onSelectShowcaseKey={setSelectedShowcaseKey}
      />
    </ReactFlowProvider>
  );
}
