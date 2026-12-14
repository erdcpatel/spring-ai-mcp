---
title: MCP Tools & Resources Spec
description: Contract for every @McpTool and @McpResource exposed by common-batch-ai-starter.
---

## MCP Primitives Overview

| Primitive | Exposed By | Current Items |
| :--- | :--- | :--- |
| **Product Tools** (`@McpTool`) | `BatchReadMcpTools`, `BatchWriteMcpTools` | 6 read-only tools + 1 write tool (`trigger_batch`, Dev/UAT only) |
| **Common Ops Tools** (`@mcp.tool`) | `common-ops-mcp/server.py` (`:8084/mcp`) | 3 shared read-only tools (`get_market_calendar`, `get_sla_thresholds`, `list_platform_capabilities`) |
| **Resources** (`@McpResource`) | `BatchMcpResources` | `batch://service/overview` (fetched via `resources/read`) |
| **Prompts** (`@McpPrompt` / `@mcp.prompt`) | `BatchMcpPrompts` & `common-ops-mcp` | Server-owned investigation & triage prompts (fetched via `prompts/list` + `prompts/get`) |

Every tool and resource response is wrapped in `ScopedMcpResponse`:

```json
{
  "productName": "BOND",
  "instanceId": "bond-service-8081",
  "readOnlyMode": true,
  "data": { ... }
}
```

## Read-Only Tools (`BatchReadMcpTools`)

Always registered when `@EnableBatchAi` is present and `batch.ai.enabled=true`.

| Tool Name | Parameters | Delegates To | Payload Guardrail |
| :--- | :--- | :--- | :--- |
| `get_batch_status` | `batchId: String` | `BatchService.getBatchStatus` | Single `BatchJob` record |
| `list_batches` | `status: String` *(optional)* | `BatchService.listBatches` | List of `BatchJob` metadata |
| `list_failed_batches` | *(none)* | `BatchService.listFailedBatches` | `FAILED` and `PARTIAL_FAILURE` jobs only |
| `investigate_batch_failure` | `batchId: String` | `BatchService.getFailureDiagnostics` | Error counts + max `maxTradeRows` failed trades + REST URL |
| `get_trade_data_summary` | `batchId: String`, `limit: Integer` *(optional)* | `TradeDataService.getTradeSummary` | Clamped to `batch.ai.max-trade-rows` (default `25`) + REST CSV/JSON download URL |
| `get_result_summary` | `batchId: String` | `ResultService.getResultSummary` | Row count, SHA-256 checksum, REST download URL |

## Write Tools (`BatchWriteMcpTools`)

Registered **only** when `batch.ai.allow-writes=true` (omitted from `tools/list` in Prod read-only mode).

| Tool Name | Parameters | Delegates To | Notes |
| :--- | :--- | :--- | :--- |
| `trigger_batch` | `batchType: String`, `triggeredBy: String` *(optional)* | `BatchService.triggerBatch` | Validates `batchType` against `batch.product.supported-types` |

## MCP Resources (`BatchMcpResources` & `common-ops-mcp`)

| URI | Server | MIME Type | Description |
| :--- | :--- | :--- | :--- |
| `batch://service/overview` | `common-batch-ai-starter` | `application/json` | Product name, instance ID, `readOnlyMode`, total batch count, status breakdown, and supported batch types |
| `batch://batches/failed` | `common-batch-ai-starter` | `application/json` | Live bounded snapshot of failed/partial-failure batches for this product service |
| `batch://batches/{batchId}/summary` | `common-batch-ai-starter` | `application/json` | Resource template returning summary metadata and error info for a specific `batchId` |
| `ops://calendar/today` | `common-ops-mcp` | `application/json` | Today's trading/settlement calendar status, holidays, and EOD cutoffs |
| `ops://sla/thresholds` | `common-ops-mcp` | `application/json` | Cross-product batch SLA cutoff times, warning thresholds, and escalation contacts |
| `ops://platform/capabilities` | `common-ops-mcp` | `application/json` | Platform-wide MCP conventions, supported product codes, and read/write guardrail summary |

## MCP Prompts (`BatchMcpPrompts` & `common-ops-mcp`)

Server-owned operational prompts fetched dynamically by `agent-harness` via `prompts/list` + `prompts/get`.

| Prompt Name | Server | Description |
| :--- | :--- | :--- |
| `investigate_failure_runbook` | `common-batch-ai-starter` (`BatchMcpPrompts`) | Product-scoped failure investigation runbook (incorporating `batch.product.name` and `allowWrites`) |
| `batch_status_check` | `common-batch-ai-starter` (`BatchMcpPrompts`) | Product-scoped batch status check instructions |
| `cross_product_triage_prompt` | `common-ops-mcp` (`@mcp.prompt`) | Cross-product triage instructions combining Common Ops SLA/calendar checks with product MCPs |

## Common Ops Tools (`common-ops-mcp`, Port `8084`)

Standalone Python **FastMCP** Stateless HTTP server (`common-ops-mcp/server.py`, `POST /mcp`) bound alongside the routed product MCP server by `agent-harness` so cross-product operational queries work in a single turn.

| Tool Name | Parameters | Description |
| :--- | :--- | :--- |
| `get_market_calendar` | *(none)* | Returns trading/settlement calendar status, market holidays, and EOD cutoffs across desks |
| `get_sla_thresholds` | *(none)* | Returns EOD batch SLA cutoff times, warning thresholds, and escalation contacts |
| `list_platform_capabilities` | *(none)* | Returns platform-wide MCP conventions, supported product codes, and read/write guardrail summary |
