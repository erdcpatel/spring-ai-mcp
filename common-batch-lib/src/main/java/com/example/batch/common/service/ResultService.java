package com.example.batch.common.service;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchResultSummary;
import com.example.batch.common.model.TradeRecord;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;

/**
 * Generates batch result summaries and downloadable result artifacts.
 */
public class ResultService {

    private final ConcurrentHashMapBatchRepository repository;
    private final BatchService batchService;

    public ResultService(ConcurrentHashMapBatchRepository repository, BatchService batchService) {
        this.repository = repository;
        this.batchService = batchService;
    }

    public BatchResultSummary getResultSummary(String batchId) {
        BatchJob job = batchService.getBatchStatus(batchId);
        List<TradeRecord> trades = repository.findTradesByBatchId(batchId);
        String payload = buildResultPayload(job, trades);
        String checksum = sha256(payload);

        return new BatchResultSummary(
                job.batchId(),
                job.productName(),
                job.status(),
                "/api/batches/" + batchId + "/results/download",
                trades.size(),
                job.failedRecords(),
                checksum
        );
    }

    public String downloadBatchResult(String batchId) {
        BatchJob job = batchService.getBatchStatus(batchId);
        List<TradeRecord> trades = repository.findTradesByBatchId(batchId);
        return buildResultPayload(job, trades);
    }

    private String buildResultPayload(BatchJob job, List<TradeRecord> trades) {
        StringBuilder sb = new StringBuilder();
        sb.append("BATCH_ID=").append(job.batchId()).append('\n')
                .append("PRODUCT=").append(job.productName()).append('\n')
                .append("TYPE=").append(job.batchType()).append('\n')
                .append("STATUS=").append(job.status()).append('\n')
                .append("TOTAL_RECORDS=").append(job.totalRecords()).append('\n')
                .append("FAILED_RECORDS=").append(job.failedRecords()).append('\n');
        if (job.errorCode() != null) {
            sb.append("ERROR_CODE=").append(job.errorCode()).append('\n')
                    .append("ERROR_SUMMARY=").append(job.errorSummary()).append('\n');
        }
        sb.append("--- TRADES (").append(trades.size()).append(") ---\n");
        for (TradeRecord t : trades) {
            sb.append(t.tradeId()).append('|')
                    .append(t.instrument()).append('|')
                    .append(t.notional()).append('|')
                    .append(t.status());
            if (t.failureReason() != null) {
                sb.append('|').append(t.failureReason());
            }
            sb.append('\n');
        }
        return sb.toString();
    }

    private static String sha256(String content) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(content.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash).substring(0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
