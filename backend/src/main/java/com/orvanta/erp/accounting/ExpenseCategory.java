package com.orvanta.erp.accounting;

public enum ExpenseCategory {
    RENT("6100", "Rent & lease"),
    UTILITIES("6200", "Utilities"),
    SALARIES("6300", "Salaries & wages"),
    MARKETING("6400", "Marketing"),
    OFFICE_SUPPLIES("6500", "Office supplies"),
    TRAVEL("6600", "Travel"),
    SOFTWARE("6700", "Software & subscriptions"),
    MAINTENANCE("6800", "Repairs & maintenance"),
    OTHER("6900", "Other");

    public final String accountCode;
    public final String label;

    ExpenseCategory(String accountCode, String label) {
        this.accountCode = accountCode;
        this.label = label;
    }
}
