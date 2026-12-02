package com.orvanta.erp.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.settings.SettingsDtos.CompanyRequest;
import com.orvanta.erp.settings.SettingsDtos.CurrencyRequest;
import com.orvanta.erp.support.IntegrationTest;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;

@WithMockUser(username = "settings-admin", roles = "ADMIN")
class SettingsIT extends IntegrationTest {
    @Autowired SettingsService settings;

    @Test
    void approvalThresholdComesFromCompanySettings() {
        CompanySettings c = settings.company();
        BigDecimal original = c.getApprovalThreshold();
        try {
            settings.updateCompany(new CompanyRequest(c.getName(), c.getLegalName(), c.getTaxId(), c.getEmail(), c.getPhone(),
                    c.getAddress(), c.getFiscalYearStartMonth(), new BigDecimal("75000")));
            assertThat(settings.approvalThreshold()).isEqualByComparingTo("75000");
        } finally {
            settings.updateCompany(new CompanyRequest(c.getName(), c.getLegalName(), c.getTaxId(), c.getEmail(), c.getPhone(),
                    c.getAddress(), c.getFiscalYearStartMonth(), original));
        }
    }

    @Test
    void currenciesUpsertButBaseIsProtected() {
        Currency jpy = settings.saveCurrency(new CurrencyRequest("JPY", "Japanese Yen", "¥", new BigDecimal("0.81"), true));
        assertThat(jpy.getRateToBase()).isEqualByComparingTo("0.81");
        assertThat(settings.currencies()).extracting(Currency::getCode).contains("BDT", "USD", "JPY");
        assertThatThrownBy(() -> settings.saveCurrency(new CurrencyRequest("BDT", "Taka", "৳", new BigDecimal("2"), true)))
                .hasMessageContaining("1");
        assertThatThrownBy(() -> settings.saveCurrency(new CurrencyRequest("BDT", "Taka", "৳", BigDecimal.ONE, false)))
                .hasMessageContaining("deactivate");
    }
}
