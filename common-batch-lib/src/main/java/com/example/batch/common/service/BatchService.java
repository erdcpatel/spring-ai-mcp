package com.example.batch.common.service;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchOverview;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.FailureDiagnostic;
import com.example.batch.common.model.TradeRecord;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Core batch lifecycle and diagnostics service.
 */
public class BatchService {

    private final ConcurrentHashMapBatchRepository repository;
    private final BatchProperties properties;

    public BatchService(ConcurrentHashMapBatchRepository repository, BatchProperties properties) {
        this.repository = repository;
        this.properties = properties;
    }

    public BatchJob triggerBatch(String batchType, String triggeredBy) {
        String normalizedType = (batchType == null || batchType.isBlank())
                ? properties.supportedTypes().getFirst()
                : batchType.trim().toUpperCase();

        if (!properties.supportedTypes().contains(normalizedType)) {
            throw new IllegalArgumentException(
                    "Unsupported batchType '%s' for %s. Supported: %s"
                            .formatted(normalizedType, properties.name(), properties.supportedTypes()));
        }

        String batchId = properties.name().replace("_", "-") + "-"
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Instant now = Instant.now();

        List<TradeRecord> generatedTrades = List.of(
                new TradeRecord("TRD-" + batchId + "-001", batchId, "IRS-USD-10Y", new BigDecimal("2500000.00"), "PROCESSED", null),
                new TradeRecord("TRD-" + batchId + "-002", batchId, "FX-EURUSD-3M", new BigDecimal("1250000.00"), "PROCESSED", null),
                new TradeRecord("TRD-" + batchId + "-003", batchId, "CDS-IG-5Y", new BigDecimal("5000000.00"), "PROCESSED", null)
        );

        BatchJob job = new BatchJob(
                batchId,
                properties.name(),
                normalizedType,
                BatchStatus.COMPLETED,
                now,
                now.plusSeconds(2),
                generatedTrades.size(),
                0,
                null,
                triggeredBy == null || triggeredBy.isBlank() ? "Triggered via API" : "Triggered by " + triggeredBy
        );

        repository.saveJob(job);
        repository.saveTrades(batchId, generatedTrades);
        return job;
    }

    public BatchJob getBatchStatus(String batchId) {
        return repository.findJobById(batchId)
                .orElseThrow(() -> new BatchNotFoundException(batchId));
    }

    public List<BatchJob> listBatches(BatchStatus statusFilter) {
        if (statusFilter == null) {
            return repository.findAllJobs();
        }
        return repository.findJobsByStatus(statusFilter);
    }

    public List<BatchJob> listFailedBatches() {
        return repository.findAllJobs().stream()
                .filter(job -> job.status() == BatchStatus.FAILED || job.status() == BatchStatus.PARTIAL_FAILURE)
                .toList();
    }

    public FailureDiagnostic getFailureDiagnostics(String batchId, int maxSampleRows) {
        BatchJob job = getBatchStatus(batchId);
        List<TradeRecord> failedTrades = repository.findTradesByBatchId(batchId).stream()
                .filter(trade -> !"PROCESSED".equalsIgnoreCase(trade.status()))
                .toList();

        Map<String, Long> reasonCounts = failedTrades.stream()
                .collect(Collectors.groupingBy(
                        trade -> trade.failureReason() != null ? trade.failureReason() : "UNKNOWN",
                        Collectors.counting()));

        int boundedLimit = Math.max(1, maxSampleRows);
        List<TradeRecord> sampleFailed = failedTrades.stream().limit(boundedLimit).toList();

        return new FailureDiagnostic(
                job.batchId(),
                job.productName(),
                job.batchType(),
                job.status(),
                job.errorCode(),
                job.errorSummary(),
                job.totalRecords(),
                job.failedRecords(),
                reasonCounts,
                sampleFailed,
                "/api/batches/" + batchId + "/trades/download"
        );
    }

    public BatchOverview getOverview() {
        List<BatchJob> allJobs = repository.findAllJobs();
        Map<BatchStatus, Long> statusCounts = allJobs.stream()
                .collect(Collectors.groupingBy(BatchJob::status, Collectors.counting()));
        return new BatchOverview(
                properties.name(),
                allJobs.size(),
                statusCounts,
                properties.supportedTypes()
        );
    }
}
