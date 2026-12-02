package com.orvanta.erp.sales;

import com.orvanta.erp.accounting.PaymentMethod;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class SalesDtos {
    private SalesDtos() {
    }

    public record LineRequest(@NotNull Long productId, @Positive int quantity, @NotNull @PositiveOrZero BigDecimal unitPrice,
                              @DecimalMin("0") @DecimalMax("100") BigDecimal discountPct) {
    }

    public record SalesOrderRequest(@NotNull Long customerId, @NotNull Long warehouseId, LocalDate orderDate,
                                    LocalDate expectedDate, @Size(max = 500) String notes,
                                    @NotEmpty @Valid List<LineRequest> lines) {
    }

    public record LineView(Long id, Long productId, String sku, String productName, String unit, int quantity,
                           BigDecimal unitPrice, BigDecimal discountPct, BigDecimal taxRate, BigDecimal lineTotal) {
    }

    public record SalesOrderSummary(Long id, String number, Long customerId, String customerName, String warehouseCode,
                                    LocalDate orderDate, LocalDate expectedDate, SalesOrderStatus status, BigDecimal total,
                                    String createdBy, Instant createdAt) {
    }

    public record SalesOrderView(Long id, String number, Long customerId, String customerName, Long warehouseId,
                                 String warehouseCode, LocalDate orderDate, LocalDate expectedDate, SalesOrderStatus status,
                                 BigDecimal subtotal, BigDecimal discount, BigDecimal tax, BigDecimal total, String notes,
                                 String createdBy, Instant createdAt, Long invoiceId, String invoiceNumber, List<LineView> lines,
                                 long version) {
    }

    public record InvoiceSummary(Long id, String number, Long customerId, String customerName, String salesOrderNumber,
                                 LocalDate issueDate, LocalDate dueDate, BigDecimal total, BigDecimal amountPaid,
                                 BigDecimal amountCredited, BigDecimal balance, InvoiceStatus status, boolean overdue, long daysOverdue) {
    }

    public record PaymentView(Long id, String number, Long invoiceId, String invoiceNumber, Long customerId, String customerName,
                              LocalDate paymentDate, BigDecimal amount, PaymentMethod method, String reference, String createdBy) {
    }

    public record ReturnLineView(Long productId, String sku, String productName, int quantity, BigDecimal unitPrice, BigDecimal lineTotal) {
    }

    public record ReturnView(Long id, String number, LocalDate returnDate, String reason, BigDecimal subtotal, BigDecimal tax,
                             BigDecimal total, List<ReturnLineView> lines) {
    }

    public record InvoiceView(InvoiceSummary invoice, Long salesOrderId, BigDecimal subtotal, BigDecimal tax,
                              String customerEmail, String customerAddress, List<LineView> lines, List<PaymentView> payments,
                              List<ReturnView> returns) {
    }

    public record PaymentRequest(@NotNull @Positive BigDecimal amount, @NotNull PaymentMethod method, LocalDate paymentDate,
                                 @Size(max = 80) String reference) {
    }

    public record ReturnLineRequest(@NotNull Long productId, @Positive int quantity) {
    }

    public record ReturnRequest(@NotBlank @Size(max = 255) String reason, LocalDate returnDate,
                                @NotEmpty @Valid List<ReturnLineRequest> lines) {
    }
}
