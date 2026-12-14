package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchOverview;
import com.example.batch.common.service.BatchNotFoundException;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import org.springframework.ai.mcp.annotation.McpResource;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Read-only MCP resources exposing product instance metadata, failed batch snapshots,
 * and per-batch summaries via URI templates.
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

    @McpResource(
            uri = "batch://batches/failed",
            name = "Failed Batches Snapshot",
            description = "Read-only snapshot of all FAILED and PARTIAL_FAILURE batches for this product instance.",
            mimeType = "application/json"
    )
    public String failedBatchesSnapshot() {
        List<BatchJob> failed = batchService.listFailedBatches();
        ScopedMcpResponse<List<BatchJob>> scoped = ScopedMcpResponse.of(batchProperties, aiProperties, failed);
        String itemsJson = failed.stream()
                .map(job -> """
                        {"batchId":"%s","batchType":"%s","status":"%s","failedRecords":%d,"totalRecords":%d,"errorCode":"%s","errorSummary":"%s"}"""
                        .formatted(
                                escapeJson(job.batchId()),
                                escapeJson(job.batchType()),
                                job.status().name(),
                                job.failedRecords(),
                                job.totalRecords(),
                                escapeJson(job.errorCode()),
                                escapeJson(job.errorSummary())))
                .collect(Collectors.joining(",", "[", "]"));
        return """
                {
                  "productName": "%s",
                  "instanceId": "%s",
                  "readOnlyMode": %s,
                  "failedCount": %d,
                  "batches": %s
                }
                """.formatted(scoped.productName(), scoped.instanceId(), scoped.readOnlyMode(), failed.size(), itemsJson);
    }

    @McpResource(
            uri = "batch://batches/{batchId}/summary",
            name = "Batch Summary by ID",
            description = "Read-only metadata and error summary for a specific batch ID.",
            mimeType = "application/json"
    )
    public String batchSummaryById(String batchId) {
        ScopedMcpResponse<BatchJob> scoped;
        try {
            BatchJob job = batchService.getBatchStatus(batchId);
            scoped = ScopedMcpResponse.of(batchProperties, aiProperties, job);
            return """
                    {
                      "productName": "%s",
                      "instanceId": "%s",
                      "readOnlyMode": %s,
                      "batchId": "%s",
                      "batchType": "%s",
                      "status": "%s",
                      "totalRecords": %d,
                      "failedRecords": %d,
                      "errorCode": "%s",
                      "errorSummary": "%s"
                    }
                    """.formatted(
                    scoped.productName(),
                    scoped.instanceId(),
                    scoped.readOnlyMode(),
                    escapeJson(job.batchId()),
                    escapeJson(job.batchType()),
                    job.status().name(),
                    job.totalRecords(),
                    job.failedRecords(),
                    escapeJson(job.errorCode()),
                    escapeJson(job.errorSummary()));
        } catch (BatchNotFoundException ex) {
            scoped = ScopedMcpResponse.error(batchProperties, aiProperties, ex.getMessage());
            return """
                    {
                      "productName": "%s",
                      "instanceId": "%s",
                      "readOnlyMode": %s,
                      "error": "%s"
                    }
                    """.formatted(scoped.productName(), scoped.instanceId(), scoped.readOnlyMode(), escapeJson(ex.getMessage()));
        }
    }

    private static String escapeJson(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
