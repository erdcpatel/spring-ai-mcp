package com.example.batch.common.config;

import com.example.batch.common.repository.BatchDataSeeder;
import com.example.batch.common.repository.ConcurrentHashMapBatchRepository;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import com.example.batch.common.service.ResultService;
import com.example.batch.common.service.TradeDataService;
import com.example.batch.common.web.BatchController;
import com.example.batch.common.web.BatchExceptionHandler;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;

/**
 * Auto-configuration for common-batch-lib. Registers repository, core services,
 * auto-configured REST endpoints, and runs any product-supplied BatchDataSeeder beans.
 */
@AutoConfiguration
@EnableConfigurationProperties(BatchProperties.class)
public class BatchLibAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public ConcurrentHashMapBatchRepository concurrentHashMapBatchRepository() {
        return new ConcurrentHashMapBatchRepository();
    }

    @Bean
    @ConditionalOnMissingBean
    public BatchService batchService(
            ConcurrentHashMapBatchRepository repository,
            BatchProperties properties) {
        return new BatchService(repository, properties);
    }

    @Bean
    @ConditionalOnMissingBean
    public TradeDataService tradeDataService(
            ConcurrentHashMapBatchRepository repository,
            BatchService batchService) {
        return new TradeDataService(repository, batchService);
    }

    @Bean
    @ConditionalOnMissingBean
    public ResultService resultService(
            ConcurrentHashMapBatchRepository repository,
            BatchService batchService) {
        return new ResultService(repository, batchService);
    }

    @Bean
    @ConditionalOnMissingBean
    public BatchController batchController(
            BatchService batchService,
            TradeDataService tradeDataService,
            ResultService resultService) {
        return new BatchController(batchService, tradeDataService, resultService);
    }

    @Bean
    @ConditionalOnMissingBean
    public BatchExceptionHandler batchExceptionHandler() {
        return new BatchExceptionHandler();
    }

    @Bean
    public ApplicationRunner batchDataSeederRunner(
            ObjectProvider<BatchDataSeeder> seeders,
            ConcurrentHashMapBatchRepository repository,
            BatchProperties properties) {
        return args -> seeders.orderedStream()
                .forEach(seeder -> seeder.seed(repository, properties.name()));
    }
}
