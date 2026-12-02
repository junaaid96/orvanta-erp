package com.orvanta.erp.pos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.pos.PosCalculator.LineInput;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class PosCalculatorTest {
    private static LineInput line(String price, int qty, String disc, String tax) {
        return new LineInput(new BigDecimal(price), qty, new BigDecimal(disc), new BigDecimal(tax));
    }

    @Test
    void lineThenCartDiscountThenTax() {
        var t = PosCalculator.price(List.of(line("100", 3, "10", "10")), new BigDecimal("20"), BigDecimal.ZERO);
        assertThat(t.gross()).isEqualByComparingTo("300");
        assertThat(t.lineDiscount()).isEqualByComparingTo("30");
        assertThat(t.net()).isEqualByComparingTo("250");
        assertThat(t.tax()).isEqualByComparingTo("25");
        assertThat(t.total()).isEqualByComparingTo("275");
    }

    @Test
    void cartDiscountIsSpreadProRataAndAddsUpExactly() {
        var t = PosCalculator.price(List.of(line("10", 1, "0", "0"), line("20", 1, "0", "15"), line("70", 1, "0", "5")),
                new BigDecimal("10"), new BigDecimal("0.01"));
        BigDecimal sumNet = t.lines().stream().map(PosCalculator.LineResult::net).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sumNet).isEqualByComparingTo("89.99");
        assertThat(t.lines().get(0).net()).isEqualByComparingTo("9.00");
        assertThat(t.lines().get(1).net()).isEqualByComparingTo("18.00");
        assertThat(t.lines().get(1).tax()).isEqualByComparingTo("2.70");
        assertThat(t.total()).isEqualByComparingTo(t.net().add(t.tax()));
    }

    @Test
    void rejectsBadInput() {
        assertThatThrownBy(() -> PosCalculator.price(List.of(), null, null)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> PosCalculator.price(List.of(line("10", 1, "120", "0")), null, null)).hasMessageContaining("between 0 and 100");
        assertThatThrownBy(() -> PosCalculator.price(List.of(line("10", 1, "0", "0")), new BigDecimal("11"), null)).hasMessageContaining("exceed");
    }

    @Test
    void loyaltyPointsPerHundred() {
        assertThat(PosCalculator.pointsEarned(new BigDecimal("275"))).isEqualTo(2);
        assertThat(PosCalculator.pointsEarned(new BigDecimal("99.99"))).isZero();
    }
}
