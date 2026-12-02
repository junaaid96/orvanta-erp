package com.orvanta.erp.audit;

import com.orvanta.erp.audit.AuditService.AuditEntry;
import com.orvanta.erp.audit.AuditService.ChainVerification;
import com.orvanta.erp.common.PageResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Audit trail")
@RestController
@RequestMapping("/api/audit")
public class AuditController {
    private final AuditService audit;

    public AuditController(AuditService audit) {
        this.audit = audit;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public PageResponse<AuditEntry> search(@RequestParam(defaultValue = "") String q,
                                           @RequestParam(defaultValue = "") String entityType,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "25") int size) {
        return audit.search(q, entityType, page, Math.min(size, 200));
    }

    /** Activity timeline of a single document (sales order, invoice, PO, product ...). */
    @GetMapping("/timeline/{entityType}/{entityId}")
    public List<AuditEntry> timeline(@PathVariable String entityType, @PathVariable String entityId) {
        return audit.timeline(entityType, entityId);
    }

    @GetMapping("/verify")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public ChainVerification verify() {
        return audit.verify();
    }
}
