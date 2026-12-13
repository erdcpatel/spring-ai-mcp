package com.example.batch.common.model;

import java.util.List;
import java.util.Map;

/**
 * High-level overview of batch activity for a product instance.
 */
public record BatchOverview(
        String productName,
        int totalBatches,
        Map<BatchStatus, Long> statusCounts,
        List<String> supportedBatchTypes
) {
}
