package com.orvanta.erp.projects;

import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.projects.ProjectDtos.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Projects")
@RestController
@RequestMapping("/api/projects")
class ProjectController {
    private static final String MANAGE = "hasAnyRole('ADMIN','MANAGER')";
    private final ProjectService service;

    ProjectController(ProjectService service) {
        this.service = service;
    }

    @GetMapping
    PageResponse<ProjectSummary> list(@RequestParam(defaultValue = "") String q, @RequestParam(required = false) Project.Status status,
                                      @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size) {
        return service.search(q, status, page, size);
    }

    @GetMapping("/options")
    List<ProjectOption> options() {
        return service.options();
    }

    @GetMapping("/{id}")
    ProjectDetail get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @PreAuthorize(MANAGE)
    @ResponseStatus(HttpStatus.CREATED)
    ProjectSummary create(@Valid @RequestBody ProjectRequest req) {
        return service.create(req);
    }

    @PutMapping("/{id}")
    @PreAuthorize(MANAGE)
    ProjectSummary update(@PathVariable Long id, @Valid @RequestBody ProjectRequest req) {
        return service.update(id, req);
    }

    @PostMapping("/{id}/tasks")
    @PreAuthorize(MANAGE)
    @ResponseStatus(HttpStatus.CREATED)
    TaskView addTask(@PathVariable Long id, @Valid @RequestBody TaskRequest req) {
        return service.addTask(id, req);
    }

    @PutMapping("/tasks/{taskId}")
    @PreAuthorize(MANAGE)
    TaskView updateTask(@PathVariable Long taskId, @Valid @RequestBody TaskRequest req) {
        return service.updateTask(taskId, req);
    }

    @PatchMapping("/tasks/{taskId}/status")
    TaskView move(@PathVariable Long taskId, @Valid @RequestBody MoveTaskRequest req) {
        return service.moveTask(taskId, req.status());
    }

    @DeleteMapping("/tasks/{taskId}")
    @PreAuthorize(MANAGE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteTask(@PathVariable Long taskId) {
        service.deleteTask(taskId);
    }

    @GetMapping("/{id}/timesheets")
    PageResponse<TimesheetView> timesheets(@PathVariable Long id, @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size) {
        return service.timesheets(id, page, size);
    }

    @PostMapping("/{id}/timesheets")
    @ResponseStatus(HttpStatus.CREATED)
    TimesheetView logTime(@PathVariable Long id, @Valid @RequestBody TimesheetRequest req) {
        return service.logTime(id, req);
    }

    @DeleteMapping("/timesheets/{timesheetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteTimesheet(@PathVariable Long timesheetId) {
        service.deleteTimesheet(timesheetId);
    }
}
