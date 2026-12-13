---
title: Planning & Use-Case Fit Guide
description: When to start, what to collect before writing code, and how to validate whether your use case fits the Split-Starter Stateless MCP pattern.
---

Before writing any code, use this checklist to decide **when to start**, **what inputs to collect**, and **whether your target use case is a good fit** for the Split-Starter Stateless MCP architecture.

---

## 1. How to Validate If Your Use Case Fits

Not every problem needs an AI agent or MCP. Use this scorecard to validate your target use case:

| Criteria | Strong Fit (Green Light) | Poor Fit (Rethink or Keep on REST) |
| :--- | :--- | :--- |
| **User Task** | Investigating failures, summarizing statuses, correlating errors across 5–20 services | High-frequency, sub-50ms deterministic transactions or simple static CRUD forms |
| **Data Volume** | Aggregated counts, top *N* sample rows (e.g., `maxTradeRows=25`), plus a download link | Streaming 100k+ rows or multi-MB CSV/PDF payloads directly through the LLM |
| **Existing Logic** | Clean `@Service` methods already exist in a shared library (`common-batch-lib`) | Business logic is tangled inside controllers/UI or doesn't exist yet |
| **Safety Profile** | Clear Read vs. Write split (Prod read-only; Dev/UAT can trigger/retry) | Unbounded destructive writes with no approval or environment gate |
| **Multi-Service Scale** | 5–20+ product instances that need independent opt-in and zero-impact rollout | A single standalone app with 1–2 endpoints (no starter split needed) |

### The 5-Question Litmus Test
If you can answer **Yes** to at least **4 out of 5**, this architecture is a strong fit:
1. Do ops/support teams ask repeatable questions across multiple services (*"Why did X fail?"*, *"What is the status of Y?"*)?
2. Can every tool response be **bounded** to a small summary + a REST download URL?
3. Do you need to **enable/disable AI per service** without rebuilding non-AI services?
4. Do you need **strict Read-Only mode in Production** (`allow-writes=false`)?
5. Do you have (or can you create) **5–10 concrete "golden questions"** to test the agent objectively?

---

## 2. What to Collect First (Pre-Flight Discovery Kit)

Gather these **6 artifacts** before writing your starter or agent harness:

1. **Service & Version Inventory:**
   - List every target microservice, its owner, and its **Java + Spring Boot version** (Spring Boot 3.x requires Spring AI 1.x; Spring Boot 4.x uses Spring AI 2.x).
2. **Top 5–10 Real Ops Questions:**
   - Interview support/ops teams: *"What are the top 5–10 things you check manually during an incident?"*
   - These become both your `@McpTool` specs and your automated **Golden Eval Suite**.
3. **Read vs. Write Classification:**
   - Tag every candidate action as **Read-Only** (safe in Prod) or **Mutating** (Dev/UAT only, or gated behind approval).
4. **Payload Caps & Sensitivity Rules:**
   - Define max sample rows per tool call (e.g., `25`), confirm existing REST download URLs, and identify any PII/sensitive fields that must be masked.
5. **Auth & Service Discovery Plan:**
   - Decide how the future AI Agent authenticates to `/mcp` (JWT/OAuth2, mTLS, API key) and how it discovers service URLs (config file, Kubernetes DNS, Consul/Eureka).
6. **LLM Hosting Decision:**
   - **Local / On-Prem** (Ollama / vLLM with Qwen, Llama, etc.) when sensitive financial/client data cannot leave your network, vs. **Enterprise Cloud LLM** (Vertex AI, Bedrock, Azure OpenAI) if approved.

---

## 3. Recommended Rollout Sequence

1. **Phase 0 — Discovery:** Collect the 6-point Pre-Flight Kit above and validate against the 5-Question Litmus Test.
2. **Phase 1 — 2-Service Pilot + 1 Control:** Add `ai-starter` to 1 Read-Only service (`bond-service`), 1 Read-Write Dev service (`cds-service`), and keep 1 non-AI service (`loan-service`) to prove zero impact. Verify with `curl` and MCP Inspector *before* adding an LLM.
3. **Phase 2 — Agent Harness & Golden Evals:** Connect your LLM (`qwen3:8b` or enterprise model) via `agent-harness` and verify routing + tool accuracy against your 5–10 golden questions.
4. **Phase 3 — Production Read-Only Rollout:** Roll out across the remaining 15–20 services with `batch.ai.allow-writes=false` by default.
