package com.example.batch.common.repository;

/**
 * SPI implemented by each product service to seed realistic startup batch and trade data.
 */
public interface BatchDataSeeder {

    void seed(ConcurrentHashMapBatchRepository repository, String productName);
}
