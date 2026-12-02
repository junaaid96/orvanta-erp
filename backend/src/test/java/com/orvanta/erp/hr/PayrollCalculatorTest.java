package com.orvanta.erp.hr;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class PayrollCalculatorTest {
    private final PayrollCalculator calc = new PayrollCalculator();

    @Test
    void splitsGrossAndWithholdsTaxAndProvidentFund() {
        var r = calc.calculate(new BigDecimal("50000"), 0);
        assertThat(r.basic()).isEqualByComparingTo("30000");
        assertThat(r.housing()).isEqualByComparingTo("15000");
        assertThat(r.otherAllowances()).isEqualByComparingTo("5000");
        assertThat(r.incomeTax()).isEqualByComparingTo("1000"); // 5% of (50,000 - 30,000)
        assertThat(r.providentFund()).isEqualByComparingTo("1500"); // 5% of basic
        assertThat(r.net()).isEqualByComparingTo("47500");
        assertThat(r.expense()).isEqualByComparingTo(r.net().add(r.withholdings()));
    }

    @Test
    void progressiveBandsAndUnpaidLeave() {
        var r = calc.calculate(new BigDecimal("90000"), 3);
        assertThat(r.unpaidDeduction()).isEqualByComparingTo("9000");
        // taxable 81,000: 1,500 (band 2) + 2,100 (10% of 21,000)
        assertThat(r.incomeTax()).isEqualByComparingTo("3600");
        assertThat(r.expense()).isEqualByComparingTo(r.net().add(r.withholdings()));
    }

    @Test
    void lowEarnersPayNoTaxAndBooksAlwaysBalance() {
        var low = calc.calculate(new BigDecimal("18000"), 0);
        assertThat(low.incomeTax()).isZero();
        var allUnpaid = calc.calculate(new BigDecimal("18000"), 30);
        assertThat(allUnpaid.net()).isZero();
        assertThat(allUnpaid.expense()).isEqualByComparingTo(allUnpaid.net().add(allUnpaid.withholdings()));
    }
}
