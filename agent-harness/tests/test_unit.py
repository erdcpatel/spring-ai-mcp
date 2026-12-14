from pathlib import Path
from types import SimpleNamespace
import sys
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from app import agent as agent_module
from app import registry as registry_module
from app.config import load_settings
from app.registry import CommonMcpStatus, ProductStatus
from app.router import route_product

PRODUCTS_YAML = Path(__file__).resolve().parent.parent / "products.yaml"


@pytest.mark.asyncio
async def test_router_explicit_product():
    settings = load_settings(PRODUCTS_YAML)
    decision = await route_product("check anything", "CDS", settings, settings.default_model)
    assert decision.product.name == "CDS"
    assert decision.strategy == "explicit"
    assert decision.router_prompt is None


@pytest.mark.asyncio
async def test_router_keyword_bond():
    settings = load_settings(PRODUCTS_YAML)
    decision = await route_product("Why did the Treasury yield curve fail in Bond EOD?", None, settings, settings.default_model)
    assert decision.product.name == "BOND"
    assert decision.strategy == "keyword"
    assert decision.router_prompt is None


@pytest.mark.asyncio
async def test_router_keyword_cds():
    settings = load_settings(PRODUCTS_YAML)
    decision = await route_product("Check DTCC reporting failure for CDS-BATCH-2026-102", None, settings, settings.default_model)
    assert decision.product.name == "CDS"
    assert decision.strategy == "keyword"


@pytest.mark.asyncio
async def test_router_keyword_loan():
    settings = load_settings(PRODUCTS_YAML)
    decision = await route_product("Why did Loan syndication recon fail?", None, settings, settings.default_model)
    assert decision.product.name == "LOAN"
    assert decision.strategy == "keyword"


def test_load_settings_includes_common_mcp():
    settings = load_settings(PRODUCTS_YAML)
    assert settings.common_mcp is not None
    assert settings.common_mcp.name == "COMMON"
    assert settings.common_mcp.mcp_url == "http://localhost:8084/mcp"
    assert settings.common_mcp.role == "common"


@pytest.mark.asyncio
async def test_router_llm_fallback_populates_router_prompt_and_reason():
    settings = load_settings(PRODUCTS_YAML)
    fake_result = SimpleNamespace(output="CDS")
    with patch("app.router.Agent.run", new=AsyncMock(return_value=fake_result)):
        decision = await route_product(
            "Which batch had a counterparty issue today?",
            None,
            settings,
            "qwen3:8b",
        )
    assert decision.product.name == "CDS"
    assert decision.strategy == "llm-router"
    assert "Qwen" in decision.reason
    assert decision.router_prompt is not None
    assert "/no_think" in decision.router_prompt
    assert "financial product router" in decision.router_prompt
    assert "Which batch had a counterparty issue today?" in decision.router_prompt


@pytest.mark.asyncio
async def test_router_cross_product_query():
    settings = load_settings(PRODUCTS_YAML)
    fake_result = SimpleNamespace(output="ALL")
    with patch("app.router.Agent.run", new=AsyncMock(return_value=fake_result)):
        decision = await route_product(
            "find all the failed batches across product today",
            None,
            settings,
            "qwen3:8b",
        )
    assert decision.strategy == "llm-router"
    assert [p.name for p in decision.products] == ["BOND", "CDS", "LOAN"]
    assert decision.router_prompt is not None
    assert "/no_think" in decision.router_prompt


@pytest.mark.asyncio
async def test_router_llm_fallback_all_products():
    settings = load_settings(PRODUCTS_YAML)
    fake_result = SimpleNamespace(output="ALL")
    with patch("app.router.Agent.run", new=AsyncMock(return_value=fake_result)):
        decision = await route_product(
            "Give me a global status rollup",
            None,
            settings,
            "qwen3:8b",
        )
    assert decision.strategy == "llm-router"
    assert [p.name for p in decision.products] == ["BOND", "CDS", "LOAN"]
    assert decision.router_prompt is not None
    assert "/no_think" in decision.router_prompt


@pytest.mark.asyncio
async def test_stream_agent_events_binds_common_and_product_mcp():
    settings = load_settings(PRODUCTS_YAML)
    bond_status = ProductStatus(
        name="BOND",
        display_name="Fixed Income Bond",
        base_url="http://localhost:8081",
        mcp_url="http://localhost:8081/mcp",
        swagger_url="http://localhost:8081/swagger-ui/index.html",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=True,
        tools=["list_batches", "investigate_batch_failure"],
        total_batches=4,
        supported_types=["BOND_EOD_PRICING"],
    )
    common_status = CommonMcpStatus(
        name="COMMON",
        display_name="Common Ops MCP (Shared)",
        base_url="http://localhost:8084",
        mcp_url="http://localhost:8084/mcp",
        role="common",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=True,
        tools=["get_market_calendar", "get_sla_thresholds", "list_platform_capabilities"],
    )

    class _FakeRun:
        result = SimpleNamespace(output="BOND-BATCH-2026-004 failed; EOD SLA is 17:30 EST.", all_messages=lambda: [])

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def __aiter__(self):
            async def _empty():
                if False:
                    yield None
            return _empty()

    class _FakeAgent:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def iter(self, prompt):
            return _FakeRun()

    build_spy = MagicMock(return_value=_FakeAgent())
    with (
        patch("app.agent.probe_product", new=AsyncMock(return_value=bond_status)),
        patch("app.agent.probe_common_mcp", new=AsyncMock(return_value=common_status)),
        patch(
            "app.agent.fetch_mcp_prompt_details",
            new=AsyncMock(return_value=[{"server": "COMMON", "name": "cross_product_triage_prompt", "description": "Triage", "text": "Triage guide"}]),
        ),
        patch("app.agent.fetch_mcp_resources_snapshot", new=AsyncMock(return_value=[{"server": "BOND", "uri": "batch://service/overview", "data": {}}])),
        patch("app.agent._build_agent", new=build_spy),
    ):
        events = [
            ev
            async for ev in agent_module.stream_agent_events(
                "Why did BOND-BATCH-2026-004 fail and what is today's EOD market SLA cutoff?",
                settings,
            )
        ]

    routed = next(e for e in events if e["type"] == "routed")
    assert routed["productName"] == "BOND"
    assert routed["strategy"] == "keyword"
    assert routed["routerReason"] == routed["reason"]
    assert routed["routerPrompt"] is None
    assert [s["name"] for s in routed["selectedServers"]] == ["COMMON", "BOND"]
    assert routed["selectedServers"][0]["role"] == "common"
    assert routed["selectedServers"][1]["role"] == "product"
    assert "get_sla_thresholds" in routed["availableTools"]
    assert "investigate_batch_failure" in routed["availableTools"]
    assert build_spy.call_args.kwargs["common_status"] == common_status
    assert "[COMMON:cross_product_triage_prompt] Triage guide" in build_spy.call_args.kwargs["server_prompts"]
    ctx_event = next(e for e in events if e["type"] == "context_loaded")
    assert len(ctx_event["promptsLoaded"]) >= 1
    assert len(ctx_event["resourcesRead"]) >= 1
    assert any(e["type"] == "answer" for e in events)
    assert events[-1]["type"] == "done"


@pytest.mark.asyncio
async def test_stream_agent_events_single_product_when_common_down():
    settings = load_settings(PRODUCTS_YAML)
    cds_status = ProductStatus(
        name="CDS",
        display_name="Credit Default Swap (CDS)",
        base_url="http://localhost:8082",
        mcp_url="http://localhost:8082/mcp",
        swagger_url="http://localhost:8082/swagger-ui/index.html",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=False,
        tools=["list_batches", "trigger_batch"],
        total_batches=3,
        supported_types=["CDS_MARGIN_CALC"],
    )
    common_down = CommonMcpStatus(
        name="COMMON",
        display_name="Common Ops MCP (Shared)",
        base_url="http://localhost:8084",
        mcp_url="http://localhost:8084/mcp",
        role="common",
        service_up=False,
        mcp_enabled=False,
        read_only_mode=None,
        tools=[],
        error="Connection refused",
    )

    class _FakeRun:
        result = SimpleNamespace(output="CDS batches ok.", all_messages=lambda: [])

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def __aiter__(self):
            async def _empty():
                if False:
                    yield None
            return _empty()

    class _FakeAgent:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def iter(self, prompt):
            return _FakeRun()

    with (
        patch("app.agent.probe_product", new=AsyncMock(return_value=cds_status)),
        patch("app.agent.probe_common_mcp", new=AsyncMock(return_value=common_down)),
        patch("app.agent.fetch_mcp_prompts", new=AsyncMock(return_value=[])),
        patch("app.agent._build_agent", new=MagicMock(return_value=_FakeAgent())),
    ):
        events = [
            ev
            async for ev in agent_module.stream_agent_events(
                "List CDS batches",
                settings,
                explicit_product="CDS",
            )
        ]

    routed = next(e for e in events if e["type"] == "routed")
    assert [s["name"] for s in routed["selectedServers"]] == ["CDS"]
    assert routed["availableTools"] == ["list_batches", "trigger_batch"]


@pytest.mark.asyncio
async def test_stream_agent_events_cross_product_binds_common_and_enabled_products():
    settings = load_settings(PRODUCTS_YAML)
    bond_status = ProductStatus(
        name="BOND",
        display_name="Fixed Income Bond",
        base_url="http://localhost:8081",
        mcp_url="http://localhost:8081/mcp",
        swagger_url="http://localhost:8081/swagger-ui/index.html",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=True,
        tools=["list_failed_batches"],
        total_batches=4,
        supported_types=["BOND_EOD_PRICING"],
    )
    cds_status = ProductStatus(
        name="CDS",
        display_name="Credit Default Swap (CDS)",
        base_url="http://localhost:8082",
        mcp_url="http://localhost:8082/mcp",
        swagger_url="http://localhost:8082/swagger-ui/index.html",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=False,
        tools=["list_failed_batches"],
        total_batches=3,
        supported_types=["CDS_MARGIN_CALC"],
    )
    loan_status = ProductStatus(
        name="LOAN",
        display_name="Commercial Loan (MCP Disabled)",
        base_url="http://localhost:8083",
        mcp_url="http://localhost:8083/mcp",
        swagger_url="http://localhost:8083/swagger-ui/index.html",
        service_up=True,
        mcp_enabled=False,
        read_only_mode=None,
        tools=[],
        total_batches=2,
        supported_types=[],
    )
    common_status = CommonMcpStatus(
        name="COMMON",
        display_name="Common Ops MCP (Shared)",
        base_url="http://localhost:8084",
        mcp_url="http://localhost:8084/mcp",
        role="common",
        service_up=True,
        mcp_enabled=True,
        read_only_mode=True,
        tools=["get_sla_thresholds"],
    )

    class _FakeRun:
        result = SimpleNamespace(output="Failed batches across BOND and CDS.", all_messages=lambda: [])

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def __aiter__(self):
            async def _empty():
                if False:
                    yield None
            return _empty()

    class _FakeAgent:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def iter(self, prompt):
            return _FakeRun()

    probe_map = {"BOND": bond_status, "CDS": cds_status, "LOAN": loan_status}

    async def _fake_probe_product(product):
        return probe_map[product.name]

    build_spy = MagicMock(return_value=_FakeAgent())
    with (
        patch("app.agent.probe_product", side_effect=_fake_probe_product),
        patch("app.agent.probe_common_mcp", new=AsyncMock(return_value=common_status)),
        patch("app.agent.fetch_mcp_prompts", new=AsyncMock(return_value=[])),
        patch("app.agent._build_agent", new=build_spy),
    ):
        with patch("app.router.Agent.run", new=AsyncMock(return_value=SimpleNamespace(output="ALL"))):
            events = [
                ev
                async for ev in agent_module.stream_agent_events(
                    "find all the failed batches across product today",
                    settings,
                )
            ]

    routed = next(e for e in events if e["type"] == "routed")
    assert routed["productName"] == "BOND+CDS"
    assert [s["name"] for s in routed["selectedServers"]] == ["COMMON", "BOND", "CDS"]
    assert "bond_list_failed_batches" in routed["availableTools"]
    assert "cds_list_failed_batches" in routed["availableTools"]
    assert "get_sla_thresholds" in routed["availableTools"]
    bound_products = build_spy.call_args.args[0]
    assert [p.name for p in bound_products] == ["BOND", "CDS"]


@pytest.mark.asyncio
async def test_common_ops_mcp_tools():
    common_dir = str(Path(__file__).resolve().parent.parent.parent / "common-ops-mcp")
    if common_dir not in sys.path:
        sys.path.insert(0, common_dir)
    from server import mcp as common_mcp  # noqa: PLC0415

    asgi_app = common_mcp.http_app(
        path="/mcp", transport="http", stateless_http=True, json_response=True
    )
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    async with asgi_app.router.lifespan_context(asgi_app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=asgi_app), base_url="http://test"
        ) as client:
            health = await client.get("/health")
            assert health.status_code == 200
            assert health.json()["service"] == "common-ops-mcp"

            tools_resp = await client.post(
                "/mcp",
                headers=headers,
                json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
            )
            assert tools_resp.status_code == 200
            tool_names = [t["name"] for t in tools_resp.json()["result"]["tools"]]
            assert set(tool_names) == {
                "get_market_calendar",
                "get_sla_thresholds",
                "list_platform_capabilities",
            }

            sla_resp = await client.post(
                "/mcp",
                headers=headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {"name": "get_sla_thresholds", "arguments": {"product": "BOND"}},
                },
            )
            assert sla_resp.status_code == 200
            sla_data = sla_resp.json()["result"]["structuredContent"]
            assert sla_data["thresholds"][0]["eodCutoffEst"] == "17:30"

            cal_resp = await client.post(
                "/mcp",
                headers=headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 3,
                    "method": "tools/call",
                    "params": {"name": "get_market_calendar", "arguments": {"market": "FEDWIRE"}},
                },
            )
            assert cal_resp.status_code == 200
            cal_data = cal_resp.json()["result"]["structuredContent"]
            assert cal_data["markets"][0]["market"] == "US_TREASURY"

            cap_resp = await client.post(
                "/mcp",
                headers=headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 4,
                    "method": "tools/call",
                    "params": {"name": "list_platform_capabilities", "arguments": {}},
                },
            )
            assert cap_resp.status_code == 200
            cap_data = cap_resp.json()["result"]["structuredContent"]
            assert [s["name"] for s in cap_data["servers"]] == ["COMMON", "BOND", "CDS", "LOAN"]

            prompts_list = await client.post(
                "/mcp",
                headers=headers,
                json={"jsonrpc": "2.0", "id": 5, "method": "prompts/list", "params": {}},
            )
            assert prompts_list.status_code == 200
            prompt_names = [p["name"] for p in prompts_list.json()["result"]["prompts"]]
            assert "cross_product_triage_prompt" in prompt_names
            assert "sla_impact_assessment_prompt" in prompt_names

            prompt_get = await client.post(
                "/mcp",
                headers=headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 6,
                    "method": "prompts/get",
                    "params": {"name": "cross_product_triage_prompt", "arguments": {"query": "EOD SLA"}},
                },
            )
            assert prompt_get.status_code == 200
            prompt_text = prompt_get.json()["result"]["messages"][0]["content"]["text"]
            assert "get_sla_thresholds" in prompt_text


@pytest.mark.asyncio
async def test_probe_product_uses_mcp_resources_read_and_rest_fallback():
    settings = load_settings(PRODUCTS_YAML)
    bond = next(p for p in settings.products if p.name == "BOND")
    loan = next(p for p in settings.products if p.name == "LOAN")

    async def _bond_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/mcp":
            body = request.content.decode("utf-8")
            if '"tools/list"' in body:
                return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {"tools": [{"name": "list_batches"}]}})
            if '"resources/read"' in body:
                return httpx.Response(
                    200,
                    json={
                        "jsonrpc": "2.0",
                        "id": 2,
                        "result": {
                            "contents": [
                                {
                                    "uri": "batch://service/overview",
                                    "mimeType": "application/json",
                                    "text": '{"totalBatches": 4, "supportedBatchTypes": ["BOND_EOD_PRICING"]}',
                                }
                            ]
                        },
                    },
                )
        raise AssertionError(f"Unexpected REST fallback for MCP-enabled BOND: {request.url}")

    async def _loan_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/mcp":
            return httpx.Response(404)
        if request.url.path == "/api/batches/overview":
            return httpx.Response(200, json={"totalBatches": 2, "supportedBatchTypes": ["LOAN_RECON"]})
        raise AssertionError(f"Unexpected URL: {request.url}")

    orig_client = registry_module.httpx.AsyncClient
    with patch.object(
        registry_module.httpx,
        "AsyncClient",
        side_effect=lambda **kw: orig_client(transport=httpx.MockTransport(_bond_handler)),
    ):
        bond_status = await registry_module.probe_product(bond)
    assert bond_status.service_up is True
    assert bond_status.mcp_enabled is True
    assert bond_status.total_batches == 4
    assert bond_status.supported_types == ["BOND_EOD_PRICING"]

    with patch.object(
        registry_module.httpx,
        "AsyncClient",
        side_effect=lambda **kw: orig_client(transport=httpx.MockTransport(_loan_handler)),
    ):
        loan_status = await registry_module.probe_product(loan)
    assert loan_status.service_up is True
    assert loan_status.mcp_enabled is False
    assert loan_status.total_batches == 2
    assert loan_status.supported_types == ["LOAN_RECON"]
