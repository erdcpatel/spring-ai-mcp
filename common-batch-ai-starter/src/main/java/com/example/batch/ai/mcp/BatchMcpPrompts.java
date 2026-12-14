package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.service.BatchProperties;
import io.modelcontextprotocol.spec.McpSchema;
import org.springframework.ai.mcp.annotation.McpArg;
import org.springframework.ai.mcp.annotation.McpPrompt;

import java.util.List;

/**
 * Server-owned MCP prompt templates providing product-scoped investigation
 * and status-check runbooks for AI clients.
 */
public class BatchMcpPrompts {

    private final BatchProperties batchProperties;
    private final BatchAiProperties aiProperties;

    public BatchMcpPrompts(BatchProperties batchProperties, BatchAiProperties aiProperties) {
        this.batchProperties = batchProperties;
        this.aiProperties = aiProperties;
    }

    @McpPrompt(
            name = "investigate_failure_runbook",
            description = "Product-scoped step-by-step runbook for investigating a failed or partial-failure batch."
    )
    public McpSchema.GetPromptResult investigateFailureRunbook(
            @McpArg(name = "batchId", description = "Batch ID to investigate (e.g. BOND-BATCH-2026-004)", required = true)
            String batchId) {
        String product = batchProperties.name();
        String writeGuidance = aiProperties.allowWrites()
                ? "Write mode is ENABLED (allowWrites=true): if root cause is transient and remediation is requested, you may use `trigger_batch` after summarizing findings."
                : "Read-only mode is ACTIVE (allowWrites=false): `trigger_batch` is disabled; provide diagnostic findings and recommend manual re-run if needed.";

        String promptText = """
                Investigate batch `%s` on product service `%s`:
                1. Call `get_batch_status` with `batchId="%s"` to confirm current status, record counts, and error summary.
                2. Call `investigate_batch_failure` with `batchId="%s"` to retrieve grouped failure reasons, error codes, and bounded sample failed trades.
                3. If trade-level context is needed, call `get_trade_data_summary` (bounded by server `maxTradeRows`) and share the REST download URL for full data rather than raw rows.
                4. Call `get_result_summary` if the batch produced partial output and needs checksum/row-count verification.
                5. %s
                """.formatted(batchId, product, batchId, batchId, writeGuidance);

        return new McpSchema.GetPromptResult(
                "Failure investigation runbook for %s batch %s".formatted(product, batchId),
                List.of(new McpSchema.PromptMessage(McpSchema.Role.USER, new McpSchema.TextContent(promptText)))
        );
    }

    @McpPrompt(
            name = "batch_status_check",
            description = "Product-scoped checklist for reviewing batch health and job statuses."
    )
    public McpSchema.GetPromptResult batchStatusCheck(
            @McpArg(name = "statusFilter", description = "Optional status filter (PENDING, RUNNING, COMPLETED, PARTIAL_FAILURE, FAILED)", required = false)
            String statusFilter) {
        String product = batchProperties.name();
        String filterText = (statusFilter == null || statusFilter.isBlank())
                ? "all statuses"
                : "status=" + statusFilter.trim().toUpperCase();
        String writeMode = aiProperties.allowWrites() ? "read-write (allowWrites=true)" : "read-only (allowWrites=false)";

        String promptText = """
                Check batch status for product service `%s` (mode: %s, supported types: %s):
                1. Read resource `batch://service/overview` or call `list_batches` (filter: %s) to get live job counts and statuses.
                2. Call `list_failed_batches` to highlight any `FAILED` or `PARTIAL_FAILURE` jobs requiring attention.
                3. For any failed job found, follow `investigate_failure_runbook` with its `batchId`.
                """.formatted(product, writeMode, batchProperties.supportedTypes(), filterText);

        return new McpSchema.GetPromptResult(
                "Batch status check for %s (%s)".formatted(product, filterText),
                List.of(new McpSchema.PromptMessage(McpSchema.Role.USER, new McpSchema.TextContent(promptText)))
        );
    }
}
