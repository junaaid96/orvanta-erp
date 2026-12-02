package com.orvanta.erp.sales;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.sales.SalesDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Sales")
@RestController
@RequestMapping("/api")
public class SalesController {
    private static final LocalDate MIN = LocalDate.of(2000, 1, 1);
    private static final LocalDate MAX = LocalDate.of(2999, 12, 31);
    private final SalesService sales;
    private final SalesOrderRepository orders;
    private final InvoiceRepository invoices;
    private final CustomerPaymentRepository payments;
    private final InvoicePdfService pdf;

    public SalesController(SalesService sales, SalesOrderRepository orders, InvoiceRepository invoices,
                           CustomerPaymentRepository payments, InvoicePdfService pdf, AuditService audit) {
        this.sales = sales;
        this.orders = orders;
        this.invoices = invoices;
        this.payments = payments;
        this.pdf = pdf;
    }

    // ------------------------------------------------ sales orders
    @GetMapping("/sales-orders")
    @Transactional(readOnly = true)
    public PageResponse<SalesOrderSummary> orders(@RequestParam(defaultValue = "") String q,
                                                  @RequestParam(required = false) SalesOrderStatus status,
                                                  @RequestParam(required = false) Long customerId,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(orders.search(q.trim().toLowerCase(), status, customerId, from == null ? MIN : from, to == null ? MAX : to,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "orderDate", "id"))), SalesService::summary);
    }

    @GetMapping("/sales-orders/export")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> exportOrders(@RequestParam(required = false) SalesOrderStatus status) {
        List<SalesOrderSummary> rows = orders.search("", status, null, MIN, MAX, PageRequest.of(0, 20_000, Sort.by(Sort.Direction.DESC, "orderDate")))
                .map(SalesService::summary).getContent();
        return Csv.download("sales-orders.csv", List.of("Number", "Date", "Customer", "Warehouse", "Status", "Total", "Created by"), rows,
                o -> List.of(o.number(), o.orderDate(), o.customerName(), o.warehouseCode(), o.status(), o.total(), o.createdBy()));
    }

    @GetMapping("/sales-orders/{id}")
    @Transactional(readOnly = true)
    public SalesOrderView order(@PathVariable Long id) {
        return sales.view(sales.find(id));
    }

    @PostMapping("/sales-orders")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public SalesOrderView create(@Valid @RequestBody SalesOrderRequest req) {
        return sales.view(sales.create(req));
    }

    @PutMapping("/sales-orders/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public SalesOrderView update(@PathVariable Long id, @Valid @RequestBody SalesOrderRequest req) {
        return sales.view(sales.update(id, req));
    }

    @PostMapping("/sales-orders/{id}/confirm")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public SalesOrderView confirm(@PathVariable Long id) {
        return sales.view(sales.confirm(id));
    }

    @Operation(summary = "Ship the goods: removes stock and books cost of goods sold")
    @PostMapping("/sales-orders/{id}/deliver")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public SalesOrderView deliver(@PathVariable Long id) {
        return sales.view(sales.deliver(id, LocalDate.now()));
    }

    @PostMapping("/sales-orders/{id}/invoice")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT','SALES')")
    @Transactional
    public InvoiceSummary invoiceOrder(@PathVariable Long id) {
        return SalesService.summary(sales.invoice(id, LocalDate.now()));
    }

    @PostMapping("/sales-orders/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','SALES')")
    @Transactional
    public SalesOrderView cancel(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        return sales.view(sales.cancel(id, body == null ? null : body.get("reason")));
    }

    // ------------------------------------------------ invoices
    @GetMapping("/invoices")
    @Transactional(readOnly = true)
    public PageResponse<InvoiceSummary> invoices(@RequestParam(defaultValue = "") String q,
                                                 @RequestParam(required = false) InvoiceStatus status,
                                                 @RequestParam(required = false) Long customerId,
                                                 @RequestParam(defaultValue = "false") boolean overdue,
                                                 @RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(invoices.search(q.trim().toLowerCase(), status, customerId, overdue, LocalDate.now(), MIN, MAX,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "issueDate", "id"))), SalesService::summary);
    }

    @GetMapping("/invoices/export")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> exportInvoices() {
        List<InvoiceSummary> rows = invoices.search("", null, null, false, LocalDate.now(), MIN, MAX,
                PageRequest.of(0, 20_000, Sort.by(Sort.Direction.DESC, "issueDate"))).map(SalesService::summary).getContent();
        return Csv.download("invoices.csv", List.of("Number", "Customer", "Order", "Issued", "Due", "Total", "Paid", "Credited", "Balance", "Status", "Days overdue"),
                rows, i -> List.of(i.number(), i.customerName(), i.salesOrderNumber() == null ? "" : i.salesOrderNumber(), i.issueDate(), i.dueDate(),
                        i.total(), i.amountPaid(), i.amountCredited(), i.balance(), i.status(), i.daysOverdue()));
    }

    @GetMapping("/invoices/{id}")
    public InvoiceView getInvoice(@PathVariable Long id) {
        return sales.invoiceView(id);
    }

    @GetMapping(value = "/invoices/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> invoicePdf(@PathVariable Long id) {
        InvoiceView v = sales.invoiceView(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(v.invoice().number() + ".pdf").build().toString())
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf.render(v));
    }

    @PostMapping("/invoices/{id}/payments")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT','SALES')")
    @Transactional
    public PaymentView pay(@PathVariable Long id, @Valid @RequestBody PaymentRequest req) {
        return SalesService.paymentView(sales.recordPayment(id, req));
    }

    @PostMapping("/invoices/{id}/returns")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT','WAREHOUSE')")
    @Transactional
    public InvoiceView createReturn(@PathVariable Long id, @Valid @RequestBody ReturnRequest req) {
        sales.createReturn(id, req);
        return sales.invoiceView(id);
    }

    @GetMapping("/payments")
    @Transactional(readOnly = true)
    public PageResponse<PaymentView> payments(@RequestParam(defaultValue = "") String q,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(payments.search(q.trim().toLowerCase(), PageRequest.of(page, Math.min(size, 500),
                Sort.by(Sort.Direction.DESC, "paymentDate", "id"))), SalesService::paymentView);
    }
}
