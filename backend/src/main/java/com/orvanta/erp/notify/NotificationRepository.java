package com.orvanta.erp.notify;

import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    @Query("select n from Notification n where n.targetRole is null or n.targetRole in :roles order by n.id desc")
    List<Notification> visibleTo(Collection<String> roles, Pageable pageable);

    @Modifying
    @Query("update Notification n set n.read = true where n.targetRole is null or n.targetRole in :roles")
    int markAllRead(Collection<String> roles);

    boolean existsByTypeAndLinkAndReadFalse(String type, String link);
}
