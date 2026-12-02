package com.orvanta.erp.security;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.security.AuthDtos.UserRequest;
import com.orvanta.erp.security.AuthDtos.UserView;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Users")
@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuditService audit;

    public UserController(UserRepository users, PasswordEncoder encoder, AuditService audit) {
        this.users = users;
        this.encoder = encoder;
        this.audit = audit;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<UserView> list() {
        return users.findAll(Sort.by("fullName")).stream().map(UserView::of).toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public UserView create(@Valid @RequestBody UserRequest req) {
        if (users.existsByUsernameIgnoreCase(req.username())) {
            throw new BusinessException("Username '%s' is already taken".formatted(req.username()));
        }
        if (req.password() == null) {
            throw new BusinessException("Password is required for new users");
        }
        User u = new User();
        apply(u, req);
        u.setPasswordHash(encoder.encode(req.password()));
        users.save(u);
        audit.record("CREATED", "User", u.getId(), "Created user %s (%s)".formatted(u.getUsername(), u.getRole()));
        return UserView.of(u);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public UserView update(@PathVariable Long id, @Valid @RequestBody UserRequest req) {
        User u = users.findById(id).orElseThrow(() -> new NotFoundException("User", id));
        apply(u, req);
        if (req.password() != null && !req.password().isBlank()) {
            u.setPasswordHash(encoder.encode(req.password()));
        }
        audit.record("UPDATED", "User", u.getId(), "Updated user %s (%s, active=%s)".formatted(u.getUsername(), u.getRole(), u.isActive()));
        return UserView.of(u);
    }

    private void apply(User u, UserRequest req) {
        u.setUsername(req.username().trim().toLowerCase());
        u.setFullName(req.fullName().trim());
        u.setEmail(req.email().trim().toLowerCase());
        u.setRole(req.role());
        u.setActive(req.active() == null || req.active());
    }
}
