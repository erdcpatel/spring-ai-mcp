package com.example.batch.common.repository;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.TradeRecord;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Thread-safe in-memory repository for batch jobs and trade records.
 */
public class ConcurrentHashMapBatchRepository {

    private final ConcurrentHashMap<String, BatchJob> jobsById = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<TradeRecord>> tradesByBatchId = new ConcurrentHashMap<>();

    public void saveJob(BatchJob job) {
        jobsById.put(job.batchId(), job);
    }

    public void saveTrades(String batchId, List<TradeRecord> trades) {
        tradesByBatchId.put(batchId, List.copyOf(trades));
    }

    public Optional<BatchJob> findJobById(String batchId) {
        return Optional.ofNullable(jobsById.get(batchId));
    }

    public List<BatchJob> findAllJobs() {
        return jobsById.values().stream()
                .sorted(Comparator.comparing(BatchJob::startedAt).reversed())
                .toList();
    }

    public List<BatchJob> findJobsByStatus(BatchStatus status) {
        return jobsById.values().stream()
                .filter(job -> job.status() == status)
                .sorted(Comparator.comparing(BatchJob::startedAt).reversed())
                .toList();
    }

    public List<TradeRecord> findTradesByBatchId(String batchId) {
        return tradesByBatchId.getOrDefault(batchId, List.of());
    }
}
