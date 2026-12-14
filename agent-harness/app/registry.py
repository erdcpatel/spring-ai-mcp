from __future__ import annotations

from dataclasses import dataclass
import json
from typing import Any, Dict, List, Tuple

import httpx

from .config import CommonMcpConfig, ProductConfig

_MCP_HEADERS = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
}


@dataclass
class ProductStatus:
    name: str
    display_name: str
    base_url: str
    mcp_url: str
    swagger_url: str
    service_up: bool
    mcp_enabled: bool
    read_only_mode: bool | None
    tools: List[str]
    total_batches: int | None
    supported_types: List[str]
    error: str | None = None


@dataclass
class CommonMcpStatus:
    name: str
    display_name: str
    base_url: str
    mcp_url: str
    role: str
    service_up: bool
    mcp_enabled: bool
    read_only_mode: bool | None
    tools: List[str]
    error: str | None = None


async def _mcp_jsonrpc(
    client: httpx.AsyncClient,
    mcp_url: str,
    method: str,
    params: Dict[str, Any] | None = None,
    req_id: int = 1,
) -> Tuple[int, Dict[str, Any] | None, str | None]:
    """Issues a Stateless MCP JSON-RPC POST request and returns (status_code, json_body, error)."""
    try:
        resp = await client.post(
            mcp_url,
            headers=_MCP_HEADERS,
            json={"jsonrpc": "2.0", "id": req_id, "method": method, "params": params or {}},
        )
        if resp.status_code == 200:
            return resp.status_code, resp.json(), None
        return resp.status_code, None, f"MCP returned HTTP {resp.status_code}"
    except Exception as exc:  # noqa: BLE001
        return 0, None, f"MCP probe failed: {exc}"


async def _probe_mcp_tools(
    client: httpx.AsyncClient, mcp_url: str
) -> Tuple[bool, bool | None, List[str], str | None]:
    """Probes a Stateless /mcp endpoint using tools/list JSON-RPC."""
    status_code, payload, err = await _mcp_jsonrpc(client, mcp_url, "tools/list", {})
    if status_code == 200 and payload is not None:
        tool_defs = payload.get("result", {}).get("tools", [])
        tools = [t["name"] for t in tool_defs]
        read_only_mode = "trigger_batch" not in tools
        return True, read_only_mode, tools, None
    if status_code == 404:
        return False, None, [], None
    return False, None, [], err


async def _read_mcp_overview_resource(
    client: httpx.AsyncClient, mcp_url: str
) -> Dict[str, Any] | None:
    """Reads batch://service/overview via MCP-native JSON-RPC resources/read."""
    status_code, payload, _ = await _mcp_jsonrpc(
        client,
        mcp_url,
        "resources/read",
        {"uri": "batch://service/overview"},
        req_id=2,
    )
    if status_code != 200 or payload is None:
        return None
    contents = payload.get("result", {}).get("contents", [])
    if not contents:
        return None
    raw_text = contents[0].get("text")
    if not raw_text:
        return None
    try:
        parsed = json.loads(raw_text)
        return parsed if isinstance(parsed, dict) else None
    except Exception:  # noqa: BLE001
        return None


async def _probe_rest_overview(
    client: httpx.AsyncClient, base_url: str
) -> Tuple[bool, int | None, List[str], str | None]:
    """Fallback REST probe for non-MCP services (e.g. LOAN)."""
    try:
        rest_resp = await client.get(f"{base_url}/api/batches/overview")
        if rest_resp.status_code == 200:
            data: Dict[str, Any] = rest_resp.json()
            return True, data.get("totalBatches"), data.get("supportedBatchTypes", []), None
        return False, None, [], f"REST returned HTTP {rest_resp.status_code}"
    except Exception as exc:  # noqa: BLE001
        return False, None, [], f"REST unreachable: {exc}"


async def probe_product(product: ProductConfig, timeout: float = 3.0) -> ProductStatus:
    """Probes a product's Stateless /mcp endpoint (tools/list + resources/read),
    falling back to REST /api/batches/overview only for non-MCP services."""
    service_up = False
    mcp_enabled = False
    read_only_mode: bool | None = None
    tools: List[str] = []
    total_batches: int | None = None
    supported_types: List[str] = []
    error: str | None = None

    async with httpx.AsyncClient(timeout=timeout) as client:
        mcp_enabled, read_only_mode, tools, mcp_err = await _probe_mcp_tools(
            client, product.mcp_url
        )
        if mcp_enabled:
            service_up = True
            overview = await _read_mcp_overview_resource(client, product.mcp_url)
            if overview is not None:
                total_batches = overview.get("totalBatches")
                supported_types = overview.get("supportedBatchTypes", [])
            else:
                _, total_batches, supported_types, _ = await _probe_rest_overview(
                    client, product.base_url
                )
        else:
            # Non-MCP service (e.g. 404 on /mcp like LOAN) or unreachable /mcp -> check REST
            service_up, total_batches, supported_types, rest_err = await _probe_rest_overview(
                client, product.base_url
            )
            if not service_up:
                error = rest_err or mcp_err
            elif mcp_err:
                error = mcp_err

    return ProductStatus(
        name=product.name,
        display_name=product.display_name,
        base_url=product.base_url,
        mcp_url=product.mcp_url,
        swagger_url=product.swagger_url,
        service_up=service_up,
        mcp_enabled=mcp_enabled,
        read_only_mode=read_only_mode,
        tools=tools,
        total_batches=total_batches,
        supported_types=supported_types,
        error=error,
    )


async def probe_common_mcp(common: CommonMcpConfig, timeout: float = 2.0) -> CommonMcpStatus:
    """Probes the shared Common Ops Stateless /mcp endpoint."""
    service_up = False
    mcp_enabled = False
    read_only_mode: bool | None = None
    tools: List[str] = []
    error: str | None = None

    async with httpx.AsyncClient(timeout=timeout) as client:
        mcp_enabled, read_only_mode, tools, mcp_err = await _probe_mcp_tools(
            client, common.mcp_url
        )
        service_up = mcp_enabled
        if mcp_err:
            error = mcp_err

    return CommonMcpStatus(
        name=common.name,
        display_name=common.display_name,
        base_url=common.base_url,
        mcp_url=common.mcp_url,
        role=common.role,
        service_up=service_up,
        mcp_enabled=mcp_enabled,
        read_only_mode=read_only_mode,
        tools=tools,
        error=error,
    )


async def fetch_mcp_prompt_details(
    server_name: str, mcp_url: str, timeout: float = 2.0
) -> List[Dict[str, str]]:
    """Fetches server-owned @McpPrompt templates with metadata via prompts/list + prompts/get."""
    details: List[Dict[str, str]] = []
    async with httpx.AsyncClient(timeout=timeout) as client:
        status_code, list_payload, _ = await _mcp_jsonrpc(
            client, mcp_url, "prompts/list", {}, req_id=10
        )
        if status_code != 200 or list_payload is None:
            return []
        prompt_defs = list_payload.get("result", {}).get("prompts", [])
        for idx, pdef in enumerate(prompt_defs):
            name = pdef.get("name")
            if not name:
                continue
            description = pdef.get("description", "")
            args = {
                arg["name"]: ""
                for arg in pdef.get("arguments", [])
                if arg.get("required")
            }
            g_status, get_payload, _ = await _mcp_jsonrpc(
                client,
                mcp_url,
                "prompts/get",
                {"name": name, "arguments": args},
                req_id=20 + idx,
            )
            if g_status != 200 or get_payload is None:
                continue
            messages = get_payload.get("result", {}).get("messages", [])
            for msg in messages:
                content = msg.get("content")
                text = ""
                if isinstance(content, dict) and content.get("text"):
                    text = content["text"]
                elif isinstance(content, str) and content.strip():
                    text = content
                if text:
                    details.append(
                        {
                            "server": server_name,
                            "name": name,
                            "description": description,
                            "text": text,
                        }
                    )
    return details


async def fetch_mcp_prompts(mcp_url: str, timeout: float = 2.0) -> List[str]:
    """Fetches server-owned @McpPrompt templates via prompts/list + prompts/get."""
    details = await fetch_mcp_prompt_details("MCP", mcp_url, timeout=timeout)
    return [f"[{item['name']}] {item['text']}" for item in details]


async def fetch_mcp_resources_snapshot(
    server_name: str,
    mcp_url: str,
    uris: List[str],
    timeout: float = 2.0,
) -> List[Dict[str, Any]]:
    """Reads a list of MCP Resource URIs via JSON-RPC resources/read for trace & context."""
    snapshots: List[Dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=timeout) as client:
        for idx, uri in enumerate(uris):
            status_code, payload, _ = await _mcp_jsonrpc(
                client, mcp_url, "resources/read", {"uri": uri}, req_id=40 + idx
            )
            if status_code != 200 or payload is None:
                continue
            contents = payload.get("result", {}).get("contents", [])
            if not contents:
                continue
            raw_text = contents[0].get("text", "")
            parsed: Any = raw_text
            try:
                parsed = json.loads(raw_text)
            except Exception:  # noqa: BLE001
                pass
            snapshots.append(
                {
                    "server": server_name,
                    "uri": uri,
                    "data": parsed,
                }
            )
    return snapshots


def build_selected_server(
    name: str,
    mcp_url: str,
    role: str,
    mcp_enabled: bool,
    read_only_mode: bool | None,
    available_tools: List[str],
) -> Dict[str, Any]:
    """Formats server metadata for the SSE 'routed' event's selectedServers array."""
    return {
        "name": name,
        "mcpUrl": mcp_url,
        "role": role,
        "readOnlyMode": read_only_mode,
        "availableTools": available_tools,
        "mcpEnabled": mcp_enabled,
    }


async def list_ollama_models(ollama_base_url: str) -> List[str]:
    async with httpx.AsyncClient(timeout=3.0) as client:
        try:
            resp = await client.get(f"{ollama_base_url.rstrip('/')}/api/tags")
            if resp.status_code == 200:
                models = resp.json().get("models", [])
                return [m["name"] for m in models if "name" in m]
        except Exception:  # noqa: BLE001
            return []
    return []
