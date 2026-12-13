package com.example.batch.common.web;

import com.example.batch.common.model.BatchJob;
import com.example.batch.common.model.BatchOverview;
import com.example.batch.common.model.BatchResultSummary;
import com.example.batch.common.model.BatchStatus;
import com.example.batch.common.model.BatchTriggerRequest;
import com.example.batch.common.model.FailureDiagnostic;
import com.example.batch.common.model.TradeDataSummary;
import com.example.batch.common.service.BatchService;
import com.example.batch.common.service.ResultService;
import com.example.batch.common.service.TradeDataService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Existing REST endpoints auto-configured by common-batch-lib for every product service.
 */
@RestController
@RequestMapping("/api/batches")
public class BatchController {

    private final BatchService batchService;
    private final TradeDataService tradeDataService;
    private final ResultService resultService;

    public BatchController(
            BatchService batchService,
            TradeDataService tradeDataService,
            ResultService resultService) {
        this.batchService = batchService;
        this.tradeDataService = tradeDataService;
        this.resultService = resultService;
    }

    @PostMapping("/trigger")
    public BatchJob triggerBatch(@RequestBody(required = false) BatchTriggerRequest request) {
        String batchType = request != null ? request.batchType() : null;
        String triggeredBy = request != null ? request.triggeredBy() : "REST_API";
        return batchService.triggerBatch(batchType, triggeredBy);
    }

    @GetMapping
    public List<BatchJob> listBatches(@RequestParam(required = false) BatchStatus status) {
        return batchService.listBatches(status);
    }

    @GetMapping("/overview")
    public BatchOverview getOverview() {
        return batchService.getOverview();
    }

    @GetMapping("/{batchId}")
    public BatchJob getBatchStatus(@PathVariable String batchId) {
        return batchService.getBatchStatus(batchId);
    }

    @GetMapping("/{batchId}/diagnostics")
    public FailureDiagnostic getFailureDiagnostics(
            @PathVariable String batchId,
            @RequestParam(defaultValue = "25") int limit) {
        return batchService.getFailureDiagnostics(batchId, limit);
    }

    @GetMapping("/{batchId}/trades/summary")
    public TradeDataSummary getTradeSummary(
            @PathVariable String batchId,
            @RequestParam(defaultValue = "25") int limit) {
        return tradeDataService.getTradeSummary(batchId, limit);
    }

    @GetMapping("/{batchId}/trades/download")
    public ResponseEntity<?> downloadTrades(
            @PathVariable String batchId,
            @RequestParam(defaultValue = "csv") String format) {
        if ("json".equalsIgnoreCase(format)) {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(tradeDataService.downloadTradeDataJson(batchId));
        }
        String csv = tradeDataService.downloadTradeDataCsv(batchId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + batchId + "-trades.csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv);
    }

    @GetMapping("/{batchId}/results/summary")
    public BatchResultSummary getResultSummary(@PathVariable String batchId) {
        return resultService.getResultSummary(batchId);
    }

    @GetMapping("/{batchId}/results/download")
    public ResponseEntity<String> downloadResult(@PathVariable String batchId) {
        String payload = resultService.downloadBatchResult(batchId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + batchId + "-result.txt\"")
                .contentType(MediaType.TEXT_PLAIN)
                .body(payload);
    }
}
