package com.orvanta.erp.flows;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.accounting.ReportService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.inventory.*;
import com.orvanta.erp.inventory.InventoryService.StockRef;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.sales.*;
import com.orvanta.erp.sales.SalesDtos.*;
import com.orvanta.erp.support.IntegrationTest;
import com.orvanta.erp.support.TestData;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.support.TransactionTemplate;

@WithMockUser(username = "admin", roles = "ADMIN")
class OrderToCashIT extends IntegrationTest {
    @Autowired SalesService sales;
    @Autowired InventoryService inventory;
    @Autowired StockLevelRepository levels;
    @Autowired ReportService reports;
    @Autowired InvoiceRepository invoices;
    @Autowired TestData data;
    @Autowired TransactionTemplate tx;

    @Test
    void fullCycleKeepsStockAndLedgerConsistent() {
        Warehouse wh = data.warehouse();
        Product p = data.product("60.00", "100.00", "10", data.supplier());
        Customer c = data.customer(BigDecimal.ZERO);
        tx.executeWithoutResult(s -> inventory.receive(p, wh, 50, new BigDecimal("60.00"), MovementType.OPENING,
                new StockRef("TEST", "OPEN", LocalDate.now(), null)));

        Long orderId = tx.execute(s -> sales.create(new SalesOrderRequest(c.getId(), wh.getId(), null, null, null,
                List.of(new LineRequest(p.getId(), 10, new BigDecimal("100.00"), new BigDecimal("5"))))).getId());
        SalesOrder confirmed = tx.execute(s -> sales.confirm(orderId));
        // 10 x 100 = 1000, -5% = 950, +10% tax = 1045
        assertThat(confirmed.getTotal()).isEqualByComparingTo("1045.00");

        tx.executeWithoutResult(s -> sales.deliver(orderId, LocalDate.now()));
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(40);

        Invoice inv = tx.execute(s -> sales.invoice(orderId, LocalDate.now()));
        assertThat(inv.getTotal()).isEqualByComparingTo("1045.00");
        assertThat(inv.getDueDate()).isEqualTo(LocalDate.now().plusDays(30));

        tx.executeWithoutResult(s -> sales.recordPayment(inv.getId(), new PaymentRequest(new BigDecimal("500"), PaymentMethod.CASH, null, null)));
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> sales.recordPayment(inv.getId(),
                new PaymentRequest(new BigDecimal("9999"), PaymentMethod.CASH, null, null))))
                .isInstanceOf(BusinessException.class).hasMessageContaining("exceeds");

        // Return 2 units: restocks and credits 2 x 95 x 1.10 = 209
        tx.executeWithoutResult(s -> sales.createReturn(inv.getId(), new ReturnRequest("Damaged", null,
                List.of(new ReturnLineRequest(p.getId(), 2)))));
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(42);
        Invoice after = invoices.findById(inv.getId()).orElseThrow();
        assertThat(after.getAmountCredited()).isEqualByComparingTo("209.00");
        assertThat(after.balance()).isEqualByComparingTo("336.00");
        assertThat(after.getStatus()).isEqualTo(InvoiceStatus.PARTIALLY_PAID);

        assertThat(reports.trialBalance(LocalDate.now()).balanced()).isTrue();
        assertThat(reports.balanceSheet(LocalDate.now()).balanced()).isTrue();
    }

    @Test
    void cannotConfirmWithoutStockOrSkipStatuses() {
        Warehouse wh = data.warehouse();
        Product p = data.product("10.00", "20.00", "0", data.supplier());
        Customer c = data.customer(BigDecimal.ZERO);
        Long orderId = tx.execute(s -> sales.create(new SalesOrderRequest(c.getId(), wh.getId(), null, null, null,
                List.of(new LineRequest(p.getId(), 3, new BigDecimal("20"), null)))).getId());
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> sales.deliver(orderId, LocalDate.now())))
                .isInstanceOf(BusinessException.class).hasMessageContaining("cannot be delivered");
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> sales.confirm(orderId)))
                .isInstanceOf(BusinessException.class).hasMessageContaining("Insufficient stock");
    }
}
