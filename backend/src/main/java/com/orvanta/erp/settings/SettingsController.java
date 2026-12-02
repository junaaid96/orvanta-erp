package com.orvanta.erp.settings;

import com.orvanta.erp.settings.SettingsDtos.CompanyRequest;
import com.orvanta.erp.settings.SettingsDtos.CompanyView;
import com.orvanta.erp.settings.SettingsDtos.CurrencyRequest;
import com.orvanta.erp.settings.SettingsDtos.CurrencyView;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {
    private final SettingsService settings;

    public SettingsController(SettingsService settings) {
        this.settings = settings;
    }

    @GetMapping("/company")
    public CompanyView company() {
        return CompanyView.of(settings.company());
    }

    @PutMapping("/company")
    @PreAuthorize("hasRole('ADMIN')")
    public CompanyView updateCompany(@Valid @RequestBody CompanyRequest req) {
        return CompanyView.of(settings.updateCompany(req));
    }

    @GetMapping("/currencies")
    public List<CurrencyView> currencies() {
        return settings.currencies().stream().map(CurrencyView::of).toList();
    }

    /** Create or update a currency and its exchange rate (upsert by ISO code). */
    @PutMapping("/currencies")
    @PreAuthorize("hasRole('ADMIN')")
    public CurrencyView saveCurrency(@Valid @RequestBody CurrencyRequest req) {
        return CurrencyView.of(settings.saveCurrency(req));
    }
}
