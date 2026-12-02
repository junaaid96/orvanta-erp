package com.orvanta.erp.inventory;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class InventoryDtos {
    private InventoryDtos() {
    }

    public record CategoryView(Long id, String name, String description, long productCount) {
    }

    public record CategoryRequest(@NotBlank @Size(max = 80) String name, @Size(max = 255) String description) {
    }

    public record WarehouseRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 120) String name,
                                   @Size(max = 200) String location, Boolean active) {
    }

    public record WarehouseView(Long id, String code, String name, String location, boolean active, long skuCount,
                                long units, BigDecimal stockValue) {
    }

    public record ProductRequest(@NotBlank @Size(max = 40) String sku, @Size(max = 64) String barcode,
                                 @NotBlank @Size(max = 160) String name, @Size(max = 500) String description,
                                 Long categoryId, Long preferredSupplierId, @NotBlank @Size(max = 20) String unit,
                                 @NotNull @PositiveOrZero BigDecimal costPrice, @NotNull @PositiveOrZero BigDecimal salePrice,
                                 @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal taxRate,
                                 @Min(0) int reorderLevel, @Min(0) int reorderQty, Boolean active) {
    }

    public enum StockStatus { IN_STOCK, LOW, OUT }

    public record ProductView(Long id, String sku, String barcode, String name, String description, Long categoryId,
                              String categoryName, Long preferredSupplierId, String preferredSupplierName, String unit,
                              BigDecimal costPrice, BigDecimal salePrice, BigDecimal taxRate, int reorderLevel, int reorderQty,
                              boolean active, int onHand, BigDecimal stockValue, StockStatus stockStatus, BigDecimal marginPct,
                              Instant updatedAt, long version) {
    }

    public record StockByWarehouse(Long warehouseId, String warehouseCode, String warehouseName, int quantity) {
    }

    public record ProductDetail(ProductView product, List<StockByWarehouse> stock) {
    }

    public record MovementView(Long id, Long productId, String sku, String productName, Long warehouseId, String warehouseCode,
                               MovementType type, int quantity, BigDecimal unitCost, String referenceType, String referenceNo,
                               String note, LocalDate movementDate, String createdBy, Instant createdAt) {
        static MovementView of(StockMovement m) {
            return new MovementView(m.getId(), m.getProduct().getId(), m.getProduct().getSku(), m.getProduct().getName(),
                    m.getWarehouse().getId(), m.getWarehouse().getCode(), m.getType(), m.getQuantity(), m.getUnitCost(),
                    m.getReferenceType(), m.getReferenceNo(), m.getNote(), m.getMovementDate(), m.getCreatedBy(), m.getCreatedAt());
        }
    }

    public record AdjustRequest(@NotNull Long productId, @NotNull Long warehouseId, @Min(0) int countedQuantity,
                                @NotBlank @Size(max = 200) String reason) {
    }

    public record TransferRequest(@NotNull Long productId, @NotNull Long fromWarehouseId, @NotNull Long toWarehouseId,
                                  @Positive int quantity, @Size(max = 200) String note) {
    }
}
