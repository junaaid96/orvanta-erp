package com.orvanta.erp.settings;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface CompanySettingsRepository extends JpaRepository<CompanySettings, Short> {
}

interface CurrencyRepository extends JpaRepository<Currency, String> {
    List<Currency> findAllByOrderByBaseDescCodeAsc();
}
