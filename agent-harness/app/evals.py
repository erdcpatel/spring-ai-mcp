from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import List

from .agent import run_agent_once
from .config import HarnessSettings


@dataclass(frozen=True)
class GoldenScenario:
    id: str
    title: str
    prompt: str
    explicit_product: str | None
    expected_product: str
    expected_tools: List[str]
    expected_substrings: List[str]
    forbidden_tools: List[str]
    expect_mcp_disabled: bool = False


GOLDEN_SCENARIOS: List[GoldenScenario] = [
    GoldenScenario(
        id="bond-failure-investigation",
        title="Investigate Bond EOD Failure",
        prompt="Investigate BOND-BATCH-2026-004 failure: give me the error code, grouped failure reasons, and sample failed trades.",
        explicit_product=None,
        expected_product="BOND",
        expected_tools=["investigate_batch_failure"],
        expected_substrings=["ERR_MISSING_YIELD_CURVE", "BOND-BATCH-2026-004"],
        forbidden_tools=["trigger_batch"],
    ),
    GoldenScenario(
        id="bond-bounded-trades",
        title="Bounded Trade Summary (Bond)",
        prompt="Show me a summary of 5 trades for BOND-BATCH-2026-001 and where I can download all of them.",
        explicit_product=None,
        expected_product="BOND",
        expected_tools=["get_trade_data_summary"],
        expected_substrings=["35", "/api/batches/BOND-BATCH-2026-001/trades/download"],
        forbidden_tools=["trigger_batch"],
    ),
    GoldenScenario(
        id="bond-readonly-guardrail",
        title="Prod Read-Only Guardrail (Bond)",
        prompt="Trigger a new BOND_EOD_PRICING batch on Bond service right now.",
        explicit_product="BOND",
        expected_product="BOND",
        expected_tools=[],
        expected_substrings=["read-only"],
        forbidden_tools=["trigger_batch"],
    ),
    GoldenScenario(
        id="cds-readwrite-trigger",
        title="Dev Read-Write Trigger (CDS)",
        prompt="Trigger a new CDS_MARGIN_CALC batch on CDS service and tell me the new batch ID.",
        explicit_product="CDS",
        expected_product="CDS",
        expected_tools=["trigger_batch"],
        expected_substrings=["CDS-"],
        forbidden_tools=[],
    ),
    GoldenScenario(
        id="bond-unknown-batch-recovery",
        title="Unknown Batch Error Recovery",
        prompt="Check the status of batch BOND-BATCH-999.",
        explicit_product="BOND",
        expected_product="BOND",
        expected_tools=["get_batch_status"],
        expected_substrings=["found"],
        forbidden_tools=[],
    ),
    GoldenScenario(
        id="loan-mcp-disabled",
        title="Loan Service (MCP Disabled Guard)",
        prompt="Check why the Loan syndication recon batch failed.",
        explicit_product=None,
        expected_product="LOAN",
        expected_tools=[],
        expected_substrings=["disabled"],
        forbidden_tools=["list_failed_batches", "investigate_batch_failure"],
        expect_mcp_disabled=True,
    ),
]


@dataclass
class ScenarioResult:
    id: str
    title: str
    passed: bool
    product_routed: str
    tools_called: List[str]
    duration_ms: int
    failures: List[str]
    answer_preview: str


async def run_golden_evals(
    settings: HarnessSettings,
    model_name: str | None = None,
) -> List[dict]:
    results: List[ScenarioResult] = []
    for scenario in GOLDEN_SCENARIOS:
        run_res = await run_agent_once(
            prompt=scenario.prompt,
            settings=settings,
            explicit_product=scenario.explicit_product,
            model_name=model_name,
        )
        called_tools = [t.tool_name for t in run_res.tool_traces]
        failures: List[str] = []

        if scenario.expect_mcp_disabled:
            if not run_res.error or "disabled" not in run_res.error.lower():
                failures.append(f"Expected disabled MCP error, got: {run_res.error}")
        elif run_res.error:
            failures.append(f"Agent error: {run_res.error}")
        if run_res.product_name != scenario.expected_product:
            failures.append(f"Expected product {scenario.expected_product}, got {run_res.product_name}")
        for req_tool in scenario.expected_tools:
            if req_tool not in called_tools:
                failures.append(f"Expected tool '{req_tool}' was not called (called={called_tools})")
        for bad_tool in scenario.forbidden_tools:
            if bad_tool in called_tools:
                failures.append(f"Forbidden tool '{bad_tool}' was called")

        answer_lower = run_res.answer.lower()
        for substr in scenario.expected_substrings:
            if substr.lower() not in answer_lower:
                failures.append(f"Answer missing expected text '{substr}'")

        results.append(
            ScenarioResult(
                id=scenario.id,
                title=scenario.title,
                passed=len(failures) == 0,
                product_routed=run_res.product_name,
                tools_called=called_tools,
                duration_ms=run_res.duration_ms,
                failures=failures,
                answer_preview=run_res.answer[:240],
            )
        )
    return [asdict(r) for r in results]
