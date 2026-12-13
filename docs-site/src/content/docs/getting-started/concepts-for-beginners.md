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
| **Tools** (`@McpTool`) | **Actions & Queries** the AI model can invoke (like API functions) | `BatchReadMcpTools` (6 read tools) & `BatchWriteMcpTools` (`trigger_batch`) in `common-batch-ai-starter` | **Active** (`tools/list`, `tools/call`) |
| **Resources** (`@McpResource`) | **Read-only context/data** addressable by URI | `BatchMcpResources` (`batch://service/overview`) returning product metadata & live job counts | **Active** (`resources/list`, `resources/read`) |
| **Prompts** (`@McpPrompt`) | **Reusable prompt templates** exposed by the server | Currently handled client-side in `agent-harness` (`SYSTEM_PROMPT_TEMPLATE`) & `agent-ui` (`QUICK_PROMPTS`) | **Optional Future** (`@McpPrompt` can be added in `common-batch-ai-starter` if servers should own ops runbook templates) |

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

## 5. What Is PydanticAI's Role (`agent-harness`)?

An LLM like Qwen3 cannot call HTTP `/mcp` endpoints by itself—it only generates text or JSON tool-call requests. **PydanticAI** (in Python `agent-harness`) is the **orchestrator** that:
1. Connects to your Java services via MCP (`MCPToolset`).
2. Sends the user's question + the available MCP tool schemas to Ollama (`qwen3:8b`).
3. Executes the tool call against `http://localhost:8081/mcp` (or `8082/mcp`) when Qwen3 requests it.
4. **Validates** tool arguments against the schema—if a local 8B model makes a typo, PydanticAI automatically feeds the validation error back to Qwen3 to self-correct.
5. Streams every step (routing, tool calls, tool responses, final answer) to the UI.

---

## 6. What Is `agent-ui` (React + shadcn/ui)?

**`agent-ui`** is the web console (`http://localhost:5173/`) built with **React**, **Tailwind CSS**, and **shadcn/ui** components. It lets newcomers and operators:
- Chat with the local Qwen3 agent and run one-click **Golden Scenarios**.
- Watch the live **Execution Workflow Graph** (`Query → Router → Qwen3 → MCP Tool → Answer`).
- Inspect the exact **ScopedMcpResponse** JSON returned by each Java service.
- Run the automated **Golden Evals** regression suite from the browser.
