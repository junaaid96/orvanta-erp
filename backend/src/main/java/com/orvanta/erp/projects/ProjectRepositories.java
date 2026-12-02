package com.orvanta.erp.projects;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

interface ProjectTaskRepository extends JpaRepository<ProjectTask, Long> {
    @EntityGraph(attributePaths = "assignee")
    List<ProjectTask> findByProjectIdOrderByIdAsc(Long projectId);
}

interface TimesheetRepository extends JpaRepository<Timesheet, Long> {
    @EntityGraph(attributePaths = {"employee", "task"})
    Page<Timesheet> findByProjectId(Long projectId, Pageable pageable);
}
