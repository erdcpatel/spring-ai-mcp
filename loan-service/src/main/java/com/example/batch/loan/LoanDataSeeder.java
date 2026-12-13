package com.example.batch.loan;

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
 * Seeds Commercial Loan batch scenarios (REST & Swagger active, MCP disabled).
 */
@Component
public class LoanDataSeeder implements BatchDataSeeder {

    @Override
    public void seed(ConcurrentHashMapBatchRepository repository, String productName) {
        Instant now = Instant.now();

        String b1 = "LOAN-BATCH-2026-201";
        repository.saveJob(new BatchJob(
                b1, productName, "LOAN_ACCRUAL", BatchStatus.COMPLETED,
                now.minus(2, ChronoUnit.HOURS), now.minus(115, ChronoUnit.MINUTES),
                8, 0, null, "Daily SOFR syndicated loan interest accruals completed"
        ));
        List<TradeRecord> b1Trades = new ArrayList<>();
        for (int i = 1; i <= 8; i++) {
            b1Trades.add(new TradeRecord(
                    "LOAN-TRD-10" + i, b1,
                    "SYND-TLB-FACILITY-" + i,
                    new BigDecimal(12_000_000 + (i * 500_000L)),
                    "PROCESSED", null
            ));
        }
        repository.saveTrades(b1, b1Trades);

        String b2 = "LOAN-BATCH-2026-202";
        repository.saveJob(new BatchJob(
                b2, productName, "LOAN_SYNDICATION_RECON", BatchStatus.FAILED,
                now.minus(35, ChronoUnit.MINUTES), now.minus(33, ChronoUnit.MINUTES),
                6, 2, "ERR_AGENT_BANK_MISMATCH",
                "Syndication agent bank position mismatch on 2 revolver facilities"
        ));
        List<TradeRecord> b2Trades = new ArrayList<>();
        for (int i = 1; i <= 6; i++) {
            b2Trades.add(new TradeRecord(
                    "LOAN-TRD-20" + i, b2,
                    "RCF-CORP-FACILITY-" + i,
                    new BigDecimal("25000000"),
                    i <= 4 ? "PROCESSED" : "FAILED",
                    i <= 4 ? null : "AGENT_BANK_BALANCE_MISMATCH"
            ));
        }
        repository.saveTrades(b2, b2Trades);
    }
}
