package com.example.batch.cds;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.TradeRecord;
import com.example.batch.common.repository.BatchDataSeeder;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Seeds distinct Credit Default Swap (CDS) batch and trade scenarios so Bond and CDS
 * responses are unmistakably different.
 */
@Component
public class CdsDataSeeder implements BatchDataSeeder {

    @Override
    public void seed(ConcurrentHashMapBatchRepository repository, String productName) {
        Instant now = Instant.now();

        // 1. Completed CDS_MARGIN_CALC
        String b1 = "CDS-BATCH-2026-101";
        repository.saveJob(new BatchJob(
                b1, productName, "CDS_MARGIN_CALC", BatchStatus.COMPLETED,
                now.minus(3, ChronoUnit.HOURS), now.minus(175, ChronoUnit.MINUTES),
                10, 0, null, "Initial and variation margin calculated for 10 CDS clearing portfolios"
        ));
        List<TradeRecord> b1Trades = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            b1Trades.add(new TradeRecord(
                    "CDS-TRD-10" + String.format("%02d", i), b1,
                    "CDX-NA-IG-S43-5Y-" + i,
                    new BigDecimal(3_000_000 + (i * 250_000L)),
                    "PROCESSED", null
            ));
        }
        repository.saveTrades(b1, b1Trades);

        // 2. Failed CDS_DTCC_REPORTING (schema mismatch)
        String b2 = "CDS-BATCH-2026-102";
        repository.saveJob(new BatchJob(
                b2, productName, "CDS_DTCC_REPORTING", BatchStatus.FAILED,
                now.minus(50, ChronoUnit.MINUTES), now.minus(49, ChronoUnit.MINUTES),
                14, 14, "ERR_SCHEMA_MISMATCH",
                "DTCC GTR v4.2 trade download schema mismatch on referenceEntityREDCode field"
        ));
        List<TradeRecord> b2Trades = new ArrayList<>();
        for (int i = 1; i <= 14; i++) {
            b2Trades.add(new TradeRecord(
                    "CDS-TRD-20" + String.format("%02d", i), b2,
                    "SN-CDS-ACME-5Y-" + i,
                    new BigDecimal(900_000 + (i * 25_000L)),
                    "FAILED", "SCHEMA_MISMATCH_RED_CODE"
            ));
        }
        repository.saveTrades(b2, b2Trades);

        // 3. Partial Failure CDS_CREDIT_EVENT_SYNC (custodian/ICE timeout)
        String b3 = "CDS-BATCH-2026-103";
        repository.saveJob(new BatchJob(
                b3, productName, "CDS_CREDIT_EVENT_SYNC", BatchStatus.PARTIAL_FAILURE,
                now.minus(15, ChronoUnit.MINUTES), now.minus(12, ChronoUnit.MINUTES),
                12, 4, "ERR_CLEARING_TIMEOUT",
                "ICE Clear Credit gateway timed out after 30s on 4 single-name credit event updates"
        ));
        List<TradeRecord> b3Trades = new ArrayList<>();
        for (int i = 1; i <= 12; i++) {
            if (i <= 8) {
                b3Trades.add(new TradeRecord("CDS-TRD-30" + String.format("%02d", i), b3, "ITRAXX-EUR-MAIN-5Y", new BigDecimal("10000000"), "PROCESSED", null));
            } else {
                b3Trades.add(new TradeRecord("CDS-TRD-30" + String.format("%02d", i), b3, "SN-CDS-HY-TELECOM-5Y", new BigDecimal("8500000"), "FAILED", "ICE_CLEAR_GATEWAY_TIMEOUT"));
            }
        }
        repository.saveTrades(b3, b3Trades);
    }
}
