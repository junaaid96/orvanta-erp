package com.orvanta.erp.pos;

import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.inventory.WarehouseRepository;
import com.orvanta.erp.pos.PosDtos.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import java.util.function.Consumer;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Two outlets, three tills and two weeks of shifts, rung up through the real services so stock and the ledger stay consistent. */
@Component
public class PosDemoSeed {
    private final PosOutletRepository outlets;
    private final PosRegisterRepository registers;
    private final WarehouseRepository warehouses;
    private final PosSetupService setup;
    private final PosSessionService sessions;
    private final PosSaleService sales;
    private final Random rnd = new Random(7);

    PosDemoSeed(PosOutletRepository outlets, PosRegisterRepository registers, WarehouseRepository warehouses, PosSetupService setup,
                PosSessionService sessions, PosSaleService sales) {
        this.outlets = outlets;
        this.registers = registers;
        this.warehouses = warehouses;
        this.setup = setup;
        this.sessions = sessions;
        this.sales = sales;
    }

    private record Shift(PosRegister register, String cashier, String role) {
    }

    public void seed(LocalDate today, Consumer<Runnable> step) {
        List<PosRegister> tills = new ArrayList<>();
        List<CustomerHit> regulars = new ArrayList<>();
        step.accept(() -> {
            var whs = warehouses.findAll();
            PosOutlet gul = outlet("GUL", "Gulshan Flagship Store", "Road 11, Gulshan-2, Dhaka 1212", whs.get(0));
            PosOutlet agr = outlet("AGR", "Agrabad Store", "CDA Avenue, Agrabad, Chattogram", whs.size() > 1 ? whs.get(1) : whs.get(0));
            tills.add(register("GUL-01", "Front till", gul));
            tills.add(register("GUL-02", "Express till", gul));
            tills.add(register("AGR-01", "Main till", agr));
        });
        if (tills.size() < 3) {
            return;
        }
        as("cashier", "CASHIER", () -> step.accept(() -> {
            regulars.add(setup.quickAddCustomer(new QuickCustomerRequest("Arif Hossain", "01711-000101", "arif.h@example.com")));
            regulars.add(setup.quickAddCustomer(new QuickCustomerRequest("Sumaiya Akter", "01811-000202", null)));
            regulars.add(setup.quickAddCustomer(new QuickCustomerRequest("Imran Kabir", "01911-000303", "imran.k@example.com")));
            regulars.add(setup.quickAddCustomer(new QuickCustomerRequest("Nusrat Jahan", "01611-000404", null)));
        }));
        for (int daysAgo = 13; daysAgo >= 1; daysAgo--) {
            LocalDate day = today.minusDays(daysAgo);
            List<Shift> shifts = new ArrayList<>();
            shifts.add(new Shift(tills.get(0), "cashier", "CASHIER"));
            if (day.getDayOfWeek().getValue() >= 4) {
                shifts.add(new Shift(tills.get(1), "sales", "SALES"));
            }
            if (daysAgo % 2 == 1) {
                shifts.add(new Shift(tills.get(2), "manager", "MANAGER"));
            }
            boolean refundDay = daysAgo == 3;
            for (Shift s : shifts) {
                as(s.cashier(), s.role(), () -> shift(s.register(), day, regulars, step, refundDay && s.register() == tills.get(0)));
            }
        }
    }

    private void shift(PosRegister till, LocalDate day, List<CustomerHit> regulars, Consumer<Runnable> step, boolean withRefund) {
        Long[] session = new Long[1];
        step.accept(() -> session[0] = sessions.open(new OpenSessionRequest(till.getId(), new BigDecimal("5000")), at(day, 9, 55)).id());
        if (session[0] == null) {
            return;
        }
        int count = 5 + rnd.nextInt(6);
        Receipt first = null;
        for (int i = 0; i < count; i++) {
            int minutes = 10 * 60 + 30 + (int) ((10 * 60.0 / count) * i) + rnd.nextInt(30);
            Instant when = at(day, minutes / 60, minutes % 60);
            Receipt[] r = new Receipt[1];
            step.accept(() -> r[0] = sale(till, session[0], regulars, when));
            if (first == null) {
                first = r[0];
            }
        }
        if (rnd.nextInt(3) == 0) {
            step.accept(() -> sessions.moveCash(session[0], new CashMoveRequest(PosCashMovement.Type.OUT, new BigDecimal("500"), "Tea & snacks for staff"),
                    at(day, 15, 10)));
        }
        if (withRefund && first != null) {
            Receipt sold = first;
            step.accept(() -> sales.refund(sold.id(), new RefundRequest(session[0], List.of(new RefundLineRequest(sold.lines().getFirst().id(), 1)),
                    PaymentMethod.CASH, "Customer changed their mind"), at(day, 19, 40)));
        }
        step.accept(() -> {
            BigDecimal expected = sessions.report(session[0]).expectedCash();
            BigDecimal[] diffs = {BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("-50"), new BigDecimal("20")};
            sessions.close(session[0], new CloseSessionRequest(expected.add(diffs[rnd.nextInt(diffs.length)]), "End of day"), at(day, 21, 5));
        });
    }

    private Receipt sale(PosRegister till, Long sessionId, List<CustomerHit> regulars, Instant when) {
        List<CatalogItem> stocked = setup.catalog(till.getId()).items().stream().filter(c -> c.stock() > 2).toList();
        if (stocked.isEmpty()) {
            return null;
        }
        List<LineRequest> lines = new ArrayList<>();
        int n = 1 + rnd.nextInt(3);
        List<Long> used = new ArrayList<>();
        BigDecimal estimate = BigDecimal.ZERO;
        for (int i = 0; i < n; i++) {
            // Favour accessories and supplies: a till sells more mice than laptops.
            CatalogItem item = stocked.get(rnd.nextInt(stocked.size()));
            if (item.price().compareTo(new BigDecimal("40000")) > 0 && rnd.nextInt(4) != 0) {
                continue;
            }
            if (used.contains(item.id())) {
                continue;
            }
            used.add(item.id());
            int qty = item.price().compareTo(new BigDecimal("3000")) < 0 ? 1 + rnd.nextInt(3) : 1;
            BigDecimal disc = rnd.nextInt(6) == 0 ? BigDecimal.TEN : BigDecimal.ZERO;
            lines.add(new LineRequest(item.id(), qty, null, disc));
            estimate = estimate.add(item.price().multiply(BigDecimal.valueOf(qty)).multiply(BigDecimal.ONE.add(item.taxRate().movePointLeft(2))));
        }
        if (lines.isEmpty()) {
            CatalogItem cheapest = stocked.stream().min((a, b) -> a.price().compareTo(b.price())).orElseThrow();
            lines.add(new LineRequest(cheapest.id(), 1, null, BigDecimal.ZERO));
            estimate = cheapest.price().multiply(BigDecimal.ONE.add(cheapest.taxRate().movePointLeft(2)));
        }
        CustomerHit customer = rnd.nextInt(10) < 4 && !regulars.isEmpty() ? regulars.get(rnd.nextInt(regulars.size())) : null;
        BigDecimal cartDiscount = rnd.nextInt(8) == 0 ? new BigDecimal("100") : BigDecimal.ZERO;
        // Price exactly via the calculator so tenders match to the paisa.
        CheckoutRequest draft = new CheckoutRequest(UUID.randomUUID().toString(), sessionId, customer == null ? null : customer.id(), lines,
                cartDiscount, 0, List.of(new PaymentRequest(PaymentMethod.CARD, BigDecimal.ONE, null)), null);
        BigDecimal total = quote(draft, till);
        int roll = rnd.nextInt(20);
        List<PaymentRequest> pays;
        if (roll < 10) {
            BigDecimal tender = total.divide(new BigDecimal("500"), 0, RoundingMode.UP).multiply(new BigDecimal("500"));
            pays = List.of(new PaymentRequest(PaymentMethod.CASH, tender, null));
        } else if (roll < 16) {
            pays = List.of(new PaymentRequest(PaymentMethod.CARD, total, "VISA **" + (1000 + rnd.nextInt(9000))));
        } else if (roll < 19) {
            pays = List.of(new PaymentRequest(PaymentMethod.MOBILE_WALLET, total, "bKash TRX" + (100000 + rnd.nextInt(900000))));
        } else {
            BigDecimal cash = total.divide(BigDecimal.TWO, 0, RoundingMode.DOWN);
            pays = List.of(new PaymentRequest(PaymentMethod.CASH, cash, null), new PaymentRequest(PaymentMethod.CARD, total.subtract(cash), "MC **4417"));
        }
        return sales.checkout(new CheckoutRequest(draft.clientRef(), sessionId, draft.customerId(), lines, cartDiscount, 0, pays, null), when);
    }

    private BigDecimal quote(CheckoutRequest draft, PosRegister till) {
        var byId = new java.util.HashMap<Long, CatalogItem>();
        setup.catalog(till.getId()).items().forEach(c -> byId.put(c.id(), c));
        List<PosCalculator.LineInput> inputs = draft.lines().stream().map(l -> {
            CatalogItem c = byId.get(l.productId());
            return new PosCalculator.LineInput(c.price(), l.quantity(), l.discountPct(), c.taxRate());
        }).toList();
        return PosCalculator.price(inputs, draft.cartDiscount(), BigDecimal.ZERO).total();
    }

    private PosOutlet outlet(String code, String name, String address, com.orvanta.erp.inventory.Warehouse wh) {
        PosOutlet o = new PosOutlet();
        o.setCode(code);
        o.setName(name);
        o.setAddress(address);
        o.setWarehouse(wh);
        return outlets.save(o);
    }

    private PosRegister register(String code, String name, PosOutlet outlet) {
        PosRegister r = new PosRegister();
        r.setCode(code);
        r.setName(name);
        r.setOutlet(outlet);
        return registers.save(r);
    }

    private static Instant at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute).atZone(ZoneId.systemDefault()).toInstant();
    }

    private static void as(String username, String role, Runnable action) {
        var previous = SecurityContextHolder.getContext().getAuthentication();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
        try {
            action.run();
        } finally {
            SecurityContextHolder.getContext().setAuthentication(previous);
        }
    }
}
