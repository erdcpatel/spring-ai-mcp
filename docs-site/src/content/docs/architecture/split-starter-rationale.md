---
title: Why We Chose common-batch-ai-starter (Split-Starter Pattern)
description: Architectural rationale for separating common-batch-ai-starter from common-batch-lib across 15–20 Spring Boot services.
---

## The Decision

When adding Spring AI MCP support to a shared library used by **15–20 Spring Boot microservices**, you have two main options:

| Approach | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Put Spring AI directly in `common-batch-lib`** | Single dependency for all services | Bloats non-AI services; forces Spring AI BOM / transitive dependency coupling across 15–20 apps; risk of accidental `/mcp` exposure | **Avoid** |
| **Split `common-batch-lib` + `common-batch-ai-starter`** | `common-batch-lib` stays 100% AI-free; opt-in via 1 dependency + `@EnableBatchAi`; independent Spring AI upgrades | One extra module in the monorepo | **Chosen** |

## Four Concrete Reasons We Chose `common-batch-ai-starter`

### 1. Zero Impact on Non-AI Services
Services that do not opt in never pull `spring-ai-starter-mcp-server-webmvc`, MCP SDKs, or JSON-Schema generators into their classpath. Their startup time, memory footprint, and attack surface remain unchanged.

### 2. No BOM / Dependency Burden on 15–20 Product Teams
If you instead marked Spring AI as `<optional>true</optional>` inside `common-batch-lib`, every product team wanting AI would have to manually declare `spring-ai-starter-mcp-server-webmvc` and manage `spring-ai-bom` in their own `pom.xml`. With `common-batch-ai-starter`, they add **one** internal dependency and **one** annotation (`@EnableBatchAi`).

### 3. Independent Upgrade Lifecycle
Spring AI evolves quickly. Isolating `@McpTool` adapters and `STATELESS` server defaults inside `common-batch-ai-starter` lets the platform team upgrade Spring AI (e.g., `2.1.0` → `2.2.0`) or add new diagnostic tools without forcing non-AI services to upgrade.

### 4. Clean Separation of Business Logic vs. AI Adapters
`common-batch-ai-starter` contains **zero business logic**. Every tool delegates to `BatchService`, `TradeDataService`, or `ResultService` in `common-batch-lib`, while enforcing AI-specific guardrails:
- Payload bounding (`batch.ai.max-trade-rows`)
- Prod read-only enforcement (`batch.ai.allow-writes=false`)
- Product & instance scoping (`ScopedMcpResponse`)
