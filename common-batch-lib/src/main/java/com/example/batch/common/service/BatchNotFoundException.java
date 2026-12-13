package com.example.batch.common.service;

/**
 * Thrown when a requested batch ID does not exist in this product instance.
 */
public class BatchNotFoundException extends RuntimeException {

    public BatchNotFoundException(String batchId) {
        super("Batch not found: " + batchId);
    }
}
