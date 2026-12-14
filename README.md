# Spring AI MCP Split-Starter PoC

> Plain-English AI assistant for operations teams to diagnose batch failures and check statuses across Bond, CDS, and Loan services—with built-in read-only production guardrails.

- **Repository:** https://github.com/erdcpatel/spring-ai-mcp
- **Documentation (GitHub Pages):** https://erdcpatel.github.io/spring-ai-mcp/

A reference multi-module Spring Boot (`4.2.0`) + Java `25` + Spring AI (`2.1.0`) PoC demonstrating how a shared enterprise library (`common-batch-lib`) can expose **Stateless MCP** tools across multiple product microservices via an optional, dual-gated starter (`common-batch-ai-starter`).

## Modules

| Module | Port | Role |
| :--- | :--- | :--- |
| `common-batch-lib` | — | Core AI-free shared library: domain records, `ConcurrentHashMap` store, `BatchDataSeeder`, services, and auto-configured `/api/batches/**` REST endpoints. |
| `common-batch-ai-starter` | — | Optional Spring AI Stateless MCP starter: `@EnableBatchAi`, `batch.ai.enabled` kill-switch, `batch.ai.allow-writes` read/write gate, and bounded `@McpTool` / `@McpResource` adapters. |
| `bond-service` | `8081` | Fixed Income Bond instance (`BOND`), AI enabled (`prod` read-only / `dev` read-write). |
| `cds-service` | `8082` | Credit Default Swap instance (`CDS`), AI enabled (read-write demo via `BATCH_AI_ALLOW_WRITES=true`). |
| `loan-service` | `8083` | Commercial Loan instance (`LOAN`), uses `common-batch-lib` only (**no `@EnableBatchAi`**, MCP disabled `404`). |
| `common-ops-mcp` | `8084` | Python FastMCP Stateless HTTP server (`/mcp`) exposing cross-product shared ops tools (`get_market_calendar`, `get_sla_thresholds`, `list_platform_capabilities`). |
| `agent-harness` | `8000` | Python 3.13 + FastAPI + PydanticAI harness with 3-tier product router (`explicit` → `keyword` → `Qwen3` LLM classifier), binding Common MCP (`:8084`) + routed Product MCP (`:8081`/`:8082`) to local Ollama (`qwen3:8b`). |
| `agent-ui` | `5173` | React + Vite + Tailwind + shadcn/ui operator console with clickable multi-branch Execution Workflow Graph, Node Inspector, live MCP trace inspector, and golden eval runner. |
| `docs-site` | `4321` | Astro Starlight documentation portal + Archify interactive HTML architecture diagrams (GitHub Pages ready). |

## Quickstart

```bash
# 1. One-command startup (starts Ollama, Bond, CDS, Loan, Common Ops MCP, Agent Harness, UI & Docs)
./scripts/start-all.sh

# Stop all services started by start-all.sh
./scripts/stop-all.sh

# Or run tests manually:
./mvnw test

# 2. Verify common-batch-lib has zero Spring AI dependencies
./mvnw dependency:tree -pl common-batch-lib

# 3. Start Bond (8081), CDS (8082), and Loan (8083 - MCP disabled)
./mvnw -pl bond-service -am spring-boot:run
./mvnw -pl cds-service -am spring-boot:run
./mvnw -pl loan-service -am spring-boot:run

# 4. Start Common Ops MCP (8084), Ollama, Python Agent Harness (8000), and shadcn/ui (5173)
python common-ops-mcp/server.py
ollama serve
cd agent-harness && uvicorn app.main:app --port 8000
cd agent-ui && npm install && npm run dev
```

For full documentation, interactive Archify architecture diagrams, and `curl` / MCP Inspector walkthroughs, see `docs-site/` (or read [AGENTS.md](./AGENTS.md)).

## Visual Tour

### Batch Ops AI Agent Console (`agent-ui` + local `qwen3:8b`)
![Batch Ops AI Agent Console](./docs-site/public/images/agent-ui-bond-failure.png)

### Bond Service Swagger UI (`common-batch-lib`)
![Bond Service Swagger UI](./docs-site/public/images/bond-swagger-ui.png)
