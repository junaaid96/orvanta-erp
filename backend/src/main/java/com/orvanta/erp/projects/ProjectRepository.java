package com.orvanta.erp.projects;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Public so other modules (e.g. expenses) can tag records with a project. */
public interface ProjectRepository extends JpaRepository<Project, Long> {
    @EntityGraph(attributePaths = {"customer", "manager"})
    @Query("""
            select p from Project p
            where (:q = '' or lower(p.name) like concat('%', :q, '%') or lower(p.code) like concat('%', :q, '%'))
              and (:status is null or p.status = :status)
            """)
    Page<Project> search(String q, Project.Status status, Pageable pageable);

    boolean existsByCodeIgnoreCase(String code);
}
