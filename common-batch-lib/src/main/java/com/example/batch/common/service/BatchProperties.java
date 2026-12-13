package com.example.batch.common.service;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Product-level configuration properties for common-batch-lib.
 */
@ConfigurationProperties(prefix = "batch.product")
public record BatchProperties(
        String name,
        List<String> supportedTypes
) {
    public BatchProperties {
        if (name == null || name.isBlank()) {
            name = "DEFAULT_PRODUCT";
        }
        if (supportedTypes == null || supportedTypes.isEmpty()) {
            supportedTypes = List.of("EOD_PRICING", "TRADE_RECON", "SETTLEMENT_EXPORT");
        }
    }
}
