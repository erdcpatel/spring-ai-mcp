from __future__ import annotations

import asyncio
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
from .registry import (
    CommonMcpStatus,
    ProductStatus,
    build_selected_server,
    fetch_mcp_prompt_details,
    fetch_mcp_prompts,
    fetch_mcp_resources_snapshot,
    probe_common_mcp,
    probe_product,
)
from .router import route_product

SYSTEM_PROMPT_TEMPLATE = """You are a Batch Operations AI Assistant for {product_scope}.
Connected product MCP servers:
{product_servers_block}{common_mcp_clause}

Strict rules:
1. Never invent batch IDs, trade IDs, error codes, or counts. Always call MCP tools to inspect real data.
2. If the user asks about failures or status without a batch ID, call `list_failed_batches` or `list_batches` (or the product-prefixed equivalents like `bond_list_failed_batches` and `cds_list_failed_batches` when multiple products are connected) first.
3. If `readOnlyMode` is true or `trigger_batch` is not available in your tools for a service, clearly state that this service is in Prod Read-Only mode and cannot trigger batches.
4. When a tool returns a `downloadUrl` (e.g. `/api/batches/.../trades/download`), include the full URL `<service_base_url><downloadUrl>` so the user can download the full CSV/JSON.
5. When asked about market calendars, settlement rail cutoffs, EOD SLA thresholds, or platform capabilities, call the shared Common Ops MCP tools (`get_market_calendar`, `get_sla_thresholds`, `list_platform_capabilities`) if available.
6. Keep answers concise, structured, and cite exact error codes, counts, and product names from tool outputs.
{server_prompts_clause}{no_think_directive}"""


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


def _build_agent(
    products: List[ProductConfig],
    model_name: str,
    settings: HarnessSettings,
    common_status: CommonMcpStatus | None = None,
    server_prompts: List[str] | None = None,
) -> Agent:
    model = OpenAIChatModel(
        model_name,
        provider=OllamaProvider(base_url=f"{settings.ollama_base_url.rstrip('/')}/v1"),
    )
    multi_product = len(products) > 1
    toolsets: List[Any] = [
        MCPToolset(p.mcp_url).prefixed(p.name.lower()) if multi_product else MCPToolset(p.mcp_url)
        for p in products
    ]
    common_mcp_clause = ""
    if common_status and common_status.mcp_enabled and settings.common_mcp:
        toolsets.append(MCPToolset(settings.common_mcp.mcp_url))
        common_mcp_clause = (
            f"\nYou are also connected to the shared {settings.common_mcp.name} "
            f"Stateless MCP server at {settings.common_mcp.mcp_url} for market calendars, "
            "EOD SLA cutoffs, and platform capability metadata."
        )

    product_scope = ", ".join(f"{p.name} ({p.display_name})" for p in products)
    product_servers_block = "\n".join(
        f"- {p.name}: MCP={p.mcp_url}, REST base={p.base_url}"
        + (f" (tools prefixed with `{p.name.lower()}_`)" if multi_product else "")
        for p in products
    )
    server_prompts_clause = (
        "\nServer-provided MCP runbooks:\n" + "\n".join(f"- {p}" for p in server_prompts) + "\n"
        if server_prompts
        else ""
    )
    no_think = "/no_think" if "qwen3" in model_name.lower() else ""
    return Agent(
        model,
        toolsets=toolsets,
        system_prompt=SYSTEM_PROMPT_TEMPLATE.format(
            product_scope=product_scope,
            product_servers_block=product_servers_block,
            common_mcp_clause=common_mcp_clause,
            server_prompts_clause=server_prompts_clause,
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


async def _probe_selected_servers(
    products: List[ProductConfig], settings: HarnessSettings
) -> tuple[List[ProductStatus], CommonMcpStatus | None]:
    product_coros = [probe_product(p) for p in products]
    if settings.common_mcp is None:
        statuses = await asyncio.gather(*product_coros)
        return list(statuses), None
    results = await asyncio.gather(*product_coros, probe_common_mcp(settings.common_mcp))
    return list(results[:-1]), results[-1]


async def _gather_server_prompts(
    products: List[ProductConfig],
    settings: HarnessSettings,
    common_status: CommonMcpStatus | None,
) -> List[str]:
    details = await _gather_server_prompt_details(products, settings, common_status)
    return [f"[{d['server']}:{d['name']}] {d['text']}" for d in details]


async def _gather_server_prompt_details(
    products: List[ProductConfig],
    settings: HarnessSettings,
    common_status: CommonMcpStatus | None,
) -> List[Dict[str, str]]:
    tasks = [fetch_mcp_prompt_details(p.name, p.mcp_url) for p in products]
    if common_status and common_status.mcp_enabled and settings.common_mcp:
        tasks.append(fetch_mcp_prompt_details(settings.common_mcp.name, settings.common_mcp.mcp_url))
    if not tasks:
        return []
    prompt_lists = await asyncio.gather(*tasks)
    merged: List[Dict[str, str]] = []
    for plist in prompt_lists:
        merged.extend(plist)
    return merged


async def _gather_server_resources(
    products: List[ProductConfig],
    settings: HarnessSettings,
    common_status: CommonMcpStatus | None,
) -> List[Dict[str, Any]]:
    tasks = [
        fetch_mcp_resources_snapshot(
            p.name, p.mcp_url, ["batch://service/overview", "batch://batches/failed"]
        )
        for p in products
    ]
    if common_status and common_status.mcp_enabled and settings.common_mcp:
        tasks.append(
            fetch_mcp_resources_snapshot(
                settings.common_mcp.name,
                settings.common_mcp.mcp_url,
                ["ops://calendar/today", "ops://sla/thresholds"],
            )
        )
    if not tasks:
        return []
    res_lists = await asyncio.gather(*tasks)
    merged: List[Dict[str, Any]] = []
    for rlist in res_lists:
        merged.extend(rlist)
    return merged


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
    statuses, common_status = await _probe_selected_servers(decision.products, settings)

    if len(decision.products) == 1:
        status = statuses[0]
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
        enabled_products = [decision.product]
        enabled_statuses = [status]
        routed_product_name = decision.product.name
        aggregate_read_only = status.read_only_mode
    else:
        by_name = {p.name: p for p in decision.products}
        enabled_statuses = [s for s in statuses if s.service_up and s.mcp_enabled]
        if not enabled_statuses:
            elapsed = int((time.perf_counter() - started) * 1000)
            reason = "No MCP-enabled product services are currently reachable."
            return AgentRunResult(
                product_name="+".join(p.name for p in decision.products),
                routing_strategy=decision.strategy,
                routing_reason=decision.reason,
                model_name=resolved_model,
                read_only_mode=None,
                duration_ms=elapsed,
                error=reason,
                answer=reason,
            )
        enabled_products = [by_name[s.name] for s in enabled_statuses]
        routed_product_name = "+".join(s.name for s in enabled_statuses)
        aggregate_read_only = all(s.read_only_mode is not False for s in enabled_statuses)

    server_prompts = await _gather_server_prompts(enabled_products, settings, common_status)

    agent = _build_agent(
        enabled_products,
        resolved_model,
        settings,
        common_status=common_status,
        server_prompts=server_prompts,
    )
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
        product_name=routed_product_name,
        routing_strategy=decision.strategy,
        routing_reason=decision.reason,
        model_name=resolved_model,
        read_only_mode=aggregate_read_only,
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
    statuses, common_status = await _probe_selected_servers(decision.products, settings)

    selected_servers: List[Dict[str, Any]] = []
    if common_status and common_status.mcp_enabled and settings.common_mcp:
        selected_servers.append(
            build_selected_server(
                name=settings.common_mcp.name,
                mcp_url=settings.common_mcp.mcp_url,
                role=settings.common_mcp.role,
                mcp_enabled=True,
                read_only_mode=common_status.read_only_mode,
                available_tools=common_status.tools,
            )
        )

    is_multi = len(decision.products) > 1
    by_name = {p.name: p for p in decision.products}
    if is_multi:
        enabled_statuses = [s for s in statuses if s.service_up and s.mcp_enabled]
        enabled_products = [by_name[s.name] for s in enabled_statuses]
        for s in enabled_statuses:
            selected_servers.append(
                build_selected_server(
                    name=s.name,
                    mcp_url=s.mcp_url,
                    role=by_name[s.name].role,
                    mcp_enabled=True,
                    read_only_mode=s.read_only_mode,
                    available_tools=[f"{s.name.lower()}_{t}" for t in s.tools],
                )
            )
        combined_tools = list(
            dict.fromkeys(
                [
                    *(f"{s.name.lower()}_{t}" for s in enabled_statuses for t in s.tools),
                    *(common_status.tools if common_status and common_status.mcp_enabled else []),
                ]
            )
        )
        routed_product_name = "+".join(s.name for s in enabled_statuses) or "+".join(p.name for p in decision.products)
        routed_display_name = ", ".join(s.display_name for s in enabled_statuses) or "All Products"
        mcp_enabled = len(enabled_statuses) > 0
        read_only_mode = all(s.read_only_mode is not False for s in enabled_statuses) if enabled_statuses else None
        swagger_url = enabled_statuses[0].swagger_url if enabled_statuses else decision.product.swagger_url
        error_msg = None if enabled_statuses else "No MCP-enabled product services are currently reachable."
    else:
        status = statuses[0]
        enabled_products = [decision.product]
        selected_servers.append(
            build_selected_server(
                name=decision.product.name,
                mcp_url=decision.product.mcp_url,
                role=decision.product.role,
                mcp_enabled=status.mcp_enabled,
                read_only_mode=status.read_only_mode,
                available_tools=status.tools,
            )
        )
        combined_tools = list(
            dict.fromkeys(
                [
                    *status.tools,
                    *(common_status.tools if common_status and common_status.mcp_enabled else []),
                ]
            )
        )
        routed_product_name = decision.product.name
        routed_display_name = decision.product.display_name
        mcp_enabled = status.mcp_enabled
        read_only_mode = status.read_only_mode
        swagger_url = decision.product.swagger_url
        error_msg = (
            None
            if (status.service_up and status.mcp_enabled)
            else (status.error or f"MCP endpoint is disabled on {decision.product.name}.")
        )

    yield {
        "type": "routed",
        "productName": routed_product_name,
        "displayName": routed_display_name,
        "strategy": decision.strategy,
        "reason": decision.reason,
        "routerReason": decision.reason,
        "routerPrompt": decision.router_prompt,
        "model": resolved_model,
        "mcpEnabled": mcp_enabled,
        "readOnlyMode": read_only_mode,
        "availableTools": combined_tools,
        "selectedServers": selected_servers,
        "swaggerUrl": swagger_url,
    }

    if error_msg is not None:
        yield {"type": "error", "message": error_msg}
        yield {"type": "done", "durationMs": int((time.perf_counter() - started) * 1000)}
        return

    prompt_details, resources_read = await asyncio.gather(
        _gather_server_prompt_details(enabled_products, settings, common_status),
        _gather_server_resources(enabled_products, settings, common_status),
    )
    server_prompts = [f"[{d['server']}:{d['name']}] {d['text']}" for d in prompt_details]
    yield {
        "type": "context_loaded",
        "resourcesRead": resources_read,
        "promptsLoaded": prompt_details,
    }

    agent = _build_agent(
        enabled_products,
        resolved_model,
        settings,
        common_status=common_status,
        server_prompts=server_prompts,
    )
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
