package com.orvanta.erp.common;

/** A rule of the business was violated (e.g. not enough stock, invalid status transition). */
public class BusinessException extends RuntimeException {
    public BusinessException(String message) {
        super(message);
    }
}
