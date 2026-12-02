package com.orvanta.erp.support;

import com.orvanta.erp.inventory.*;
import com.orvanta.erp.partners.*;
import com.orvanta.erp.security.Role;
import com.orvanta.erp.security.User;
import com.orvanta.erp.security.UserRepository;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Small builders for test fixtures (each call creates uniquely-coded records so tests stay independent). */
@Component
public class TestData {
    public static final String PASSWORD = "Secret#2026";
    private final ProductRepository products;
    private final WarehouseRepository warehouses;
    private final CustomerRepository customers;
    private final SupplierRepository suppliers;
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public TestData(ProductRepository products, WarehouseRepository warehouses, CustomerRepository customers,
                    SupplierRepository suppliers, UserRepository users, PasswordEncoder encoder) {
        this.products = products;
        this.warehouses = warehouses;
        this.customers = customers;
        this.suppliers = suppliers;
        this.users = users;
        this.encoder = encoder;
    }

    private static String code() {
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    @Transactional
    public Warehouse warehouse() {
        Warehouse w = new Warehouse();
        w.setCode("W" + code());
        w.setName("Test warehouse");
        return warehouses.save(w);
    }

    @Transactional
    public Supplier supplier() {
        Supplier s = new Supplier();
        s.setCode("S" + code());
        s.setName("Supplier " + code());
        s.setLeadTimeDays(5);
        return suppliers.save(s);
    }

    @Transactional
    public Customer customer(BigDecimal creditLimit) {
        Customer c = new Customer();
        c.setCode("C" + code());
        c.setName("Customer " + code());
        c.setCreditLimit(creditLimit);
        c.setPaymentTermsDays(30);
        return customers.save(c);
    }

    @Transactional
    public Product product(String cost, String price, String taxRate, Supplier supplier) {
        Product p = new Product();
        p.setSku("P" + code());
        p.setName("Product " + code());
        p.setCostPrice(new BigDecimal(cost));
        p.setSalePrice(new BigDecimal(price));
        p.setTaxRate(new BigDecimal(taxRate));
        p.setReorderLevel(5);
        p.setReorderQty(20);
        p.setPreferredSupplier(supplier);
        return products.save(p);
    }

    @Transactional
    public User user(String username, Role role) {
        return users.findByUsernameIgnoreCase(username).orElseGet(() -> {
            User u = new User();
            u.setUsername(username);
            u.setFullName(username);
            u.setEmail(username + "@test.local");
            u.setRole(role);
            u.setPasswordHash(encoder.encode(PASSWORD));
            return users.save(u);
        });
    }
}
