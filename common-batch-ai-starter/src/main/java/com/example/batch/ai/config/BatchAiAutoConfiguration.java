package com.example.batch.ai.config;

import com.example.batch.ai.annotation.EnableBatchAi;
import com.example.batch.ai.mcp.BatchMcpPrompts;
import com.example.batch.ai.mcp.BatchMcpResources;
import com.example.batch.ai.mcp.BatchReadMcpTools;
import com.example.batch.ai.mcp.BatchWriteMcpTools;
import com.example.batch.common.service.BatchProperties;
import com.example.batch.common.service.BatchService;
import com.example.batch.common.service.ResultService;
import com.example.batch.common.service.TradeDataService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registers Stateless MCP tools, resources, and prompts when @EnableBatchAi is present
 * and batch.ai.enabled=true.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(BatchAiProperties.class)
@ConditionalOnBean(annotation = EnableBatchAi.class)
@ConditionalOnProperty(prefix = "batch.ai", name = "enabled", havingValue = "true", matchIfMissing = true)
public class BatchAiAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public BatchReadMcpTools batchReadMcpTools(
            BatchService batchService,
            TradeDataService tradeDataService,
            ResultService resultService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        return new BatchReadMcpTools(batchService, tradeDataService, resultService, batchProperties, aiProperties);
    }

    @Bean
    @ConditionalOnMissingBean
    public BatchMcpResources batchMcpResources(
            BatchService batchService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        return new BatchMcpResources(batchService, batchProperties, aiProperties);
    }

    @Bean
    @ConditionalOnMissingBean
    public BatchMcpPrompts batchMcpPrompts(
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        return new BatchMcpPrompts(batchProperties, aiProperties);
    }

    @Bean
    @ConditionalOnMissingBean
    @ConditionalOnProperty(prefix = "batch.ai", name = "allow-writes", havingValue = "true")
    public BatchWriteMcpTools batchWriteMcpTools(
            BatchService batchService,
            BatchProperties batchProperties,
            BatchAiProperties aiProperties) {
        return new BatchWriteMcpTools(batchService, batchProperties, aiProperties);
    }
}
