package com.orvanta.erp.purchasing;

import com.orvanta.erp.accounting.PaymentMethod;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class PurchasingDtos {
    private PurchasingDtos() {
    }

    public record LineRequest(@NotNull Long productId, @Positive int quantity, @NotNull @PositiveOrZero BigDecimal unitCost) {
    }

    public record PurchaseOrderRequest(@NotNull Long supplierId, @NotNull Long warehouseId, LocalDate orderDate,
                                       LocalDate expectedDate, @Size(max = 500) String notes,
                                       @NotEmpty @Valid List<LineRequest> lines) {
    }

    public record LineView(Long id, Long productId, String sku, String productName, String unit, int quantity, int receivedQty,
                           BigDecimal unitCost, BigDecimal lineTotal) {
    }

    public record PurchaseOrderSummary(Long id, String number, Long supplierId, String supplierName, String warehouseCode,
                                       LocalDate orderDate, LocalDate expectedDate, PurchaseOrderStatus status, BigDecimal total,
                                       BigDecimal receivedValue, BigDecimal amountPaid, BigDecimal payable, boolean requiresApproval,
                                       String createdBy) {
    }

    public record ReceiptView(Long id, String number, LocalDate receiptDate, BigDecimal total, String notes, String createdBy,
                              List<LineView> lines) {
    }

    public record SupplierPaymentView(Long id, String number, LocalDate paymentDate, BigDecimal amount, PaymentMethod method,
                                      String reference, String createdBy) {
    }

    public record PurchaseOrderView(PurchaseOrderSummary order, Long warehouseId, BigDecimal subtotal, String notes,
                                    String approvedBy, Instant approvedAt, Instant createdAt, List<LineView> lines,
                                    List<ReceiptView> receipts, List<SupplierPaymentView> payments, long version) {
    }

    public record ReceiveLine(@NotNull Long lineId, @PositiveOrZero int quantity) {
    }

    public record ReceiveRequest(LocalDate receiptDate, @Size(max = 255) String notes, @NotEmpty @Valid List<ReceiveLine> lines) {
    }

    public record SupplierPaymentRequest(@NotNull @Positive BigDecimal amount, @NotNull PaymentMethod method, LocalDate paymentDate,
                                         @Size(max = 80) String reference) {
    }
}
