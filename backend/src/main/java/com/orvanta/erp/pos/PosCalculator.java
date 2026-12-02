package com.orvanta.erp.pos;

import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Money;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/**
 * Pure till maths (no I/O, unit tested). Prices are tax exclusive. Order of operations:
 * line discount % → cart discount + loyalty redemption spread pro-rata over line nets → tax per line on the final net.
 * The terminal mirrors this exactly, so the total the cashier sees is the total the server books.
 */
public final class PosCalculator {
    private PosCalculator() {
    }

    public record LineInput(BigDecimal unitPrice, int quantity, BigDecimal discountPct, BigDecimal taxRate) {
    }

    public record LineResult(BigDecimal gross, BigDecimal lineDiscount, BigDecimal net, BigDecimal tax, BigDecimal total) {
    }

    public record Totals(List<LineResult> lines, BigDecimal gross, BigDecimal lineDiscount, BigDecimal cartDiscount,
                         BigDecimal loyaltyDiscount, BigDecimal net, BigDecimal tax, BigDecimal total) {
    }

    public static Totals price(List<LineInput> inputs, BigDecimal cartDiscount, BigDecimal loyaltyDiscount) {
        if (inputs.isEmpty()) {
            throw new BusinessException("The cart is empty");
        }
        BigDecimal cart = Money.round(Money.nz(cartDiscount));
        BigDecimal loyalty = Money.round(Money.nz(loyaltyDiscount));
        if (cart.signum() < 0 || loyalty.signum() < 0) {
            throw new BusinessException("Discounts cannot be negative");
        }
        List<BigDecimal> gross = new ArrayList<>();
        List<BigDecimal> lineDisc = new ArrayList<>();
        List<BigDecimal> afterLine = new ArrayList<>();
        BigDecimal sumAfterLine = BigDecimal.ZERO;
        for (LineInput in : inputs) {
            if (in.quantity() <= 0) {
                throw new BusinessException("Quantity must be at least 1");
            }
            if (in.unitPrice() == null || in.unitPrice().signum() < 0) {
                throw new BusinessException("Price cannot be negative");
            }
            BigDecimal pct = Money.nz(in.discountPct());
            if (pct.signum() < 0 || pct.compareTo(Money.HUNDRED) > 0) {
                throw new BusinessException("Line discount must be between 0 and 100%");
            }
            BigDecimal g = Money.round(in.unitPrice().multiply(BigDecimal.valueOf(in.quantity())));
            BigDecimal d = Money.round(g.multiply(pct).divide(Money.HUNDRED, 6, RoundingMode.HALF_UP));
            gross.add(g);
            lineDisc.add(d);
            afterLine.add(g.subtract(d));
            sumAfterLine = sumAfterLine.add(g.subtract(d));
        }
        BigDecimal spread = cart.add(loyalty);
        if (spread.compareTo(sumAfterLine) > 0) {
            throw new BusinessException("Discounts (%s) cannot exceed the cart value (%s)".formatted(spread, sumAfterLine));
        }
        List<LineResult> results = new ArrayList<>();
        BigDecimal allocated = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        for (int i = 0; i < inputs.size(); i++) {
            BigDecimal share;
            if (i == inputs.size() - 1) {
                share = spread.subtract(allocated);
            } else {
                share = sumAfterLine.signum() == 0 ? BigDecimal.ZERO
                        : Money.round(spread.multiply(afterLine.get(i)).divide(sumAfterLine, 6, RoundingMode.HALF_UP));
            }
            allocated = allocated.add(share);
            BigDecimal lineNet = afterLine.get(i).subtract(share);
            BigDecimal lineTax = Money.pct(lineNet, Money.nz(inputs.get(i).taxRate()));
            results.add(new LineResult(gross.get(i), lineDisc.get(i), lineNet, lineTax, lineNet.add(lineTax)));
            net = net.add(lineNet);
            tax = tax.add(lineTax);
        }
        BigDecimal g = gross.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal ld = lineDisc.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Totals(results, g, ld, cart, loyalty, net, tax, net.add(tax));
    }

    /** Loyalty: one point per full 100 of the paid total. */
    public static int pointsEarned(BigDecimal total) {
        return total.signum() <= 0 ? 0 : total.divide(Money.HUNDRED, 0, RoundingMode.DOWN).intValue();
    }
}
