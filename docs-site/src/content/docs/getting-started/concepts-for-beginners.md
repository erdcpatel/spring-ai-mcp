---
title: Core Concepts (Zero Prerequisites)
description: Plain-English guide to MCP, Spring AI, Ollama, Qwen3, PydanticAI, and why each piece exists in this project.
---

If you are new to AI agents or Model Context Protocol (MCP), start here. You do **not** need prior AI or Spring AI experience to understand this architecture.

---

## 1. The Problem We Are Solving

Imagine you have **15–20 Spring Boot microservices** (`bond-service`, `cds-service`, `loan-service`, …) that all share a common Java library (`common-batch-lib`) to run nightly financial batches, track failures, and export trades.

Ops engineers want to ask an AI assistant questions in plain English:
- *"Why did Bond EOD pricing fail last night?"*
- *"How many trades failed in `BOND-BATCH-2026-004`?"*
- *"Trigger a new `CDS_MARGIN_CALC` batch in UAT."*

**Why not just put an LLM or custom REST client inside every service?**
- You don't want LLM API keys, prompt logic, or heavy AI libraries inside 20 core microservices.
- You want a **single, toggleable switch** so Production stays **Read-Only** (or AI-off) while Dev/UAT can allow writes.

---

## 2. What Is MCP (Model Context Protocol)?

Think of **MCP** as **"USB-C for AI tools."**

Without MCP, every AI framework has to write custom glue code to call your service's REST endpoints. With MCP:
- A service exposes a single standard HTTP endpoint (`/mcp`) speaking **JSON-RPC 2.0**.
- Any MCP-compatible AI agent can ask:
  - `tools/list` → *"What actions can I call on this service?"*
  - `tools/call` → *"Run `investigate_batch_failure` with `batchId = BOND-BATCH-2026-004`."*
  - `resources/read` → *"Give me read-only metadata (`batch://service/overview`)."*

### Why **Stateless** MCP?
Traditional MCP servers keep stateful sessions in memory (SSE). In cloud-native microservices behind a load balancer, sticky sessions are fragile. **Stateless MCP** (`spring.ai.mcp.server.protocol=STATELESS`) treats every `POST /mcp` request as self-contained—just like a normal REST call.

### The 3 MCP Primitives: Tools, Resources & Prompts

MCP defines three server primitives. Here is what each one does and what plays that role in this project:

| MCP Primitive | Purpose in MCP | What Plays This Role Here | Status in PoC |
| :--- | :--- | :--- | :--- |
| **Tools** (`@McpTool` / `@mcp.tool`) | **Actions & Queries** the AI model can invoke (like API functions) | `BatchReadMcpTools` (6 read tools) & `BatchWriteMcpTools` (`trigger_batch`) in `common-batch-ai-starter`, plus 3 shared tools in `common-ops-mcp` | **Active** (`tools/list`, `tools/call`) |
| **Resources** (`@McpResource` / `@mcp.resource`) | **Read-only context/data** addressable by URI | `BatchMcpResources` (`batch://service/overview`, `batch://batches/failed`, `batch://batches/{batchId}/summary`) & `common-ops-mcp` (`ops://calendar/today`, `ops://sla/thresholds`, `ops://platform/capabilities`) | **Active** (`resources/list`, `resources/read`) |
| **Prompts** (`@McpPrompt` / `@mcp.prompt`) | **Reusable prompt templates** exposed by the server | `BatchMcpPrompts` (`investigate_failure_runbook`, `batch_status_check`) in `common-batch-ai-starter` & `cross_product_triage_prompt` in `common-ops-mcp` | **Active** (`prompts/list`, `prompts/get`) |

### Where Do Resources, Prompts, Tools, and Agent Skills Belong?

A common question when designing an MCP platform is where each kind of knowledge should live:

- **MCP Resources (`@McpResource` / `@mcp.resource`):** Live, read-only, URI-addressable context owned by the backend service (`batch://service/overview`, `batch://batches/failed`, `ops://calendar/today`, `ops://sla/thresholds`). The harness reads them via `resources/read` to ground the LLM in current state before it picks a tool.
- **MCP Prompts (`@McpPrompt` / `@mcp.prompt`):** Server-owned operational runbooks (`investigate_failure_runbook`, `cross_product_triage_prompt`). Because each service owns its own runbook, updating triage instructions does not require redeploying `agent-harness` or `agent-ui`.
- **MCP Tools (`@McpTool` / `@mcp.tool`):** Parameterized actions and queries (`tools/list`, `tools/call`), with mutating tools gated behind `batch.ai.allow-writes=true`.
- **Agent Skills (`.agents/skills/...`):** Repository-level engineering guides for *coding agents* working on the codebase (like how to onboard a new product service)—never used to store runtime business state or prod runbooks.

---

## 3. What Is Spring AI's Role?

**Spring AI** (`2.1.0`) is the official Spring framework for AI integrations. In this project, we only use its **MCP Server** module (`spring-ai-starter-mcp-server-webmvc`) inside `common-batch-ai-starter`:
- You annotate a Java method with `@McpTool(name = "get_batch_status", description = "...")`.
- Spring AI automatically reflects the Java parameter names & types (enabled by `-parameters` in Maven) into a **JSON Schema** that the AI model understands.
- It automatically exposes `POST /mcp` on the Spring Boot web server.

---

## 4. What Are Ollama and Qwen3?

- **Ollama** is a local LLM runner (runs on your Mac/Linux GPU on port `11434`). It lets you run open-weights models locally with **zero cloud API keys** and **zero data leaving your machine**.
- **Qwen3 (`qwen3:8b`)** is Alibaba's open-weights model running inside Ollama. We use it because it has strong **native tool-calling** support (it knows how to read an MCP JSON Schema and emit structured tool calls).

---

## 5. Who Decides Which MCP Server to Use? (The 3-Tier Router + Common MCP)

In a real enterprise with 15–20 product services, you **never** dump 140+ tools into a small local LLM at once. Instead, `agent-harness` runs a **3-tier Router** before binding any MCP tools:

1. **Tier 1 — `explicit`:** If you pick a specific product (`BOND`, `CDS`, `LOAN`) in the UI dropdown, the router uses it immediately.
2. **Tier 2 — `keyword`:** If the selector is `AUTO`, a deterministic Python matcher scores product names, batch IDs (e.g., `BOND-BATCH-2026-004`), and domain keywords (`yield curve`, `spread`, `credit`). Zero LLM latency!
3. **Tier 3 — `llm-router` (Qwen3 classifier):** If no unique keyword matches (an ambiguous query), `agent-harness` asks `qwen3:8b` (`temperature=0.0`) to classify the query to the right product code.

### Common MCP + Product-Specific MCPs
Once routed, `agent-harness` binds **two** MCP servers together (when available):
- **Common Ops MCP (`common-ops-mcp` on `:8084`):** Shared cross-product tools (`get_market_calendar`, `get_sla_thresholds`, `list_platform_capabilities`) that apply to every desk.
- **Product-Specific MCP (`BOND :8081`, `CDS :8082`, or `LOAN :8083`):** Product-scoped batch, trade, and result tools.

That means a single question like *"Why did BOND-BATCH-2026-004 fail and what is today's EOD market SLA cutoff?"* seamlessly calls both `bond-service` (`:8081/mcp`) and `common-ops-mcp` (`:8084/mcp`).

---

## 6. What Is PydanticAI's Role (`agent-harness`)?

An LLM like Qwen3 cannot call HTTP `/mcp` endpoints by itself—it only generates text or JSON tool-call requests. **PydanticAI** (in Python `agent-harness`) is the **orchestrator** that:
1. Runs the 3-tier router (`explicit` → `keyword` → `llm-router`).
2. Connects to **Common MCP** (`:8084/mcp`, when up) **+** the routed **Product MCP** (`:8081/mcp` or `:8082/mcp`) via `MCPToolset`.
3. Sends the user's question + the bound MCP tool schemas to Ollama (`qwen3:8b`).
4. Executes each tool call against the appropriate `/mcp` server when Qwen3 requests it.
5. **Validates** tool arguments against the schema—if a local 8B model makes a typo, PydanticAI automatically feeds the validation error back to Qwen3 to self-correct.
6. Streams every step (routing strategy, `selectedServers`, tool calls, tool responses, final answer) to the UI via SSE.

---

## 7. What Is `agent-ui` (React + shadcn/ui)?

**`agent-ui`** is the web console (`http://localhost:5173/`) built with **React**, **Tailwind CSS**, and **shadcn/ui** components. It lets newcomers and operators:
- Chat with the local Qwen3 agent, run one-click **Golden Scenarios** (including **Bond Failure + Market SLA** for Common + Product MCP), or launch **Server MCP Prompts** fetched dynamically from `/api/prompts`.
- Open the full-width interactive **Workflow Graph** tab (`@xyflow/react` `13.1.0`) with **Flow Showcase** presets (including a **3-LLM Calls** showcase), **Expand All / Collapse All** sub-flow stage groups (`parentId` + `extent: 'parent'`), per-node inline expand (`<NodeToolbar>` + chevron), and **Expand Full Screen** (`Esc` to exit).
- Watch every LLM invocation as its own node (**`LLM #1` `Qwen3 (Route MCP)`** → **`LLM #2` `Qwen3 Turn 1 (Select)`** → **MCP Tool Calls** → **`LLM #3` `Qwen3 Turn 2 → Answer`**) alongside **`MCP Resources & Prompts`**, and click any node to inspect its payloads in the **Node Inspector**.
- Run the automated **Golden Evals** regression suite from the browser.
