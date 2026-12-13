package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchResultSummary;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.FailureDiagnostic;
import com.example.batch.common.model.TradeDataSummary;
import com.example.batch.common.service.BatchNotFoundException;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import com.example.batch.common.service.ResultService;
import com.example.batch.common.service.TradeDataService;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;

import java.util.Arrays;
import java.util.List;
import java.util.function.Supplier;

/**
 * Read-only MCP tools delegating directly to common-batch-lib services.
 * Safe for production environments (batch.ai.allow-writes=false).
 */
public class BatchReadMcpTools {

    private final BatchService batchService;
    private final TradeDataService tradeDataService;
    private final ResultService resultService;
    private final BatchProperties batchProperties;
    private final BatchAiProperties aiProperties;

    public BatchReadMcpTools(
            BatchService batchService,
            TradeDataService tradeDataService,
            ResultService resultService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        this.batchService = batchService;
        this.tradeDataService = tradeDataService;
        this.resultService = resultService;
        this.batchProperties = batchProperties;
        this.aiProperties = aiProperties;
    }

    @McpTool(
            name = "get_batch_status",
            description = "Get the current status, record counts, and error summary for a specific batch ID.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<BatchJob> getBatchStatus(
            @McpToolParam(description = "Unique batch identifier (e.g. BOND-BATCH-2026-004)") String batchId) {
        return executeSafe(() -> batchService.getBatchStatus(batchId));
    }

    @McpTool(
            name = "list_batches",
            description = "List batch jobs for this product instance, optionally filtered by status (PENDING, RUNNING, COMPLETED, PARTIAL_FAILURE, FAILED).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<List<BatchJob>> listBatches(
            @McpToolParam(description = "Optional status filter; leave blank for all batches", required = false) String status) {
        return executeSafe(() -> {
            BatchStatus filter = null;
            if (status != null && !status.isBlank()) {
                try {
                    filter = BatchStatus.valueOf(status.trim().toUpperCase());
                } catch (IllegalArgumentException ex) {
                    throw new IllegalArgumentException(
                            "Invalid status '%s'. Allowed values: %s".formatted(status, Arrays.toString(BatchStatus.values())));
                }
            }
            return batchService.listBatches(filter);
        });
    }

    @McpTool(
            name = "list_failed_batches",
            description = "List all FAILED and PARTIAL_FAILURE batches for this product instance.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<List<BatchJob>> listFailedBatches() {
        return executeSafe(batchService::listFailedBatches);
    }

    @McpTool(
            name = "investigate_batch_failure",
            description = "Investigate a failed or partial-failure batch: returns error code, grouped failure reasons, bounded sample failed trades, and the full REST download URL.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<FailureDiagnostic> investigateBatchFailure(
            @McpToolParam(description = "Batch ID to investigate") String batchId) {
        return executeSafe(() -> batchService.getFailureDiagnostics(batchId, aiProperties.maxTradeRows()));
    }

    @McpTool(
            name = "get_trade_data_summary",
            description = "Get bounded trade statistics, status breakdown, sample rows (capped at maxTradeRows), and the REST download URL instead of dumping raw files.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<TradeDataSummary> getTradeDataSummary(
            @McpToolParam(description = "Batch ID") String batchId,
            @McpToolParam(description = "Max sample rows to return (capped by server maxTradeRows)", required = false) Integer limit) {
        int effectiveLimit = (limit == null || limit <= 0)
                ? aiProperties.maxTradeRows()
                : Math.min(limit, aiProperties.maxTradeRows());
        return executeSafe(() -> tradeDataService.getTradeSummary(batchId, effectiveLimit));
    }

    @McpTool(
            name = "get_result_summary",
            description = "Get the batch result summary including row count, checksum, and REST result download URL.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true, openWorldHint = false)
    )
    public ScopedMcpResponse<BatchResultSummary> getResultSummary(
            @McpToolParam(description = "Batch ID") String batchId) {
        return executeSafe(() -> resultService.getResultSummary(batchId));
    }

    private <T> ScopedMcpResponse<T> executeSafe(Supplier<T> action) {
        try {
            return ScopedMcpResponse.of(batchProperties, aiProperties, action.get());
        } catch (BatchNotFoundException | IllegalArgumentException ex) {
            return ScopedMcpResponse.error(batchProperties, aiProperties, ex.getMessage());
        }
    }
}
