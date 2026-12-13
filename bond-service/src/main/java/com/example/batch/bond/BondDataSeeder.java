package com.example.batch.bond;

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
 * Seeds realistic Fixed Income Bond batch and trade scenarios for demo and verification.
 */
@Component
public class BondDataSeeder implements BatchDataSeeder {

    @Override
    public void seed(ConcurrentHashMapBatchRepository repository, String productName) {
        Instant now = Instant.now();

        // 1. Completed BOND_EOD_PRICING with 35 trades (tests payload bounding)
        String b1 = "BOND-BATCH-2026-001";
        repository.saveJob(new BatchJob(
                b1, productName, "BOND_EOD_PRICING", BatchStatus.COMPLETED,
                now.minus(4, ChronoUnit.HOURS), now.minus(225, ChronoUnit.MINUTES),
                35, 0, null, "All 35 Treasury and Corporate bond positions priced cleanly"
        ));
        List<TradeRecord> b1Trades = new ArrayList<>();
        for (int i = 1; i <= 35; i++) {
            b1Trades.add(new TradeRecord(
                    "BOND-TRD-10" + String.format("%02d", i), b1,
                    i % 2 == 0 ? "UST-10Y-4.25-2035" : "CORP-AAPL-5.10-2031",
                    new BigDecimal(1_000_000 + (i * 50_000L)),
                    "PROCESSED", null
            ));
        }
        repository.saveTrades(b1, b1Trades);

        // 2. Completed BOND_COUPON_RECON
        String b2 = "BOND-BATCH-2026-002";
        repository.saveJob(new BatchJob(
                b2, productName, "BOND_COUPON_RECON", BatchStatus.COMPLETED,
                now.minus(2, ChronoUnit.HOURS), now.minus(110, ChronoUnit.MINUTES),
                12, 0, null, "12/12 bond coupon accruals reconciled against Euroclear"
        ));
        List<TradeRecord> b2Trades = new ArrayList<>();
        for (int i = 1; i <= 12; i++) {
            b2Trades.add(new TradeRecord(
                    "BOND-TRD-20" + String.format("%02d", i), b2,
                    "MUNI-NYC-GO-2038",
                    new BigDecimal(2_500_000 + (i * 100_000L)),
                    "PROCESSED", null
            ));
        }
        repository.saveTrades(b2, b2Trades);

        // 3. Running BOND_SETTLEMENT_EXPORT
        String b3 = "BOND-BATCH-2026-003";
        repository.saveJob(new BatchJob(
                b3, productName, "BOND_SETTLEMENT_EXPORT", BatchStatus.RUNNING,
                now.minus(10, ChronoUnit.MINUTES), null,
                20, 0, null, "Exporting DVP bond settlement instructions to Fedwire"
        ));
        List<TradeRecord> b3Trades = new ArrayList<>();
        for (int i = 1; i <= 20; i++) {
            b3Trades.add(new TradeRecord(
                    "BOND-TRD-30" + String.format("%02d", i), b3,
                    "UST-2Y-NOTE-2028",
                    new BigDecimal(5_000_000),
                    i <= 14 ? "PROCESSED" : "PENDING", null
            ));
        }
        repository.saveTrades(b3, b3Trades);

        // 4. Failed BOND_EOD_PRICING (missing yield curve)
        String b4 = "BOND-BATCH-2026-004";
        repository.saveJob(new BatchJob(
                b4, productName, "BOND_EOD_PRICING", BatchStatus.FAILED,
                now.minus(45, ChronoUnit.MINUTES), now.minus(42, ChronoUnit.MINUTES),
                15, 6, "ERR_MISSING_YIELD_CURVE",
                "Missing USD-TREASURY-PAR and EUR-BUND-ZERO yield curves from Bloomberg feed"
        ));
        List<TradeRecord> b4Trades = new ArrayList<>();
        for (int i = 1; i <= 15; i++) {
            if (i <= 9) {
                b4Trades.add(new TradeRecord("BOND-TRD-40" + String.format("%02d", i), b4, "UST-5Y-NOTE-2030", new BigDecimal("750000"), "PROCESSED", null));
            } else if (i <= 13) {
                b4Trades.add(new TradeRecord("BOND-TRD-40" + String.format("%02d", i), b4, "UST-30Y-BOND-2055", new BigDecimal("4200000"), "FAILED", "MISSING_USD_TREASURY_CURVE"));
            } else {
                b4Trades.add(new TradeRecord("BOND-TRD-40" + String.format("%02d", i), b4, "DE-BUND-10Y-2036", new BigDecimal("3100000"), "FAILED", "MISSING_EUR_BUND_CURVE"));
            }
        }
        repository.saveTrades(b4, b4Trades);

        // 5. Partial Failure BOND_COUPON_RECON (invalid ISIN / counterparty)
        String b5 = "BOND-BATCH-2026-005";
        repository.saveJob(new BatchJob(
                b5, productName, "BOND_COUPON_RECON", BatchStatus.PARTIAL_FAILURE,
                now.minus(25, ChronoUnit.MINUTES), now.minus(22, ChronoUnit.MINUTES),
                18, 3, "ERR_INVALID_COUNTERPARTY",
                "Counterparty LEI validation failed for 3 high-yield corporate bond trades"
        ));
        List<TradeRecord> b5Trades = new ArrayList<>();
        for (int i = 1; i <= 18; i++) {
            if (i <= 15) {
                b5Trades.add(new TradeRecord("BOND-TRD-50" + String.format("%02d", i), b5, "CORP-MSFT-4.50-2034", new BigDecimal("1800000"), "PROCESSED", null));
            } else {
                b5Trades.add(new TradeRecord("BOND-TRD-50" + String.format("%02d", i), b5, "HY-FORD-6.80-2032", new BigDecimal("6500000"), "FAILED", "INVALID_COUNTERPARTY_LEI"));
            }
        }
        repository.saveTrades(b5, b5Trades);
    }
}
