package com.orvanta.erp.flows;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.accounting.ReportService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.inventory.Product;
import com.orvanta.erp.inventory.ProductRepository;
import com.orvanta.erp.inventory.StockLevelRepository;
import com.orvanta.erp.inventory.Warehouse;
import com.orvanta.erp.partners.Supplier;
import com.orvanta.erp.purchasing.PurchaseOrder;
import com.orvanta.erp.purchasing.PurchaseOrderStatus;
import com.orvanta.erp.purchasing.PurchasingDtos.*;
import com.orvanta.erp.purchasing.PurchasingService;
import com.orvanta.erp.support.IntegrationTest;
import com.orvanta.erp.support.TestData;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionTemplate;

class ProcureToPayIT extends IntegrationTest {
    @Autowired PurchasingService purchasing;
    @Autowired StockLevelRepository levels;
    @Autowired ProductRepository products;
    @Autowired ReportService reports;
    @Autowired TestData data;
    @Autowired TransactionTemplate tx;

    private static void as(String user, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    @Test
    void largeOrderNeedsIndependentApprovalThenReceiveAndPay() {
        Supplier sup = data.supplier();
        Warehouse wh = data.warehouse();
        Product p = data.product("100.00", "150.00", "0", sup);
        as("clerk", "WAREHOUSE");
        // 1000 x 120 = 120,000 > 50,000 threshold
        Long id = tx.execute(s -> purchasing.create(new PurchaseOrderRequest(sup.getId(), wh.getId(), null, null, null,
                List.of(new LineRequest(p.getId(), 1000, new BigDecimal("120.00"))))).getId());
        PurchaseOrder submitted = tx.execute(s -> purchasing.submit(id));
        assertThat(submitted.getStatus()).isEqualTo(PurchaseOrderStatus.PENDING_APPROVAL);
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> purchasing.receive(id, new ReceiveRequest(null, null, List.of()))))
                .isInstanceOf(BusinessException.class);

        as("clerk", "MANAGER");
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> purchasing.approve(id)))
                .hasMessageContaining("Segregation of duties");
        as("boss", "MANAGER");
        tx.executeWithoutResult(s -> purchasing.approve(id));

        Long lineId = tx.execute(s -> purchasing.find(id).getLines().getFirst().getId());
        tx.executeWithoutResult(s -> purchasing.receive(id, new ReceiveRequest(LocalDate.now(), null, List.of(new ReceiveLine(lineId, 400)))));
        PurchaseOrder partial = tx.execute(s -> purchasing.find(id));
        assertThat(partial.getStatus()).isEqualTo(PurchaseOrderStatus.PARTIALLY_RECEIVED);
        assertThat(partial.getReceivedValue()).isEqualByComparingTo("48000.00");
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(400);
        // Weighted average cost moves from 100 (no stock) to the purchase cost 120.
        assertThat(products.findById(p.getId()).orElseThrow().getCostPrice()).isEqualByComparingTo("120.00");

        assertThatThrownBy(() -> tx.executeWithoutResult(s -> purchasing.pay(id, new SupplierPaymentRequest(new BigDecimal("50000"), PaymentMethod.BANK_TRANSFER, null, null))))
                .hasMessageContaining("exceeds the amount payable");
        tx.executeWithoutResult(s -> purchasing.pay(id, new SupplierPaymentRequest(new BigDecimal("48000"), PaymentMethod.BANK_TRANSFER, null, null)));

        assertThatThrownBy(() -> tx.executeWithoutResult(s -> purchasing.receive(id, new ReceiveRequest(null, null, List.of(new ReceiveLine(lineId, 601))))))
                .hasMessageContaining("only 600 outstanding");
        assertThat(reports.trialBalance(LocalDate.now()).balanced()).isTrue();
        SecurityContextHolder.clearContext();
    }

    @Test
    void smallOrderIsAutoApproved() {
        Supplier sup = data.supplier();
        Warehouse wh = data.warehouse();
        Product p = data.product("10.00", "15.00", "0", sup);
        as("clerk2", "WAREHOUSE");
        Long id = tx.execute(s -> purchasing.create(new PurchaseOrderRequest(sup.getId(), wh.getId(), null, null, null,
                List.of(new LineRequest(p.getId(), 10, new BigDecimal("10.00"))))).getId());
        assertThat(tx.execute(s -> purchasing.submit(id)).getStatus()).isEqualTo(PurchaseOrderStatus.APPROVED);
        SecurityContextHolder.clearContext();
    }
}
