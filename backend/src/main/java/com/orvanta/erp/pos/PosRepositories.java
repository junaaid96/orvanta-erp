package com.orvanta.erp.pos;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PosOutletRepository extends JpaRepository<PosOutlet, Long> {
    @EntityGraph(attributePaths = "warehouse")
    List<PosOutlet> findByActiveTrueOrderByCode();
}

interface PosRegisterRepository extends JpaRepository<PosRegister, Long> {
    @EntityGraph(attributePaths = {"outlet", "outlet.warehouse"})
    List<PosRegister> findByActiveTrueOrderByCode();

    @EntityGraph(attributePaths = {"outlet", "outlet.warehouse"})
    Optional<PosRegister> findWithOutletById(Long id);
}

interface PosSessionRepository extends JpaRepository<PosSession, Long> {
    @EntityGraph(attributePaths = {"register", "register.outlet", "register.outlet.warehouse"})
    Optional<PosSession> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"register", "register.outlet"})
    List<PosSession> findByStatus(PosSession.Status status);

    boolean existsByRegisterIdAndStatus(Long registerId, PosSession.Status status);

    @EntityGraph(attributePaths = {"register", "register.outlet"})
    @Query("""
            select s from PosSession s where (:registerId is null or s.register.id = :registerId)
              and (:status is null or s.status = :status) order by s.openedAt desc
            """)
    Page<PosSession> search(Long registerId, PosSession.Status status, Pageable pageable);
}

interface PosCashMovementRepository extends JpaRepository<PosCashMovement, Long> {
    List<PosCashMovement> findBySessionIdOrderByCreatedAt(Long sessionId);
}

interface PosSaleRepository extends JpaRepository<PosSale, Long> {
    Optional<PosSale> findByClientRef(String clientRef);

    Optional<PosSale> findByNumberIgnoreCase(String number);

    @EntityGraph(attributePaths = {"register", "customer"})
    @Query("""
            select s from PosSale s left join s.customer c where (:sessionId is null or s.session.id = :sessionId)
              and (:q = '' or lower(s.number) like lower(concat('%', :q, '%'))
                   or lower(c.name) like lower(concat('%', :q, '%')))
              and s.soldAt >= :from
            order by s.soldAt desc
            """)
    Page<PosSale> search(String q, Long sessionId, Instant from, Pageable pageable);

    @EntityGraph(attributePaths = {"session", "register", "register.outlet", "customer", "lines"})
    Optional<PosSale> findDetailedById(Long id);
}

interface PosRefundRepository extends JpaRepository<PosRefund, Long> {
    List<PosRefund> findBySaleIdOrderByRefundedAt(Long saleId);
}

interface PosHeldCartRepository extends JpaRepository<PosHeldCart, Long> {
    List<PosHeldCart> findByRegisterIdOrderByCreatedAtDesc(Long registerId);
}
