package com.example.batch.ai.config;

import com.example.batch.ai.annotation.EnableBatchAi;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Bridges the dual-gate (@EnableBatchAi + batch.ai.enabled) to Spring AI's MCP server
 * auto-configuration and sets Stateless MCP defaults.
 */
public class BatchAiEnvironmentPostProcessor implements EnvironmentPostProcessor {

    private static final String OVERRIDE_SOURCE = "batchAiDualGateOverrides";
    private static final String DEFAULTS_SOURCE = "batchAiMcpDefaults";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        boolean annotationPresent = application.getAllSources().stream()
                .filter(Class.class::isInstance)
                .map(Class.class::cast)
                .anyMatch(clazz -> AnnotatedElementUtils.hasAnnotation(clazz, EnableBatchAi.class));

        boolean runtimeEnabled = Boolean.parseBoolean(
                environment.getProperty("batch.ai.enabled", "true"));

        boolean effectiveEnabled = annotationPresent && runtimeEnabled;

        Map<String, Object> overrides = new LinkedHashMap<>();
        overrides.put("spring.ai.mcp.server.enabled", Boolean.toString(effectiveEnabled));
        environment.getPropertySources().addFirst(new MapPropertySource(OVERRIDE_SOURCE, overrides));

        String productName = environment.getProperty("batch.product.name", "DEFAULT_PRODUCT");
        Map<String, Object> defaults = new LinkedHashMap<>();
        defaults.put("spring.ai.mcp.server.protocol", "STATELESS");
        defaults.put("spring.ai.mcp.server.type", "SYNC");
        defaults.put("spring.ai.mcp.server.name", "batch-mcp-" + productName);
        environment.getPropertySources().addLast(new MapPropertySource(DEFAULTS_SOURCE, defaults));
    }
}
