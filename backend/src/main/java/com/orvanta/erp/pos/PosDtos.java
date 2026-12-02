package com.orvanta.erp.pos;

import com.orvanta.erp.accounting.PaymentMethod;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class PosDtos {
    private PosDtos() {
    }

    // ---- setup
    public record RegisterView(Long id, String code, String name, Long outletId, String outletName, Long warehouseId,
                               String warehouseCode, SessionSummary openSession) {
    }

    public record OutletView(Long id, String code, String name, String address, Long warehouseId, String warehouseCode,
                             String warehouseName, List<RegisterView> registers) {
    }

    public record CatalogItem(Long id, String sku, String barcode, String name, String category, String unit, BigDecimal price,
                              BigDecimal taxRate, int stock) {
    }

    public record Catalog(Long registerId, Long warehouseId, String warehouseCode, List<String> categories, List<CatalogItem> items) {
    }

    // ---- customers & loyalty
    public record CustomerHit(Long id, String code, String name, String phone, String email, int loyaltyPoints) {
    }

    public record QuickCustomerRequest(@NotBlank @Size(max = 160) String name, @Size(max = 40) String phone,
                                       @Email @Size(max = 160) String email) {
    }

    // ---- sessions
    public record OpenSessionRequest(@NotNull Long registerId, @NotNull @DecimalMin("0") BigDecimal openingFloat) {
    }

    public record CashMoveRequest(@NotNull PosCashMovement.Type type, @NotNull @DecimalMin("0.01") BigDecimal amount,
                                  @NotBlank @Size(max = 160) String reason) {
    }

    public record CloseSessionRequest(@NotNull @DecimalMin("0") BigDecimal countedCash, @Size(max = 255) String note) {
    }

    public record SessionSummary(Long id, String number, Long registerId, String registerCode, String registerName,
                                 String outletName, String cashier, String cashierName, PosSession.Status status, Instant openedAt,
                                 Instant closedAt, BigDecimal openingFloat, BigDecimal expectedCash, BigDecimal countedCash,
                                 BigDecimal overShort, long salesCount, BigDecimal salesTotal) {
    }

    public record MethodTotal(PaymentMethod method, long count, BigDecimal amount) {
    }

    public record CashMoveView(Long id, PosCashMovement.Type type, BigDecimal amount, String reason, String createdBy, Instant createdAt) {
    }

    /** X report while open, Z report once closed. */
    public record SessionReport(SessionSummary session, String kind, long salesCount, long itemsSold, BigDecimal gross,
                                BigDecimal discounts, BigDecimal net, BigDecimal tax, BigDecimal total, long refundsCount,
                                BigDecimal refundsTotal, BigDecimal cashSales, BigDecimal cashRefunds, BigDecimal cashIn,
                                BigDecimal cashOut, BigDecimal expectedCash, List<MethodTotal> byMethod,
                                List<CashMoveView> cashMovements, String journalNumber) {
    }

    // ---- sales
    public record LineRequest(@NotNull Long productId, @Min(1) @Max(9999) int quantity, @DecimalMin("0") BigDecimal unitPrice,
                              @DecimalMin("0") @DecimalMax("100") BigDecimal discountPct) {
    }

    public record PaymentRequest(@NotNull PaymentMethod method, @NotNull @DecimalMin("0.01") BigDecimal amount,
                                 @Size(max = 60) String reference) {
    }

    public record CheckoutRequest(@NotBlank @Size(max = 64) String clientRef, @NotNull Long sessionId, Long customerId,
                                  @NotEmpty @Valid List<LineRequest> lines, @DecimalMin("0") BigDecimal cartDiscount,
                                  @Min(0) int redeemPoints, @NotEmpty @Valid List<PaymentRequest> payments,
                                  @Size(max = 255) String note) {
    }

    public record SaleLineView(Long id, int lineNo, Long productId, String sku, String name, int quantity, BigDecimal unitPrice,
                               BigDecimal discountPct, BigDecimal net, BigDecimal taxRate, BigDecimal tax, BigDecimal total,
                               int returnedQty) {
    }

    public record PaymentView(PaymentMethod method, BigDecimal amount, BigDecimal tendered, String reference) {
    }

    public record RefundView(Long id, String number, Instant refundedAt, String cashier, PaymentMethod method, BigDecimal total,
                             String reason) {
    }

    public record Receipt(Long id, String number, Instant soldAt, PosSale.Status status, String companyName, String companyAddress,
                          String companyPhone, String taxId, String outletName, String outletAddress, String registerCode,
                          String sessionNumber, String cashier, String cashierName, Long customerId, String customerName,
                          int customerPoints, BigDecimal gross, BigDecimal lineDiscount, BigDecimal cartDiscount,
                          BigDecimal loyaltyDiscount, BigDecimal net, BigDecimal tax, BigDecimal total, BigDecimal tendered,
                          BigDecimal change, int pointsEarned, int pointsRedeemed, BigDecimal refundedTotal, String note,
                          List<SaleLineView> lines, List<PaymentView> payments, List<RefundView> refunds, String journalNumber) {
    }

    public record SaleSummary(Long id, String number, Instant soldAt, String registerCode, String cashier, String customerName,
                              int items, BigDecimal total, BigDecimal refundedTotal, PosSale.Status status, String methods) {
    }

    public record RefundLineRequest(@NotNull Long saleLineId, @Min(1) int quantity) {
    }

    public record RefundRequest(@NotNull Long sessionId, @NotEmpty @Valid List<RefundLineRequest> lines,
                                @NotNull PaymentMethod method, @NotBlank @Size(max = 255) String reason) {
    }

    // ---- parked carts
    public record HoldRequest(@NotNull Long registerId, @NotBlank @Size(max = 80) String label, @Size(max = 160) String customerName,
                              @Min(1) int itemCount, @NotNull BigDecimal total, @NotBlank @Size(max = 100_000) String payload) {
    }

    public record HeldCartView(Long id, Long registerId, String cashier, String label, String customerName, int itemCount,
                               BigDecimal total, Instant createdAt, String payload) {
    }

    // ---- reporting
    public record Bucket(String key, String label, long count, BigDecimal amount) {
    }

    public record PosReport(LocalDate from, LocalDate to, long salesCount, long itemsSold, BigDecimal revenue, BigDecimal net,
                            BigDecimal tax, BigDecimal discounts, BigDecimal refunds, BigDecimal averageBasket,
                            List<Bucket> byCashier, List<Bucket> byRegister, List<Bucket> byHour, List<Bucket> byMethod,
                            List<Bucket> byDay, List<Bucket> topProducts) {
    }
}
