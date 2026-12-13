---
title: MCP Tools & Resources Spec
description: Contract for every @McpTool and @McpResource exposed by common-batch-ai-starter.
---

## MCP Primitives Overview

| Primitive | Exposed By | Current Items |
| :--- | :--- | :--- |
| **Tools** (`@McpTool`) | `BatchReadMcpTools`, `BatchWriteMcpTools` | 6 read-only tools + 1 write tool (`trigger_batch`, Dev/UAT only) |
| **Resources** (`@McpResource`) | `BatchMcpResources` | `batch://service/overview` |
| **Prompts** (`@McpPrompt`) | *(Not yet exposed on server)* | System prompt & quick-test templates live in `agent-harness` and `agent-ui` |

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

## MCP Resources (`BatchMcpResources`)

| URI | MIME Type | Description |
| :--- | :--- | :--- |
| `batch://service/overview` | `application/json` | Product name, instance ID, `readOnlyMode`, total batch count, status breakdown, and supported batch types |
