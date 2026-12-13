package com.example.batch.cds;

import com.example.batch.ai.annotation.EnableBatchAi;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@EnableBatchAi
public class CdsApplication {

    public static void main(String[] args) {
        SpringApplication.run(CdsApplication.class, args);
    }
}
