package com.example.batch.common.web;

import com.example.batch.common.service.BatchNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Translates common-batch-lib exceptions into standard HTTP ProblemDetail responses.
 */
@RestControllerAdvice(assignableTypes = BatchController.class)
public class BatchExceptionHandler {

    @ExceptionHandler(BatchNotFoundException.class)
    public ProblemDetail handleNotFound(BatchNotFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail handleBadRequest(IllegalArgumentException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
    }
}
