package com.example.batch.loan;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies Loan Service exposes REST APIs while /mcp is completely absent (404).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class LoanIntegrationTest {

    @LocalServerPort
    int port;

    @Test
    void restApiWorksAndMcpIsAbsent() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String overview = client.get().uri("/api/batches/overview").retrieve().body(String.class);
        assertThat(overview).contains("LOAN").contains("LOAN_ACCRUAL");

        var mcpStatus = client.post()
                .uri("/mcp")
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\",\"params\":{}}")
                .exchange((req, res) -> res.getStatusCode());

        assertThat(mcpStatus).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
