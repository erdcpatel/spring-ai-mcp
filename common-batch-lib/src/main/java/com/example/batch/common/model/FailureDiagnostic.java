package com.example.batch.common.model;

import java.util.List;
import java.util.Map;

/**
 * Aggregated failure diagnostics for a batch job with bounded sample failed trades.
 */
public record FailureDiagnostic(
        String batchId,
        String productName,
        String batchType,
        BatchStatus status,
        String errorCode,
        String errorSummary,
        int totalRecords,
        int failedRecords,
        Map<String, Long> failureReasonCounts,
        List<TradeRecord> sampleFailedTrades,
        String tradesDownloadUrl
) {
}
