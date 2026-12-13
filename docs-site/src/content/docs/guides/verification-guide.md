---
title: Verification Guide (curl & MCP Inspector)
description: Deterministic verification of REST APIs, Stateless MCP JSON-RPC, and read/write flags without an AI agent.
---

## 1. Verify Existing REST APIs

```bash
# Bond Service Overview (Port 8081)
curl -s http://localhost:8081/api/batches/overview | jq .

# CDS Service Overview (Port 8082)
curl -s http://localhost:8082/api/batches/overview | jq .

# Download full Trade CSV from Bond Service (35 rows)
curl -s http://localhost:8081/api/batches/BOND-BATCH-2026-001/trades/download | head -n 10
```

## 2. Verify Stateless MCP via `curl` (JSON-RPC)

### List Available Tools (Bond Service — Read-Only Default)

Notice `trigger_batch` is **omitted** because `batch.ai.allow-writes=false`:

```bash
curl -s -X POST http://localhost:8081/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {}
  }' | jq .
```

### Call `investigate_batch_failure` on Bond Service

```bash
curl -s -X POST http://localhost:8081/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "investigate_batch_failure",
      "arguments": {
        "batchId": "BOND-BATCH-2026-004"
      }
    }
  }' | jq .
```

### Verify Bounded Trade Summary (`BOND-BATCH-2026-001` has 35 trades, capped at 25)

```bash
curl -s -X POST http://localhost:8081/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "get_trade_data_summary",
      "arguments": {
        "batchId": "BOND-BATCH-2026-001",
        "limit": 5
      }
    }
  }' | jq .
```

### Read `batch://service/overview` Resource

```bash
curl -s -X POST http://localhost:8081/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 4,
    "method": "resources/read",
    "params": {
      "uri": "batch://service/overview"
    }
  }' | jq .
```

## 3. Interactive Verification with MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

1. Select **Streamable HTTP** transport.
2. Connect to `http://localhost:8081/mcp`.
3. Inspect **Tools** (`tools/list`), **Resources** (`batch://service/overview`), and run `investigate_batch_failure` with `batchId = "BOND-BATCH-2026-004"`.
4. Restart CDS Service with `BATCH_AI_ENABLED=true BATCH_AI_ALLOW_WRITES=true`, connect Inspector to `http://localhost:8082/mcp`, and verify `trigger_batch` appears and executes against `CDS`.
