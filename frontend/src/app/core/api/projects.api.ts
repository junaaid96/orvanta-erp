import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  Page,
  ProjectDetail,
  ProjectOption,
  ProjectRequest,
  ProjectSummary,
  TaskRequest,
  TaskStatus,
  TaskView,
  TimesheetRequest,
  TimesheetView,
} from './models';

@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);

  projects(query: () => Query) {
    return httpResource<Page<ProjectSummary>>(() => ({ url: `${API}/projects`, params: toParams(query()) }));
  }
  projectOptions() {
    return httpResource<ProjectOption[]>(() => `${API}/projects/options`, { defaultValue: [] });
  }
  project(id: () => number | undefined) {
    return httpResource<ProjectDetail>(() => (id() ? `${API}/projects/${id()}` : undefined));
  }
  timesheets(id: () => number | undefined, query: () => Query) {
    return httpResource<Page<TimesheetView>>(() =>
      id() ? { url: `${API}/projects/${id()}/timesheets`, params: toParams(query()) } : undefined,
    );
  }

  save(req: ProjectRequest, id?: number) {
    return id ? this.http.put<ProjectSummary>(`${API}/projects/${id}`, req) : this.http.post<ProjectSummary>(`${API}/projects`, req);
  }
  addTask(projectId: number, req: TaskRequest) {
    return this.http.post<TaskView>(`${API}/projects/${projectId}/tasks`, req);
  }
  updateTask(taskId: number, req: TaskRequest) {
    return this.http.put<TaskView>(`${API}/projects/tasks/${taskId}`, req);
  }
  moveTask(taskId: number, status: TaskStatus) {
    return this.http.patch<TaskView>(`${API}/projects/tasks/${taskId}/status`, { status });
  }
  deleteTask(taskId: number) {
    return this.http.delete<void>(`${API}/projects/tasks/${taskId}`);
  }
  logTime(projectId: number, req: TimesheetRequest) {
    return this.http.post<TimesheetView>(`${API}/projects/${projectId}/timesheets`, req);
  }
  deleteTimesheet(id: number) {
    return this.http.delete<void>(`${API}/projects/timesheets/${id}`);
  }
}
