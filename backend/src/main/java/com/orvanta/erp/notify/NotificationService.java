package com.orvanta.erp.notify;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Persists notifications and pushes them in real time to connected browsers via Server-Sent Events. */
@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private final NotificationRepository repo;
    private final List<Subscriber> subscribers = new CopyOnWriteArrayList<>();

    public NotificationService(NotificationRepository repo) {
        this.repo = repo;
    }

    record Subscriber(String username, String role, SseEmitter emitter) {
    }

    public record NotificationView(Long id, String type, String severity, String title, String message, String link,
                                   String targetRole, boolean read, Instant createdAt) {
        static NotificationView of(Notification n) {
            return new NotificationView(n.getId(), n.getType(), n.getSeverity(), n.getTitle(), n.getMessage(), n.getLink(),
                    n.getTargetRole(), n.isRead(), n.getCreatedAt());
        }
    }

    public SseEmitter subscribe(String username, String role) {
        SseEmitter emitter = new SseEmitter(0L);
        Subscriber sub = new Subscriber(username, role, emitter);
        subscribers.add(sub);
        emitter.onCompletion(() -> subscribers.remove(sub));
        emitter.onTimeout(() -> subscribers.remove(sub));
        emitter.onError(e -> subscribers.remove(sub));
        try {
            emitter.send(SseEmitter.event().name("hello").data("connected"));
        } catch (IOException e) {
            subscribers.remove(sub);
        }
        return emitter;
    }

    @Transactional
    public void publish(String type, String severity, String title, String message, String link, String targetRole) {
        Notification n = new Notification();
        n.setType(type);
        n.setSeverity(severity);
        n.setTitle(title);
        n.setMessage(message);
        n.setLink(link);
        n.setTargetRole(targetRole);
        repo.save(n);
        NotificationView view = NotificationView.of(n);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    push(view);
                }
            });
        } else {
            push(view);
        }
    }

    /** Avoids spamming: only publish when there is no unread notification for the same subject. */
    @Transactional
    public void publishOnce(String type, String severity, String title, String message, String link, String targetRole) {
        if (!repo.existsByTypeAndLinkAndReadFalse(type, link)) {
            publish(type, severity, title, message, link, targetRole);
        }
    }

    private void push(NotificationView view) {
        for (Subscriber s : subscribers) {
            if (view.targetRole() == null || view.targetRole().equals(s.role()) || "ADMIN".equals(s.role())) {
                try {
                    s.emitter().send(SseEmitter.event().name("notification").id(String.valueOf(view.id())).data(view));
                } catch (Exception e) {
                    subscribers.remove(s);
                }
            }
        }
    }

    @Scheduled(fixedRate = 25_000)
    void heartbeat() {
        for (Subscriber s : subscribers) {
            try {
                s.emitter().send(SseEmitter.event().comment("ping"));
            } catch (Exception e) {
                subscribers.remove(s);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<NotificationView> recent(String role) {
        return repo.visibleTo(rolesFor(role), PageRequest.of(0, 40)).stream().map(NotificationView::of).toList();
    }

    @Transactional
    public int markAllRead(String role) {
        return repo.markAllRead(rolesFor(role));
    }

    private Set<String> rolesFor(String role) {
        return "ADMIN".equals(role) ? Set.of("ADMIN", "MANAGER", "ACCOUNTANT", "SALES", "WAREHOUSE", "CASHIER") : Set.of(role);
    }

    int subscriberCount() {
        log.debug("{} SSE subscribers", subscribers.size());
        return subscribers.size();
    }
}
