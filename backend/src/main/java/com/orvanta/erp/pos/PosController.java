package com.orvanta.erp.pos;

import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.pos.PosDtos.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Point of sale")
@RestController
@RequestMapping("/api/pos")
@PreAuthorize(PosController.TILL)
class PosController {
    static final String TILL = "hasAnyRole('ADMIN','MANAGER','SALES','CASHIER')";
    /** Finance can read receipts and Z reports (e.g. drilling in from the POS report) but cannot ring up sales. */
    static final String READ = "hasAnyRole('ADMIN','MANAGER','SALES','CASHIER','ACCOUNTANT')";

    private final PosSetupService setup;
    private final PosSessionService sessions;
    private final PosSaleService sales;
    PosController(PosSetupService setup, PosSessionService sessions, PosSaleService sales) {
        this.setup = setup;
        this.sessions = sessions;
        this.sales = sales;
    }

    @GetMapping("/outlets")
    @PreAuthorize(READ)
    List<OutletView> outlets() {
        return setup.outlets();
    }

    @GetMapping("/registers/{id}/catalog")
    Catalog catalog(@PathVariable Long id) {
        return setup.catalog(id);
    }

    /** The open session on a register, or 204 when the till is closed. */
    @GetMapping("/registers/{id}/session")
    ResponseEntity<SessionSummary> currentSession(@PathVariable Long id) {
        SessionSummary s = sessions.current(id);
        return s == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(s);
    }

    @GetMapping("/customers")
    List<CustomerHit> customers(@RequestParam(defaultValue = "") String q) {
        return setup.findCustomers(q);
    }

    @PostMapping("/customers")
    @ResponseStatus(HttpStatus.CREATED)
    CustomerHit quickAdd(@Valid @RequestBody QuickCustomerRequest req) {
        return setup.quickAddCustomer(req);
    }

    // ---- sessions
    @GetMapping("/sessions")
    @PreAuthorize(READ)
    PageResponse<SessionSummary> sessions(@RequestParam(required = false) Long registerId, @RequestParam(required = false) PosSession.Status status,
                                          @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return sessions.search(registerId, status, page, size);
    }

    @PostMapping("/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    SessionSummary open(@Valid @RequestBody OpenSessionRequest req) {
        return sessions.open(req);
    }

    /** X report (open session) or Z report (closed). */
    @GetMapping("/sessions/{id}")
    @PreAuthorize(READ)
    SessionReport report(@PathVariable Long id) {
        return sessions.report(id);
    }

    @PostMapping("/sessions/{id}/cash")
    @ResponseStatus(HttpStatus.CREATED)
    CashMoveView cash(@PathVariable Long id, @Valid @RequestBody CashMoveRequest req) {
        return sessions.moveCash(id, req);
    }

    @PostMapping("/sessions/{id}/close")
    SessionReport close(@PathVariable Long id, @Valid @RequestBody CloseSessionRequest req) {
        return sessions.close(id, req);
    }

    // ---- sales
    @PostMapping("/sales")
    @ResponseStatus(HttpStatus.CREATED)
    Receipt checkout(@Valid @RequestBody CheckoutRequest req) {
        return sales.checkout(req);
    }

    @GetMapping("/sales")
    @PreAuthorize(READ)
    PageResponse<SaleSummary> sales(@RequestParam(defaultValue = "") String q, @RequestParam(required = false) Long sessionId,
                                    @RequestParam(defaultValue = "30") int days, @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size) {
        return sales.search(q, sessionId, days, page, size);
    }

    @GetMapping("/sales/lookup")
    @PreAuthorize(READ)
    Receipt lookup(@RequestParam String number) {
        return sales.lookup(number);
    }

    @GetMapping("/sales/{id}")
    @PreAuthorize(READ)
    Receipt receipt(@PathVariable Long id) {
        return sales.receipt(id);
    }

    @PostMapping("/sales/{id}/refunds")
    @ResponseStatus(HttpStatus.CREATED)
    Receipt refund(@PathVariable Long id, @Valid @RequestBody RefundRequest req) {
        return sales.refund(id, req);
    }

    // ---- parked carts
    @GetMapping("/held")
    List<HeldCartView> held(@RequestParam Long registerId) {
        return setup.held(registerId);
    }

    @PostMapping("/held")
    @ResponseStatus(HttpStatus.CREATED)
    HeldCartView hold(@Valid @RequestBody HoldRequest req) {
        return setup.hold(req);
    }

    @PostMapping("/held/{id}/resume")
    HeldCartView resume(@PathVariable Long id) {
        return setup.resume(id);
    }

    @DeleteMapping("/held/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void discard(@PathVariable Long id) {
        setup.discard(id);
    }
}

/** Reports live on their own controller so finance roles can read them without till access. */
@Tag(name = "Point of sale")
@RestController
@RequestMapping("/api/pos/reports")
class PosReportController {
    private final PosReportService reports;

    PosReportController(PosReportService reports) {
        this.reports = reports;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    PosReport report(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                     @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                     @RequestParam(required = false) Long outletId) {
        return reports.report(from, to, outletId);
    }
}
