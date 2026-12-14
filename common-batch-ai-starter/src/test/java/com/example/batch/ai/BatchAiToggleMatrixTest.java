package com.example.batch.ai;

import com.example.batch.ai.annotation.EnableBatchAi;
import com.example.batch.ai.mcp.BatchMcpPrompts;
import com.example.batch.ai.mcp.BatchMcpResources;
import com.example.batch.ai.mcp.BatchReadMcpTools;
import com.example.batch.ai.mcp.BatchWriteMcpTools;
import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies all four states of the dual-gate (@EnableBatchAi + batch.ai.enabled)
 * and the read/write flag (batch.ai.allow-writes).
 */
class BatchAiToggleMatrixTest {

    @SpringBootApplication
    static class AppWithoutAnnotation {
    }

    @SpringBootApplication
    @EnableBatchAi
    static class AppWithAnnotation {
    }

    @Test
    void caseA_noAnnotation_disablesMcpToolsAndServer() {
        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(AppWithoutAnnotation.class)
                .web(WebApplicationType.NONE)
                .properties("batch.product.name=TEST_NO_ANN")
                .run()) {
            assertThat(ctx.getBeansOfType(BatchReadMcpTools.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchWriteMcpTools.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchMcpResources.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchMcpPrompts.class)).isEmpty();
            assertThat(ctx.getEnvironment().getProperty("spring.ai.mcp.server.enabled")).isEqualTo("false");
        }
    }

    @Test
    void caseB_annotationPresent_runtimeDisabled_disablesMcpToolsAndServer() {
        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(AppWithAnnotation.class)
                .web(WebApplicationType.NONE)
                .properties(
                        "batch.product.name=TEST_DISABLED",
                        "batch.ai.enabled=false"
                )
                .run()) {
            assertThat(ctx.getBeansOfType(BatchReadMcpTools.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchWriteMcpTools.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchMcpResources.class)).isEmpty();
            assertThat(ctx.getBeansOfType(BatchMcpPrompts.class)).isEmpty();
            assertThat(ctx.getEnvironment().getProperty("spring.ai.mcp.server.enabled")).isEqualTo("false");
        }
    }

    @Test
    void caseC_enabledReadOnly_registersReadToolsOnly() {
        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(AppWithAnnotation.class)
                .web(WebApplicationType.NONE)
                .properties(
                        "batch.product.name=TEST_READONLY",
                        "batch.ai.enabled=true",
                        "batch.ai.allow-writes=false"
                )
                .run()) {
            assertThat(ctx.getBeansOfType(BatchReadMcpTools.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchMcpResources.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchMcpPrompts.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchWriteMcpTools.class)).isEmpty();
            assertThat(ctx.getEnvironment().getProperty("spring.ai.mcp.server.enabled")).isEqualTo("true");
            assertThat(ctx.getEnvironment().getProperty("spring.ai.mcp.server.protocol")).isEqualTo("STATELESS");
            assertThat(ctx.getEnvironment().getProperty("spring.ai.mcp.server.name")).isEqualTo("batch-mcp-TEST_READONLY");
        }
    }

    @Test
    void caseD_enabledReadWrite_registersAllToolsAndExecutesTrigger() {
        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(AppWithAnnotation.class)
                .web(WebApplicationType.NONE)
                .properties(
                        "batch.product.name=TEST_READWRITE",
                        "batch.ai.enabled=true",
                        "batch.ai.allow-writes=true"
                )
                .run()) {
            assertThat(ctx.getBeansOfType(BatchReadMcpTools.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchMcpResources.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchMcpPrompts.class)).hasSize(1);
            assertThat(ctx.getBeansOfType(BatchWriteMcpTools.class)).hasSize(1);

            BatchWriteMcpTools writeTools = ctx.getBean(BatchWriteMcpTools.class);
            var response = writeTools.triggerBatch("EOD_PRICING", "toggle-matrix-test");
            assertThat(response.productName()).isEqualTo("TEST_READWRITE");
            assertThat(response.readOnlyMode()).isFalse();
            assertThat(response.data().batchType()).isEqualTo("EOD_PRICING");
        }
    }
}
