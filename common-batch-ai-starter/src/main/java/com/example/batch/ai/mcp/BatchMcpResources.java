package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.model.BatchOverview;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import org.springframework.ai.mcp.annotation.McpResource;

import java.util.stream.Collectors;

/**
 * Read-only MCP resources exposing product instance metadata and live batch counts.
 */
public class BatchMcpResources {

    private final BatchService batchService;
    private final BatchProperties batchProperties;
    private final BatchAiProperties aiProperties;

    public BatchMcpResources(
            BatchService batchService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        this.batchService = batchService;
        this.batchProperties = batchProperties;
        this.aiProperties = aiProperties;
    }

    @McpResource(
            uri = "batch://service/overview",
            name = "Batch Service Overview",
            description = "Read-only metadata about this product instance, supported batch types, and live job status counts.",
            mimeType = "application/json"
    )
    public String serviceOverview() {
        ScopedMcpResponse<BatchOverview> scoped = ScopedMcpResponse.of(
                batchProperties, aiProperties, batchService.getOverview());
        BatchOverview overview = scoped.data();

        String statusCountsJson = overview.statusCounts().entrySet().stream()
                .map(e -> "\"%s\":%d".formatted(e.getKey().name(), e.getValue()))
                .collect(Collectors.joining(",", "{", "}"));

        String typesJson = overview.supportedBatchTypes().stream()
                .map(t -> "\"%s\"".formatted(t))
                .collect(Collectors.joining(",", "[", "]"));

        return """
                {
                  "productName": "%s",
                  "instanceId": "%s",
                  "readOnlyMode": %s,
                  "totalBatches": %d,
                  "statusCounts": %s,
                  "supportedBatchTypes": %s
                }
                """.formatted(
                scoped.productName(),
                scoped.instanceId(),
                scoped.readOnlyMode(),
                overview.totalBatches(),
                statusCountsJson,
                typesJson
        );
    }
}
