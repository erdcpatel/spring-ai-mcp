from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List

import httpx

from .config import ProductConfig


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


async def probe_product(product: ProductConfig, timeout: float = 3.0) -> ProductStatus:
    """Probes a product's REST overview and Stateless /mcp endpoint."""
    service_up = False
    mcp_enabled = False
    read_only_mode: bool | None = None
    tools: List[str] = []
    total_batches: int | None = None
    supported_types: List[str] = []
    error: str | None = None

    async with httpx.AsyncClient(timeout=timeout) as client:
        try:
            rest_resp = await client.get(f"{product.base_url}/api/batches/overview")
            if rest_resp.status_code == 200:
                service_up = True
                data: Dict[str, Any] = rest_resp.json()
                total_batches = data.get("totalBatches")
                supported_types = data.get("supportedBatchTypes", [])
        except Exception as exc:  # noqa: BLE001
            error = f"REST unreachable: {exc}"

        if service_up:
            try:
                mcp_resp = await client.post(
                    product.mcp_url,
                    headers={
                        "Content-Type": "application/json",
                        "Accept": "application/json, text/event-stream",
                    },
                    json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
                )
                if mcp_resp.status_code == 200:
                    mcp_enabled = True
                    payload = mcp_resp.json()
                    tool_defs = payload.get("result", {}).get("tools", [])
                    tools = [t["name"] for t in tool_defs]
                    read_only_mode = "trigger_batch" not in tools
                elif mcp_resp.status_code == 404:
                    mcp_enabled = False
                else:
                    error = f"MCP returned HTTP {mcp_resp.status_code}"
            except Exception as exc:  # noqa: BLE001
                error = f"MCP probe failed: {exc}"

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
