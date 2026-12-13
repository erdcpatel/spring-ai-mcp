package com.example.batch.common.model;

/**
 * Request payload for triggering a new batch job.
 */
public record BatchTriggerRequest(
        String batchType,
        String triggeredBy
) {
}
