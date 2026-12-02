package com.orvanta.erp.partners;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.partners.PartnerDtos.*;
import com.orvanta.erp.security.UserRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Customers & suppliers")
@RestController
@RequestMapping("/api")
@Transactional(readOnly = true)
public class PartnerController {
    private final CustomerRepository customers;
    private final SupplierRepository suppliers;
    private final UserRepository users;
    private final AuditService audit;
    private final JdbcClient jdbc;

    public PartnerController(CustomerRepository customers, SupplierRepository suppliers, UserRepository users,
                             AuditService audit, JdbcClient jdbc) {
        this.customers = customers;
        this.suppliers = suppliers;
        this.users = users;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    // ---------- customers ----------

    @GetMapping("/customers")
    public PageResponse<CustomerView> customers(@RequestParam(defaultValue = "") String q,
                                                @RequestParam(required = false) CustomerType type,
                                                @RequestParam(defaultValue = "false") boolean activeOnly,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size,
                                                @RequestParam(defaultValue = "name") String sort) {
        Page<Customer> result = customers.search(q.trim().toLowerCase(), type, activeOnly,
                PageRequest.of(page, Math.min(size, 500), Sort.by(sort)));
        Map<Long, BigDecimal> balances = customerBalances();
        return PageResponse.of(result, c -> toView(c, balances));
    }

    @GetMapping("/customers/{id}")
    public CustomerView customer(@PathVariable Long id) {
        return toView(customers.findById(id).orElseThrow(() -> new NotFoundException("Customer", id)), customerBalances());
    }

    @GetMapping("/customers/export")
    public ResponseEntity<byte[]> exportCustomers() {
        Map<Long, BigDecimal> balances = customerBalances();
        return Csv.download("customers.csv",
                List.of("Code", "Name", "Type", "Contact", "Email", "Phone", "City", "Region", "Credit limit", "Outstanding", "Active"),
                customers.findAll(Sort.by("name")),
                c -> List.of(c.getCode(), c.getName(), c.getType(), nz(c.getContactPerson()), nz(c.getEmail()), nz(c.getPhone()),
                        nz(c.getCity()), nz(c.getRegion()), c.getCreditLimit(), balances.getOrDefault(c.getId(), BigDecimal.ZERO), c.isActive()));
    }

    @PostMapping("/customers")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public CustomerView createCustomer(@Valid @RequestBody CustomerRequest req) {
        if (customers.existsByCodeIgnoreCase(req.code())) {
            throw new BusinessException("Customer code '%s' already exists".formatted(req.code()));
        }
        Customer c = new Customer();
        apply(c, req);
        customers.save(c);
        audit.record("CREATED", "Customer", c.getId(), "Created customer %s %s".formatted(c.getCode(), c.getName()));
        return toView(c, Map.of());
    }

    @PutMapping("/customers/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public CustomerView updateCustomer(@PathVariable Long id, @Valid @RequestBody CustomerRequest req) {
        Customer c = customers.findById(id).orElseThrow(() -> new NotFoundException("Customer", id));
        apply(c, req);
        audit.record("UPDATED", "Customer", c.getId(), "Updated customer %s %s".formatted(c.getCode(), c.getName()));
        return toView(c, customerBalances());
    }

    private void apply(Customer c, CustomerRequest req) {
        c.setCode(req.code().trim().toUpperCase());
        c.setName(req.name().trim());
        c.setType(req.type());
        c.setContactPerson(req.contactPerson());
        c.setEmail(req.email());
        c.setPhone(req.phone());
        c.setAddress(req.address());
        c.setCity(req.city());
        c.setRegion(req.region());
        c.setCreditLimit(req.creditLimit());
        c.setPaymentTermsDays(req.paymentTermsDays());
        c.setSalesRep(req.salesRepId() == null ? null : users.getReferenceById(req.salesRepId()));
        c.setActive(req.active() == null || req.active());
    }

    private Map<Long, BigDecimal> customerBalances() {
        return jdbc.sql("SELECT customer_id, sum(total - amount_paid - amount_credited) AS bal FROM invoices GROUP BY customer_id")
                .query((rs, n) -> Map.entry(rs.getLong(1), rs.getBigDecimal(2))).list().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    private CustomerView toView(Customer c, Map<Long, BigDecimal> balances) {
        return new CustomerView(c.getId(), c.getCode(), c.getName(), c.getType(), c.getContactPerson(), c.getEmail(), c.getPhone(),
                c.getAddress(), c.getCity(), c.getRegion(), c.getCreditLimit(), c.getPaymentTermsDays(),
                c.getSalesRep() == null ? null : c.getSalesRep().getId(),
                c.getSalesRep() == null ? null : c.getSalesRep().getFullName(), c.isActive(),
                balances.getOrDefault(c.getId(), BigDecimal.ZERO), c.getCreatedAt());
    }

    // ---------- suppliers ----------

    @GetMapping("/suppliers")
    public PageResponse<SupplierView> suppliers(@RequestParam(defaultValue = "") String q,
                                                @RequestParam(defaultValue = "false") boolean activeOnly,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size,
                                                @RequestParam(defaultValue = "name") String sort) {
        Map<Long, BigDecimal> payables = supplierPayables();
        return PageResponse.of(suppliers.search(q.trim().toLowerCase(), activeOnly, PageRequest.of(page, Math.min(size, 500), Sort.by(sort))),
                s -> toView(s, payables));
    }

    @GetMapping("/suppliers/{id}")
    public SupplierView supplier(@PathVariable Long id) {
        return toView(suppliers.findById(id).orElseThrow(() -> new NotFoundException("Supplier", id)), supplierPayables());
    }

    @GetMapping("/suppliers/export")
    public ResponseEntity<byte[]> exportSuppliers() {
        Map<Long, BigDecimal> payables = supplierPayables();
        return Csv.download("suppliers.csv",
                List.of("Code", "Name", "Contact", "Email", "Phone", "City", "Terms (days)", "Lead time (days)", "Payable", "Active"),
                suppliers.findAll(Sort.by("name")),
                s -> List.of(s.getCode(), s.getName(), nz(s.getContactPerson()), nz(s.getEmail()), nz(s.getPhone()), nz(s.getCity()),
                        s.getPaymentTermsDays(), s.getLeadTimeDays(), payables.getOrDefault(s.getId(), BigDecimal.ZERO), s.isActive()));
    }

    @PostMapping("/suppliers")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE','ACCOUNTANT')")
    @Transactional
    public SupplierView createSupplier(@Valid @RequestBody SupplierRequest req) {
        if (suppliers.existsByCodeIgnoreCase(req.code())) {
            throw new BusinessException("Supplier code '%s' already exists".formatted(req.code()));
        }
        Supplier s = new Supplier();
        apply(s, req);
        suppliers.save(s);
        audit.record("CREATED", "Supplier", s.getId(), "Created supplier %s %s".formatted(s.getCode(), s.getName()));
        return toView(s, Map.of());
    }

    @PutMapping("/suppliers/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE','ACCOUNTANT')")
    @Transactional
    public SupplierView updateSupplier(@PathVariable Long id, @Valid @RequestBody SupplierRequest req) {
        Supplier s = suppliers.findById(id).orElseThrow(() -> new NotFoundException("Supplier", id));
        apply(s, req);
        audit.record("UPDATED", "Supplier", s.getId(), "Updated supplier %s %s".formatted(s.getCode(), s.getName()));
        return toView(s, supplierPayables());
    }

    private void apply(Supplier s, SupplierRequest req) {
        s.setCode(req.code().trim().toUpperCase());
        s.setName(req.name().trim());
        s.setContactPerson(req.contactPerson());
        s.setEmail(req.email());
        s.setPhone(req.phone());
        s.setAddress(req.address());
        s.setCity(req.city());
        s.setPaymentTermsDays(req.paymentTermsDays());
        s.setLeadTimeDays(req.leadTimeDays());
        s.setActive(req.active() == null || req.active());
    }

    private Map<Long, BigDecimal> supplierPayables() {
        return jdbc.sql("SELECT supplier_id, sum(received_value - amount_paid) FROM purchase_orders GROUP BY supplier_id")
                .query((rs, n) -> Map.entry(rs.getLong(1), rs.getBigDecimal(2))).list().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    private SupplierView toView(Supplier s, Map<Long, BigDecimal> payables) {
        return new SupplierView(s.getId(), s.getCode(), s.getName(), s.getContactPerson(), s.getEmail(), s.getPhone(), s.getAddress(),
                s.getCity(), s.getPaymentTermsDays(), s.getLeadTimeDays(), s.isActive(),
                payables.getOrDefault(s.getId(), BigDecimal.ZERO), s.getCreatedAt());
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
