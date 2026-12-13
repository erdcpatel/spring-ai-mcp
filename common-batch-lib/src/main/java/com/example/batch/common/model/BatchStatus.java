package com.example.batch.common.model;

/**
 * Lifecycle status of a batch job.
 */
public enum BatchStatus {
    PENDING,
    RUNNING,
    COMPLETED,
    PARTIAL_FAILURE,
    FAILED
}
