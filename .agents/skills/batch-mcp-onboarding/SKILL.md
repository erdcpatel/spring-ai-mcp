---
name: batch-mcp-onboarding
description: Guide for newcomers and coding agents on how this Split-Starter Spring AI MCP PoC is structured, how to onboard a new product service, and how to add a new @McpTool safely.
---

# Batch MCP Onboarding & Authoring Guide

Use this skill when:
- A developer asks how `common-batch-lib` and `common-batch-ai-starter` fit together.
- Onboarding a new product microservice (e.g., `product-c-service`) to the batch library and optional MCP layer.
- Adding a new `@McpTool` or `@McpResource` without violating module boundaries.

## Architecture Mental Model

1. **`common-batch-lib` (Core, AI-Free):**
   - Contains domain records (`BatchJob`, `TradeRecord`, `BatchResultSummary`, `FailureDiagnostic`), `ConcurrentHashMapBatchRepository`, `BatchDataSeeder` SPI, core services (`BatchService`, `TradeDataService`, `ResultService`), and auto-configured `@RestController`s (`/api/batches/**`).
   - **Rule:** Never add `org.springframework.ai.*` here.

2. **`common-batch-ai-starter` (Optional MCP Adapter):**
   - Activated only when a service has **both** `@EnableBatchAi` and `batch.ai.enabled=true` (default when `@EnableBatchAi` is present).
   - Separates read tools (`BatchReadMcpTools`) from write tools (`BatchWriteMcpTools`, enabled only when `batch.ai.allow-writes=true`).
   - Uses `spring.ai.mcp.server.protocol=STATELESS` so load-balanced microservices need no sticky sessions.

## Checklist: Onboarding a New Product Service

1. Add `common-batch-lib` (and optionally `common-batch-ai-starter`) to the service's `pom.xml`.
2. In `application.yml`, set a unique `batch.product.name` (e.g., `PRODUCT_C`).
3. Implement a `@Component` `BatchDataSeeder` (or use your real repository) to supply product-specific data.
4. To enable MCP:
   - Add `@EnableBatchAi` on the `@SpringBootApplication` class.
   - Set `batch.ai.enabled: true` and `batch.ai.allow-writes: false` (Prod) or `true` (Dev/UAT).

## Checklist: Adding a New `@McpTool`

1. **Check where the logic lives:** Put any new query/aggregation in `common-batch-lib` services first—never inside `common-batch-ai-starter`.
2. **Choose Read vs. Write:**
   - Read-only? Add to `BatchReadMcpTools`.
   - Mutating? Add to `BatchWriteMcpTools` (so Prod read-only mode automatically excludes it).
3. **Bound the output:** Return a `record` containing `productName`, `instanceId`, summary counts, and at most `properties.maxTradeRows()` sample rows—never full file downloads.
4. **Write clear descriptions:** Use `@McpTool(name = "...", description = "...")` and `@McpToolParam(description = "...")` so AI agents know when and how to invoke the tool.
5. **Verify:** Add/update tests in `common-batch-ai-starter` and run `./mvnw test`.

## Engineering & Learning Principles (No Hacks)

This repository is a reference PoC demonstrating **production best practices** for Spring AI MCP and agent orchestration:
- **No brittle keyword/phrase hacks:** Use deterministic Tier 2 matching only for unambiguous product codes or batch-ID prefixes; let Tier 3 (`llm-router`) classify intent and multi-product queries (`ALL`) from product descriptions and capabilities.
- **No REST workarounds where MCP primitives exist:** Use MCP-native `resources/read` (`batch://service/overview`) to discover metadata from MCP-enabled services; fall back to REST only for non-MCP services like `loan-service`.
- **No hardcoded client-side runbooks:** Expose operational investigation prompts from the servers via `@McpPrompt` / `@mcp.prompt()` and fetch them dynamically with `prompts/list` + `prompts/get`.
