package com.example.batch.common.model;

import java.time.Instant;

/**
 * Immutable representation of a batch execution in a product service.
 */
public record BatchJob(
        String batchId,
        String productName,
        String batchType,
        BatchStatus status,
        Instant startedAt,
        Instant completedAt,
        int totalRecords,
        int failedRecords,
        String errorCode,
        String errorSummary
) {
}
