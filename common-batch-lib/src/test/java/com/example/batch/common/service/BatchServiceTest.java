package com.example.batch.common.service;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.FailureDiagnostic;
import com.example.batch.common.model.TradeDataSummary;
import com.example.batch.common.model.TradeRecord;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BatchServiceTest {

    private ConcurrentHashMapBatchRepository repository;
    private BatchService batchService;
    private TradeDataService tradeDataService;
    private ResultService resultService;

    @BeforeEach
    void setUp() {
        repository = new ConcurrentHashMapBatchRepository();
        BatchProperties properties = new BatchProperties("TEST_PRODUCT", List.of("EOD_PRICING", "TRADE_RECON"));
        batchService = new BatchService(repository, properties);
        tradeDataService = new TradeDataService(repository, batchService);
        resultService = new ResultService(repository, batchService);

        repository.saveJob(new BatchJob(
                "BATCH-FAIL-1",
                "TEST_PRODUCT",
                "EOD_PRICING",
                BatchStatus.FAILED,
                Instant.now().minusSeconds(120),
                Instant.now().minusSeconds(60),
                10,
                2,
                "ERR_CURVE_MISSING",
                "Missing USD SOFR pricing curve"
        ));

        List<TradeRecord> trades = new ArrayList<>();
        for (int i = 1; i <= 8; i++) {
            trades.add(new TradeRecord("TRD-" + i, "BATCH-FAIL-1", "IRS-USD-5Y", new BigDecimal("1000000"), "PROCESSED", null));
        }
        trades.add(new TradeRecord("TRD-9", "BATCH-FAIL-1", "IRS-USD-30Y", new BigDecimal("2000000"), "FAILED", "MISSING_CURVE"));
        trades.add(new TradeRecord("TRD-10", "BATCH-FAIL-1", "FX-EURUSD", new BigDecimal("500000"), "FAILED", "INVALID_CPTY"));
        repository.saveTrades("BATCH-FAIL-1", trades);
    }

    @Test
    void triggerBatchCreatesCompletedJobAndTrades() {
        BatchJob triggered = batchService.triggerBatch("EOD_PRICING", "junit");
        assertThat(triggered.productName()).isEqualTo("TEST_PRODUCT");
        assertThat(triggered.status()).isEqualTo(BatchStatus.COMPLETED);
        assertThat(batchService.getBatchStatus(triggered.batchId())).isEqualTo(triggered);
        assertThat(tradeDataService.downloadTradeDataJson(triggered.batchId())).hasSize(3);
    }

    @Test
    void failureDiagnosticsBoundsSampleRowsAndCountsReasons() {
        FailureDiagnostic diag = batchService.getFailureDiagnostics("BATCH-FAIL-1", 1);
        assertThat(diag.errorCode()).isEqualTo("ERR_CURVE_MISSING");
        assertThat(diag.failedRecords()).isEqualTo(2);
        assertThat(diag.sampleFailedTrades()).hasSize(1);
        assertThat(diag.failureReasonCounts()).containsEntry("MISSING_CURVE", 1L).containsEntry("INVALID_CPTY", 1L);
    }

    @Test
    void tradeSummaryBoundsRowsAndMarksTruncated() {
        TradeDataSummary summary = tradeDataService.getTradeSummary("BATCH-FAIL-1", 4);
        assertThat(summary.totalTrades()).isEqualTo(10);
        assertThat(summary.failedTrades()).isEqualTo(2);
        assertThat(summary.sampleTrades()).hasSize(4);
        assertThat(summary.truncated()).isTrue();
        assertThat(summary.downloadUrl()).isEqualTo("/api/batches/BATCH-FAIL-1/trades/download");
    }

    @Test
    void csvAndResultDownloadsContainExpectedData() {
        String csv = tradeDataService.downloadTradeDataCsv("BATCH-FAIL-1");
        assertThat(csv).startsWith("tradeId,batchId,instrument,notional,status,failureReason\n");
        assertThat(csv).contains("TRD-9,BATCH-FAIL-1,IRS-USD-30Y,2000000,FAILED,MISSING_CURVE");

        var resultSummary = resultService.getResultSummary("BATCH-FAIL-1");
        assertThat(resultSummary.checksum()).hasSize(16);
        assertThat(resultService.downloadBatchResult("BATCH-FAIL-1")).contains("ERROR_CODE=ERR_CURVE_MISSING");
    }

    @Test
    void unknownBatchThrowsBatchNotFound() {
        assertThatThrownBy(() -> batchService.getBatchStatus("DOES-NOT-EXIST"))
                .isInstanceOf(BatchNotFoundException.class);
    }
}
