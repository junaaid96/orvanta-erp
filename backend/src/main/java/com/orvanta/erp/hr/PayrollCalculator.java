package com.orvanta.erp.hr;

import com.orvanta.erp.common.Money;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

/**
 * Pure payroll maths (no I/O) so it is trivially unit-testable.
 * <ul>
 *   <li>Gross salary split: 60% basic, 30% housing, 10% other allowances.</li>
 *   <li>Unpaid leave: gross / 30 per day.</li>
 *   <li>Income tax withholding (monthly, simplified progressive): 0% up to 30,000; 5% of 30,000–60,000;
 *       10% above 60,000.</li>
 *   <li>Provident fund: 5% of basic.</li>
 * </ul>
 */
@Component
public class PayrollCalculator {
    static final BigDecimal TAX_FREE = new BigDecimal("30000");
    static final BigDecimal BAND_TWO = new BigDecimal("60000");
    static final BigDecimal THIRTY = BigDecimal.valueOf(30);

    public record Result(BigDecimal basic, BigDecimal housing, BigDecimal otherAllowances, BigDecimal gross, int unpaidDays,
                         BigDecimal unpaidDeduction, BigDecimal incomeTax, BigDecimal providentFund, BigDecimal net) {
        public BigDecimal withholdings() {
            return incomeTax.add(providentFund);
        }

        /** Salary expense recognised for the period (gross minus unpaid leave). */
        public BigDecimal expense() {
            return gross.subtract(unpaidDeduction);
        }
    }

    public Result calculate(BigDecimal monthlyGross, int unpaidDays) {
        BigDecimal gross = Money.round(monthlyGross);
        BigDecimal basic = Money.pct(gross, BigDecimal.valueOf(60));
        BigDecimal housing = Money.pct(gross, BigDecimal.valueOf(30));
        BigDecimal other = gross.subtract(basic).subtract(housing);
        int days = Math.max(0, Math.min(unpaidDays, 30));
        BigDecimal unpaid = Money.round(gross.divide(THIRTY, 6, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(days)));
        BigDecimal taxable = gross.subtract(unpaid);
        BigDecimal tax = Money.round(tax(taxable));
        BigDecimal pf = days >= 30 ? BigDecimal.ZERO.setScale(2) : Money.pct(basic, BigDecimal.valueOf(5));
        BigDecimal net = taxable.subtract(tax).subtract(pf).max(BigDecimal.ZERO.setScale(2));
        // keep the books balanced if withholdings would exceed pay (extreme unpaid leave)
        if (net.signum() == 0) {
            pf = taxable.subtract(tax).max(BigDecimal.ZERO.setScale(2));
        }
        return new Result(basic, housing, other, gross, days, unpaid, tax, pf, net);
    }

    static BigDecimal tax(BigDecimal taxable) {
        if (taxable.compareTo(TAX_FREE) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal band2 = taxable.min(BAND_TWO).subtract(TAX_FREE).multiply(new BigDecimal("0.05"));
        BigDecimal band3 = taxable.compareTo(BAND_TWO) > 0 ? taxable.subtract(BAND_TWO).multiply(new BigDecimal("0.10")) : BigDecimal.ZERO;
        return band2.add(band3);
    }
}
