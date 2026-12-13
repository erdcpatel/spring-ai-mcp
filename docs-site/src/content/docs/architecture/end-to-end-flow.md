---
title: End-to-End Request Flow
description: Step-by-step walkthrough of what happens when an operator asks a question in the UI.
---

Here is the exact lifecycle when you click **"Investigate Bond Failure"** in `agent-ui` (`http://localhost:5173/`):

1. **Operator UI (`agent-ui`, `:5173`):**
   - Sends `POST /api/chat/stream` with `{ "prompt": "Why did the Bond EOD pricing batch fail?", "product": "AUTO", "model": "qwen3:8b" }`.
2. **Two-Stage Product Router (`agent-harness`, `:8000`):**
   - Inspects the prompt and matches domain keywords (`bond`, `pricing`) to **`BOND`** (`http://localhost:8081/mcp`).
   - **Why this matters:** In a 20-service enterprise setup, binding 20 × 7 = 140 tools at once overwhelms local LLMs. Routing first means `qwen3:8b` only sees `BOND`'s 6 read-only tools.
3. **Capability Probe (`agent-harness` → `bond-service`):**
   - Checks `GET http://localhost:8081/api/batches/overview` and `POST http://localhost:8081/mcp` (`tools/list`).
   - Sees `mcp_enabled = true`, `readOnlyMode = true` (`trigger_batch` is omitted).
   - *(If routed to `loan-service` on `:8083`, this probe sees `404`, stops immediately, and tells the user MCP is disabled on `LOAN`.)*
4. **Reasoning (`agent-harness` → `Ollama qwen3:8b`, `:11434`):**
   - Sends the user prompt + `BOND`'s 6 tool schemas to `qwen3:8b` (`temperature = 0.0`).
   - `qwen3:8b` decides to call `investigate_batch_failure(batchId="BOND-BATCH-2026-004")` (or `list_failed_batches()`).
5. **Stateless MCP Execution (`agent-harness` → `bond-service`, `:8081/mcp`):**
   - PydanticAI's `MCPToolset` sends a stateless HTTP `POST /mcp` JSON-RPC `tools/call`.
6. **Thin Adapter Delegation (`common-batch-ai-starter` → `common-batch-lib`):**
   - `BatchReadMcpTools` delegates to `BatchService.getFailureDiagnostics("BOND-BATCH-2026-004", 25)`.
   - Reads from `ConcurrentHashMapBatchRepository`, caps sample failed trades at `maxTradeRows = 25`, attaches `/api/batches/BOND-BATCH-2026-004/trades/download`, and wraps the result in `ScopedMcpResponse` (`productName: "BOND"`, `instanceId: "bond-service-8081"`, `readOnlyMode: true`).
7. **Synthesis (`Ollama qwen3:8b`):**
   - Receives the structured `ScopedMcpResponse` JSON and writes a concise summary citing `ERR_MISSING_YIELD_CURVE` and `6` failed trades.
8. **Live UI Rendering (`agent-ui`, `:5173`):**
   - Left pane renders the formatted Markdown answer; right pane updates the **Execution Workflow Graph** (`Query → Router → BOND → Qwen3 → MCP Tool → Answer`) and displays the **Human-Readable Summary Card** + collapsible raw JSON.
