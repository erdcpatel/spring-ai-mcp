package com.example.batch.loan;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Commercial Loan service intentionally omitting common-batch-ai-starter and @EnableBatchAi
 * to demonstrate zero AI/MCP impact on non-opted-in microservices.
 */
@SpringBootApplication
public class LoanApplication {

    public static void main(String[] args) {
        SpringApplication.run(LoanApplication.class, args);
    }
}
