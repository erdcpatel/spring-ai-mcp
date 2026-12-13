---
title: Interactive Archify Architecture Diagrams
description: Standalone, zoomable, dark/light-mode HTML architecture and sequence diagrams generated with Archify.
---

These interactive HTML diagrams are generated with **Archify** (`https://archify.si/`) and published alongside the Astro docs for GitHub Pages.

## 1. Split-Starter Monorepo Architecture

Shows how `bond-service` (`BOND`) and `cds-service` (`CDS`) share the AI-free `common-batch-lib`, how `common-batch-ai-starter` isolates Spring AI, and how the dual-gate & read/write flags control `/mcp`.

<p>
  <a href="../../diagrams/split-starter-architecture.html" target="_blank" rel="noopener noreferrer">
    Open Split-Starter Architecture Diagram (Full Screen) &rarr;
  </a>
</p>

<iframe
  src="../../diagrams/split-starter-architecture.html"
  title="Split-Starter Architecture Diagram"
  style="width: 100%; height: 640px; border: 1px solid var(--sl-color-gray-5); border-radius: 8px;"
></iframe>

## 2. Stateless MCP Request Sequence

Traces an MCP `tools/call` (`investigate_batch_failure`) through the Stateless `/mcp` endpoint, `BatchReadMcpTools`, `BatchService`, and `ConcurrentHashMapBatchRepository`.

<p>
  <a href="../../diagrams/stateless-mcp-sequence.html" target="_blank" rel="noopener noreferrer">
    Open Stateless MCP Sequence Diagram (Full Screen) &rarr;
  </a>
</p>

<iframe
  src="../../diagrams/stateless-mcp-sequence.html"
  title="Stateless MCP Sequence Diagram"
  style="width: 100%; height: 600px; border: 1px solid var(--sl-color-gray-5); border-radius: 8px;"
></iframe>

## 3. Live UI & Swagger Snapshots

### Batch Ops AI Agent Console (`agent-ui` + `qwen3:8b`)

Shows the formatted Markdown response citing `ERR_MISSING_YIELD_CURVE`, the **Execution Workflow Graph**, **Product Routing** (`BOND • Read-Only`), and **Human-Readable Summary Cards** in the Live MCP Trace Inspector.

<img src="../../images/agent-ui-bond-failure.png" alt="Batch Ops AI Agent Console investigating Bond failure" style="border-radius: 8px; border: 1px solid var(--sl-color-gray-5);" />

### Bond Service Swagger UI (`common-batch-lib`)

Shows all 9 auto-configured `/api/batches/**` REST endpoints exposed independently of the MCP layer.

<img src="../../images/bond-swagger-ui.png" alt="Bond Service Swagger UI" style="border-radius: 8px; border: 1px solid var(--sl-color-gray-5);" />
