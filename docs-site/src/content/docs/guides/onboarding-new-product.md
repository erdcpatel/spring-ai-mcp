---
title: Onboarding a New Product Service
description: Step-by-step checklist to connect any of your 15–20 Spring Boot services to common-batch-lib and common-batch-ai-starter.
---

## 1. Add Dependencies to Your Service's `pom.xml`

```xml
<dependency>
    <groupId>com.example.batch</groupId>
    <artifactId>common-batch-lib</artifactId>
    <version>0.1.0-SNAPSHOT</version>
</dependency>

<!-- Optional: include only if this service should expose MCP -->
<dependency>
    <groupId>com.example.batch</groupId>
    <artifactId>common-batch-ai-starter</artifactId>
    <version>0.1.0-SNAPSHOT</version>
</dependency>
```

## 2. Configure `application.yml`

```yaml
batch:
  product:
    name: LOAN
    supported-types:
      - LOAN_ACCRUAL
      - LOAN_SYNDICATION_RECON
  ai:
    enabled: ${BATCH_AI_ENABLED:true}
    allow-writes: ${BATCH_AI_ALLOW_WRITES:false}   # false in Prod, true in Dev/UAT
    max-trade-rows: 25
    instance-id: ${HOSTNAME:loan-service-local}
```

## 3. Opt In with `@EnableBatchAi`

```java
@SpringBootApplication
@EnableBatchAi
public class LoanApplication {
    public static void main(String[] args) {
        SpringApplication.run(LoanApplication.class, args);
    }
}
```

## 4. Supply Product Data (`BatchDataSeeder`)

Implement `BatchDataSeeder` as a `@Component` (or wire your real persistence layer) so `common-batch-lib` serves product-specific batches and trades.
