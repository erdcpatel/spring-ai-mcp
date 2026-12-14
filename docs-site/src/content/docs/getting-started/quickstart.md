---
title: 5-Minute Quickstart
description: Build the Maven reactor, run Product A and Product B, and verify both REST and MCP endpoints.
---

## Prerequisites

- **Java 25 (LTS)**
- **Apache Maven 3.9+** (or use the included `./mvnw`)
- **Node.js 20+** (only needed for MCP Inspector and Astro docs)

## 1. Build & Run All Tests

```bash
./mvnw test
```

This runs:
- `common-batch-lib` unit tests (`BatchServiceTest`)
- `common-batch-ai-starter` 4-state toggle matrix (`BatchAiToggleMatrixTest`)
- `bond-service` HTTP + `/mcp` JSON-RPC integration tests
- `cds-service` REST + disabled-`/mcp` integration tests

## 2. Verify Zero Spring AI in `common-batch-lib`

```bash
./mvnw dependency:tree -pl common-batch-lib | grep -i spring-ai
# Expected: no output (zero Spring AI dependencies)
```

## 3. Run Both Product Instances

**Terminal 1 — Bond Service (Port `8081`, AI enabled, Read-Only):**

```bash
./mvnw -pl bond-service -am spring-boot:run
```

To enable write tools (`trigger_batch`) in Dev mode:

```bash
./mvnw -pl bond-service -am spring-boot:run -Dspring-boot.run.profiles=dev
```

**Terminal 2 — CDS Service (Port `8082`, AI enabled; set `BATCH_AI_ALLOW_WRITES=true` for read-write):**

```bash
BATCH_AI_ALLOW_WRITES=true ./mvnw -pl cds-service -am spring-boot:run
```

**Terminal 2b — Loan Service (Port `8083`, `common-batch-lib` only, MCP disabled):**

```bash
./mvnw -pl loan-service -am spring-boot:run
```

## 4. Run Common Ops MCP (`8084`), Agent Harness (`8000`) & shadcn/ui (`5173`)

Or run everything at once with `./scripts/start-all.sh` (and stop with `./scripts/stop-all.sh`). To run the Python and UI layers manually:

**Terminal 3 — Common Ops MCP (`8084`, shared cross-product tools):**

```bash
cd common-ops-mcp
python server.py
# Exposes Stateless HTTP MCP at http://localhost:8084/mcp
```

**Terminal 4 — Python Agent Harness (PydanticAI + Ollama `qwen3:8b`):**

```bash
ollama serve
cd agent-harness
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**Terminal 5 — shadcn/ui Operator Console:**

```bash
cd agent-ui
npm install && npm run dev
# Open http://localhost:5173/
```
