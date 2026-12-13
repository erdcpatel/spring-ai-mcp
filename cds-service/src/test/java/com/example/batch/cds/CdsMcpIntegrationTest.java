package com.example.batch.cds;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies CDS Service exposes both REST APIs and Stateless MCP (/mcp) when enabled.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CdsMcpIntegrationTest {

    @LocalServerPort
    int port;

    @Test
    void restApiAndMcpWorkForCds() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String overview = client.get().uri("/api/batches/overview").retrieve().body(String.class);
        assertThat(overview).contains("CDS").contains("CDS_DTCC_REPORTING");

        String mcpResponse = client.post()
                .uri("/mcp")
                .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE, "text/event-stream")
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\",\"params\":{}}")
                .retrieve()
                .body(String.class);

        assertThat(mcpResponse)
                .contains("get_batch_status")
                .contains("investigate_batch_failure");
    }
}
