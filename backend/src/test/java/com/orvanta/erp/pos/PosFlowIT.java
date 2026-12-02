package com.orvanta.erp.pos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.accounting.ReportService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.inventory.*;
import com.orvanta.erp.inventory.InventoryService.StockRef;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.partners.CustomerRepository;
import com.orvanta.erp.pos.PosDtos.*;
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
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.support.TransactionTemplate;

@WithMockUser(username = "till-admin", roles = "ADMIN")
class PosFlowIT extends IntegrationTest {
    @Autowired PosSessionService sessions;
    @Autowired PosSaleService sales;
    @Autowired PosSetupService setup;
    @Autowired PosReportService reports;
    @Autowired PosOutletRepository outlets;
    @Autowired PosRegisterRepository registers;
    @Autowired InventoryService inventory;
    @Autowired StockLevelRepository levels;
    @Autowired CustomerRepository customers;
    @Autowired ReportService ledgerReports;
    @Autowired TestData data;
    @Autowired TransactionTemplate tx;

    private PosRegister till(Warehouse wh) {
        return tx.execute(s -> {
            PosOutlet o = new PosOutlet();
            String code = "T" + System.nanoTime() % 100000;
            o.setCode(code);
            o.setName("Test outlet " + code);
            o.setWarehouse(wh);
            outlets.save(o);
            PosRegister r = new PosRegister();
            r.setCode(code + "-1");
            r.setName("Till");
            r.setOutlet(o);
            return registers.save(r);
        });
    }

    @Test
    void sellRefundAndCloseKeepStockCashAndLedgerConsistent() {
        Warehouse wh = data.warehouse();
        Product p = data.product("60.00", "100.00", "10", data.supplier());
        Customer c = data.customer(BigDecimal.ZERO);
        tx.executeWithoutResult(s -> inventory.receive(p, wh, 50, new BigDecimal("60.00"), MovementType.OPENING,
                new StockRef("TEST", "OPEN", LocalDate.now(), null)));
        PosRegister till = till(wh);
        SessionSummary session = sessions.open(new OpenSessionRequest(till.getId(), new BigDecimal("1000")));
        assertThatThrownBy(() -> sessions.open(new OpenSessionRequest(till.getId(), BigDecimal.ZERO)))
                .isInstanceOf(BusinessException.class).hasMessageContaining("already");

        assertThat(setup.catalog(till.getId()).items()).anySatisfy(i -> {
            assertThat(i.id()).isEqualTo(p.getId());
            assertThat(i.stock()).isEqualTo(50);
        });

        // 3 x 100, -10% line, -20 cart = 250 net, +10% tax = 275. Card 100 + cash 200 → change 25.
        CheckoutRequest req = new CheckoutRequest("it-" + System.nanoTime(), session.id(), c.getId(),
                List.of(new LineRequest(p.getId(), 3, null, BigDecimal.TEN)), new BigDecimal("20"), 0,
                List.of(new PaymentRequest(PaymentMethod.CARD, new BigDecimal("100"), "VISA"),
                        new PaymentRequest(PaymentMethod.CASH, new BigDecimal("200"), null)), null);
        Receipt r = sales.checkout(req);
        assertThat(r.total()).isEqualByComparingTo("275.00");
        assertThat(r.change()).isEqualByComparingTo("25.00");
        assertThat(r.pointsEarned()).isEqualTo(2);
        assertThat(r.journalNumber()).isNotNull();
        assertThat(r.payments()).extracting(PaymentView::amount).usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("100"), new BigDecimal("175"));
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(47);
        assertThat(customers.findById(c.getId()).orElseThrow().getLoyaltyPoints()).isEqualTo(2);

        // Retrying the same request (e.g. the terminal was offline) must not sell twice.
        assertThat(sales.checkout(req).number()).isEqualTo(r.number());
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(47);

        assertThatThrownBy(() -> sales.checkout(new CheckoutRequest("short-" + System.nanoTime(), session.id(), null,
                List.of(new LineRequest(p.getId(), 1, null, null)), null, 0,
                List.of(new PaymentRequest(PaymentMethod.CASH, new BigDecimal("50"), null)), null))).hasMessageContaining("short");
        assertThatThrownBy(() -> sales.checkout(new CheckoutRequest("card-" + System.nanoTime(), session.id(), null,
                List.of(new LineRequest(p.getId(), 1, null, null)), null, 0,
                List.of(new PaymentRequest(PaymentMethod.CARD, new BigDecimal("500"), null)), null))).hasMessageContaining("cannot exceed");
        assertThatThrownBy(() -> sales.checkout(new CheckoutRequest("pts-" + System.nanoTime(), session.id(), c.getId(),
                List.of(new LineRequest(p.getId(), 1, null, null)), null, 99,
                List.of(new PaymentRequest(PaymentMethod.CASH, new BigDecimal("500"), null)), null))).hasMessageContaining("points");

        // Another cashier cannot ring sales on this till.
        var previous = SecurityContextHolder.getContext().getAuthentication();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("bob", null,
                List.of(new SimpleGrantedAuthority("ROLE_CASHIER"))));
        try {
            assertThatThrownBy(() -> sessions.moveCash(session.id(), new CashMoveRequest(PosCashMovement.Type.IN, BigDecimal.TEN, "x")))
                    .hasMessageContaining("belongs to");
        } finally {
            SecurityContextHolder.getContext().setAuthentication(previous);
        }

        // Return one unit for cash: 250/3 = 83.33 net + 8.33 tax.
        Long lineId = r.lines().getFirst().id();
        Receipt after = sales.refund(r.id(), new RefundRequest(session.id(), List.of(new RefundLineRequest(lineId, 1)), PaymentMethod.CASH, "Wrong colour"));
        assertThat(after.status()).isEqualTo(PosSale.Status.PARTIALLY_REFUNDED);
        assertThat(after.refundedTotal()).isEqualByComparingTo("91.66");
        assertThat(levels.availableIn(p.getId(), wh.getId())).isEqualTo(48);
        assertThatThrownBy(() -> sales.refund(r.id(), new RefundRequest(session.id(), List.of(new RefundLineRequest(lineId, 3)), PaymentMethod.CASH, "x")))
                .hasMessageContaining("can still be returned");
        // Returning the rest uses the exact remainder, so the receipt nets to zero.
        Receipt full = sales.refund(r.id(), new RefundRequest(session.id(), List.of(new RefundLineRequest(lineId, 2)), PaymentMethod.CARD, "Rest"));
        assertThat(full.status()).isEqualTo(PosSale.Status.REFUNDED);
        assertThat(full.refundedTotal()).isEqualByComparingTo("275.00");

        sessions.moveCash(session.id(), new CashMoveRequest(PosCashMovement.Type.IN, new BigDecimal("100"), "Change top-up"));
        sessions.moveCash(session.id(), new CashMoveRequest(PosCashMovement.Type.OUT, new BigDecimal("50"), "Courier"));
        SessionReport x = sessions.report(session.id());
        assertThat(x.kind()).isEqualTo("X");
        // 1000 float + 175 cash sales - 91.66 cash refund + 100 in - 50 out
        assertThat(x.expectedCash()).isEqualByComparingTo("1133.34");

        SessionReport z = sessions.close(session.id(), new CloseSessionRequest(new BigDecimal("1130.00"), "short"));
        assertThat(z.kind()).isEqualTo("Z");
        assertThat(z.session().overShort()).isEqualByComparingTo("-3.34");
        assertThat(z.journalNumber()).isNotNull();
        assertThatThrownBy(() -> sales.checkout(new CheckoutRequest("closed-" + System.nanoTime(), session.id(), null,
                List.of(new LineRequest(p.getId(), 1, null, null)), null, 0,
                List.of(new PaymentRequest(PaymentMethod.CASH, new BigDecimal("500"), null)), null))).hasMessageContaining("closed");

        PosReport report = reports.report(LocalDate.now(), LocalDate.now(), null);
        assertThat(report.salesCount()).isGreaterThanOrEqualTo(1);
        assertThat(report.byMethod()).extracting(Bucket::key).contains("CASH", "CARD");
        assertThat(report.byCashier()).extracting(Bucket::key).contains("till-admin");

        assertThat(ledgerReports.trialBalance(LocalDate.now()).balanced()).isTrue();
        assertThat(ledgerReports.balanceSheet(LocalDate.now()).balanced()).isTrue();
    }

    @Test
    void parkAndResumeACart() {
        PosRegister till = till(data.warehouse());
        HeldCartView h = setup.hold(new HoldRequest(till.getId(), "Blue shirt guy", null, 2, new BigDecimal("150"), "{\"lines\":[]}"));
        assertThat(setup.held(till.getId())).extracting(HeldCartView::id).contains(h.id());
        assertThat(setup.resume(h.id()).payload()).isEqualTo("{\"lines\":[]}");
        assertThat(setup.held(till.getId())).isEmpty();
    }

    @Test
    void quickAddCustomerRejectsDuplicatePhones() {
        String phone = "017" + (System.nanoTime() % 100000000);
        CustomerHit hit = setup.quickAddCustomer(new QuickCustomerRequest("Walk In", phone, null));
        assertThat(hit.code()).startsWith("CUS-");
        assertThat(setup.findCustomers(phone)).extracting(CustomerHit::id).containsExactly(hit.id());
        assertThatThrownBy(() -> setup.quickAddCustomer(new QuickCustomerRequest("Dup", phone, null))).hasMessageContaining("already exists");
    }
}
