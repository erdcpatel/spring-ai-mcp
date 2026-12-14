import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  GitBranch,
  ListChecks,
  Loader2,
  Server,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface SelectedServerInfo {
  name: string;
  mcpUrl?: string;
  role?: string;
  readOnlyMode?: boolean | null;
  availableTools?: string[];
  mcpEnabled?: boolean;
}

export interface WorkflowRoutedInfo {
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
}

export interface WorkflowToolCall {
  toolCallId?: string;
  toolName?: string;
  args?: unknown;
}

export interface WorkflowToolResult {
  toolCallId?: string;
  toolName?: string;
  result?: unknown;
}

type NodeId = 'query' | 'router' | 'discovery' | 'qwen-select' | 'mcp-tools' | 'qwen-answer';

interface WorkflowGraphProps {
  turnId?: string;
  prompt?: string;
  loading: boolean;
  routed?: WorkflowRoutedInfo;
  toolCalls: WorkflowToolCall[];
  toolResults: WorkflowToolResult[];
  answer?: string;
  hasAnswer: boolean;
  durationMs?: number;
}

export function WorkflowGraph({
  turnId,
  prompt,
  loading,
  routed,
  toolCalls,
  toolResults,
  answer,
  hasAnswer,
  durationMs,
}: WorkflowGraphProps) {
  const [selectedNode, setSelectedNode] = useState<NodeId | null>(null);

  useEffect(() => {
    setSelectedNode(null);
  }, [turnId]);

  const routerDone = Boolean(routed);
  const strategy = routed?.strategy;
  const isLlmRouter = strategy === 'llm-router';
  const isCodeRouter = strategy === 'keyword' || strategy === 'explicit';

  const servers = routed?.selectedServers && routed.selectedServers.length > 0 ? routed.selectedServers : null;
  const toolsCount = servers
    ? servers.reduce((acc, s) => acc + (s.availableTools?.length ?? 0), 0)
    : routed?.availableTools?.length ?? 0;

  const discoveryLabel = servers
    ? `tools/list (${servers.map((s) => s.name).join(' + ')})`
    : routerDone
    ? `tools/list (${toolsCount})`
    : 'tools/list';

  const toolsDone = toolCalls.length > 0 && toolResults.length >= toolCalls.length;
  const toolsRunning = toolCalls.length > 0 && !toolsDone && loading;
  const selectedToolNames = new Set(toolCalls.map((tc) => tc.toolName).filter(Boolean));

  const toggleNode = (nodeId: NodeId) => {
    setSelectedNode((prev) => (prev === nodeId ? null : nodeId));
  };

  const nodeRing = (nodeId: NodeId) =>
    selectedNode === nodeId ? 'ring-2 ring-cyan-400/70 ring-offset-1 ring-offset-zinc-950' : '';

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
          <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
          Execution Workflow Graph
          <span className="text-[10px] font-normal text-zinc-500">(click any node to inspect)</span>
        </span>
        {durationMs !== undefined && <Badge variant="default">{durationMs} ms</Badge>}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {/* 1. Query */}
        <button
          type="button"
          onClick={() => toggleNode('query')}
          className={`flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-emerald-300 cursor-pointer transition hover:brightness-110 ${nodeRing('query')}`}
        >
          <User className="h-3 w-3" />
          <span>Query</span>
        </button>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* 2. 3-Tier Router Branch Fork */}
        <div className="flex flex-col gap-1 rounded-md border border-zinc-800/80 bg-zinc-900/40 p-1">
          <button
            type="button"
            onClick={() => toggleNode('router')}
            className={`flex items-center gap-1 rounded border px-2 py-0.5 text-left cursor-pointer transition hover:brightness-110 ${
              isCodeRouter
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 font-medium'
                : !routerDone && loading
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-500'
            } ${selectedNode === 'router' && !isLlmRouter ? 'ring-1 ring-cyan-400/70' : ''}`}
          >
            <GitBranch className="h-3 w-3 shrink-0" />
            <span>
              {isCodeRouter
                ? `Code Router (${strategy})`
                : 'Code Router (keyword/explicit)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleNode('router')}
            className={`flex items-center gap-1 rounded border px-2 py-0.5 text-left cursor-pointer transition hover:brightness-110 ${
              isLlmRouter
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 font-medium'
                : !routerDone && loading
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-500'
            } ${selectedNode === 'router' && isLlmRouter ? 'ring-1 ring-cyan-400/70' : ''}`}
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>Qwen3 (Route MCP)</span>
          </button>
        </div>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* 3. MCP tools/list discovery */}
        <button
          type="button"
          onClick={() => toggleNode('discovery')}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 cursor-pointer transition hover:brightness-110 ${
            routerDone
              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          } ${nodeRing('discovery')}`}
        >
          <ListChecks className="h-3 w-3" />
          <span>{discoveryLabel}</span>
        </button>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* 4. Qwen3 Turn 1 (Select Tool) */}
        <button
          type="button"
          onClick={() => toggleNode('qwen-select')}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 cursor-pointer transition hover:brightness-110 ${
            loading && toolCalls.length === 0 && !hasAnswer
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : toolCalls.length > 0 || hasAnswer
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          } ${nodeRing('qwen-select')}`}
        >
          {loading && toolCalls.length === 0 && !hasAnswer ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Cpu className="h-3 w-3" />
          )}
          <span>Qwen3 (Select)</span>
        </button>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* 5. Selected MCP Tool(s) */}
        <button
          type="button"
          onClick={() => toggleNode('mcp-tools')}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 cursor-pointer transition hover:brightness-110 ${
            toolsRunning
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : toolsDone
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          } ${nodeRing('mcp-tools')}`}
        >
          <Wrench className="h-3 w-3" />
          <span>
            {toolCalls.length > 0 ? toolCalls.map((t) => t.toolName).join(' → ') : 'No Tool'}
          </span>
        </button>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* 6. Qwen3 Turn 2 (Synthesize) + Answer */}
        <button
          type="button"
          onClick={() => toggleNode('qwen-answer')}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 cursor-pointer transition hover:brightness-110 ${
            toolsDone && loading && !hasAnswer
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : hasAnswer
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          } ${nodeRing('qwen-answer')}`}
        >
          {toolsDone && loading && !hasAnswer ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : hasAnswer ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Bot className="h-3 w-3" />
          )}
          <span>Qwen3 → Answer</span>
        </button>
      </div>

      {/* Detailed Node Inspector Card */}
      {selectedNode && (
        <div className="rounded-lg border border-cyan-500/30 bg-zinc-900/90 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
              {selectedNode === 'query' && (
                <>
                  <User className="h-3.5 w-3.5" /> Node Inspector: User Query
                </>
              )}
              {selectedNode === 'router' && (
                <>
                  <GitBranch className="h-3.5 w-3.5" /> Node Inspector: MCP Router Decision
                </>
              )}
              {selectedNode === 'discovery' && (
                <>
                  <ListChecks className="h-3.5 w-3.5" /> Node Inspector: MCP tools/list Discovery
                </>
              )}
              {selectedNode === 'qwen-select' && (
                <>
                  <Cpu className="h-3.5 w-3.5" /> Node Inspector: Qwen3 Turn 1 (Tool Selection)
                </>
              )}
              {selectedNode === 'mcp-tools' && (
                <>
                  <Wrench className="h-3.5 w-3.5" /> Node Inspector: MCP Tool Execution & ScopedMcpResponse
                </>
              )}
              {selectedNode === 'qwen-answer' && (
                <>
                  <Bot className="h-3.5 w-3.5" /> Node Inspector: Qwen3 Turn 2 (Synthesis)
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="text-zinc-400 hover:text-zinc-200 cursor-pointer p-0.5 rounded"
              aria-label="Close Node Inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {selectedNode === 'query' && (
            <div className="space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider text-zinc-500">Prompt</span>
              <p className="rounded bg-zinc-950 border border-zinc-800 p-2 text-zinc-200">
                {prompt || 'No prompt recorded.'}
              </p>
            </div>
          )}

          {selectedNode === 'router' && (
            <div className="space-y-2">
              {!routed ? (
                <p className="text-zinc-400">Waiting for router decision...</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">Strategy: {routed.strategy || 'unknown'}</Badge>
                    <Badge variant="default">
                      Target: {routed.productName || 'N/A'}
                      {routed.displayName ? ` (${routed.displayName})` : ''}
                    </Badge>
                    {routed.model && <Badge variant="default">Model: {routed.model}</Badge>}
                  </div>
                  {(routed.routerReason || routed.reason) && (
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                        Router Reason
                      </span>
                      <p className="mt-0.5 text-zinc-300">
                        {routed.routerReason || routed.reason}
                      </p>
                    </div>
                  )}
                  {routed.routerPrompt && (
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                        Qwen3 Router Classification Prompt
                      </span>
                      <pre className="mt-1 max-h-40 overflow-auto rounded bg-zinc-950 border border-zinc-800 p-2 text-[11px] text-zinc-300 whitespace-pre-wrap">
                        {routed.routerPrompt}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {selectedNode === 'discovery' && (
            <div className="space-y-2">
              {!routed ? (
                <p className="text-zinc-400">Waiting for MCP tools/list discovery...</p>
              ) : servers ? (
                <div className="space-y-2">
                  {servers.map((srv) => (
                    <div
                      key={srv.name}
                      className="rounded border border-zinc-800 bg-zinc-950 p-2 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                          <Server className="h-3 w-3 text-cyan-400" />
                          {srv.name}
                          {srv.role && (
                            <span className="text-[10px] font-normal text-zinc-400">
                              ({srv.role})
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {srv.mcpEnabled === false ? (
                            <Badge variant="warning">MCP Off</Badge>
                          ) : srv.readOnlyMode ? (
                            <Badge variant="info">Read-Only</Badge>
                          ) : (
                            <Badge variant="success">Read-Write</Badge>
                          )}
                        </div>
                      </div>
                      {srv.mcpUrl && (
                        <p className="text-[11px] font-mono text-zinc-500">{srv.mcpUrl}</p>
                      )}
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {(srv.availableTools || []).length === 0 ? (
                          <span className="text-zinc-500 text-[11px]">No tools exposed</span>
                        ) : (
                          (srv.availableTools || []).map((t) => (
                            <Badge
                              key={`${srv.name}-${t}`}
                              variant={selectedToolNames.has(t) ? 'success' : 'default'}
                            >
                              {t}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Discovered Tools ({routed.availableTools?.length ?? 0}) — Green = Selected by Qwen3
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(routed.availableTools || []).map((t) => (
                      <Badge key={t} variant={selectedToolNames.has(t) ? 'success' : 'default'}>
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {selectedNode === 'qwen-select' && (
            <div className="space-y-2">
              {toolCalls.length === 0 ? (
                <p className="text-zinc-400">
                  {loading && !hasAnswer
                    ? 'Qwen3 is analyzing available tools...'
                    : 'No MCP tool was selected in Turn 1.'}
                </p>
              ) : (
                toolCalls.map((tc, idx) => (
                  <div
                    key={tc.toolCallId || idx}
                    className="rounded border border-zinc-800 bg-zinc-950 p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-300">{tc.toolName}</span>
                      {tc.toolCallId && (
                        <span className="text-[10px] font-mono text-zinc-500">{tc.toolCallId}</span>
                      )}
                    </div>
                    <pre className="max-h-40 overflow-auto rounded bg-zinc-900 p-2 text-[11px] text-zinc-300">
                      {JSON.stringify(tc.args ?? {}, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          )}

          {selectedNode === 'mcp-tools' && (
            <div className="space-y-2">
              {toolCalls.length === 0 ? (
                <p className="text-zinc-400">No MCP tools were invoked for this turn.</p>
              ) : (
                toolCalls.map((tc, idx) => {
                  const res = toolResults.find((tr) => tr.toolCallId === tc.toolCallId);
                  return (
                    <div
                      key={tc.toolCallId || idx}
                      className="rounded border border-zinc-800 bg-zinc-950 p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-300">{tc.toolName}</span>
                        <Badge variant={res ? 'success' : 'warning'}>
                          {res ? 'Returned' : 'Running'}
                        </Badge>
                      </div>
                      {res ? (
                        <pre className="max-h-52 overflow-auto rounded bg-zinc-900 p-2 text-[11px] text-cyan-200">
                          {JSON.stringify(res.result, null, 2)}
                        </pre>
                      ) : (
                        <p className="text-zinc-500 text-[11px]">Awaiting MCP response...</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {selectedNode === 'qwen-answer' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Turn 2 Synthesis
                </span>
                {durationMs !== undefined && <Badge variant="default">{durationMs} ms</Badge>}
              </div>
              {hasAnswer ? (
                <pre className="max-h-48 overflow-auto rounded bg-zinc-950 border border-zinc-800 p-2 text-[11px] text-zinc-200 whitespace-pre-wrap">
                  {answer}
                </pre>
              ) : (
                <p className="text-zinc-400">
                  {loading ? 'Synthesizing final response...' : 'No answer generated yet.'}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
