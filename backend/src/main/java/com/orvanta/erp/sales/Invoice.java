package com.orvanta.erp.sales;

import com.orvanta.erp.common.Auditable;
import com.orvanta.erp.partners.Customer;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "invoices")
public class Invoice extends Auditable {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sales_order_id")
    private SalesOrder salesOrder;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id")
    private Customer customer;
    private LocalDate issueDate;
    private LocalDate dueDate;
    private BigDecimal subtotal;
    private BigDecimal tax;
    private BigDecimal total;
    private BigDecimal amountPaid = BigDecimal.ZERO;
    private BigDecimal amountCredited = BigDecimal.ZERO;
    @Enumerated(EnumType.STRING)
    private InvoiceStatus status = InvoiceStatus.ISSUED;
    @Version
    private long version;

    public BigDecimal balance() {
        return total.subtract(amountPaid).subtract(amountCredited);
    }

    public void refreshStatus() {
        BigDecimal bal = balance();
        if (bal.signum() <= 0) {
            status = amountCredited.signum() > 0 && amountPaid.signum() == 0 ? InvoiceStatus.CREDITED : InvoiceStatus.PAID;
        } else if (amountPaid.signum() > 0 || amountCredited.signum() > 0) {
            status = InvoiceStatus.PARTIALLY_PAID;
        } else {
            status = InvoiceStatus.ISSUED;
        }
    }
}
