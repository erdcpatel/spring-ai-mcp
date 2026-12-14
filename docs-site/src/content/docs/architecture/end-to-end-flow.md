---
title: End-to-End Request Flow
description: Step-by-step walkthrough of what happens when an operator asks a question in the UI.
---

Here is the exact lifecycle when you click **"Investigate Bond Failure"** or **"Bond Failure + Market SLA"** in `agent-ui` (`http://localhost:5173/`):

1. **Operator UI (`agent-ui`, `:5173`):**
   - Sends `POST /api/chat/stream` with `{ "prompt": "Why did BOND-BATCH-2026-004 fail and what is today's EOD market SLA cutoff?", "product": "AUTO", "model": "qwen3:8b" }`.
2. **3-Tier Product Router (`agent-harness`, `:8000`):**
   - **Tier 1 (`explicit`):** Uses the UI dropdown if a specific product (`BOND`, `CDS`, `LOAN`) was selected.
   - **Tier 2 (`keyword`):** Scores product names, batch IDs (`BOND-BATCH-2026-004`), and domain keywords (`bond`, `pricing`, `yield curve`). Routes directly to **`BOND`** (`http://localhost:8081/mcp`) with zero LLM overhead.
   - **Tier 3 (`llm-router`):** For ambiguous queries with no unique keyword match, invokes `qwen3:8b` (`temperature = 0.0`) as a classifier to select the product.
   - **Why this matters:** In a 20-service enterprise setup, binding 20 × 7 = 140 tools at once overwhelms local LLMs. Routing first means `qwen3:8b` only sees the routed product's tools plus `common-ops-mcp`.
3. **Multi-MCP Capability, Resource & Prompt Probe (`agent-harness` → `bond-service` `:8081` + `common-ops-mcp` `:8084`):**
   - Calls `POST /mcp` (`tools/list`, `resources/read`, `prompts/list` + `prompts/get`) on both `bond-service` (`:8081`) and `common-ops-mcp` (`:8084`).
   - Emits the `routed` SSE event (`strategy`, `routerPrompt`/`routerReason`, `selectedServers`) followed by the `context_loaded` SSE event (`resourcesRead` snapshots from `ops://` & `batch://`, plus `promptsLoaded` runbooks).
   - *(If routed to `loan-service` on `:8083`, the product probe sees `404`, stops immediately, and tells the user MCP is disabled on `LOAN`.)*
4. **Reasoning (`agent-harness` → `Ollama qwen3:8b`, `:11434`):**
   - Sends the user prompt + `COMMON`'s 3 shared tool schemas + `BOND`'s 6 read-only tool schemas to `qwen3:8b` (`temperature = 0.0`).
   - `qwen3:8b` decides to call `investigate_batch_failure(batchId="BOND-BATCH-2026-004")` on `BOND` and `get_sla_thresholds()` on `COMMON`.
5. **Stateless MCP Execution (`agent-harness` → `bond-service` `:8081/mcp` & `common-ops-mcp` `:8084/mcp`):**
   - PydanticAI's `MCPToolset` sends stateless HTTP `POST /mcp` JSON-RPC `tools/call` requests to each selected MCP server.
6. **Thin Adapter Delegation (`common-batch-ai-starter` → `common-batch-lib`):**
   - On `bond-service`, `BatchReadMcpTools` delegates to `BatchService.getFailureDiagnostics("BOND-BATCH-2026-004", 25)`.
   - Reads from `ConcurrentHashMapBatchRepository`, caps sample failed trades at `maxTradeRows = 25`, attaches `/api/batches/BOND-BATCH-2026-004/trades/download`, and wraps the result in `ScopedMcpResponse` (`productName: "BOND"`, `instanceId: "bond-service-8081"`, `readOnlyMode: true`).
   - On `common-ops-mcp`, `get_sla_thresholds()` returns the EOD SLA cutoff and escalation thresholds.
7. **Synthesis (`Ollama qwen3:8b`):**
   - Receives both structured responses and writes a concise summary citing `ERR_MISSING_YIELD_CURVE`, `6` failed trades, and the EOD SLA cutoff.
8. **Compact Trace Side Panel & React Flow 13 Workflow Showcase (`agent-ui`, `:5173`):**
   - Left pane renders the formatted Markdown answer; right side panel shows a compact trace summary (`Resources Read` and `MCP Prompts Loaded` counts, tool calls, and **Open Full Workflow Graph** button).
   - Switching to the full-width **Workflow Graph** tab (`@xyflow/react` `13.1.0`) gives you:
     - **Live Turn** or **Flow Showcase** presets (e.g., *3 LLM Calls: Cross-Product + SLA* showing **`LLM #1` `Qwen3 (Route MCP)`**, **`LLM #2` `Qwen3 Turn 1 (Select)`**, and **`LLM #3` `Qwen3 Turn 2 → Answer`**).
     - **Expandable Stage Groups** (`Stage 1: Routing`, `Stage 2: MCP Binding & Context`, `Stage 3: Multi-Turn LLM & Tool Loop`) plus **Expand All / Collapse All**, per-node **`<NodeToolbar>`** & inline detail expansion, and **Expand Full Screen** (`Esc` to exit).
     - **Node Inspector** to inspect the router decision, `resources/read` JSON snapshots, `prompts/get` templates, Qwen3 tool arguments, or `ScopedMcpResponse` payloads.

<img src="../../images/workflow-graph-fullscreen.png" alt="React Flow 13 Full-Screen Workflow Graph" />
