package com.example.batch.bond;

import com.example.batch.ai.annotation.EnableBatchAi;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@EnableBatchAi
public class BondApplication {

    public static void main(String[] args) {
        SpringApplication.run(BondApplication.class, args);
    }
}
