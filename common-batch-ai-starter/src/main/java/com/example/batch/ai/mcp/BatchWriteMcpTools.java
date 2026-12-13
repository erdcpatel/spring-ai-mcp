package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.model.BatchJob;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;

/**
 * Write/mutating MCP tools. Registered ONLY when batch.ai.allow-writes=true
 * (e.g., Dev/UAT environments; omitted in Prod read-only mode).
 */
public class BatchWriteMcpTools {

    private final BatchService batchService;
    private final BatchProperties batchProperties;
    private final BatchAiProperties aiProperties;

    public BatchWriteMcpTools(
            BatchService batchService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        this.batchService = batchService;
        this.batchProperties = batchProperties;
        this.aiProperties = aiProperties;
    }

    @McpTool(
            name = "trigger_batch",
            description = "Trigger a new batch job on this product instance. Only available when batch.ai.allow-writes=true.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false)
    )
    public ScopedMcpResponse<BatchJob> triggerBatch(
            @McpToolParam(description = "Batch type supported by this product (e.g. BOND_EOD_PRICING, CDS_MARGIN_CALC)") String batchType,
            @McpToolParam(description = "Optional caller identifier", required = false) String triggeredBy) {
        try {
            String caller = (triggeredBy == null || triggeredBy.isBlank()) ? "MCP_AGENT" : triggeredBy;
            BatchJob job = batchService.triggerBatch(batchType, caller);
            return ScopedMcpResponse.of(batchProperties, aiProperties, job);
        } catch (IllegalArgumentException ex) {
            return ScopedMcpResponse.error(batchProperties, aiProperties, ex.getMessage());
        }
    }
}
