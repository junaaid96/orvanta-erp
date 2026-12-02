package com.orvanta.erp.notify;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "notifications")
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String type;
    private String severity;
    private String title;
    private String message;
    private String link;
    private String targetRole;
    @Column(name = "is_read")
    private boolean read;
    private Instant createdAt = Instant.now();
}
