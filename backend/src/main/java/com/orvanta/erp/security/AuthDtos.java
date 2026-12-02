package com.orvanta.erp.security;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {
    }

    public record UserView(Long id, String username, String fullName, String email, Role role, boolean active,
                           Instant lastLoginAt) {
        public static UserView of(User u) {
            return new UserView(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(), u.getRole(), u.isActive(), u.getLastLoginAt());
        }
    }

    public record LoginResponse(String token, Instant expiresAt, UserView user) {
    }

    public record UserRequest(@NotBlank @Size(max = 60) String username, @NotBlank @Size(max = 120) String fullName,
                              @NotBlank @Email String email, @NotNull Role role, Boolean active,
                              @Size(min = 8, max = 100) String password) {
    }

    public record ChangePasswordRequest(@NotBlank String currentPassword, @NotBlank @Size(min = 8, max = 100) String newPassword) {
    }
}
