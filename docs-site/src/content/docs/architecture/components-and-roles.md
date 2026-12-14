---
title: Every Component & Tool Explained
description: Complete inventory of every module, service, tool, and technology in this repository and the exact role each plays.
---

## 1. Repository Modules & Services

| Component | Port | Tech Stack | Role in the System |
| :--- | :--- | :--- | :--- |
| **`common-batch-lib`** | — | Java 25, Spring Boot 4.2, SpringDoc OpenAPI | **Existing core shared library (100% AI-free).** Owns domain records (`BatchJob`, `TradeRecord`), in-memory `ConcurrentHashMap` store, `BatchDataSeeder` SPI, business services (`BatchService`, `TradeDataService`, `ResultService`), `/api/batches/**` REST endpoints, and Swagger UI. |
| **`common-batch-ai-starter`** | — | Spring AI `2.1.0` (`spring-ai-starter-mcp-server-webmvc`) | **Optional, toggleable MCP adapter.** Zero business logic. Exposes bounded `@McpTool` and `@McpResource` wrappers over `common-batch-lib`, controlled by `@EnableBatchAi`, `batch.ai.enabled`, and `batch.ai.allow-writes`. |
| **`bond-service`** | `8081` | Spring Boot + `common-batch-lib` + `common-batch-ai-starter` | **Prod Read-Only simulation (`BOND`).** `@EnableBatchAi` is present, `allow-writes=false`. Exposes 6 read-only MCP tools + `batch://service/overview` + Swagger UI. |
| **`cds-service`** | `8082` | Spring Boot + `common-batch-lib` + `common-batch-ai-starter` | **Dev/UAT Read-Write simulation (`CDS`).** `@EnableBatchAi` is present; when `BATCH_AI_ALLOW_WRITES=true`, exposes all 7 tools including `trigger_batch`. |
| **`loan-service`** | `8083` | Spring Boot + `common-batch-lib` **only** | **Non-AI service proof (`LOAN`).** Omits `common-batch-ai-starter` and `@EnableBatchAi`. REST and Swagger UI work normally; `/mcp` returns `404`. |
| **`common-ops-mcp`** | `8084` | Python 3.13, FastMCP (Stateless HTTP) | **Shared cross-product MCP server (`COMMON`).** Exposes 3 tools (`get_market_calendar`, `get_sla_thresholds`, `list_platform_capabilities`), 3 `ops://` MCP Resources, and `cross_product_triage_prompt` at `/mcp`. |
| **`agent-harness`** | `8000` | Python 3.13, FastAPI, PydanticAI, `pytest` | **AI Orchestrator & 3-Tier Router.** Runs `explicit` → `keyword` → `Qwen3` LLM classifier, binds Common MCP (`:8084`) + routed Product MCP (`:8081`/`:8082`), streams SSE trace events (`routed`, `context_loaded`, `tool_call`, `tool_result`, `answer`), exposes `GET /api/prompts`, and runs golden evals. |
| **`agent-ui`** | `5173` | React 19, Vite, TypeScript, Tailwind, shadcn/ui, `@xyflow/react` | **Operator & Validation Console.** Chat interface, quick scenario chips, Server MCP Prompts bar, compact **Live MCP Trace Inspector** side panel, full-width interactive **Workflow Graph** tab with **Node Inspector**, and **Golden Evals** dashboard. |
| **`docs-site`** | `4321` | Astro 5, Starlight, Pagefind, Archify | **Learning Portal.** Markdown guides, full-text search, and standalone interactive Archify HTML architecture/sequence diagrams (GitHub Pages ready). |

---

## 2. Inside `common-batch-ai-starter` (Tools & Guardrails)

| Class / Annotation | Role |
| :--- | :--- |
| **`@EnableBatchAi`** | Compile-time opt-in annotation placed on a service's `@SpringBootApplication` class. |
| **`BatchAiEnvironmentPostProcessor`** | Bridges `@EnableBatchAi` + `batch.ai.enabled` to `spring.ai.mcp.server.enabled` and sets `STATELESS` + `SYNC` defaults. |
| **`BatchReadMcpTools`** | 6 read-only `@McpTool`s (`get_batch_status`, `list_batches`, `list_failed_batches`, `investigate_batch_failure`, `get_trade_data_summary`, `get_result_summary`), marked with `readOnlyHint = true, destructiveHint = false`. |
| **`BatchWriteMcpTools`** | Mutating `@McpTool` (`trigger_batch`), registered **only** when `batch.ai.allow-writes=true`. |
| **`BatchMcpResources`** | Read-only `@McpResource`s (`batch://service/overview`, `batch://batches/failed`, `batch://batches/{batchId}/summary`) returning live product & batch snapshots via `resources/read`. |
| **`BatchMcpPrompts`** | Server-owned `@McpPrompt` runbook templates (`investigate_failure_runbook`, `batch_status_check`) fetched via `prompts/list` + `prompts/get`. |
| **`ScopedMcpResponse<T>`** | Standard JSON envelope wrapping every MCP response with `productName`, `instanceId`, `readOnlyMode`, `data`, and structured `error`. |

---

## 3. Why We Chose Each Tooling Technology

- **Java 25 + `-parameters`:** Modern records for immutable DTOs; `-parameters` preserves parameter names in bytecode so Spring AI generates accurate MCP JSON schemas.
- **SpringDoc OpenAPI (`3.2.1`):** Gives every product service interactive Swagger UI (`/swagger-ui/index.html`) for human testing alongside `/mcp` for AI agents.
- **PydanticAI (`2.81+`):** Provides native Streamable HTTP MCP client (`MCPToolset`) and automatic schema validation/retry for local Ollama models.
- **Ollama (`qwen3:8b`):** Runs 100% locally with native tool calling—ideal for enterprise PoCs where financial data cannot leave the network.
- **Astro Starlight + Archify:** Combines fast static search/docs with validated, zoomable dark/light HTML architecture diagrams.
