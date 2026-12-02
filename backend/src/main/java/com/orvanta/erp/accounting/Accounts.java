package com.orvanta.erp.accounting;

/** System account codes used by automatic postings. */
public final class Accounts {
    public static final String CASH = "1000";
    public static final String BANK = "1010";
    public static final String AR = "1100";
    public static final String INVENTORY = "1300";
    public static final String AP = "2000";
    public static final String TAX_PAYABLE = "2100";
    public static final String PAYROLL_WITHHOLDINGS = "2200";
    public static final String CAPITAL = "3000";
    public static final String RETAINED_EARNINGS = "3100";
    public static final String SALES = "4000";
    public static final String SALES_RETURNS = "4100";
    public static final String COGS = "5000";
    public static final String INVENTORY_ADJUSTMENTS = "5100";
    public static final String SALARIES = "6300";
    public static final String CASH_OVER_SHORT = "6950";

    private Accounts() {
    }

    /** Cash account to use for a payment method. */
    public static String forMethod(PaymentMethod method) {
        return method == PaymentMethod.CASH ? CASH : BANK;
    }
}
