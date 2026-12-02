package com.orvanta.erp.seed;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.ExpenseCategory;
import com.orvanta.erp.accounting.ExpenseService;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.inventory.*;
import com.orvanta.erp.partners.*;
import com.orvanta.erp.purchasing.PurchaseOrder;
import com.orvanta.erp.purchasing.PurchasingDtos;
import com.orvanta.erp.purchasing.PurchasingService;
import com.orvanta.erp.sales.Invoice;
import com.orvanta.erp.sales.InvoiceRepository;
import org.springframework.data.domain.Sort;
import com.orvanta.erp.sales.SalesDtos;
import com.orvanta.erp.sales.SalesOrder;
import com.orvanta.erp.sales.SalesService;
import com.orvanta.erp.security.Role;
import com.orvanta.erp.security.User;
import com.orvanta.erp.security.UserRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Seeds a realistic demo company (six months of trading) on first start. Runs only when the users table is empty
 * and {@code app.seed.enabled=true}. All data is created through the real services, so every ledger entry,
 * stock movement and audit record is consistent.
 */
@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true")
public class DemoDataSeeder implements ApplicationRunner {
    public static final String DEMO_PASSWORD = "Orvanta@123";
    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final CategoryRepository categories;
    private final WarehouseRepository warehouses;
    private final ProductRepository products;
    private final SupplierRepository suppliers;
    private final CustomerRepository customers;
    private final StockLevelRepository levels;
    private final PurchasingService purchasing;
    private final SalesService sales;
    private final ExpenseService expenses;
    private final LedgerService ledger;
    private final TransactionTemplate tx;
    private final InventoryService inventory;
    private final InvoiceRepository invoices;
    private final PeopleAndProjectsSeed people;
    private final com.orvanta.erp.pos.PosDemoSeed pos;
    private final Random rnd = new Random(42);
    private final LocalDate today = LocalDate.now();
    private int skipped;
    private final java.util.Map<String, Integer> skipReasons = new java.util.TreeMap<>();

    public DemoDataSeeder(UserRepository users, PasswordEncoder encoder, CategoryRepository categories, WarehouseRepository warehouses,
                          ProductRepository products, SupplierRepository suppliers, CustomerRepository customers, StockLevelRepository levels,
                          PurchasingService purchasing, SalesService sales, ExpenseService expenses, LedgerService ledger, TransactionTemplate tx,
                          InventoryService inventory, InvoiceRepository invoices, PeopleAndProjectsSeed people,
                          com.orvanta.erp.pos.PosDemoSeed pos) {
        this.people = people;
        this.pos = pos;
        this.users = users;
        this.encoder = encoder;
        this.categories = categories;
        this.warehouses = warehouses;
        this.products = products;
        this.suppliers = suppliers;
        this.customers = customers;
        this.levels = levels;
        this.purchasing = purchasing;
        this.sales = sales;
        this.expenses = expenses;
        this.ledger = ledger;
        this.tx = tx;
        this.inventory = inventory;
        this.invoices = invoices;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (users.count() > 0) {
            return;
        }
        long started = System.currentTimeMillis();
        log.info("Seeding Orvanta demo data (first start)...");
        try {
            runAs("admin", Role.ADMIN, this::seed);
        } finally {
            SecurityContextHolder.clearContext();
        }
        log.info("Demo data ready in {} ms ({} optional steps skipped). Log in as admin / {}", System.currentTimeMillis() - started, skipped, DEMO_PASSWORD);
        if (!skipReasons.isEmpty()) log.info("Skipped seed steps (expected: random demo orders that hit business rules): {}", skipReasons);
    }

    private void runAs(String username, Role role, Runnable action) {
        var previous = SecurityContextHolder.getContext().getAuthentication();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
        try {
            action.run();
        } finally {
            SecurityContextHolder.getContext().setAuthentication(previous);
        }
    }

    private void step(Runnable r) {
        try {
            tx.executeWithoutResult(s -> r.run());
        } catch (RuntimeException e) {
            skipped++;
            skipReasons.merge(String.valueOf(e.getMessage()).replaceAll("\\d+(\\.\\d+)?", "#"), 1, Integer::sum);
            log.debug("Seed step skipped: {}", e.getMessage());
        }
    }

    private void seed() {
        List<User> staff = new ArrayList<>();
        tx.executeWithoutResult(s -> {
            staff.add(user("admin", "Junaid Islam", "admin@orvanta.dev", Role.ADMIN));
            staff.add(user("manager", "Nadia Chowdhury", "manager@orvanta.dev", Role.MANAGER));
            staff.add(user("accountant", "Farhan Ahmed", "accountant@orvanta.dev", Role.ACCOUNTANT));
            staff.add(user("sales", "Tasnim Hossain", "sales@orvanta.dev", Role.SALES));
            staff.add(user("warehouse", "Rakib Hasan", "warehouse@orvanta.dev", Role.WAREHOUSE));
            staff.add(user("cashier", "Mitu Akter", "cashier@orvanta.dev", Role.CASHIER));
            masterData(staff.get(3));
            ledger.post(today.minusDays(200), "Owner capital contribution", "OPENING", "CAPITAL",
                    new Posting().dr(Accounts.BANK, new BigDecimal("11500000")).dr(Accounts.CASH, new BigDecimal("500000"))
                            .cr(Accounts.CAPITAL, new BigDecimal("12000000")));
        });
        List<Long> productIds = products.findAll().stream().map(Product::getId).toList();
        Warehouse main = warehouses.findAll().getFirst();

        // Opening stock: one approved and fully received PO per supplier ~6 months ago.
        for (Supplier sup : suppliers.findAll()) {
            step(() -> {
                List<PurchasingDtos.LineRequest> lines = products.findAll().stream()
                        .filter(p -> p.getPreferredSupplier() != null && p.getPreferredSupplier().getId().equals(sup.getId()))
                        .map(p -> new PurchasingDtos.LineRequest(p.getId(), p.getReorderQty() * 4, p.getCostPrice())).toList();
                if (lines.isEmpty()) {
                    return;
                }
                receiveAndPay(newPo(sup.getId(), main.getId(), today.minusDays(185), lines), today.minusDays(180), today.minusDays(150));
            });
        }
        // Spread some stock into the regional depots.
        step(() -> warehouses.findAll().stream().skip(1).forEach(w -> productIds.stream().limit(10).forEach(pid -> {
            int qty = 15 + rnd.nextInt(20);
            if (levels.availableIn(pid, main.getId()) > qty * 3) {
                transferAt(pid, main, w, qty);
            }
        })));

        List<Customer> custs = customers.findAll();
        // ~26 weeks of trading.
        for (int week = 25; week >= 0; week--) {
            LocalDate weekStart = today.minusWeeks(week).minusDays(today.getDayOfWeek().getValue() - 1L);
            int orders = 8 + rnd.nextInt(5);
            for (int n = 0; n < orders; n++) {
                LocalDate date = weekStart.plusDays(rnd.nextInt(6));
                if (date.isAfter(today)) {
                    date = today;
                }
                Customer c = custs.get(rnd.nextInt(custs.size()));
                tradeOnce(c, main, date, productIds, week);
            }
            if (week % 4 == 0 && week > 0) {
                restock(main, weekStart);
            }
            if (week % 4 == 1) {
                monthlyExpenses(weekStart);
            }
        }
        java.util.Map<String, User> byUsername = new java.util.HashMap<>();
        staff.forEach(u -> byUsername.put(u.getUsername(), u));
        people.seed(today, byUsername, custs, this::step);
        pos.seed(today, this::step);
        anomaliesAndOpenWork(main, custs, productIds);
    }

    private User user(String username, String name, String email, Role role) {
        User u = new User();
        u.setUsername(username);
        u.setFullName(name);
        u.setEmail(email);
        u.setRole(role);
        u.setPasswordHash(encoder.encode(DEMO_PASSWORD));
        return users.save(u);
    }

    private void masterData(User salesRep) {
        String[][] cats = {{"Laptops & Computers", "Notebooks, desktops and workstations"}, {"Networking", "Routers, switches and access points"},
                {"Office Supplies", "Paper, stationery and consumables"}, {"Furniture", "Desks, chairs and storage"},
                {"Accessories", "Peripherals and small electronics"}, {"Printing", "Printers, toner and ink"}};
        List<Category> cs = new ArrayList<>();
        for (String[] c : cats) {
            Category cat = new Category();
            cat.setName(c[0]);
            cat.setDescription(c[1]);
            cs.add(categories.save(cat));
        }
        String[][] whs = {{"DHK-MAIN", "Dhaka Central Warehouse", "Tejgaon I/A, Dhaka"}, {"CTG-PORT", "Chattogram Port Depot", "Agrabad, Chattogram"},
                {"SYL-HUB", "Sylhet Regional Hub", "Zindabazar, Sylhet"}};
        for (String[] w : whs) {
            Warehouse wh = new Warehouse();
            wh.setCode(w[0]);
            wh.setName(w[1]);
            wh.setLocation(w[2]);
            warehouses.save(wh);
        }
        Object[][] sups = {{"SUP-TECH", "TechSource Distribution Ltd", "Imran Kabir", "Dhaka", 30, 10}, {"SUP-NET", "NetLink Systems", "Sabrina Akter", "Dhaka", 45, 14},
                {"SUP-PAPER", "Bengal Paper Mills", "Mahmud Hasan", "Gazipur", 15, 5}, {"SUP-FURN", "Oakline Furniture Co.", "Tanvir Alam", "Narayanganj", 30, 21},
                {"SUP-ACC", "Gadget Hub Wholesale", "Riya Sen", "Chattogram", 30, 7}, {"SUP-PRINT", "PrintPro Imports", "Arif Mollah", "Dhaka", 30, 12}};
        List<Supplier> ss = new ArrayList<>();
        for (Object[] s : sups) {
            Supplier sup = new Supplier();
            sup.setCode((String) s[0]);
            sup.setName((String) s[1]);
            sup.setContactPerson((String) s[2]);
            sup.setCity((String) s[3]);
            sup.setEmail(((String) s[0]).toLowerCase().replace("sup-", "") + "@supplier.example");
            sup.setPhone("+880 17" + (10000000 + rnd.nextInt(89999999)));
            sup.setPaymentTermsDays((int) s[4]);
            sup.setLeadTimeDays((int) s[5]);
            ss.add(suppliers.save(sup));
        }
        // sku, name, category, supplier, unit, cost, price, tax, reorderLevel, reorderQty
        Object[][] ps = {
                {"LAP-1401", "ThinkBook 14 G6 Laptop", 0, 0, "pcs", 72000, 89500, 5, 6, 12},
                {"LAP-1502", "ProBook 450 G10 Laptop", 0, 0, "pcs", 81000, 99000, 5, 5, 10},
                {"DSK-2201", "OptiPlex Micro Desktop", 0, 0, "pcs", 52000, 64500, 5, 4, 8},
                {"MON-2701", "27\" QHD IPS Monitor", 0, 4, "pcs", 21500, 27900, 5, 8, 15},
                {"NET-3001", "Gigabit 24-Port Switch", 1, 1, "pcs", 14800, 19500, 7.5, 5, 10},
                {"NET-3002", "Wi-Fi 6 Access Point", 1, 1, "pcs", 9200, 12900, 7.5, 10, 20},
                {"NET-3003", "Dual-WAN VPN Router", 1, 1, "pcs", 11500, 15800, 7.5, 4, 8},
                {"NET-3004", "Cat6 Cable Box 305m", 1, 1, "box", 6400, 8900, 7.5, 6, 12},
                {"OFF-4001", "A4 Copy Paper 80gsm", 2, 2, "ream", 380, 520, 0, 120, 300},
                {"OFF-4002", "Premium Gel Pens (box of 12)", 2, 2, "box", 210, 340, 0, 60, 150},
                {"OFF-4003", "Spiral Notebook A5", 2, 2, "pcs", 75, 130, 0, 150, 400},
                {"OFF-4004", "Box File (pack of 5)", 2, 2, "pack", 420, 650, 0, 40, 100},
                {"FUR-5001", "Ergonomic Mesh Chair", 3, 3, "pcs", 9800, 14500, 10, 6, 12},
                {"FUR-5002", "Height-Adjustable Desk", 3, 3, "pcs", 24500, 34900, 10, 3, 6},
                {"FUR-5003", "Steel Filing Cabinet", 3, 3, "pcs", 11200, 15900, 10, 3, 6},
                {"ACC-6001", "Wireless Keyboard & Mouse", 4, 4, "set", 1650, 2490, 5, 25, 60},
                {"ACC-6002", "USB-C Docking Station", 4, 4, "pcs", 7400, 10500, 5, 8, 16},
                {"ACC-6003", "Noise-Cancelling Headset", 4, 4, "pcs", 3900, 5600, 5, 12, 30},
                {"ACC-6004", "1080p Webcam", 4, 4, "pcs", 2800, 4200, 5, 12, 30},
                {"ACC-6005", "1TB Portable SSD", 4, 4, "pcs", 8100, 11200, 5, 10, 20},
                {"PRN-7001", "Mono Laser Printer", 5, 5, "pcs", 16500, 22900, 5, 4, 8},
                {"PRN-7002", "Colour Ink Tank Printer", 5, 5, "pcs", 18900, 25500, 5, 3, 6},
                {"PRN-7003", "Laser Toner Cartridge", 5, 5, "pcs", 4200, 6300, 5, 15, 40},
                {"PRN-7004", "Ink Bottle Set (CMYK)", 5, 5, "set", 1450, 2300, 5, 20, 50},
        };
        int ean = 100;
        for (Object[] p : ps) {
            Product pr = new Product();
            pr.setSku((String) p[0]);
            pr.setBarcode("8941000" + String.format("%06d", ean++));
            pr.setName((String) p[1]);
            pr.setCategory(cs.get((int) p[2]));
            pr.setPreferredSupplier(ss.get((int) p[3]));
            pr.setUnit((String) p[4]);
            pr.setCostPrice(new BigDecimal(String.valueOf(p[5])));
            pr.setSalePrice(new BigDecimal(String.valueOf(p[6])).multiply(new BigDecimal("1.10")).setScale(0, java.math.RoundingMode.HALF_UP));
            pr.setTaxRate(new BigDecimal(String.valueOf(p[7])));
            pr.setReorderLevel((int) p[8]);
            pr.setReorderQty((int) p[9]);
            pr.setDescription("%s supplied by %s.".formatted(p[1], ss.get((int) p[3]).getName()));
            products.save(pr);
        }
        Object[][] cust = {
                {"CUS-001", "Meghna Tech Solutions", CustomerType.CORPORATE, "Dhaka", "Dhaka", 1500000, 30},
                {"CUS-002", "Padma Office Mart", CustomerType.RETAIL, "Dhaka", "Dhaka", 400000, 15},
                {"CUS-003", "Karnaphuli Traders", CustomerType.WHOLESALE, "Chattogram", "Chattogram", 900000, 30},
                {"CUS-004", "Surma IT Services", CustomerType.CORPORATE, "Sylhet", "Sylhet", 700000, 30},
                {"CUS-005", "Jamuna Distributors", CustomerType.DISTRIBUTOR, "Rajshahi", "Rajshahi", 1200000, 45},
                {"CUS-006", "Rupsha Stationers", CustomerType.RETAIL, "Khulna", "Khulna", 250000, 15},
                {"CUS-007", "BlueBay Software Ltd", CustomerType.CORPORATE, "Dhaka", "Dhaka", 1000000, 30},
                {"CUS-008", "Green Delta Pharma", CustomerType.CORPORATE, "Gazipur", "Dhaka", 1300000, 45},
                {"CUS-009", "Teesta Retail Chain", CustomerType.WHOLESALE, "Rangpur", "Rangpur", 600000, 30},
                {"CUS-010", "Lalbagh Electronics", CustomerType.RETAIL, "Dhaka", "Dhaka", 300000, 15},
                {"CUS-011", "Coxs Bazar Resorts Group", CustomerType.CORPORATE, "Cox's Bazar", "Chattogram", 800000, 30},
                {"CUS-012", "Barishal Learning Center", CustomerType.RETAIL, "Barishal", "Barishal", 200000, 30},
        };
        for (Object[] c : cust) {
            Customer cu = new Customer();
            cu.setCode((String) c[0]);
            cu.setName((String) c[1]);
            cu.setType((CustomerType) c[2]);
            cu.setCity((String) c[3]);
            cu.setRegion((String) c[4]);
            cu.setCreditLimit(new BigDecimal(String.valueOf(c[5])));
            cu.setPaymentTermsDays((int) c[6]);
            cu.setContactPerson(List.of("Rahim Uddin", "Sadia Islam", "Kamal Hossain", "Nusrat Jahan", "Fahim Reza", "Lamia Karim").get(rnd.nextInt(6)));
            cu.setEmail("accounts@" + ((String) c[1]).toLowerCase().replaceAll("[^a-z]", "").substring(0, 8) + ".example");
            cu.setPhone("+880 18" + (10000000 + rnd.nextInt(89999999)));
            cu.setAddress((10 + rnd.nextInt(80)) + " Main Road");
            cu.setSalesRep(salesRep);
            customers.save(cu);
        }
    }

    private PurchaseOrder newPo(Long supplierId, Long warehouseId, LocalDate date, List<PurchasingDtos.LineRequest> lines) {
        PurchaseOrder po = purchasing.create(new PurchasingDtos.PurchaseOrderRequest(supplierId, warehouseId, date, null, null, lines));
        purchasing.submit(po.getId());
        if (po.getStatus() == com.orvanta.erp.purchasing.PurchaseOrderStatus.PENDING_APPROVAL) {
            purchasing.approve(po.getId());
        }
        return po;
    }

    private void receiveAndPay(PurchaseOrder po, LocalDate receiptDate, LocalDate payDate) {
        PurchaseOrder full = purchasing.find(po.getId());
        purchasing.receive(po.getId(), new PurchasingDtos.ReceiveRequest(receiptDate, "Delivered in full",
                full.getLines().stream().map(l -> new PurchasingDtos.ReceiveLine(l.getId(), l.getQuantity())).toList()));
        if (!payDate.isAfter(today)) {
            BigDecimal payable = purchasing.find(po.getId()).getReceivedValue();
            purchasing.pay(po.getId(), new PurchasingDtos.SupplierPaymentRequest(payable, PaymentMethod.BANK_TRANSFER, payDate, "TT-" + po.getNumber()));
        }
    }

    private void transferAt(Long productId, Warehouse from, Warehouse to, int qty) {
        inventory.transfer(productId, from.getId(), to.getId(), qty, "Opening stock distribution");
    }

    private void tradeOnce(Customer c, Warehouse wh, LocalDate date, List<Long> productIds, int weeksAgo) {
        step(() -> {
            int lines = 1 + rnd.nextInt(3);
            List<SalesDtos.LineRequest> req = new ArrayList<>();
            List<Long> used = new ArrayList<>();
            for (int i = 0; i < lines; i++) {
                Long pid = productIds.get(rnd.nextInt(productIds.size()));
                if (used.contains(pid)) {
                    continue;
                }
                used.add(pid);
                Product p = products.findById(pid).orElseThrow();
                int base = p.getSalePrice().compareTo(BigDecimal.valueOf(5000)) > 0 ? 1 + rnd.nextInt(3) : 5 + rnd.nextInt(30);
                BigDecimal discount = c.getType() == CustomerType.WHOLESALE || c.getType() == CustomerType.DISTRIBUTOR ? BigDecimal.valueOf(5) : BigDecimal.ZERO;
                req.add(new SalesDtos.LineRequest(pid, base, p.getSalePrice(), discount));
            }
            SalesOrder so = sales.create(new SalesDtos.SalesOrderRequest(c.getId(), wh.getId(), date, date.plusDays(3), null, req));
            if (weeksAgo == 0 && rnd.nextInt(3) == 0) {
                return; // leave some drafts for the demo
            }
            sales.confirm(so.getId());
            if (weeksAgo == 0 && rnd.nextInt(2) == 0) {
                return; // confirmed, waiting for delivery
            }
            LocalDate delivered = date.plusDays(1).isAfter(today) ? today : date.plusDays(1);
            sales.deliver(so.getId(), delivered);
            Invoice inv = sales.invoice(so.getId(), delivered);
            int roll = rnd.nextInt(100);
            LocalDate payDate = inv.getDueDate().minusDays(rnd.nextInt(Math.max(c.getPaymentTermsDays(), 1)) / 2).plusDays(roll > 80 ? 20 : 0);
            if (roll < 95 && !payDate.isAfter(today)) {
                BigDecimal amount = roll < 6 ? inv.getTotal().divide(BigDecimal.TWO, 2, java.math.RoundingMode.HALF_UP) : inv.getTotal();
                sales.recordPayment(inv.getId(), new SalesDtos.PaymentRequest(amount,
                        roll % 3 == 0 ? PaymentMethod.CASH : PaymentMethod.BANK_TRANSFER, payDate, null));
            }
        });
    }

    private void restock(Warehouse wh, LocalDate date) {
        for (Supplier sup : suppliers.findAll()) {
            step(() -> {
                List<PurchasingDtos.LineRequest> lines = products.findAll().stream()
                        .filter(p -> p.getPreferredSupplier().getId().equals(sup.getId()))
                        .filter(p -> levels.totalFor(p.getId()) < p.getReorderLevel() * 2 && rnd.nextInt(5) > 0)
                        .map(p -> new PurchasingDtos.LineRequest(p.getId(), p.getReorderQty() * 3,
                                p.getCostPrice().multiply(BigDecimal.valueOf(0.97 + rnd.nextDouble() * 0.08)).setScale(2, java.math.RoundingMode.HALF_UP)))
                        .toList();
                if (lines.isEmpty()) {
                    return;
                }
                PurchaseOrder po = newPo(sup.getId(), wh.getId(), date, lines);
                LocalDate arrival = date.plusDays(sup.getLeadTimeDays());
                if (!arrival.isAfter(today)) {
                    receiveAndPay(po, arrival, arrival.plusDays(sup.getPaymentTermsDays()));
                }
            });
        }
    }

    private void monthlyExpenses(LocalDate date) {
        step(() -> {
            expense(ExpenseCategory.RENT, "Warehouse & office rent", date, 120000, PaymentMethod.BANK_TRANSFER);
            expense(ExpenseCategory.UTILITIES, "Electricity, water & internet", date.plusDays(2), 38000 + rnd.nextInt(9000), PaymentMethod.BANK_TRANSFER);
            expense(ExpenseCategory.MARKETING, "Digital ads & promotions", date.plusDays(3), 30000 + rnd.nextInt(12000), PaymentMethod.CARD);
            expense(ExpenseCategory.SOFTWARE, "Cloud & SaaS subscriptions", date.plusDays(3), 18500, PaymentMethod.CARD);
            expense(ExpenseCategory.TRAVEL, "Sales team travel", date.plusDays(4), 12000 + rnd.nextInt(10000), PaymentMethod.CASH);
            expense(ExpenseCategory.OFFICE_SUPPLIES, "Office consumables", date.plusDays(4), 6000 + rnd.nextInt(5000), PaymentMethod.CASH);
        });
    }

    private void expense(ExpenseCategory cat, String desc, LocalDate date, long amount, PaymentMethod method) {
        if (date.isAfter(today)) {
            return;
        }
        expenses.record(new com.orvanta.erp.accounting.AccountingDtos.ExpenseRequest(cat, desc, null, date, BigDecimal.valueOf(amount), method, null));
    }

    private void anomaliesAndOpenWork(Warehouse main, List<Customer> custs, List<Long> productIds) {
        // Deliberate anomalies so the detector has something to show.
        step(() -> {
            expense(ExpenseCategory.MARKETING, "Billboard campaign - Gulshan", today.minusDays(9), 285000, PaymentMethod.BANK_TRANSFER);
            expense(ExpenseCategory.UTILITIES, "Generator fuel top-up", today.minusDays(6), 27450, PaymentMethod.CASH);
            expense(ExpenseCategory.UTILITIES, "Generator fuel top-up", today.minusDays(5), 27450, PaymentMethod.CASH);
        });
        step(() -> {
            LocalDate saturday = today.minusDays((today.getDayOfWeek().getValue() + 1) % 7 + 7);
            for (int i = 0; i < 3; i++) {
                ledger.post(today.minusDays(40 + i * 15), "Petty cash replenishment", "MANUAL", null,
                        new Posting().dr(Accounts.CASH, BigDecimal.valueOf(15000 + i * 2500)).cr(Accounts.BANK, BigDecimal.valueOf(15000 + i * 2500)));
            }
            ledger.post(saturday, "Equipment purchase - server rack", "MANUAL", null,
                    new Posting().dr("1500", BigDecimal.valueOf(250000)).cr(Accounts.BANK, BigDecimal.valueOf(250000)));
        });
        // A sales return on a recent invoice.
        step(() -> {
            var inv = sales.invoiceView(lastInvoiceId());
            var line = inv.lines().getFirst();
            sales.createReturn(inv.invoice().id(), new SalesDtos.ReturnRequest("Damaged in transit", today.minusDays(2),
                    List.of(new SalesDtos.ReturnLineRequest(line.productId(), 1))));
        });
        // Purchase orders waiting for approval (created by the warehouse user, above the threshold).
        runAs("warehouse", Role.WAREHOUSE, () -> step(() -> {
            Supplier tech = suppliers.findAll().getFirst();
            List<PurchasingDtos.LineRequest> lines = products.findAll().stream().filter(p -> p.getPreferredSupplier().getId().equals(tech.getId()))
                    .limit(2).map(p -> new PurchasingDtos.LineRequest(p.getId(), p.getReorderQty(), p.getCostPrice())).toList();
            PurchaseOrder po = purchasing.create(new PurchasingDtos.PurchaseOrderRequest(tech.getId(), main.getId(), today, null,
                    "Quarter-end laptop refresh for corporate accounts", lines));
            purchasing.submit(po.getId());
        }));
        runAs("warehouse", Role.WAREHOUSE, () -> step(() -> {
            Supplier paper = suppliers.findAll().get(2);
            List<PurchasingDtos.LineRequest> lines = products.findAll().stream().filter(p -> p.getPreferredSupplier().getId().equals(paper.getId()))
                    .map(p -> new PurchasingDtos.LineRequest(p.getId(), p.getReorderQty(), p.getCostPrice())).toList();
            PurchaseOrder po = purchasing.create(new PurchasingDtos.PurchaseOrderRequest(paper.getId(), main.getId(), today.minusDays(1), null,
                    "Monthly stationery restock", lines));
            purchasing.submit(po.getId());
        }));
    }

    private Long lastInvoiceId() {
        return invoices.findAll(Sort.by(Sort.Direction.DESC, "id")).getFirst().getId();
    }
}
