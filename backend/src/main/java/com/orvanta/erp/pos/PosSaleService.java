package com.orvanta.erp.pos;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.common.events.DomainEvents.PosSaleCompleted;
import com.orvanta.erp.inventory.InventoryService;
import com.orvanta.erp.inventory.InventoryService.StockRef;
import com.orvanta.erp.inventory.MovementType;
import com.orvanta.erp.inventory.Product;
import com.orvanta.erp.inventory.ProductRepository;
import com.orvanta.erp.inventory.Warehouse;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.partners.CustomerRepository;
import com.orvanta.erp.pos.PosCalculator.LineInput;
import com.orvanta.erp.pos.PosCalculator.LineResult;
import com.orvanta.erp.pos.PosCalculator.Totals;
import com.orvanta.erp.pos.PosDtos.*;
import com.orvanta.erp.security.UserRepository;
import com.orvanta.erp.settings.CompanySettings;
import com.orvanta.erp.settings.SettingsService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checkout and refunds. Each sale decrements real stock in the outlet's warehouse and posts one balanced journal entry:
 * Dr Cash / Bank (by tender) · Cr Sales (net of discounts) · Cr Sales tax, plus Dr COGS · Cr Inventory at weighted average cost.
 */
@Service
@Transactional(readOnly = true)
public class PosSaleService {
    private final PosSaleRepository sales;
    private final PosRefundRepository refunds;
    private final PosSessionService sessions;
    private final ProductRepository products;
    private final CustomerRepository customers;
    private final UserRepository users;
    private final InventoryService inventory;
    private final LedgerService ledger;
    private final DocumentNumberService numbers;
    private final SettingsService settings;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final JdbcClient jdbc;

    PosSaleService(PosSaleRepository sales, PosRefundRepository refunds, PosSessionService sessions, ProductRepository products,
                   CustomerRepository customers, UserRepository users, InventoryService inventory, LedgerService ledger,
                   DocumentNumberService numbers, SettingsService settings, AuditService audit, ApplicationEventPublisher events,
                   JdbcClient jdbc) {
        this.sales = sales;
        this.refunds = refunds;
        this.sessions = sessions;
        this.products = products;
        this.customers = customers;
        this.users = users;
        this.inventory = inventory;
        this.ledger = ledger;
        this.numbers = numbers;
        this.settings = settings;
        this.audit = audit;
        this.events = events;
        this.jdbc = jdbc;
    }

    @Transactional
    public Receipt checkout(CheckoutRequest req) {
        return checkout(req, Instant.now());
    }

    /** Idempotent on {@code clientRef}: a terminal that retries after a dropped connection gets the original receipt back. */
    @Transactional
    public Receipt checkout(CheckoutRequest req, Instant at) {
        var existing = sales.findByClientRef(req.clientRef());
        if (existing.isPresent()) {
            return receipt(existing.get().getId());
        }
        PosSession session = sessions.requireOpenForCaller(req.sessionId());
        Warehouse wh = session.getRegister().getOutlet().getWarehouse();
        Map<Long, Product> byId = products.findAllById(req.lines().stream().map(LineRequest::productId).toList()).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));

        Customer customer = req.customerId() == null ? null
                : customers.findById(req.customerId()).orElseThrow(() -> new NotFoundException("Customer", req.customerId()));
        if (req.redeemPoints() > 0) {
            if (customer == null) {
                throw new BusinessException("Pick a customer to redeem loyalty points");
            }
            if (req.redeemPoints() > customer.getLoyaltyPoints()) {
                throw new BusinessException("%s has only %d points".formatted(customer.getName(), customer.getLoyaltyPoints()));
            }
        }

        List<LineInput> inputs = new ArrayList<>();
        for (LineRequest l : req.lines()) {
            Product p = byId.get(l.productId());
            if (p == null || !p.isActive()) {
                throw new NotFoundException("Product", l.productId());
            }
            BigDecimal price = l.unitPrice() == null ? p.getSalePrice() : l.unitPrice();
            inputs.add(new LineInput(price, l.quantity(), l.discountPct(), p.getTaxRate()));
        }
        Totals t = PosCalculator.price(inputs, req.cartDiscount(), BigDecimal.valueOf(req.redeemPoints()));

        // Tenders: card / wallet can't exceed the bill; any excess is cash and comes back as change.
        BigDecimal tendered = BigDecimal.ZERO;
        BigDecimal nonCash = BigDecimal.ZERO;
        for (PaymentRequest pr : req.payments()) {
            tendered = tendered.add(Money.round(pr.amount()));
            if (pr.method() != PaymentMethod.CASH) {
                nonCash = nonCash.add(Money.round(pr.amount()));
            }
        }
        if (nonCash.compareTo(t.total()) > 0) {
            throw new BusinessException("Card / wallet payments (%s) cannot exceed the total (%s)".formatted(nonCash, t.total()));
        }
        if (tendered.compareTo(t.total()) < 0) {
            throw new BusinessException("Payment is short by %s".formatted(t.total().subtract(tendered)));
        }
        BigDecimal change = tendered.subtract(t.total());

        PosSale sale = new PosSale();
        sale.setNumber(numbers.next("POS"));
        sale.setClientRef(req.clientRef());
        sale.setSession(session);
        sale.setRegister(session.getRegister());
        sale.setCustomer(customer);
        sale.setCashier(CurrentUser.username());
        sale.setSoldAt(at);
        sale.setGross(t.gross());
        sale.setLineDiscount(t.lineDiscount());
        sale.setCartDiscount(t.cartDiscount());
        sale.setLoyaltyDiscount(t.loyaltyDiscount());
        sale.setNetAmount(t.net());
        sale.setTax(t.tax());
        sale.setTotal(t.total());
        sale.setTendered(tendered);
        sale.setChange(change);
        sale.setNote(req.note());

        LocalDate date = LocalDate.ofInstant(at, ZoneId.systemDefault());
        StockRef ref = new StockRef("POS_SALE", sale.getNumber(), date, "Till " + session.getRegister().getCode());
        BigDecimal cost = BigDecimal.ZERO;
        for (int i = 0; i < req.lines().size(); i++) {
            LineRequest l = req.lines().get(i);
            Product p = byId.get(l.productId());
            LineResult r = t.lines().get(i);
            BigDecimal unitCost = Money.round(p.getCostPrice());
            cost = cost.add(inventory.issue(p, wh, l.quantity(), ref));
            PosSaleLine line = new PosSaleLine();
            line.setSale(sale);
            line.setLineNo(i + 1);
            line.setProduct(p);
            line.setSku(p.getSku());
            line.setName(p.getName());
            line.setQuantity(l.quantity());
            line.setUnitPrice(Money.round(inputs.get(i).unitPrice()));
            line.setDiscountPct(Money.nz(l.discountPct()));
            line.setNetAmount(r.net());
            line.setTaxRate(p.getTaxRate());
            line.setTax(r.tax());
            line.setTotal(r.total());
            line.setUnitCost(unitCost);
            sale.getLines().add(line);
        }
        sale.setCost(Money.round(cost));

        BigDecimal changeLeft = change;
        List<PaymentRequest> reversed = new ArrayList<>(req.payments());
        java.util.Collections.reverse(reversed);
        List<PosPayment> pays = new ArrayList<>();
        for (PaymentRequest pr : reversed) {
            PosPayment pay = new PosPayment();
            pay.setSale(sale);
            pay.setMethod(pr.method());
            pay.setTendered(Money.round(pr.amount()));
            BigDecimal applied = pay.getTendered();
            if (pr.method() == PaymentMethod.CASH && changeLeft.signum() > 0) {
                BigDecimal take = applied.min(changeLeft);
                applied = applied.subtract(take);
                changeLeft = changeLeft.subtract(take);
            }
            pay.setAmount(applied);
            pay.setReference(pr.reference());
            pays.addFirst(pay);
        }
        sale.getPayments().addAll(pays);

        if (customer != null) {
            sale.setPointsRedeemed(req.redeemPoints());
            sale.setPointsEarned(PosCalculator.pointsEarned(t.total()));
            customer.setLoyaltyPoints(customer.getLoyaltyPoints() - req.redeemPoints() + sale.getPointsEarned());
        }
        sales.save(sale);

        BigDecimal cashIn = pays.stream().filter(p -> p.getMethod() == PaymentMethod.CASH).map(PosPayment::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal bankIn = pays.stream().filter(p -> p.getMethod() != PaymentMethod.CASH).map(PosPayment::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        ledger.post(date, "POS sale %s at %s".formatted(sale.getNumber(), session.getRegister().getCode()), "POS_SALE", sale.getNumber(),
                new Posting().dr(Accounts.CASH, cashIn).dr(Accounts.BANK, bankIn).cr(Accounts.SALES, t.net()).cr(Accounts.TAX_PAYABLE, t.tax())
                        .dr(Accounts.COGS, sale.getCost()).cr(Accounts.INVENTORY, sale.getCost()));
        audit.record("SOLD", "PosSale", sale.getId(), "%s on %s: %d lines, total %s%s".formatted(sale.getNumber(),
                session.getRegister().getCode(), sale.getLines().size(), sale.getTotal(), customer == null ? "" : " to " + customer.getName()));
        events.publishEvent(new PosSaleCompleted(sale.getId(), sale.getNumber(), session.getRegister().getCode(), sale.getTotal()));
        return receipt(sale);
    }

    @Transactional
    public Receipt refund(Long saleId, RefundRequest req) {
        return refund(saleId, req, Instant.now());
    }

    @Transactional
    public Receipt refund(Long saleId, RefundRequest req, Instant at) {
        PosSale sale = sales.findDetailedById(saleId).orElseThrow(() -> new NotFoundException("POS sale", saleId));
        PosSession session = sessions.requireOpenForCaller(req.sessionId());
        if (req.method() != PaymentMethod.CASH && req.method() != PaymentMethod.CARD && req.method() != PaymentMethod.MOBILE_WALLET) {
            throw new BusinessException("Refunds go back as cash, card or mobile wallet");
        }
        Map<Long, PosSaleLine> lines = sale.getLines().stream().collect(Collectors.toMap(PosSaleLine::getId, Function.identity()));
        Map<Long, BigDecimal[]> already = jdbc.sql("""
                SELECT rl.sale_line_id, sum(rl.net_amount) AS net, sum(rl.tax) AS tax FROM pos_refund_lines rl
                JOIN pos_refunds r ON r.id = rl.refund_id WHERE r.sale_id = :s GROUP BY rl.sale_line_id
                """).param("s", saleId).query((rs, i) -> Map.entry(rs.getLong(1), new BigDecimal[]{rs.getBigDecimal(2), rs.getBigDecimal(3)}))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));

        PosRefund refund = new PosRefund();
        refund.setNumber(numbers.next("RFD"));
        refund.setSale(sale);
        refund.setSession(session);
        refund.setCashier(CurrentUser.username());
        refund.setRefundedAt(at);
        refund.setMethod(req.method());
        refund.setReason(req.reason().trim());
        LocalDate date = LocalDate.ofInstant(at, ZoneId.systemDefault());
        Warehouse wh = session.getRegister().getOutlet().getWarehouse();
        StockRef ref = new StockRef("POS_REFUND", refund.getNumber(), date, "Return of " + sale.getNumber());
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        for (RefundLineRequest rl : req.lines()) {
            PosSaleLine line = lines.get(rl.saleLineId());
            if (line == null) {
                throw new BusinessException("Line %d is not on receipt %s".formatted(rl.saleLineId(), sale.getNumber()));
            }
            int left = line.getQuantity() - line.getReturnedQty();
            if (rl.quantity() > left) {
                throw new BusinessException("Only %d of %s can still be returned".formatted(left, line.getSku()));
            }
            BigDecimal lineNet;
            BigDecimal lineTax;
            if (rl.quantity() == left) {
                BigDecimal[] prev = already.getOrDefault(line.getId(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
                lineNet = line.getNetAmount().subtract(prev[0]);
                lineTax = line.getTax().subtract(prev[1]);
            } else {
                BigDecimal share = BigDecimal.valueOf(rl.quantity()).divide(BigDecimal.valueOf(line.getQuantity()), 10, RoundingMode.HALF_UP);
                lineNet = Money.round(line.getNetAmount().multiply(share));
                lineTax = Money.round(line.getTax().multiply(share));
            }
            line.setReturnedQty(line.getReturnedQty() + rl.quantity());
            inventory.receive(line.getProduct(), wh, rl.quantity(), line.getUnitCost(), MovementType.RETURN_IN, ref);
            BigDecimal lineCost = Money.round(line.getUnitCost().multiply(BigDecimal.valueOf(rl.quantity())));
            PosRefundLine r = new PosRefundLine();
            r.setRefund(refund);
            r.setSaleLine(line);
            r.setQuantity(rl.quantity());
            r.setNetAmount(lineNet);
            r.setTax(lineTax);
            refund.getLines().add(r);
            net = net.add(lineNet);
            tax = tax.add(lineTax);
            cost = cost.add(lineCost);
        }
        BigDecimal total = net.add(tax);
        if (req.method() == PaymentMethod.CASH && total.compareTo(sessions.expectedCash(session)) > 0) {
            throw new BusinessException("Not enough cash in the drawer for this refund; refund to card or wallet instead");
        }
        refund.setNetAmount(net);
        refund.setTax(tax);
        refund.setTotal(total);
        refund.setCost(cost);
        refunds.save(refund);

        sale.setRefundedTotal(sale.getRefundedTotal().add(total));
        boolean all = sale.getLines().stream().allMatch(l -> l.getReturnedQty() >= l.getQuantity());
        sale.setStatus(all ? PosSale.Status.REFUNDED : PosSale.Status.PARTIALLY_REFUNDED);
        Customer c = sale.getCustomer();
        if (c != null && sale.getPointsEarned() > 0 && sale.getTotal().signum() > 0) {
            int clawBack = total.multiply(BigDecimal.valueOf(sale.getPointsEarned())).divide(sale.getTotal(), 0, RoundingMode.DOWN).intValue();
            c.setLoyaltyPoints(Math.max(0, c.getLoyaltyPoints() - clawBack));
        }
        ledger.post(date, "POS refund %s on %s".formatted(refund.getNumber(), sale.getNumber()), "POS_REFUND", refund.getNumber(),
                new Posting().dr(Accounts.SALES_RETURNS, net).dr(Accounts.TAX_PAYABLE, tax).cr(Accounts.forMethod(req.method()), total)
                        .dr(Accounts.INVENTORY, cost).cr(Accounts.COGS, cost));
        audit.record("REFUND", "PosSale", sale.getId(), "%s refunded %s via %s: %s".formatted(refund.getNumber(), total, req.method(), refund.getReason()));
        return receipt(sale);
    }

    public Receipt receipt(Long id) {
        return receipt(sales.findDetailedById(id).orElseThrow(() -> new NotFoundException("POS sale", id)));
    }

    public Receipt lookup(String number) {
        PosSale s = sales.findByNumberIgnoreCase(number.trim()).orElseThrow(() -> new NotFoundException("Receipt", number));
        return receipt(s.getId());
    }

    private Receipt receipt(PosSale s) {
        CompanySettings co = settings.company();
        PosRegister r = s.getRegister();
        Customer c = s.getCustomer();
        String cashierName = users.findByUsernameIgnoreCase(s.getCashier()).map(u -> u.getFullName()).orElse(s.getCashier());
        List<SaleLineView> lines = s.getLines().stream().map(l -> new SaleLineView(l.getId(), l.getLineNo(), l.getProduct().getId(), l.getSku(),
                l.getName(), l.getQuantity(), l.getUnitPrice(), l.getDiscountPct(), l.getNetAmount(), l.getTaxRate(), l.getTax(), l.getTotal(),
                l.getReturnedQty())).toList();
        List<PaymentView> pays = s.getPayments().stream().map(p -> new PaymentView(p.getMethod(), p.getAmount(), p.getTendered(), p.getReference())).toList();
        List<RefundView> refs = refunds.findBySaleIdOrderByRefundedAt(s.getId()).stream().map(f -> new RefundView(f.getId(), f.getNumber(),
                f.getRefundedAt(), f.getCashier(), f.getMethod(), f.getTotal(), f.getReason())).toList();
        String journal = jdbc.sql("SELECT number FROM journal_entries WHERE source_type = 'POS_SALE' AND source_ref = :r")
                .param("r", s.getNumber()).query(String.class).optional().orElse(null);
        return new Receipt(s.getId(), s.getNumber(), s.getSoldAt(), s.getStatus(), co.getName(), co.getAddress(), co.getPhone(), co.getTaxId(),
                r.getOutlet().getName(), r.getOutlet().getAddress(), r.getCode(), s.getSession().getNumber(), s.getCashier(), cashierName,
                c == null ? null : c.getId(), c == null ? null : c.getName(), c == null ? 0 : c.getLoyaltyPoints(), s.getGross(),
                s.getLineDiscount(), s.getCartDiscount(), s.getLoyaltyDiscount(), s.getNetAmount(), s.getTax(), s.getTotal(), s.getTendered(),
                s.getChange(), s.getPointsEarned(), s.getPointsRedeemed(), s.getRefundedTotal(), s.getNote(), lines, pays, refs, journal);
    }

    public PageResponse<SaleSummary> search(String q, Long sessionId, int days, int page, int size) {
        Instant from = Instant.now().minus(Math.max(1, Math.min(days, 3650)), ChronoUnit.DAYS);
        var result = sales.search(q == null ? "" : q.trim(), sessionId, from, PageRequest.of(page, Math.min(size, 100)));
        List<Long> ids = result.getContent().stream().map(PosSale::getId).toList();
        Map<Long, long[]> items = new java.util.HashMap<>();
        Map<Long, String> methods = new java.util.HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.sql("SELECT sale_id, sum(quantity) FROM pos_sale_lines WHERE sale_id IN (:ids) GROUP BY sale_id").param("ids", ids)
                    .query((rs, i) -> items.put(rs.getLong(1), new long[]{rs.getLong(2)})).list();
            jdbc.sql("SELECT sale_id, string_agg(DISTINCT method, ' + ') FROM pos_payments WHERE sale_id IN (:ids) GROUP BY sale_id")
                    .param("ids", ids).query((rs, i) -> methods.put(rs.getLong(1), rs.getString(2))).list();
        }
        return PageResponse.of(result, s -> new SaleSummary(s.getId(), s.getNumber(), s.getSoldAt(), s.getRegister().getCode(), s.getCashier(),
                s.getCustomer() == null ? null : s.getCustomer().getName(), (int) items.getOrDefault(s.getId(), new long[]{0})[0], s.getTotal(),
                s.getRefundedTotal(), s.getStatus(), methods.get(s.getId())));
    }
}
