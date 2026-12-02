package com.orvanta.erp.notify;

import com.orvanta.erp.notify.NotificationService.NotificationView;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Tag(name = "Notifications")
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    static String role(Authentication auth) {
        return auth.getAuthorities().stream().map(a -> a.getAuthority())
                .filter(a -> a != null && a.startsWith("ROLE_")).map(a -> a.substring(5)).findFirst().orElse("SALES");
    }

    @GetMapping
    public List<NotificationView> recent(Authentication auth) {
        return service.recent(role(auth));
    }

    @PostMapping("/read-all")
    public Map<String, Integer> readAll(Authentication auth) {
        return Map.of("updated", service.markAllRead(role(auth)));
    }

    /** Real-time stream. Browsers connect with EventSource('/api/notifications/stream?access_token=...'). */
    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(Authentication auth) {
        return service.subscribe(auth.getName(), role(auth));
    }
}
