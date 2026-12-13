package com.example.batch.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Runtime configuration for the toggleable Batch AI MCP layer.
 */
@ConfigurationProperties(prefix = "batch.ai")
public record BatchAiProperties(
        boolean enabled,
        boolean allowWrites,
        int maxTradeRows,
        String instanceId
) {
    public BatchAiProperties {
        if (maxTradeRows <= 0) {
            maxTradeRows = 25;
        }
    }
}
