package com.example.batch.ai.mcp;

import com.example.batch.ai.config.BatchAiProperties;
import com.example.batch.common.service.BatchProperties;

/**
 * Standard envelope wrapping every MCP response with product & instance identity
 * so AI agents talking to 15-20 services always know which instance answered.
 */
public record ScopedMcpResponse<T>(
        String productName,
        String instanceId,
        boolean readOnlyMode,
        T data,
        String error
) {
    public static <T> ScopedMcpResponse<T> of(
            BatchProperties batchProperties,
            BatchAiProperties aiProperties,
            T data) {
        return new ScopedMcpResponse<>(
                batchProperties.name(),
                resolveInstanceId(batchProperties, aiProperties),
                !aiProperties.allowWrites(),
                data,
                null
        );
    }

    public static <T> ScopedMcpResponse<T> error(
            BatchProperties batchProperties,
            BatchAiProperties aiProperties,
            String errorMessage) {
        return new ScopedMcpResponse<>(
                batchProperties.name(),
                resolveInstanceId(batchProperties, aiProperties),
                !aiProperties.allowWrites(),
                null,
                errorMessage
        );
    }

    private static String resolveInstanceId(BatchProperties batchProperties, BatchAiProperties aiProperties) {
        return (aiProperties.instanceId() != null && !aiProperties.instanceId().isBlank())
                ? aiProperties.instanceId()
                : batchProperties.name() + "-local";
    }
}
