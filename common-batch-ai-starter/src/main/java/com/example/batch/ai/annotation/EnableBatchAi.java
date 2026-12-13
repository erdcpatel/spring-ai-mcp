package com.example.batch.ai.annotation;

import com.example.batch.ai.config.BatchAiAutoConfiguration;
import org.springframework.context.annotation.Import;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Compile-time opt-in gate for exposing common-batch-lib capabilities as a
 * Stateless Spring AI MCP server.
 *
 * <p>Even when present, runtime activation still requires {@code batch.ai.enabled=true}
 * (default true), and write tools require {@code batch.ai.allow-writes=true}.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@Import(BatchAiAutoConfiguration.class)
public @interface EnableBatchAi {
}
