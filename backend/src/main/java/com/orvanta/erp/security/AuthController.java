package com.orvanta.erp.security;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.security.AuthDtos.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Auth")
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final TokenService tokens;
    private final AuditService audit;

    public AuthController(UserRepository users, PasswordEncoder encoder, TokenService tokens, AuditService audit) {
        this.users = users;
        this.encoder = encoder;
        this.tokens = tokens;
        this.audit = audit;
    }

    @PostMapping("/login")
    @Transactional
    public LoginResponse login(@Valid @RequestBody LoginRequest req) {
        User user = users.findByUsernameIgnoreCase(req.username().trim())
                .filter(User::isActive)
                .filter(u -> encoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new BadCredentialsException("bad credentials"));
        user.setLastLoginAt(Instant.now());
        audit.record(user.getUsername(), "LOGIN", "User", user.getId(), "Signed in");
        TokenService.IssuedToken token = tokens.issue(user);
        return new LoginResponse(token.token(), token.expiresAt(), UserView.of(user));
    }

    @GetMapping("/me")
    public UserView me() {
        return users.findByUsernameIgnoreCase(CurrentUser.username()).map(UserView::of)
                .orElseThrow(() -> new NotFoundException("User", CurrentUser.username()));
    }

    @PostMapping("/change-password")
    @Transactional
    public void changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        User user = users.findByUsernameIgnoreCase(CurrentUser.username()).orElseThrow();
        if (!encoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw new BadCredentialsException("bad credentials");
        }
        user.setPasswordHash(encoder.encode(req.newPassword()));
        audit.record("PASSWORD_CHANGED", "User", user.getId(), "Changed own password");
    }
}
