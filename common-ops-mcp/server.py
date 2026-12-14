"""Common Operations Stateless MCP Server (port 8084, /mcp).

Exposes cross-product shared tools (market calendar, EOD SLA thresholds,
and platform capability registry) using FastMCP Stateless HTTP.
"""

from __future__ import annotations

import json
import os
from datetime import date
from typing import Any, Dict, List

from fastmcp import FastMCP
from starlette.requests import Request
from starlette.responses import JSONResponse

mcp = FastMCP(
    name="common-ops-mcp",
    instructions=(
        "Cross-product Batch Operations MCP server providing shared market "
        "calendars, EOD SLA cutoffs, and platform capability metadata."
    ),
)

_MARKET_CALENDAR: Dict[str, Dict[str, Any]] = {
    "US_TREASURY": {
        "market": "US_TREASURY",
        "settlementRail": "Fedwire Securities",
        "status": "OPEN",
        "openTimeEst": "08:00",
        "closeTimeEst": "17:00",
        "eodSettlementCutoffEst": "17:30",
        "nextHoliday": {"date": "2026-12-25", "name": "Christmas Day"},
    },
    "EUROCLEAR": {
        "market": "EUROCLEAR",
        "settlementRail": "Euroclear Bank",
        "status": "OPEN",
        "openTimeEst": "02:00",
        "closeTimeEst": "12:00",
        "eodSettlementCutoffEst": "13:00",
        "nextHoliday": {"date": "2026-12-25", "name": "Christmas Day"},
    },
    "DTCC_CDS": {
        "market": "DTCC_CDS",
        "settlementRail": "DTCC Deriv/SERV",
        "status": "OPEN",
        "openTimeEst": "07:30",
        "closeTimeEst": "18:00",
        "eodSettlementCutoffEst": "18:00",
        "nextHoliday": {"date": "2026-12-25", "name": "Christmas Day"},
    },
    "ICE_CLEAR": {
        "market": "ICE_CLEAR",
        "settlementRail": "ICE Clear Credit",
        "status": "OPEN",
        "openTimeEst": "08:00",
        "closeTimeEst": "17:45",
        "eodSettlementCutoffEst": "18:00",
        "nextHoliday": {"date": "2026-12-25", "name": "Christmas Day"},
    },
}

_SLA_THRESHOLDS: Dict[str, Dict[str, Any]] = {
    "BOND": {
        "product": "BOND",
        "eodCutoffEst": "17:30",
        "warningThresholdEst": "17:00",
        "maxBatchDurationMinutes": 45,
        "maxTradeFailureRatePct": 1.0,
        "escalationChannel": "#ops-fixed-income-eod",
        "regulatoryImpact": "Fedwire / Euroclear settlement & official EOD NAV mark",
    },
    "CDS": {
        "product": "CDS",
        "eodCutoffEst": "18:00",
        "warningThresholdEst": "17:30",
        "maxBatchDurationMinutes": 30,
        "maxTradeFailureRatePct": 0.5,
        "escalationChannel": "#ops-credit-derivatives",
        "regulatoryImpact": "DTCC SDR reporting & ICE Clear initial margin call",
    },
    "LOAN": {
        "product": "LOAN",
        "eodCutoffEst": "19:00",
        "warningThresholdEst": "18:30",
        "maxBatchDurationMinutes": 60,
        "maxTradeFailureRatePct": 2.0,
        "escalationChannel": "#ops-syndicated-loans",
        "regulatoryImpact": "Agent bank accrual notice & revolver facility recon",
    },
    "PLATFORM": {
        "product": "PLATFORM",
        "eodCutoffEst": "19:30",
        "warningThresholdEst": "19:00",
        "maxBatchDurationMinutes": 90,
        "maxTradeFailureRatePct": 1.0,
        "escalationChannel": "#ops-platform-command",
        "regulatoryImpact": "Global books-closed sign-off",
    },
}

_PLATFORM_CAPABILITIES: List[Dict[str, Any]] = [
    {
        "name": "COMMON",
        "role": "common",
        "mcpUrl": "http://localhost:8084/mcp",
        "stack": "Python FastMCP (Stateless HTTP)",
        "readOnlyMode": True,
        "capabilities": [
            "Market calendar & settlement rail cutoffs",
            "Cross-product EOD SLA thresholds & escalation channels",
            "Platform-wide service capability registry",
        ],
    },
    {
        "name": "BOND",
        "role": "product",
        "mcpUrl": "http://localhost:8081/mcp",
        "stack": "Spring Boot + common-batch-ai-starter (Stateless MCP)",
        "readOnlyMode": True,
        "capabilities": [
            "Fixed Income Bond batch status, failure investigation, trade & result summaries",
            "Prod read-only mode (write tools disabled)",
        ],
    },
    {
        "name": "CDS",
        "role": "product",
        "mcpUrl": "http://localhost:8082/mcp",
        "stack": "Spring Boot + common-batch-ai-starter (Stateless MCP)",
        "readOnlyMode": False,
        "capabilities": [
            "CDS batch status, failure investigation, trade & result summaries",
            "Dev/UAT read-write mode (trigger_batch enabled)",
        ],
    },
    {
        "name": "LOAN",
        "role": "product",
        "mcpUrl": "http://localhost:8083/mcp",
        "stack": "Spring Boot + common-batch-lib only (MCP disabled)",
        "readOnlyMode": None,
        "capabilities": [
            "REST batch APIs & Swagger only; AI/MCP starter not enabled",
        ],
    },
]


@mcp.custom_route("/health", methods=["GET"])
async def health(_request: Request) -> JSONResponse:
    return JSONResponse(
        {
            "status": "ok",
            "service": "common-ops-mcp",
            "role": "common",
            "mcpPath": "/mcp",
        }
    )


@mcp.tool()
def get_market_calendar(market: str | None = None) -> Dict[str, Any]:
    """Return today's market calendar, settlement rail status, and EOD cutoffs.

    Args:
        market: Optional market or rail filter (e.g. 'US_TREASURY', 'FEDWIRE',
            'EUROCLEAR', 'DTCC', 'ICE'). Omit to return all markets.
    """
    today = date.today().isoformat()
    if market:
        needle = market.strip().upper()
        matched = {
            key: val
            for key, val in _MARKET_CALENDAR.items()
            if needle in key or needle in val["settlementRail"].upper()
        }
        if matched:
            return {
                "service": "COMMON",
                "asOfDate": today,
                "filter": needle,
                "markets": list(matched.values()),
            }
    return {
        "service": "COMMON",
        "asOfDate": today,
        "filter": market,
        "markets": list(_MARKET_CALENDAR.values()),
    }


@mcp.tool()
def get_sla_thresholds(product: str | None = None) -> Dict[str, Any]:
    """Return EOD batch SLA cutoff times, failure thresholds, and escalation channels.

    Args:
        product: Optional product code ('BOND', 'CDS', 'LOAN', 'PLATFORM').
            Omit to return SLA thresholds for all products.
    """
    if product:
        key = product.strip().upper()
        if key in _SLA_THRESHOLDS:
            return {
                "service": "COMMON",
                "timezone": "America/New_York (EST)",
                "thresholds": [_SLA_THRESHOLDS[key]],
            }
    return {
        "service": "COMMON",
        "timezone": "America/New_York (EST)",
        "thresholds": list(_SLA_THRESHOLDS.values()),
    }


@mcp.tool()
def list_platform_capabilities() -> Dict[str, Any]:
    """Return the registry of Common + Product MCP servers and their capabilities."""
    return {
        "service": "COMMON",
        "routingModel": "3-tier (explicit -> keyword -> Qwen3 llm-router)",
        "servers": _PLATFORM_CAPABILITIES,
    }


@mcp.resource(
    "ops://calendar/today",
    name="Today Market Calendar",
    description="Read-only market open/close hours, EOD settlement rail cutoffs, and next holidays.",
    mime_type="application/json",
)
def market_calendar_resource() -> str:
    return json.dumps(get_market_calendar(), indent=2)


@mcp.resource(
    "ops://sla/thresholds",
    name="EOD SLA Thresholds",
    description="Read-only EOD batch SLA cutoffs, max failure rate thresholds, and escalation Slack channels.",
    mime_type="application/json",
)
def sla_thresholds_resource() -> str:
    return json.dumps(get_sla_thresholds(), indent=2)


@mcp.resource(
    "ops://platform/capabilities",
    name="Platform MCP Capabilities",
    description="Registry of Common and Product-Specific MCP servers and their roles.",
    mime_type="application/json",
)
def platform_capabilities_resource() -> str:
    return json.dumps(list_platform_capabilities(), indent=2)


@mcp.prompt()
def cross_product_triage_prompt(query: str = "") -> str:
    """Server-owned triage instructions for cross-product batch & SLA investigations."""
    focus = f" User query: {query}" if query else ""
    return (
        "When triaging across products or correlating batch failures with market SLAs: "
        "1) Inspect failed or running batches on each connected product MCP server without inventing IDs. "
        "2) Call `get_sla_thresholds` and `get_market_calendar` from Common Ops MCP to check EOD cutoffs "
        "and regulatory/settlement rail impact. "
        "3) Group findings by product, cite exact error codes, counts, and EST SLA cutoffs."
        + focus
    )


@mcp.prompt()
def sla_impact_assessment_prompt(product: str = "ALL") -> str:
    """Server-owned prompt for assessing EOD SLA breach risk against market cutoffs."""
    return (
        f"Assess EOD SLA breach risk for scope '{product}'. "
        "Compare batch status/duration from the product MCP against `get_sla_thresholds` "
        "and `get_market_calendar` cutoffs, and highlight the escalation channel if at risk."
    )


def main() -> None:
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8084"))
    mcp.run(
        transport="http",
        host=host,
        port=port,
        path="/mcp",
        stateless_http=True,
        json_response=True,
    )


if __name__ == "__main__":
    main()
