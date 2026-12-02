package com.orvanta.erp.accounting;

public enum AccountType {
    ASSET(true), LIABILITY(false), EQUITY(false), REVENUE(false), EXPENSE(true);

    /** Whether the account's normal balance is a debit. */
    public final boolean debitNormal;

    AccountType(boolean debitNormal) {
        this.debitNormal = debitNormal;
    }
}
