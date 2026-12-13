package com.example.batch.common.model;

import java.util.List;
import java.util.Map;

/**
 * Bounded summary of trade records for a batch job, plus the full REST download URL.
 */
public record TradeDataSummary(
        String batchId,
        String productName,
        int totalTrades,
        int failedTrades,
        Map<String, Long> statusCounts,
        List<TradeRecord> sampleTrades,
        boolean truncated,
        String downloadUrl
) {
}
