package com.orvanta.erp.settings;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.settings.SettingsDtos.CompanyRequest;
import com.orvanta.erp.settings.SettingsDtos.CurrencyRequest;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Company profile, policies (e.g. PO approval threshold) and the FX table used for multi-currency display. */
@Service
public class SettingsService {
    private final CompanySettingsRepository company;
    private final CurrencyRepository currencies;
    private final AuditService audit;

    public SettingsService(CompanySettingsRepository company, CurrencyRepository currencies, AuditService audit) {
        this.company = company;
        this.currencies = currencies;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public CompanySettings company() {
        return company.findById(CompanySettings.SINGLETON_ID).orElseThrow(() -> new NotFoundException("Company settings", 1));
    }

    @Transactional(readOnly = true)
    public BigDecimal approvalThreshold() {
        return company().getApprovalThreshold();
    }

    @Transactional
    public CompanySettings updateCompany(CompanyRequest req) {
        CompanySettings s = company();
        BigDecimal oldThreshold = s.getApprovalThreshold();
        s.setName(req.name().trim());
        s.setLegalName(req.legalName());
        s.setTaxId(req.taxId());
        s.setEmail(req.email());
        s.setPhone(req.phone());
        s.setAddress(req.address());
        s.setFiscalYearStartMonth((short) req.fiscalYearStartMonth());
        s.setApprovalThreshold(req.approvalThreshold());
        s.setUpdatedBy(CurrentUser.username());
        s.setUpdatedAt(Instant.now());
        audit.record("UPDATED", "Settings", "company", "Updated company profile%s".formatted(
                oldThreshold.compareTo(req.approvalThreshold()) == 0 ? "" : "; PO approval threshold %s → %s".formatted(oldThreshold, req.approvalThreshold())));
        return s;
    }

    @Transactional(readOnly = true)
    public List<Currency> currencies() {
        return currencies.findAllByOrderByBaseDescCodeAsc();
    }

    @Transactional
    public Currency saveCurrency(CurrencyRequest req) {
        Currency c = currencies.findById(req.code()).orElseGet(() -> {
            Currency n = new Currency();
            n.setCode(req.code());
            return n;
        });
        if (c.isBase() && req.rateToBase().compareTo(BigDecimal.ONE) != 0) {
            throw new BusinessException("The base currency rate is always 1");
        }
        if (c.isBase() && Boolean.FALSE.equals(req.active())) {
            throw new BusinessException("The base currency cannot be deactivated");
        }
        BigDecimal old = c.getRateToBase();
        c.setName(req.name().trim());
        c.setSymbol(req.symbol());
        c.setRateToBase(req.rateToBase());
        c.setActive(req.active() == null || req.active());
        c.setUpdatedAt(Instant.now());
        currencies.save(c);
        audit.record(old == null ? "CREATED" : "UPDATED", "Settings", "currency:" + c.getCode(),
                "%s rate %s → %s".formatted(c.getCode(), old == null ? "new" : old.stripTrailingZeros().toPlainString(), c.getRateToBase().stripTrailingZeros().toPlainString()));
        return c;
    }
}
