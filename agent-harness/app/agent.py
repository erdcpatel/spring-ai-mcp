from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, List

from pydantic_ai import Agent
from pydantic_ai.mcp import MCPToolset
from pydantic_ai.messages import (
    ModelRequest,
    ModelResponse,
    ToolCallPart,
    ToolReturnPart,
)
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.ollama import OllamaProvider
from pydantic_ai.settings import ModelSettings

from .config import HarnessSettings, ProductConfig
from .registry import probe_product
from .router import route_product

SYSTEM_PROMPT_TEMPLATE = """You are a Batch Operations AI Assistant for {product_name} ({display_name}).
You are connected to the {product_name} Stateless MCP server at {mcp_url}.

Strict rules:
1. Never invent batch IDs, trade IDs, error codes, or counts. Always call MCP tools to inspect real data.
2. If the user asks about failures or status without a batch ID, call `list_failed_batches` or `list_batches` first.
3. If `readOnlyMode` is true or `trigger_batch` is not available in your tools, clearly state that this service is in Prod Read-Only mode and cannot trigger batches.
4. When a tool returns a `downloadUrl` (e.g. `/api/batches/.../trades/download`), include the full URL `{base_url}<downloadUrl>` so the user can download the full CSV/JSON.
5. Keep answers concise, structured, and cite exact error codes and counts from tool outputs.
{no_think_directive}"""


@dataclass
class ToolTrace:
    tool_name: str
    args: Any
    result: Any


@dataclass
class AgentRunResult:
    product_name: str
    routing_strategy: str
    routing_reason: str
    model_name: str
    read_only_mode: bool | None
    tool_traces: List[ToolTrace] = field(default_factory=list)
    answer: str = ""
    duration_ms: int = 0
    error: str | None = None


def _build_agent(product: ProductConfig, model_name: str, settings: HarnessSettings) -> Agent:
    model = OpenAIChatModel(
        model_name,
        provider=OllamaProvider(base_url=f"{settings.ollama_base_url.rstrip('/')}/v1"),
    )
    toolset = MCPToolset(product.mcp_url)
    no_think = "/no_think" if "qwen3" in model_name.lower() else ""
    return Agent(
        model,
        toolsets=[toolset],
        system_prompt=SYSTEM_PROMPT_TEMPLATE.format(
            product_name=product.name,
            display_name=product.display_name,
            mcp_url=product.mcp_url,
            base_url=product.base_url,
            no_think_directive=no_think,
        ),
        model_settings=ModelSettings(temperature=0.0),
    )


def _safe_json(value: Any) -> Any:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:  # noqa: BLE001
            return value
    return value


async def run_agent_once(
    prompt: str,
    settings: HarnessSettings,
    explicit_product: str | None = None,
    model_name: str | None = None,
) -> AgentRunResult:
    """Executes one complete agent turn and returns answer + full MCP tool traces."""
    started = time.perf_counter()
    resolved_model = model_name or settings.default_model
    decision = await route_product(prompt, explicit_product, settings, resolved_model)
    status = await probe_product(decision.product)

    if not status.service_up or not status.mcp_enabled:
        elapsed = int((time.perf_counter() - started) * 1000)
        reason = status.error or f"MCP endpoint is disabled on {decision.product.name} ({decision.product.mcp_url})"
        return AgentRunResult(
            product_name=decision.product.name,
            routing_strategy=decision.strategy,
            routing_reason=decision.reason,
            model_name=resolved_model,
            read_only_mode=status.read_only_mode,
            duration_ms=elapsed,
            error=reason,
            answer=f"Cannot run agent against {decision.product.name}: {reason}",
        )

    agent = _build_agent(decision.product, resolved_model, settings)
    traces: List[ToolTrace] = []
    pending_calls: Dict[str, ToolCallPart] = {}

    async with agent:
        result = await agent.run(prompt)
        for msg in result.all_messages():
            if isinstance(msg, ModelResponse):
                for part in msg.parts:
                    if isinstance(part, ToolCallPart):
                        pending_calls[part.tool_call_id] = part
            elif isinstance(msg, ModelRequest):
                for part in msg.parts:
                    if isinstance(part, ToolReturnPart):
                        call = pending_calls.get(part.tool_call_id)
                        traces.append(
                            ToolTrace(
                                tool_name=part.tool_name,
                                args=_safe_json(call.args if call else {}),
                                result=_safe_json(part.content),
                            )
                        )

    elapsed = int((time.perf_counter() - started) * 1000)
    return AgentRunResult(
        product_name=decision.product.name,
        routing_strategy=decision.strategy,
        routing_reason=decision.reason,
        model_name=resolved_model,
        read_only_mode=status.read_only_mode,
        tool_traces=traces,
        answer=str(result.output),
        duration_ms=elapsed,
    )


async def stream_agent_events(
    prompt: str,
    settings: HarnessSettings,
    explicit_product: str | None = None,
    model_name: str | None = None,
) -> AsyncIterator[Dict[str, Any]]:
    """Yields structured trace and answer events suitable for SSE streaming to the UI."""
    started = time.perf_counter()
    resolved_model = model_name or settings.default_model

    decision = await route_product(prompt, explicit_product, settings, resolved_model)
    status = await probe_product(decision.product)

    yield {
        "type": "routed",
        "productName": decision.product.name,
        "displayName": decision.product.display_name,
        "strategy": decision.strategy,
        "reason": decision.reason,
        "model": resolved_model,
        "mcpEnabled": status.mcp_enabled,
        "readOnlyMode": status.read_only_mode,
        "availableTools": status.tools,
        "swaggerUrl": decision.product.swagger_url,
    }

    if not status.service_up or not status.mcp_enabled:
        msg = status.error or f"MCP endpoint is disabled on {decision.product.name}."
        yield {"type": "error", "message": msg}
        yield {"type": "done", "durationMs": int((time.perf_counter() - started) * 1000)}
        return

    agent = _build_agent(decision.product, resolved_model, settings)
    try:
        async with agent:
            async with agent.iter(prompt) as run:
                async for node in run:
                    if Agent.is_model_request_node(node):
                        pass
                    elif Agent.is_call_tools_node(node):
                        for part in node.model_response.parts:
                            if isinstance(part, ToolCallPart):
                                yield {
                                    "type": "tool_call",
                                    "toolCallId": part.tool_call_id,
                                    "toolName": part.tool_name,
                                    "args": _safe_json(part.args),
                                }
                    elif Agent.is_end_node(node):
                        pass

                # Emit tool returns from the completed run messages
                for msg in run.result.all_messages():
                    if isinstance(msg, ModelRequest):
                        for part in msg.parts:
                            if isinstance(part, ToolReturnPart):
                                yield {
                                    "type": "tool_result",
                                    "toolCallId": part.tool_call_id,
                                    "toolName": part.tool_name,
                                    "result": _safe_json(part.content),
                                }

                yield {"type": "answer", "content": str(run.result.output)}
    except Exception as exc:  # noqa: BLE001
        yield {"type": "error", "message": str(exc)}

    yield {"type": "done", "durationMs": int((time.perf_counter() - started) * 1000)}
