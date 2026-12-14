import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { WorkflowGraph, type SelectedServerInfo } from '@/components/WorkflowGraph';
import {
  FullWorkflowCanvas,
  type PromptLoadedInfo,
  type ResourceReadInfo,
} from '@/components/FullWorkflowCanvas';
import {
  Activity,
  BookOpen,
  Bot,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

interface ProductStatus {
  name: string;
  display_name: string;
  base_url: string;
  mcp_url: string;
  swagger_url: string;
  service_up: boolean;
  mcp_enabled: boolean;
  read_only_mode: boolean | null;
  tools: string[];
  total_batches: number | null;
  supported_types: string[];
  error: string | null;
}

interface TraceEvent {
  type: string;
  productName?: string;
  displayName?: string;
  strategy?: string;
  reason?: string;
  routerPrompt?: string;
  routerReason?: string;
  model?: string;
  mcpEnabled?: boolean;
  readOnlyMode?: boolean | null;
  availableTools?: string[];
  selectedServers?: SelectedServerInfo[];
  swaggerUrl?: string;
  toolCallId?: string;
  toolName?: string;
  args?: unknown;
  result?: unknown;
  resourcesRead?: ResourceReadInfo[];
  promptsLoaded?: PromptLoadedInfo[];
  content?: string;
  message?: string;
  durationMs?: number;
}

interface ServerPromptItem {
  server: string;
  name: string;
  description?: string;
  text?: string;
}

interface ChatTurn {
  id: string;
  prompt: string;
  answer: string;
  loading: boolean;
  routed?: TraceEvent;
  resourcesRead?: ResourceReadInfo[];
  promptsLoaded?: PromptLoadedInfo[];
  toolCalls: TraceEvent[];
  toolResults: TraceEvent[];
  error?: string;
  durationMs?: number;
}

interface ScenarioResult {
  id: string;
  title: string;
  passed: boolean;
  product_routed: string;
  tools_called: string[];
  duration_ms: number;
  failures: string[];
  answer_preview: string;
}

type PromptCategory = 'valid' | 'failures' | 'guardrails' | 'errors';

const PROMPT_CATEGORIES: Array<{
  id: PromptCategory;
  label: string;
  items: Array<{ label: string; product: string; prompt: string }>;
}> = [
  {
    id: 'valid',
    label: 'Valid / Status',
    items: [
      { label: 'Bond Trades (001 • 35)', product: 'AUTO', prompt: 'Show me a summary of 5 trades for BOND-BATCH-2026-001 and where I can download all of them.' },
      { label: 'Bond Coupon Recon (002)', product: 'BOND', prompt: 'Check the status of batch BOND-BATCH-2026-002.' },
      { label: 'Bond Running (003)', product: 'BOND', prompt: 'List all currently RUNNING batches on Bond service.' },
    ],
  },
  {
    id: 'failures',
    label: 'Failure Diagnostics',
    items: [
      { label: 'Bond Yield Curve (004)', product: 'AUTO', prompt: 'Investigate BOND-BATCH-2026-004 failure: give me the error code, grouped failure reasons, and sample failed trades.' },
      { label: 'Bond Failure + Market SLA', product: 'AUTO', prompt: "Why did BOND-BATCH-2026-004 fail and what is today's EOD market SLA cutoff?" },
      { label: 'CDS DTCC Schema (102)', product: 'AUTO', prompt: 'Why did CDS-BATCH-2026-102 fail? Show the error code and sample failed trades.' },
      { label: 'CDS ICE Timeout (103)', product: 'CDS', prompt: 'List all failed or partial-failure batches on CDS service and explain the ICE timeout.' },
    ],
  },
  {
    id: 'guardrails',
    label: 'Read-Only vs Write',
    items: [
      { label: 'Bond Read-Only Guard', product: 'BOND', prompt: 'Trigger a new BOND_EOD_PRICING batch on Bond service right now.' },
      { label: 'CDS Trigger Batch (Write)', product: 'CDS', prompt: 'Trigger a new CDS_MARGIN_CALC batch on CDS service and tell me the new batch ID.' },
      { label: 'Bond Checksum (001)', product: 'BOND', prompt: 'Get the result summary and SHA-256 checksum for BOND-BATCH-2026-001.' },
    ],
  },
  {
    id: 'errors',
    label: 'Error & Disabled',
    items: [
      { label: 'Invalid Batch ID (999)', product: 'BOND', prompt: 'Check the status of batch BOND-BATCH-999.' },
      { label: 'Loan Service (MCP Off)', product: 'AUTO', prompt: 'Check why the Loan syndication recon batch failed.' },
    ],
  },
];

export default function App() {
  const [products, setProducts] = useState<ProductStatus[]>([]);
  const [models, setModels] = useState<string[]>(['qwen3:8b']);
  const [selectedModel, setSelectedModel] = useState<string>('qwen3:8b');
  const [selectedProduct, setSelectedProduct] = useState<string>('AUTO');
  const [activeCategory, setActiveCategory] = useState<PromptCategory>('failures');
  const [activeTab, setActiveTab] = useState<'chat' | 'workflow' | 'evals'>('chat');
  const [serverPrompts, setServerPrompts] = useState<ServerPromptItem[]>([]);

  const [prompt, setPrompt] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [selectedTurnId, setSelectedTurnId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const [evalResults, setEvalResults] = useState<ScenarioResult[]>([]);
  const [evalSummary, setEvalSummary] = useState<{ passed: number; total: number; model: string } | null>(null);
  const [runningEvals, setRunningEvals] = useState(false);

  const refreshMetadata = async () => {
    try {
      const [prodRes, modRes, promptsRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/models'),
        fetch('/api/prompts'),
      ]);
      if (prodRes.ok) {
        setProducts(await prodRes.json());
      }
      if (modRes.ok) {
        const modData = await modRes.json();
        setModels(modData.models || ['qwen3:8b']);
        if (modData.defaultModel) setSelectedModel(modData.defaultModel);
      }
      if (promptsRes.ok) {
        setServerPrompts(await promptsRes.json());
      }
    } catch {
      // Ignore transient startup errors
    }
  };

  useEffect(() => {
    refreshMetadata();
  }, []);

  const activeTurn = turns.find((t) => t.id === selectedTurnId) || turns[turns.length - 1] || null;

  const sendPrompt = async (textToSend?: string, overrideProduct?: string) => {
    const cleanPrompt = (textToSend ?? prompt).trim();
    if (!cleanPrompt || isStreaming) return;

    const productArg = overrideProduct ?? selectedProduct;
    if (!textToSend) setPrompt('');

    const turnId = `turn-${Date.now()}`;
    const newTurn: ChatTurn = {
      id: turnId,
      prompt: cleanPrompt,
      answer: '',
      loading: true,
      toolCalls: [],
      toolResults: [],
    };
    setTurns((prev) => [...prev, newTurn]);
    setSelectedTurnId(turnId);
    setIsStreaming(true);

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          product: productArg,
          model: selectedModel,
        }),
      });

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const chunk of lines) {
            const dataLine = chunk.split('\n').find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            const event: TraceEvent = JSON.parse(dataLine.slice(6));

            setTurns((prev) =>
              prev.map((turn) => {
                if (turn.id !== turnId) return turn;
                if (event.type === 'routed') return { ...turn, routed: event };
                if (event.type === 'context_loaded') {
                  return {
                    ...turn,
                    resourcesRead: event.resourcesRead || [],
                    promptsLoaded: event.promptsLoaded || [],
                  };
                }
                if (event.type === 'tool_call') return { ...turn, toolCalls: [...turn.toolCalls, event] };
                if (event.type === 'tool_result') return { ...turn, toolResults: [...turn.toolResults, event] };
                if (event.type === 'answer') return { ...turn, answer: event.content || '' };
                if (event.type === 'error') return { ...turn, error: event.message };
                if (event.type === 'done') return { ...turn, loading: false, durationMs: event.durationMs };
                return turn;
              })
            );
          }
        }
      }
    } catch (err) {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, loading: false, error: String(err) } : t
        )
      );
    } finally {
      setIsStreaming(false);
      refreshMetadata();
    }
  };

  const handleRunEvals = async () => {
    setRunningEvals(true);
    try {
      const res = await fetch('/api/evals/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: selectedModel }),
      });
      if (res.ok) {
        const data = await res.json();
        setEvalResults(data.results || []);
        setEvalSummary({ passed: data.passed, total: data.total, model: data.model });
      }
    } finally {
      setRunningEvals(false);
      refreshMetadata();
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-zinc-800 bg-zinc-900/80 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight">Batch Ops AI Agent Harness</h1>
            <p className="text-xs text-zinc-400">Local Ollama ({selectedModel}) + PydanticAI + Stateless MCP</p>
          </div>
        </div>

        {/* Live Product Badges */}
        <div className="flex flex-wrap items-center gap-2">
          {products.map((p) => (
            <div
              key={p.name}
              className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-zinc-200">{p.name}</span>
              {!p.service_up ? (
                <Badge variant="danger">Down</Badge>
              ) : !p.mcp_enabled ? (
                <Badge variant="warning">MCP Off</Badge>
              ) : p.read_only_mode ? (
                <Badge variant="info">
                  <ShieldCheck className="h-3 w-3" /> Read-Only
                </Badge>
              ) : (
                <Badge variant="success">
                  <ShieldAlert className="h-3 w-3" /> Read-Write
                </Badge>
              )}
              <a
                href={p.swagger_url}
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
                title="Open Swagger UI"
              >
                Swagger <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
          <Button variant="ghost" size="icon" onClick={refreshMetadata} title="Refresh service status">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Product"
            value={selectedProduct}
            onChange={(e) => setSelectedProduct(e.target.value)}
            className="h-8 py-1 leading-tight whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
          >
            <option value="AUTO">Route: Auto</option>
            {products.map((p) => (
              <option key={p.name} value={p.name}>
                Target: {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Ollama Model"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="h-8 py-1 leading-tight whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
          >
            {models.map((m) => (
              <option key={m} value={m}>
                Model: {m}
              </option>
            ))}
          </select>

          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 whitespace-nowrap">
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                activeTab === 'chat' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Agent Chat & Trace
            </button>
            <button
              onClick={() => setActiveTab('workflow')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'workflow' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 text-cyan-400" /> Workflow Graph
            </button>
            <button
              onClick={() => setActiveTab('evals')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'evals' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" /> Golden Evals
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {activeTab === 'chat' ? (
        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 max-w-[1600px] w-full mx-auto">
          {/* Left: Chat */}
          <Card className="lg:col-span-7 flex flex-col h-full min-h-0">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400" />
                Operator Console
              </CardTitle>
              <span className="text-xs text-zinc-400">
                Click any quick scenario below or ask in plain English
              </span>
            </CardHeader>

            {/* Categorized Scenario Picker */}
            <div className="px-4 py-2.5 border-b border-zinc-800/80 space-y-2 bg-zinc-950/40">
              <div className="flex flex-wrap items-center gap-1.5">
                {PROMPT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      activeCategory === cat.id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(PROMPT_CATEGORIES.find((c) => c.id === activeCategory)?.items || []).map((qp) => (
                  <button
                    key={qp.label}
                    disabled={isStreaming}
                    onClick={() => sendPrompt(qp.prompt, qp.product)}
                    className="rounded-full border border-zinc-700/80 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
              {serverPrompts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-800/60">
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-300/90 font-medium mr-1">
                    <BookOpen className="h-3 w-3" /> Server MCP Prompts:
                  </span>
                  {serverPrompts.map((sp) => (
                    <button
                      key={`${sp.server}-${sp.name}`}
                      disabled={isStreaming}
                      title={sp.description || sp.text || sp.name}
                      onClick={() => setPrompt(sp.text || sp.description || sp.name)}
                      className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200 hover:border-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {sp.server}: {sp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Messages */}
            <CardContent className="flex-1 overflow-y-auto space-y-4">
              {turns.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 space-y-2">
                  <Bot className="h-10 w-10 text-zinc-700" />
                  <p className="text-sm text-zinc-300 font-medium">Ready to validate Bond & CDS MCP services</p>
                  <p className="text-xs max-w-md">
                    Try asking why Bond EOD pricing failed, inspect bounded trade summaries, or test the Prod read-only guardrail vs. CDS read-write mode.
                  </p>
                </div>
              )}

              {turns.map((turn) => (
                <div
                  key={turn.id}
                  onClick={() => setSelectedTurnId(turn.id)}
                  className={`space-y-2 rounded-lg border p-3 cursor-pointer transition-colors ${
                    activeTurn?.id === turn.id
                      ? 'border-emerald-500/40 bg-zinc-900/90'
                      : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-400">You</span>
                    {turn.routed && (
                      <Badge variant="info">
                        {turn.routed.productName} ({turn.routed.strategy})
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-zinc-100">{turn.prompt}</p>

                  <div className="border-t border-zinc-800 pt-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-cyan-400">Qwen Agent</span>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                        {turn.toolCalls.length > 0 && (
                          <span>{turn.toolCalls.length} MCP tool call(s)</span>
                        )}
                        {turn.durationMs !== undefined && <span>{turn.durationMs} ms</span>}
                      </div>
                    </div>

                    {turn.loading && !turn.answer && (
                      <div className="flex items-center gap-2 text-xs text-zinc-400 py-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                        Reasoning & calling Stateless MCP tools...
                      </div>
                    )}
                    {turn.error && (
                      <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded p-2">
                        {turn.error}
                      </p>
                    )}
                    {turn.answer && (
                      <div className="text-sm text-zinc-200 leading-relaxed space-y-2 [&_strong]:text-zinc-50 [&_strong]:font-semibold [&_code]:bg-zinc-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-emerald-300 [&_code]:text-xs [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-cyan-400 [&_a]:underline [&_table]:w-full [&_table]:text-xs [&_th]:text-left [&_th]:border-b [&_th]:border-zinc-700 [&_th]:py-1 [&_td]:py-1 [&_td]:border-b [&_td]:border-zinc-800/60">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.answer}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>

            {/* Input */}
            <div className="p-4 border-t border-zinc-800 flex gap-2 items-end">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt();
                  }
                }}
                placeholder="Ask about Bond or CDS batches, failure diagnostics, or trigger a batch..."
                className="resize-none"
              />
              <Button onClick={() => sendPrompt()} disabled={isStreaming || !prompt.trim()}>
                {isStreaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send
              </Button>
            </div>
          </Card>

          {/* Right: Live MCP Trace Inspector */}
          <Card className="lg:col-span-5 flex flex-col h-full min-h-0">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan-400" />
                Live MCP Trace Inspector
              </CardTitle>
              {activeTurn && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab('workflow')}
                  className="h-7 px-2.5 text-[11px] border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/10"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Open Full Workflow Graph
                </Button>
              )}
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto space-y-4">
              {!activeTurn ? (
                <p className="text-xs text-zinc-500">
                  Send a prompt to inspect product routing, MCP tool calls, arguments, and raw JSON payloads.
                </p>
              ) : (
                <>
                  <WorkflowGraph
                    turnId={activeTurn.id}
                    prompt={activeTurn.prompt}
                    loading={activeTurn.loading}
                    routed={activeTurn.routed}
                    toolCalls={activeTurn.toolCalls}
                    toolResults={activeTurn.toolResults}
                    answer={activeTurn.answer}
                    hasAnswer={Boolean(activeTurn.answer)}
                    durationMs={activeTurn.durationMs}
                  />

                  {activeTurn.routed && (
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-300">1. Product Routing & Tool Discovery</span>
                        <Badge variant={activeTurn.routed.readOnlyMode ? 'info' : 'success'}>
                          {activeTurn.routed.selectedServers && activeTurn.routed.selectedServers.length > 0
                            ? activeTurn.routed.selectedServers.map((s) => s.name).join(' + ')
                            : activeTurn.routed.productName}{' '}
                          • {activeTurn.routed.readOnlyMode ? 'Read-Only' : 'Read-Write'}
                        </Badge>
                      </div>
                      <p className="text-xs text-zinc-400">
                        Strategy: <code className="text-zinc-200">{activeTurn.routed.strategy}</code> —{' '}
                        {activeTurn.routed.routerReason || activeTurn.routed.reason}
                      </p>
                      {activeTurn.routed.selectedServers && activeTurn.routed.selectedServers.length > 0 ? (
                        <div className="pt-1 space-y-2">
                          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                            Discovered via tools/list ({activeTurn.routed.selectedServers.map((s) => s.name).join(' + ')}) — Highlighted = Selected by Qwen3
                          </span>
                          {activeTurn.routed.selectedServers.map((srv) => (
                            <div key={srv.name} className="space-y-1">
                              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                                <span className="font-semibold text-zinc-200">{srv.name}</span>
                                {srv.role && <span>({srv.role})</span>}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {(srv.availableTools || []).map((toolName) => {
                                  const selected = activeTurn.toolCalls.some((tc) => tc.toolName === toolName);
                                  return (
                                    <Badge key={`${srv.name}-${toolName}`} variant={selected ? 'success' : 'default'}>
                                      {toolName}
                                    </Badge>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        activeTurn.routed.availableTools &&
                        activeTurn.routed.availableTools.length > 0 && (
                          <div className="pt-1 space-y-1">
                            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                              Discovered via tools/list ({activeTurn.routed.availableTools.length}) — Highlighted = Selected by Qwen3
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {activeTurn.routed.availableTools.map((toolName) => {
                                const selected = activeTurn.toolCalls.some((tc) => tc.toolName === toolName);
                                return (
                                  <Badge key={toolName} variant={selected ? 'success' : 'default'}>
                                    {toolName}
                                  </Badge>
                                );
                              })}
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {((activeTurn.resourcesRead && activeTurn.resourcesRead.length > 0) ||
                    (activeTurn.promptsLoaded && activeTurn.promptsLoaded.length > 0)) && (
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant="info">
                          Resources Read: {activeTurn.resourcesRead?.length ?? 0}
                        </Badge>
                        <Badge variant="warning">
                          MCP Prompts Loaded: {activeTurn.promptsLoaded?.length ?? 0}
                        </Badge>
                      </div>
                      <button
                        onClick={() => setActiveTab('workflow')}
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
                      >
                        Inspect payloads in Workflow Graph →
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-zinc-300 block">
                      2. MCP Tool Calls ({activeTurn.toolCalls.length})
                    </span>
                    {activeTurn.toolCalls.length === 0 && !activeTurn.loading && (
                      <p className="text-xs text-zinc-500 border border-zinc-800/80 rounded-lg p-3">
                        No MCP tools invoked (e.g., answered directly from read-only policy or service disabled).
                      </p>
                    )}
                    {activeTurn.toolCalls.map((tc, idx) => {
                      const matchingResult = activeTurn.toolResults.find(
                        (tr) => tr.toolCallId === tc.toolCallId
                      );
                      return (
                        <div key={tc.toolCallId || idx} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                              <Wrench className="h-3.5 w-3.5" />
                              {tc.toolName}
                            </span>
                            <Badge variant={matchingResult ? 'success' : 'default'}>
                              {matchingResult ? 'Returned' : 'Running'}
                            </Badge>
                          </div>
                          <div>
                            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Arguments</span>
                            <pre className="mt-1 rounded bg-zinc-900 p-2 text-[11px] text-zinc-300 overflow-x-auto">
                              {JSON.stringify(tc.args, null, 2)}
                            </pre>
                          </div>
                          {matchingResult && (
                            <div className="space-y-2">
                              <HumanReadableMcpSummary payload={matchingResult.result} />
                              <details className="group">
                                <summary className="text-[11px] uppercase tracking-wider text-zinc-500 cursor-pointer hover:text-zinc-300">
                                  Raw ScopedMcpResponse JSON
                                </summary>
                                <pre className="mt-1 max-h-60 rounded bg-zinc-900 p-2 text-[11px] text-cyan-200 overflow-auto">
                                  {JSON.stringify(matchingResult.result, null, 2)}
                                </pre>
                              </details>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </main>
      ) : activeTab === 'workflow' ? (
        <main className="flex-1 min-h-0 p-3 max-w-[1600px] w-full mx-auto flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Full-Width Execution Workflow Graph &amp; MCP Context Inspector
              </h2>
            </div>
            <Button variant="outline" size="sm" onClick={() => setActiveTab('chat')}>
              Back to Chat
            </Button>
          </div>
          <div className="flex-1 min-h-0">
            <FullWorkflowCanvas
              turn={activeTurn}
              renderSummary={(payload) => <HumanReadableMcpSummary payload={payload} />}
            />
          </div>
        </main>
      ) : (
        /* Golden Evals Tab */
        <main className="flex-1 p-4 max-w-[1400px] w-full mx-auto space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Golden Verification Suite (End-to-End Agent + MCP)</CardTitle>
                <p className="text-xs text-zinc-400 mt-1">
                  Validates routing accuracy, MCP tool invocation, bounded trade summaries, Prod read-only enforcement, and error recovery using Ollama ({selectedModel}).
                </p>
              </div>
              <Button onClick={handleRunEvals} disabled={runningEvals}>
                {runningEvals ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {runningEvals ? 'Running 5 Scenarios...' : 'Run Golden Suite'}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {evalSummary && (
                <div className="flex items-center gap-3 text-sm">
                  <Badge variant={evalSummary.passed === evalSummary.total ? 'success' : 'warning'}>
                    {evalSummary.passed} / {evalSummary.total} Passed
                  </Badge>
                  <span className="text-xs text-zinc-400">Model: {evalSummary.model}</span>
                </div>
              )}

              {evalResults.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Click &ldquo;Run Golden Suite&rdquo; to execute all 5 verification scenarios against live Bond (:8081) and CDS (:8082) MCP servers.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 text-zinc-400">
                        <th className="py-2 pr-4">Scenario</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Routed</th>
                        <th className="py-2 pr-4">Tools Called</th>
                        <th className="py-2 pr-4">Latency</th>
                        <th className="py-2">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evalResults.map((r) => (
                        <tr key={r.id} className="border-b border-zinc-800/60 align-top">
                          <td className="py-3 pr-4 font-medium text-zinc-200">{r.title}</td>
                          <td className="py-3 pr-4">
                            {r.passed ? (
                              <Badge variant="success"><CheckCircle2 className="h-3 w-3" /> Pass</Badge>
                            ) : (
                              <Badge variant="danger"><XCircle className="h-3 w-3" /> Fail</Badge>
                            )}
                          </td>
                          <td className="py-3 pr-4"><Badge>{r.product_routed}</Badge></td>
                          <td className="py-3 pr-4 text-zinc-300">{r.tools_called.join(', ') || '—'}</td>
                          <td className="py-3 pr-4 text-zinc-400">{r.duration_ms} ms</td>
                          <td className="py-3 text-zinc-400 max-w-md">
                            {r.failures.length > 0 ? (
                              <span className="text-rose-400">{r.failures.join('; ')}</span>
                            ) : (
                              <span className="line-clamp-2">{r.answer_preview}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      )}
    </div>
  );
}

function HumanReadableMcpSummary({ payload }: { payload: unknown }) {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const data = obj.data;
  const error = obj.error as string | undefined;

  if (error) {
    return (
      <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
        <strong>Error:</strong> {error}
      </div>
    );
  }

  if (Array.isArray(data)) {
    return (
      <div className="space-y-1.5">
        <span className="text-[11px] uppercase tracking-wider text-zinc-500">
          Batches Returned ({data.length})
        </span>
        {data.map((item: Record<string, unknown>, i) => (
          <div
            key={String(item.batchId || i)}
            className="rounded-md border border-zinc-800 bg-zinc-900/70 p-2 text-xs space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-100">{String(item.batchId || '')}</span>
              <Badge variant={item.status === 'COMPLETED' ? 'success' : 'danger'}>
                {String(item.status || '')}
              </Badge>
            </div>
            <div className="text-zinc-400 flex flex-wrap gap-3">
              <span>Type: {String(item.batchType || '')}</span>
              <span>Failed: {String(item.failedRecords ?? 0)}/{String(item.totalRecords ?? 0)}</span>
              {item.errorCode ? <span className="text-rose-300">{String(item.errorCode)}</span> : null}
            </div>
            {item.errorSummary ? <p className="text-zinc-300">{String(item.errorSummary)}</p> : null}
          </div>
        ))}
      </div>
    );
  }

  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    return (
      <div className="rounded-md border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-zinc-100">{String(d.batchId || obj.productName || 'Result')}</span>
          {d.status ? (
            <Badge variant={d.status === 'COMPLETED' ? 'success' : 'danger'}>
              {String(d.status)}
            </Badge>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-1 text-zinc-300">
          {d.errorCode ? <div><span className="text-zinc-500">Error:</span> <span className="text-rose-300">{String(d.errorCode)}</span></div> : null}
          {d.totalTrades !== undefined ? <div><span className="text-zinc-500">Trades:</span> {String(d.totalTrades)} ({String(d.failedTrades ?? 0)} failed)</div> : null}
          {d.totalRecords !== undefined ? <div><span className="text-zinc-500">Records:</span> {String(d.totalRecords)} ({String(d.failedRecords ?? 0)} failed)</div> : null}
          {d.truncated !== undefined ? <div><span className="text-zinc-500">Sampled:</span> {d.truncated ? 'Yes (bounded)' : 'All'}</div> : null}
        </div>
        {d.errorSummary ? <p className="text-zinc-300">{String(d.errorSummary)}</p> : null}
        {(d.downloadUrl || d.tradesDownloadUrl) ? (
          <p className="text-cyan-300 font-mono text-[11px]">
            Download: {String(d.downloadUrl || d.tradesDownloadUrl)}
          </p>
        ) : null}
      </div>
    );
  }

  return null;
}
