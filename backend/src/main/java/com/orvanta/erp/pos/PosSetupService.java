package com.orvanta.erp.pos;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.partners.CustomerRepository;
import com.orvanta.erp.partners.CustomerType;
import com.orvanta.erp.pos.PosDtos.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Outlets, registers, the terminal catalog, customer lookup / quick-add and parked carts. */
@Service
@Transactional(readOnly = true)
public class PosSetupService {
    private final PosOutletRepository outlets;
    private final PosRegisterRepository registers;
    private final PosSessionRepository sessions;
    private final PosHeldCartRepository held;
    private final CustomerRepository customers;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final JdbcClient jdbc;

    PosSetupService(PosOutletRepository outlets, PosRegisterRepository registers, PosSessionRepository sessions, PosHeldCartRepository held,
                    CustomerRepository customers, DocumentNumberService numbers, AuditService audit, JdbcClient jdbc) {
        this.outlets = outlets;
        this.registers = registers;
        this.sessions = sessions;
        this.held = held;
        this.customers = customers;
        this.numbers = numbers;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    public List<OutletView> outlets() {
        Map<Long, PosSession> open = sessions.findByStatus(PosSession.Status.OPEN).stream()
                .collect(Collectors.toMap(s -> s.getRegister().getId(), Function.identity()));
        Map<Long, List<PosRegister>> byOutlet = registers.findByActiveTrueOrderByCode().stream()
                .collect(Collectors.groupingBy(r -> r.getOutlet().getId()));
        return outlets.findByActiveTrueOrderByCode().stream().map(o -> new OutletView(o.getId(), o.getCode(), o.getName(), o.getAddress(),
                o.getWarehouse().getId(), o.getWarehouse().getCode(), o.getWarehouse().getName(),
                byOutlet.getOrDefault(o.getId(), List.of()).stream().map(r -> registerView(r, open.get(r.getId()))).toList())).toList();
    }

    static RegisterView registerView(PosRegister r, PosSession open) {
        return new RegisterView(r.getId(), r.getCode(), r.getName(), r.getOutlet().getId(), r.getOutlet().getName(),
                r.getOutlet().getWarehouse().getId(), r.getOutlet().getWarehouse().getCode(),
                open == null ? null : PosSessionService.summary(open, 0, BigDecimal.ZERO, null));
    }

    PosRegister register(Long id) {
        return registers.findWithOutletById(id).orElseThrow(() -> new NotFoundException("Register", id));
    }

    /** Every active product with its on-hand quantity in the register's warehouse; one query, filtered client-side. */
    public Catalog catalog(Long registerId) {
        PosRegister r = register(registerId);
        Long wh = r.getOutlet().getWarehouse().getId();
        List<CatalogItem> items = jdbc.sql("""
                SELECT p.id, p.sku, p.barcode, p.name, c.name AS category, p.unit, p.sale_price, p.tax_rate,
                       COALESCE(sl.quantity, 0) AS stock
                FROM products p
                LEFT JOIN categories c ON c.id = p.category_id
                LEFT JOIN stock_levels sl ON sl.product_id = p.id AND sl.warehouse_id = :wh
                WHERE p.active
                ORDER BY c.name NULLS LAST, p.name
                """).param("wh", wh).query((rs, i) -> new CatalogItem(rs.getLong("id"), rs.getString("sku"), rs.getString("barcode"),
                rs.getString("name"), rs.getString("category"), rs.getString("unit"), rs.getBigDecimal("sale_price"),
                rs.getBigDecimal("tax_rate"), rs.getInt("stock"))).list();
        List<String> categories = items.stream().map(CatalogItem::category).filter(c -> c != null).distinct().toList();
        return new Catalog(r.getId(), wh, r.getOutlet().getWarehouse().getCode(), categories, items);
    }

    public List<CustomerHit> findCustomers(String q) {
        String term = q == null ? "" : q.trim();
        return jdbc.sql("""
                SELECT id, code, name, phone, email, loyalty_points FROM customers
                WHERE active AND (:q = '' OR name ILIKE '%' || :q || '%' OR phone ILIKE '%' || :q || '%'
                                  OR email ILIKE '%' || :q || '%' OR code ILIKE '%' || :q || '%')
                ORDER BY loyalty_points DESC, name LIMIT 12
                """).param("q", term).query((rs, i) -> new CustomerHit(rs.getLong("id"), rs.getString("code"), rs.getString("name"),
                rs.getString("phone"), rs.getString("email"), rs.getInt("loyalty_points"))).list();
    }

    @Transactional
    public CustomerHit quickAddCustomer(QuickCustomerRequest req) {
        if (req.phone() != null && !req.phone().isBlank()
                && jdbc.sql("SELECT count(*) FROM customers WHERE phone = :p").param("p", req.phone().trim()).query(Long.class).single() > 0) {
            throw new BusinessException("A customer with phone %s already exists".formatted(req.phone().trim()));
        }
        Customer c = new Customer();
        c.setCode(numbers.next("CUS"));
        c.setName(req.name().trim());
        c.setPhone(blankToNull(req.phone()));
        c.setEmail(blankToNull(req.email()));
        c.setType(CustomerType.RETAIL);
        c.setPaymentTermsDays(0);
        customers.save(c);
        audit.record("CREATED", "Customer", c.getId(), "POS quick-add %s %s".formatted(c.getCode(), c.getName()));
        return new CustomerHit(c.getId(), c.getCode(), c.getName(), c.getPhone(), c.getEmail(), 0);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    // ---- parked carts
    public List<HeldCartView> held(Long registerId) {
        return held.findByRegisterIdOrderByCreatedAtDesc(registerId).stream().map(h -> view(h, false)).toList();
    }

    @Transactional
    public HeldCartView hold(HoldRequest req) {
        PosHeldCart h = new PosHeldCart();
        h.setRegister(register(req.registerId()));
        h.setCashier(CurrentUser.username());
        h.setLabel(req.label().trim());
        h.setCustomerName(blankToNull(req.customerName()));
        h.setItemCount(req.itemCount());
        h.setTotal(req.total());
        h.setPayload(req.payload());
        held.save(h);
        return view(h, false);
    }

    /** Resuming hands the cart back to the terminal and removes it from the parked list. */
    @Transactional
    public HeldCartView resume(Long id) {
        PosHeldCart h = held.findById(id).orElseThrow(() -> new NotFoundException("Parked cart", id));
        HeldCartView v = view(h, true);
        held.delete(h);
        return v;
    }

    @Transactional
    public void discard(Long id) {
        held.delete(held.findById(id).orElseThrow(() -> new NotFoundException("Parked cart", id)));
    }

    private static HeldCartView view(PosHeldCart h, boolean withPayload) {
        return new HeldCartView(h.getId(), h.getRegister().getId(), h.getCashier(), h.getLabel(), h.getCustomerName(), h.getItemCount(),
                h.getTotal(), h.getCreatedAt(), withPayload ? h.getPayload() : null);
    }
}
