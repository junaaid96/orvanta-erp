package com.orvanta.erp.sales;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.inventory.InventoryService;
import com.orvanta.erp.inventory.InventoryService.StockRef;
import com.orvanta.erp.inventory.MovementType;
import com.orvanta.erp.inventory.Product;
import com.orvanta.erp.inventory.ProductRepository;
import com.orvanta.erp.inventory.StockLevelRepository;
import com.orvanta.erp.inventory.WarehouseRepository;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.partners.CustomerRepository;
import com.orvanta.erp.sales.SalesDtos.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Order-to-cash: sales order → delivery (stock out + COGS) → invoice (AR + revenue + tax) → payment / return.
 */
@Service
@Transactional
public class SalesService {
    private final SalesOrderRepository orders;
    private final InvoiceRepository invoices;
    private final CustomerPaymentRepository payments;
    private final SalesReturnRepository returns;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final WarehouseRepository warehouses;
    private final StockLevelRepository levels;
    private final InventoryService inventory;
    private final LedgerService ledger;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final JdbcClient jdbc;

    public SalesService(SalesOrderRepository orders, InvoiceRepository invoices, CustomerPaymentRepository payments,
                        SalesReturnRepository returns, CustomerRepository customers, ProductRepository products,
                        WarehouseRepository warehouses, StockLevelRepository levels, InventoryService inventory,
                        LedgerService ledger, DocumentNumberService numbers, AuditService audit, JdbcClient jdbc) {
        this.orders = orders;
        this.invoices = invoices;
        this.payments = payments;
        this.returns = returns;
        this.customers = customers;
        this.products = products;
        this.warehouses = warehouses;
        this.levels = levels;
        this.inventory = inventory;
        this.ledger = ledger;
        this.numbers = numbers;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    // ------------------------------------------------------------------ orders

    public SalesOrder create(SalesOrderRequest req) {
        SalesOrder o = new SalesOrder();
        o.setNumber(numbers.next("SO"));
        o.setCreatedBy(CurrentUser.username());
        apply(o, req);
        orders.save(o);
        audit.record("CREATED", "SalesOrder", o.getId(), "Created %s for %s, total %s".formatted(o.getNumber(), o.getCustomer().getName(), o.getTotal()));
        return o;
    }

    public SalesOrder update(Long id, SalesOrderRequest req) {
        SalesOrder o = find(id);
        if (o.getStatus() != SalesOrderStatus.DRAFT) {
            throw new BusinessException("Only draft orders can be edited");
        }
        apply(o, req);
        audit.record("UPDATED", "SalesOrder", o.getId(), "Edited %s, total %s".formatted(o.getNumber(), o.getTotal()));
        return o;
    }

    private void apply(SalesOrder o, SalesOrderRequest req) {
        Customer customer = customers.findById(req.customerId()).orElseThrow(() -> new NotFoundException("Customer", req.customerId()));
        if (!customer.isActive()) {
            throw new BusinessException("Customer %s is inactive".formatted(customer.getName()));
        }
        o.setCustomer(customer);
        o.setWarehouse(warehouses.findById(req.warehouseId()).orElseThrow(() -> new NotFoundException("Warehouse", req.warehouseId())));
        o.setOrderDate(req.orderDate() == null ? LocalDate.now() : req.orderDate());
        o.setExpectedDate(req.expectedDate());
        o.setNotes(req.notes());
        o.getLines().clear();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal discount = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        for (LineRequest lr : req.lines()) {
            Product p = products.findById(lr.productId()).orElseThrow(() -> new NotFoundException("Product", lr.productId()));
            SalesOrderLine line = new SalesOrderLine();
            line.setOrder(o);
            line.setProduct(p);
            line.setQuantity(lr.quantity());
            line.setUnitPrice(Money.round(lr.unitPrice()));
            line.setDiscountPct(Money.nz(lr.discountPct()));
            line.setTaxRate(p.getTaxRate());
            BigDecimal gross = line.getUnitPrice().multiply(BigDecimal.valueOf(lr.quantity()));
            BigDecimal disc = Money.pct(gross, line.getDiscountPct());
            BigDecimal lineTax = Money.pct(gross.subtract(disc), line.getTaxRate());
            line.setLineTotal(Money.round(gross.subtract(disc).add(lineTax)));
            subtotal = subtotal.add(gross);
            discount = discount.add(disc);
            tax = tax.add(lineTax);
            o.getLines().add(line);
        }
        o.setSubtotal(Money.round(subtotal));
        o.setDiscount(Money.round(discount));
        o.setTax(Money.round(tax));
        o.setTotal(Money.round(subtotal.subtract(discount).add(tax)));
    }

    public SalesOrder confirm(Long id) {
        SalesOrder o = find(id);
        requireStatus(o, SalesOrderStatus.DRAFT, "confirmed");
        Map<Long, Integer> needed = new HashMap<>();
        o.getLines().forEach(l -> needed.merge(l.getProduct().getId(), l.getQuantity(), Integer::sum));
        for (SalesOrderLine l : o.getLines()) {
            int available = levels.availableIn(l.getProduct().getId(), o.getWarehouse().getId());
            if (available < needed.get(l.getProduct().getId())) {
                throw new BusinessException("Insufficient stock for %s in %s: %d available, %d required"
                        .formatted(l.getProduct().getSku(), o.getWarehouse().getCode(), available, needed.get(l.getProduct().getId())));
            }
        }
        checkCreditLimit(o);
        o.setStatus(SalesOrderStatus.CONFIRMED);
        audit.record("CONFIRMED", "SalesOrder", o.getId(), "Confirmed " + o.getNumber());
        return o;
    }

    private void checkCreditLimit(SalesOrder o) {
        Customer c = o.getCustomer();
        if (c.getCreditLimit().signum() <= 0 || CurrentUser.hasRole("ADMIN") || CurrentUser.hasRole("MANAGER")) {
            return;
        }
        BigDecimal outstanding = jdbc.sql("SELECT coalesce(sum(total - amount_paid - amount_credited), 0) FROM invoices WHERE customer_id = :c")
                .param("c", c.getId()).query(BigDecimal.class).single();
        if (outstanding.add(o.getTotal()).compareTo(c.getCreditLimit()) > 0) {
            throw new BusinessException("Credit limit exceeded for %s: outstanding %s + order %s > limit %s. A manager must confirm this order."
                    .formatted(c.getName(), outstanding, o.getTotal(), c.getCreditLimit()));
        }
    }

    public SalesOrder deliver(Long id, LocalDate date) {
        SalesOrder o = find(id);
        requireStatus(o, SalesOrderStatus.CONFIRMED, "delivered");
        BigDecimal cost = BigDecimal.ZERO;
        StockRef ref = new StockRef("SALES_ORDER", o.getNumber(), date, "Delivered to " + o.getCustomer().getName());
        for (SalesOrderLine l : o.getLines()) {
            cost = cost.add(inventory.issue(l.getProduct(), o.getWarehouse(), l.getQuantity(), ref));
        }
        ledger.post(date, "Cost of goods delivered " + o.getNumber(), "SALES_DELIVERY", o.getNumber(),
                new Posting().dr(Accounts.COGS, cost).cr(Accounts.INVENTORY, cost));
        o.setStatus(SalesOrderStatus.DELIVERED);
        audit.record("DELIVERED", "SalesOrder", o.getId(), "Delivered %s from %s (cost %s)".formatted(o.getNumber(), o.getWarehouse().getCode(), Money.round(cost)));
        return o;
    }

    public Invoice invoice(Long id, LocalDate date) {
        SalesOrder o = find(id);
        requireStatus(o, SalesOrderStatus.DELIVERED, "invoiced");
        Invoice inv = new Invoice();
        inv.setNumber(numbers.next("INV"));
        inv.setSalesOrder(o);
        inv.setCustomer(o.getCustomer());
        inv.setIssueDate(date);
        inv.setDueDate(date.plusDays(o.getCustomer().getPaymentTermsDays()));
        inv.setSubtotal(o.getSubtotal().subtract(o.getDiscount()));
        inv.setTax(o.getTax());
        inv.setTotal(o.getTotal());
        invoices.save(inv);
        ledger.post(date, "Invoice %s to %s".formatted(inv.getNumber(), o.getCustomer().getName()), "INVOICE", inv.getNumber(),
                new Posting().dr(Accounts.AR, inv.getTotal()).cr(Accounts.SALES, inv.getSubtotal()).cr(Accounts.TAX_PAYABLE, inv.getTax()));
        o.setStatus(SalesOrderStatus.INVOICED);
        audit.record("INVOICED", "SalesOrder", o.getId(), "Invoiced as " + inv.getNumber());
        audit.record("CREATED", "Invoice", inv.getId(), "Issued %s for %s, due %s".formatted(inv.getNumber(), inv.getTotal(), inv.getDueDate()));
        return inv;
    }

    public SalesOrder cancel(Long id, String reason) {
        SalesOrder o = find(id);
        if (o.getStatus() != SalesOrderStatus.DRAFT && o.getStatus() != SalesOrderStatus.CONFIRMED) {
            throw new BusinessException("Only draft or confirmed orders can be cancelled (status is %s)".formatted(o.getStatus()));
        }
        o.setStatus(SalesOrderStatus.CANCELLED);
        audit.record("CANCELLED", "SalesOrder", o.getId(), "Cancelled %s: %s".formatted(o.getNumber(), reason == null ? "no reason" : reason));
        return o;
    }

    // ------------------------------------------------------------------ payments & returns

    public CustomerPayment recordPayment(Long invoiceId, PaymentRequest req) {
        Invoice inv = invoices.findById(invoiceId).orElseThrow(() -> new NotFoundException("Invoice", invoiceId));
        BigDecimal amount = Money.round(req.amount());
        if (amount.compareTo(inv.balance()) > 0) {
            throw new BusinessException("Payment %s exceeds the invoice balance %s".formatted(amount, inv.balance()));
        }
        LocalDate date = req.paymentDate() == null ? LocalDate.now() : req.paymentDate();
        CustomerPayment p = new CustomerPayment();
        p.setNumber(numbers.next("RCPT"));
        p.setInvoice(inv);
        p.setCustomer(inv.getCustomer());
        p.setPaymentDate(date);
        p.setAmount(amount);
        p.setMethod(req.method());
        p.setReference(req.reference());
        p.setCreatedBy(CurrentUser.username());
        payments.save(p);
        inv.setAmountPaid(inv.getAmountPaid().add(amount));
        inv.refreshStatus();
        ledger.post(date, "Payment %s for %s".formatted(p.getNumber(), inv.getNumber()), "CUSTOMER_PAYMENT", p.getNumber(),
                new Posting().dr(Accounts.forMethod(req.method()), amount).cr(Accounts.AR, amount));
        audit.record("PAYMENT", "Invoice", inv.getId(), "Received %s via %s (%s), balance %s".formatted(amount, req.method(), p.getNumber(), inv.balance()));
        return p;
    }

    public SalesReturn createReturn(Long invoiceId, ReturnRequest req) {
        Invoice inv = invoices.findById(invoiceId).orElseThrow(() -> new NotFoundException("Invoice", invoiceId));
        SalesOrder o = orders.findDetailed(inv.getSalesOrder().getId()).orElseThrow();
        Map<Long, Integer> alreadyReturned = new HashMap<>();
        returns.findByInvoice(invoiceId).forEach(r -> r.getLines().forEach(l -> alreadyReturned.merge(l.getProduct().getId(), l.getQuantity(), Integer::sum)));
        LocalDate date = req.returnDate() == null ? LocalDate.now() : req.returnDate();
        SalesReturn r = new SalesReturn();
        r.setNumber(numbers.next("RMA"));
        r.setInvoice(inv);
        r.setCustomer(inv.getCustomer());
        r.setWarehouse(o.getWarehouse());
        r.setReturnDate(date);
        r.setReason(req.reason());
        r.setCreatedBy(CurrentUser.username());
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        StockRef ref = new StockRef("SALES_RETURN", r.getNumber(), date, req.reason());
        for (ReturnLineRequest lr : req.lines()) {
            SalesOrderLine sol = o.getLines().stream().filter(l -> l.getProduct().getId().equals(lr.productId())).findFirst()
                    .orElseThrow(() -> new BusinessException("Product %d is not on invoice %s".formatted(lr.productId(), inv.getNumber())));
            int sold = o.getLines().stream().filter(l -> l.getProduct().getId().equals(lr.productId())).mapToInt(SalesOrderLine::getQuantity).sum();
            int returnable = sold - alreadyReturned.getOrDefault(lr.productId(), 0);
            if (lr.quantity() > returnable) {
                throw new BusinessException("Cannot return %d of %s: only %d returnable".formatted(lr.quantity(), sol.getProduct().getSku(), returnable));
            }
            BigDecimal unitNet = Money.round(sol.getUnitPrice().subtract(Money.pct(sol.getUnitPrice(), sol.getDiscountPct())));
            BigDecimal lineNet = unitNet.multiply(BigDecimal.valueOf(lr.quantity()));
            BigDecimal lineTax = Money.pct(lineNet, sol.getTaxRate());
            SalesReturnLine line = new SalesReturnLine();
            line.setSalesReturn(r);
            line.setProduct(sol.getProduct());
            line.setQuantity(lr.quantity());
            line.setUnitPrice(unitNet);
            line.setTaxRate(sol.getTaxRate());
            line.setLineTotal(Money.round(lineNet.add(lineTax)));
            r.getLines().add(line);
            net = net.add(lineNet);
            tax = tax.add(lineTax);
            BigDecimal unitCost = sol.getProduct().getCostPrice();
            cost = cost.add(unitCost.multiply(BigDecimal.valueOf(lr.quantity())));
            inventory.receive(sol.getProduct(), o.getWarehouse(), lr.quantity(), unitCost, MovementType.RETURN_IN, ref);
        }
        r.setSubtotal(Money.round(net));
        r.setTax(Money.round(tax));
        r.setTotal(Money.round(net.add(tax)));
        returns.save(r);
        inv.setAmountCredited(inv.getAmountCredited().add(r.getTotal()));
        inv.refreshStatus();
        ledger.post(date, "Sales return %s on %s".formatted(r.getNumber(), inv.getNumber()), "SALES_RETURN", r.getNumber(),
                new Posting().dr(Accounts.SALES_RETURNS, r.getSubtotal()).dr(Accounts.TAX_PAYABLE, r.getTax()).cr(Accounts.AR, r.getTotal())
                        .dr(Accounts.INVENTORY, Money.round(cost)).cr(Accounts.COGS, Money.round(cost)));
        audit.record("RETURN", "Invoice", inv.getId(), "Return %s credited %s: %s".formatted(r.getNumber(), r.getTotal(), req.reason()));
        return r;
    }

    // ------------------------------------------------------------------ views

    @Transactional(readOnly = true)
    public SalesOrder find(Long id) {
        return orders.findDetailed(id).orElseThrow(() -> new NotFoundException("Sales order", id));
    }

    private void requireStatus(SalesOrder o, SalesOrderStatus expected, String verb) {
        if (o.getStatus() != expected) {
            throw new BusinessException("Order %s is %s and cannot be %s (must be %s)".formatted(o.getNumber(), o.getStatus(), verb, expected));
        }
    }

    static LineView lineView(SalesOrderLine l) {
        Product p = l.getProduct();
        return new LineView(l.getId(), p.getId(), p.getSku(), p.getName(), p.getUnit(), l.getQuantity(), l.getUnitPrice(),
                l.getDiscountPct(), l.getTaxRate(), l.getLineTotal());
    }

    @Transactional(readOnly = true)
    public SalesOrderView view(SalesOrder o) {
        var inv = invoices.findBySalesOrderId(o.getId());
        return new SalesOrderView(o.getId(), o.getNumber(), o.getCustomer().getId(), o.getCustomer().getName(), o.getWarehouse().getId(),
                o.getWarehouse().getCode(), o.getOrderDate(), o.getExpectedDate(), o.getStatus(), o.getSubtotal(), o.getDiscount(),
                o.getTax(), o.getTotal(), o.getNotes(), o.getCreatedBy(), o.getCreatedAt(), inv.map(Invoice::getId).orElse(null),
                inv.map(Invoice::getNumber).orElse(null), o.getLines().stream().map(SalesService::lineView).toList(), o.getVersion());
    }

    static SalesOrderSummary summary(SalesOrder o) {
        return new SalesOrderSummary(o.getId(), o.getNumber(), o.getCustomer().getId(), o.getCustomer().getName(), o.getWarehouse().getCode(),
                o.getOrderDate(), o.getExpectedDate(), o.getStatus(), o.getTotal(), o.getCreatedBy(), o.getCreatedAt());
    }

    public static InvoiceSummary summary(Invoice i) {
        LocalDate today = LocalDate.now();
        boolean open = i.getStatus() == InvoiceStatus.ISSUED || i.getStatus() == InvoiceStatus.PARTIALLY_PAID;
        boolean overdue = open && i.getDueDate().isBefore(today);
        return new InvoiceSummary(i.getId(), i.getNumber(), i.getCustomer().getId(), i.getCustomer().getName(),
                i.getSalesOrder() == null ? null : i.getSalesOrder().getNumber(), i.getIssueDate(), i.getDueDate(), i.getTotal(),
                i.getAmountPaid(), i.getAmountCredited(), i.balance(), i.getStatus(), overdue,
                overdue ? ChronoUnit.DAYS.between(i.getDueDate(), today) : 0);
    }

    static PaymentView paymentView(CustomerPayment p) {
        return new PaymentView(p.getId(), p.getNumber(), p.getInvoice().getId(), p.getInvoice().getNumber(), p.getCustomer().getId(),
                p.getCustomer().getName(), p.getPaymentDate(), p.getAmount(), p.getMethod(), p.getReference(), p.getCreatedBy());
    }

    @Transactional(readOnly = true)
    public InvoiceView invoiceView(Long id) {
        Invoice i = invoices.findById(id).orElseThrow(() -> new NotFoundException("Invoice", id));
        SalesOrder o = orders.findDetailed(i.getSalesOrder().getId()).orElseThrow();
        List<ReturnView> rv = returns.findByInvoice(id).stream().map(r -> new ReturnView(r.getId(), r.getNumber(), r.getReturnDate(),
                r.getReason(), r.getSubtotal(), r.getTax(), r.getTotal(), r.getLines().stream()
                .map(l -> new ReturnLineView(l.getProduct().getId(), l.getProduct().getSku(), l.getProduct().getName(), l.getQuantity(),
                        l.getUnitPrice(), l.getLineTotal())).toList())).toList();
        return new InvoiceView(summary(i), o.getId(), i.getSubtotal(), i.getTax(), i.getCustomer().getEmail(),
                String.join(", ", java.util.stream.Stream.of(i.getCustomer().getAddress(), i.getCustomer().getCity())
                        .filter(s -> s != null && !s.isBlank()).toList()),
                o.getLines().stream().map(SalesService::lineView).toList(),
                payments.findByInvoiceIdOrderByIdAsc(id).stream().map(SalesService::paymentView).toList(), rv);
    }
}
