import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  DepartmentView,
  EmployeeOption,
  EmployeeRequest,
  EmployeeView,
  LeaveBalance,
  LeaveRequestDto,
  LeaveView,
  MyHr,
  Page,
  PayrollRunSummary,
  PayrollRunView,
} from './models';

@Injectable({ providedIn: 'root' })
export class HrApi {
  private readonly http = inject(HttpClient);

  departments() {
    return httpResource<DepartmentView[]>(() => `${API}/hr/departments`, { defaultValue: [] });
  }
  employees(query: () => Query) {
    return httpResource<Page<EmployeeView>>(() => ({ url: `${API}/hr/employees`, params: toParams(query()) }));
  }
  employeeOptions() {
    return httpResource<EmployeeOption[]>(() => `${API}/hr/employees/options`, { defaultValue: [] });
  }
  balances(employeeId: () => number | undefined) {
    return httpResource<LeaveBalance[]>(() => (employeeId() ? `${API}/hr/employees/${employeeId()}/leave-balances` : undefined), {
      defaultValue: [],
    });
  }
  me() {
    return httpResource<MyHr>(() => `${API}/hr/me`);
  }
  leave(query: () => Query) {
    return httpResource<Page<LeaveView>>(() => ({ url: `${API}/hr/leave`, params: toParams(query()) }));
  }
  payrollRuns() {
    return httpResource<PayrollRunSummary[]>(() => `${API}/hr/payroll`, { defaultValue: [] });
  }
  payrollRun(id: () => number | undefined) {
    return httpResource<PayrollRunView>(() => (id() ? `${API}/hr/payroll/${id()}` : undefined));
  }

  createDepartment(req: { code: string; name: string }) {
    return this.http.post<DepartmentView>(`${API}/hr/departments`, req);
  }
  saveEmployee(req: EmployeeRequest, id?: number) {
    return id ? this.http.put<EmployeeView>(`${API}/hr/employees/${id}`, req) : this.http.post<EmployeeView>(`${API}/hr/employees`, req);
  }
  requestLeave(req: LeaveRequestDto) {
    return this.http.post<LeaveView>(`${API}/hr/leave`, req);
  }
  decideLeave(id: number, action: 'approve' | 'reject' | 'cancel') {
    return this.http.post<LeaveView>(`${API}/hr/leave/${id}/${action}`, {});
  }
  generatePayroll(period: string) {
    return this.http.post<PayrollRunView>(`${API}/hr/payroll`, { period });
  }
  recalculatePayroll(id: number) {
    return this.http.post<PayrollRunView>(`${API}/hr/payroll/${id}/recalculate`, {});
  }
  postPayroll(id: number, payDate: string | null) {
    return this.http.post<PayrollRunView>(`${API}/hr/payroll/${id}/post`, { payDate });
  }
  deletePayroll(id: number) {
    return this.http.delete<void>(`${API}/hr/payroll/${id}`);
  }
}
