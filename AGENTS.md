# AGENTS.md — Spring AI MCP Split-Starter PoC

This repository demonstrates how an existing shared Java library (`common-batch-lib`) used across 15–20 Spring Boot microservices can expose **Stateless MCP** capabilities via an optional, toggleable starter (`common-batch-ai-starter`) without impacting non-AI services.

---

## 1. Why We Chose `common-batch-ai-starter` (Split-Starter Pattern)

Instead of adding Spring AI directly into `common-batch-lib`, we split the AI/MCP layer into `common-batch-ai-starter`:

1. **Zero impact on non-AI services:** `common-batch-lib` has **0** `org.springframework.ai.*` dependencies or imports. Services that do not opt in carry zero AI classes, zero MCP endpoints, and zero risk of transitive dependency conflicts.
2. **No BOM/dependency burden on product teams:** Product services that opt in add **one** Maven dependency (`common-batch-ai-starter`) + **one** annotation (`@EnableBatchAi`) instead of managing Spring AI BOM versions in 15–20 repos.
3. **Independent upgrade lifecycle:** Spring AI versions, MCP protocol defaults (`STATELESS`), and new `@McpTool` adapters evolve in `common-batch-ai-starter` without forcing releases on non-AI consumers of `common-batch-lib`.
4. **Dual-gate + read/write safety:**
   - **Compile-time gate:** `@EnableBatchAi` on the `@SpringBootApplication` class.
   - **Runtime kill-switch:** `batch.ai.enabled=true|false` (env var `BATCH_AI_ENABLED=false` disables AI without a rebuild).
   - **Prod read-only gate:** `batch.ai.allow-writes=false` (default) omits write tools like `trigger_batch` in production; Dev/UAT can set `batch.ai.allow-writes=true`.

---

## 2. Module Layout & Dependency Rules

```text
bond-service (8081) ───────┬──► common-batch-lib (AI-free core)
                           └──► common-batch-ai-starter ──► common-batch-lib

cds-service (8082) ────────┬──► common-batch-lib (AI-free core)
                           └──► common-batch-ai-starter (optional / toggled)

loan-service (8083) ───────────► common-batch-lib (AI-free core; no starter)

common-ops-mcp (8084) ─────────► Python FastMCP Stateless HTTP (/mcp; cross-product SLA & calendar)

agent-harness (8000) ──────────► 3-tier Router (explicit -> keyword -> Qwen3)
                                  └── binds Common MCP (:8084) + routed Product MCP (:8081/:8082)
```

### Hard Architectural Guardrails

1. **`common-batch-lib` must NEVER import `org.springframework.ai.*`.**
   - Verify with: `./mvnw dependency:tree -pl common-batch-lib`
2. **Zero business logic in `common-batch-ai-starter`.**
   - Every `@McpTool` and `@McpResource` must be a thin adapter delegating to `BatchService`, `TradeDataService`, or `ResultService` in `common-batch-lib`.
3. **All MCP tool outputs must be size-bounded.**
   - Never return raw CSV/JSON trade or result downloads from an `@McpTool`. Return aggregated counts, grouped errors, up to `batch.ai.max-trade-rows` sample rows, and the REST download URL.
4. **Instance identity in every MCP response.**
   - Include `productName` (from `batch.product.name`) and `instanceId` so an AI agent talking to 15–20 instances always knows which service answered.
5. **Write tools are opt-in.**
   - Read-only by default (`batch.ai.allow-writes=false`). Any mutating `@McpTool` belongs in `BatchWriteMcpTools`, guarded by `@ConditionalOnProperty(prefix = "batch.ai", name = "allow-writes", havingValue = "true")`.

### Engineering & Learning Principles (No Hacks)

The goal of this repository is to demonstrate **production-grade MCP and agent engineering**—never take shortcuts that defeat the architecture:
- **No brittle keyword/phrase hacks:** Keep Tier 2 deterministic matching strictly to product codes and batch-ID prefixes; delegate ambiguous or cross-product classification (`ALL`) to the Tier 3 `llm-router` (`Qwen3`).
- **No REST workarounds where MCP primitives exist:** Query `resources/read` (`batch://service/overview`) for live service capabilities on MCP-enabled services, reserving REST fallback strictly for non-MCP services (`loan-service`).
- **No hardcoded client-side runbooks:** Own operational prompts on the MCP servers (`@McpPrompt` in `common-batch-ai-starter`, `@mcp.prompt()` in `common-ops-mcp`) and resolve them via `prompts/list` + `prompts/get`.

---

## 3. Tech Stack & Coding Conventions

- **Java 25 (LTS)** with `-parameters` enabled in `maven-compiler-plugin` (required by Spring AI to reflect method parameter names into MCP JSON schemas).
- **Spring Boot `4.2.0`** & **Spring AI `2.1.0`** (`spring-ai-starter-mcp-server-webmvc`, `STATELESS` protocol, `SYNC` type).
- Use **Java `record`s** for all DTOs and MCP response payloads.
- Use **constructor injection** (no field `@Autowired`).
- Use `application.yml` for service configuration.
- Use `ConcurrentHashMap` in `common-batch-lib` for the PoC data store; each product service seeds its own data via `BatchDataSeeder`.

---

## 4. Essential Commands

```bash
# Validate all 4 modules
./mvnw validate

# Run all unit & integration tests
./mvnw test

# Verify common-batch-lib has zero Spring AI dependencies
./mvnw dependency:tree -pl common-batch-lib

# Run Bond Service (Port 8081)
./mvnw -pl bond-service -am spring-boot:run

# Run CDS Service (Port 8082)
./mvnw -pl cds-service -am spring-boot:run

# Build Astro + Archify docs site
cd docs-site && npm install && npm run build
```
