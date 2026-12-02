package com.orvanta.erp.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.orvanta.erp.support.IntegrationTest;
import com.orvanta.erp.support.TestData;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@AutoConfigureMockMvc
class SecurityIT extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired TestData data;

    private String login(String username) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"%s\"}".formatted(username, TestData.PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    @Test
    void jwtLoginAndRoleBasedAccess() throws Exception {
        data.user("acc1", Role.ACCOUNTANT);
        data.user("rep1", Role.SALES);
        mvc.perform(get("/api/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"acc1\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Authentication failed"));

        String accountant = login("acc1");
        mvc.perform(get("/api/accounting/reports/trial-balance").header("Authorization", "Bearer " + accountant))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balanced").value(true));
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + accountant))
                .andExpect(jsonPath("$.role").value("ACCOUNTANT"));

        String sales = login("rep1");
        mvc.perform(get("/api/accounting/reports/trial-balance").header("Authorization", "Bearer " + sales))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/products").header("Authorization", "Bearer " + sales)).andExpect(status().isOk());
    }

    @Test
    void validationErrorsUseProblemDetails() throws Exception {
        data.user("admin1", Role.ADMIN);
        String token = login("admin1");
        mvc.perform(post("/api/products").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation failed"))
                .andExpect(jsonPath("$.errors.sku").exists());
    }
}
