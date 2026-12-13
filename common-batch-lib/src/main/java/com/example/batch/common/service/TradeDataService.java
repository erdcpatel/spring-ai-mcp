package com.example.batch.common.service;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.TradeDataSummary;
import com.example.batch.common.model.TradeRecord;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Provides full trade data downloads (REST) and bounded trade summaries (REST & MCP).
 */
public class TradeDataService {

    private final ConcurrentHashMapBatchRepository repository;
    private final BatchService batchService;

    public TradeDataService(ConcurrentHashMapBatchRepository repository, BatchService batchService) {
        this.repository = repository;
        this.batchService = batchService;
    }

    public String downloadTradeDataCsv(String batchId) {
        batchService.getBatchStatus(batchId);
        List<TradeRecord> trades = repository.findTradesByBatchId(batchId);

        StringBuilder csv = new StringBuilder("tradeId,batchId,instrument,notional,status,failureReason\n");
        for (TradeRecord trade : trades) {
            csv.append(escapeCsv(trade.tradeId())).append(',')
                    .append(escapeCsv(trade.batchId())).append(',')
                    .append(escapeCsv(trade.instrument())).append(',')
                    .append(trade.notional() != null ? trade.notional().toPlainString() : "").append(',')
                    .append(escapeCsv(trade.status())).append(',')
                    .append(escapeCsv(trade.failureReason() != null ? trade.failureReason() : ""))
                    .append('\n');
        }
        return csv.toString();
    }

    public List<TradeRecord> downloadTradeDataJson(String batchId) {
        batchService.getBatchStatus(batchId);
        return repository.findTradesByBatchId(batchId);
    }

    public TradeDataSummary getTradeSummary(String batchId, int limit) {
        BatchJob job = batchService.getBatchStatus(batchId);
        List<TradeRecord> allTrades = repository.findTradesByBatchId(batchId);

        int boundedLimit = Math.max(1, limit);
        List<TradeRecord> sample = allTrades.stream().limit(boundedLimit).toList();
        int failedCount = (int) allTrades.stream()
                .filter(trade -> !"PROCESSED".equalsIgnoreCase(trade.status()))
                .count();
        Map<String, Long> statusCounts = allTrades.stream()
                .collect(Collectors.groupingBy(TradeRecord::status, Collectors.counting()));

        return new TradeDataSummary(
                job.batchId(),
                job.productName(),
                allTrades.size(),
                failedCount,
                statusCounts,
                sample,
                allTrades.size() > boundedLimit,
                "/api/batches/" + batchId + "/trades/download"
        );
    }

    private static String escapeCsv(String value) {
        if (value == null) {
            return "";
        }
        if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }
}
