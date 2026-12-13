package com.example.batch.common.model;

/**
 * Summary metadata and download reference for a batch's output result.
 */
public record BatchResultSummary(
        String batchId,
        String productName,
        BatchStatus status,
        String downloadUrl,
        int rowCount,
        int failedCount,
        String checksum
) {
}
