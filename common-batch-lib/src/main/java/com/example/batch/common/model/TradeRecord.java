package com.example.batch.common.model;

import java.math.BigDecimal;

/**
 * Individual trade record processed as part of a batch job.
 */
public record TradeRecord(
        String tradeId,
        String batchId,
        String instrument,
        BigDecimal notional,
        String status,
        String failureReason
) {
}
