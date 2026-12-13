---
title: Dual-Gate & Read/Write Flags
description: How @EnableBatchAi, batch.ai.enabled, and batch.ai.allow-writes work together across Prod and Dev/UAT.
---

## Three-Layer Control Model

| Gate | Mechanism | Default | Purpose |
| :--- | :--- | :--- | :--- |
| **1. Compile-Time Opt-In** | `@EnableBatchAi` on `@SpringBootApplication` | Off (not present) | Service explicitly opts into AI capabilities |
| **2. Runtime Kill-Switch** | `batch.ai.enabled` (`BATCH_AI_ENABLED`) | `true` (when `@EnableBatchAi` is present) | Instant disable via env var / ConfigMap without rebuild |
| **3. Environment Write Gate** | `batch.ai.allow-writes` (`BATCH_AI_ALLOW_WRITES`) | `false` | **Prod stays read-only**; Dev/UAT can enable `trigger_batch` |

## How `BatchAiEnvironmentPostProcessor` Bridges the Gates

Because `spring-ai-starter-mcp-server-webmvc` auto-configures `/mcp` based on `spring.ai.mcp.server.enabled`, `common-batch-ai-starter` includes `BatchAiEnvironmentPostProcessor`:

1. Inspects the application's `@SpringBootApplication` class for `@EnableBatchAi`.
2. Evaluates `batch.ai.enabled` (default `true`).
3. Sets `spring.ai.mcp.server.enabled = (hasAnnotation && batch.ai.enabled)`.
4. Applies Stateless MCP defaults:
   - `spring.ai.mcp.server.protocol=STATELESS`
   - `spring.ai.mcp.server.type=SYNC`
   - `spring.ai.mcp.server.name=batch-mcp-${batch.product.name}`

## Toggle Matrix

| `@EnableBatchAi` | `batch.ai.enabled` | `batch.ai.allow-writes` | `/mcp` Endpoint | Read Tools | Write Tools (`trigger_batch`) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Absent | — | — | **Disabled (404)** | None | None |
| Present | `false` | — | **Disabled (404)** | None | None |
| Present | `true` | `false` *(Prod)* | **Active** | 6 Read Tools + 1 Resource | **Omitted** |
| Present | `true` | `true` *(Dev/UAT)* | **Active** | 6 Read Tools + 1 Resource | **Active** |
