package com.example.batch.bond;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * End-to-end HTTP verification for Bond Service:
 * - Existing REST APIs (/api/batches)
 * - Stateless MCP JSON-RPC (/mcp) in default read-only mode (trigger_batch omitted)
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class BondMcpIntegrationTest {

    @LocalServerPort
    int port;

    @Test
    void restApiReturnsBondBatches() {
        RestClient client = RestClient.create("http://localhost:" + port);
        String body = client.get().uri("/api/batches/overview").retrieve().body(String.class);
        assertThat(body).contains("BOND").contains("BOND_EOD_PRICING");
    }

    @Test
    void mcpToolsListReturnsReadToolsAndOmitsWriteToolInReadOnlyMode() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String toolsListPayload = """
                {
                  "jsonrpc": "2.0",
                  "id": 1,
                  "method": "tools/list",
                  "params": {}
                }
                """;

        String response = client.post()
                .uri("/mcp")
                .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE, "text/event-stream")
                .contentType(MediaType.APPLICATION_JSON)
                .body(toolsListPayload)
                .retrieve()
                .body(String.class);

        assertThat(response)
                .contains("get_batch_status")
                .contains("investigate_batch_failure")
                .contains("get_trade_data_summary")
                .contains("\"readOnlyHint\":true")
                .contains("\"destructiveHint\":false")
                .doesNotContain("trigger_batch");
    }

    @Test
    void mcpToolsCallInvestigateFailureReturnsScopedBondDiagnostics() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String callPayload = """
                {
                  "jsonrpc": "2.0",
                  "id": 2,
                  "method": "tools/call",
                  "params": {
                    "name": "investigate_batch_failure",
                    "arguments": {
                      "batchId": "BOND-BATCH-2026-004"
                    }
                  }
                }
                """;

        String response = client.post()
                .uri("/mcp")
                .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE, "text/event-stream")
                .contentType(MediaType.APPLICATION_JSON)
                .body(callPayload)
                .retrieve()
                .body(String.class);

        assertThat(response)
                .contains("BOND")
                .contains("ERR_MISSING_YIELD_CURVE")
                .contains("MISSING_USD_TREASURY_CURVE");
    }

    @Test
    void mcpToolsCallUnknownBatchReturnsStructuredError() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String callPayload = """
                {
                  "jsonrpc": "2.0",
                  "id": 3,
                  "method": "tools/call",
                  "params": {
                    "name": "get_batch_status",
                    "arguments": {
                      "batchId": "DOES-NOT-EXIST"
                    }
                  }
                }
                """;

        String response = client.post()
                .uri("/mcp")
                .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE, "text/event-stream")
                .contentType(MediaType.APPLICATION_JSON)
                .body(callPayload)
                .retrieve()
                .body(String.class);

        assertThat(response)
                .contains("BOND")
                .contains("Batch not found: DOES-NOT-EXIST");
    }
}
