import React from 'react';
import { ArrowRight, Bot, CheckCircle2, Cpu, GitBranch, Loader2, User, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface WorkflowGraphProps {
  loading: boolean;
  routed?: {
    productName?: string;
    strategy?: string;
    readOnlyMode?: boolean | null;
  };
  toolCalls: Array<{ toolName?: string; toolCallId?: string }>;
  toolResults: Array<{ toolCallId?: string }>;
  hasAnswer: boolean;
  durationMs?: number;
}

export function WorkflowGraph({
  loading,
  routed,
  toolCalls,
  toolResults,
  hasAnswer,
  durationMs,
}: WorkflowGraphProps) {
  const routerDone = Boolean(routed);
  const toolsDone = toolCalls.length > 0 && toolResults.length >= toolCalls.length;
  const toolsRunning = toolCalls.length > 0 && !toolsDone && loading;

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
          <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
          Execution Workflow Graph
        </span>
        {durationMs !== undefined && (
          <Badge variant="default">{durationMs} ms</Badge>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {/* Node 1: User */}
        <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-300">
          <User className="h-3 w-3" />
          <span>Query</span>
        </div>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* Node 2: Router */}
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
            routerDone
              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          <GitBranch className="h-3 w-3" />
          <span>{routed ? `Router → ${routed.productName}` : 'Router'}</span>
        </div>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* Node 3: Ollama Qwen */}
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
            loading && !hasAnswer
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : hasAnswer
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          {loading && !hasAnswer ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Cpu className="h-3 w-3" />
          )}
          <span>Qwen3</span>
        </div>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* Node 4: MCP Tools */}
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
            toolsRunning
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : toolsDone
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          <Wrench className="h-3 w-3" />
          <span>
            {toolCalls.length > 0
              ? toolCalls.map((t) => t.toolName).join(' → ')
              : 'No MCP Tool'}
          </span>
        </div>

        <ArrowRight className="h-3 w-3 text-zinc-600 shrink-0" />

        {/* Node 5: Response */}
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
            hasAnswer
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          {hasAnswer ? <CheckCircle2 className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
          <span>Answer</span>
        </div>
      </div>
    </div>
  );
}
