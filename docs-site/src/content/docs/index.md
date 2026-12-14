---
title: Spring AI MCP Batch PoC
description: Expose an existing shared Java library as a toggleable, Stateless MCP server across 15–20 Spring Boot services.
template: splash
hero:
  tagline: Add AI-ready Stateless MCP tools to your existing Spring Boot services without touching your core shared library.
  actions:
    - text: 5-Minute Quickstart
      link: getting-started/quickstart/
      icon: right-arrow
    - text: Why Split-Starter?
      link: architecture/split-starter-rationale/
      variant: minimal
---

## What This PoC Demonstrates

1. **AI-Free Core (`common-batch-lib`):** Existing batch, trade, and result services plus auto-configured `/api/batches/**` REST endpoints—with **zero** `org.springframework.ai.*` dependencies.
2. **Opt-In Adapter (`common-batch-ai-starter`):** Thin, toggleable Spring Boot starter exposing bounded `@McpTool` and `@McpResource` endpoints over **Stateless MCP**.
3. **Dual-Gate + Read/Write Safety:**
   - **Compile-time gate:** `@EnableBatchAi`
   - **Runtime kill-switch:** `batch.ai.enabled=true|false`
   - **Prod Read-Only Gate:** `batch.ai.allow-writes=false` omits mutating tools (`trigger_batch`) in Production while Dev/UAT can enable them.
4. **Multi-Product Isolation + Shared Common MCP:** `bond-service` (`8081`, `BOND`, Read-Only), `cds-service` (`8082`, `CDS`, MCP Enabled), and `loan-service` (`8083`, `LOAN`, MCP Disabled) run alongside **`common-ops-mcp`** (`8084`, Python FastMCP Stateless HTTP for cross-product market calendar, SLA thresholds, and platform capabilities).
5. **Local Agent Harness & Clickable Workflow UI (`agent-harness` + `agent-ui`):** Python FastAPI + PydanticAI harness powered by local **Ollama (`qwen3:8b`)** with a **3-tier product router** (`explicit` → `keyword` → `Qwen3` LLM classifier), binding Common MCP + routed Product MCP, `pytest` golden evals, and a **shadcn/ui** chat + clickable multi-branch **Execution Workflow Graph** & **Node Inspector**.
