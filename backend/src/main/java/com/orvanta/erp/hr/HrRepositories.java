package com.orvanta.erp.hr;

import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface DepartmentRepository extends JpaRepository<Department, Long> {
    boolean existsByCodeIgnoreCase(String code);
}

interface EmployeeRepository extends JpaRepository<Employee, Long> {
    @EntityGraph(attributePaths = {"department", "user"})
    @Query("""
            select e from Employee e
            where (:q = '' or lower(e.fullName) like concat('%', :q, '%') or lower(e.code) like concat('%', :q, '%')
                   or lower(coalesce(e.jobTitle, '')) like concat('%', :q, '%') or lower(coalesce(e.email, '')) like concat('%', :q, '%'))
              and (:departmentId is null or e.department.id = :departmentId)
              and (:status is null or e.status = :status)
            """)
    Page<Employee> search(String q, Long departmentId, EmployeeStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"department"})
    @Query("select e from Employee e where e.status in :statuses and e.hireDate <= :asOf order by e.code")
    List<Employee> payable(Collection<EmployeeStatus> statuses, LocalDate asOf);

    Optional<Employee> findByUserUsername(String username);

    boolean existsByCodeIgnoreCase(String code);

    long countByDepartmentId(Long departmentId);

    @Query("""
            select e.department.id, count(e) from Employee e
            where e.department is not null and e.status <> com.orvanta.erp.hr.HrEnums.EmployeeStatus.TERMINATED
            group by e.department.id
            """)
    List<Object[]> headcounts();

    long countByStatusNot(EmployeeStatus status);
}

interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long> {
    @EntityGraph(attributePaths = {"employee", "employee.department"})
    @Query("""
            select l from LeaveRequest l
            where (:employeeId is null or l.employee.id = :employeeId)
              and (:status is null or l.status = :status)
            """)
    Page<LeaveRequest> search(Long employeeId, LeaveStatus status, Pageable pageable);

    @Query("""
            select l from LeaveRequest l
            where l.employee.id = :employeeId and l.status in :statuses
              and l.startDate <= :to and l.endDate >= :from
            """)
    List<LeaveRequest> overlapping(Long employeeId, Collection<LeaveStatus> statuses, LocalDate from, LocalDate to);

    @EntityGraph(attributePaths = {"employee"})
    @Query("""
            select l from LeaveRequest l
            where l.status = com.orvanta.erp.hr.HrEnums.LeaveStatus.APPROVED
              and l.startDate <= :to and l.endDate >= :from
            """)
    List<LeaveRequest> approvedBetween(LocalDate from, LocalDate to);
}

interface PayrollRunRepository extends JpaRepository<PayrollRun, Long> {
    boolean existsByPeriod(String period);

    List<PayrollRun> findAllByOrderByPeriodDesc();

    @EntityGraph(attributePaths = {"payslips", "payslips.employee", "payslips.employee.department"})
    Optional<PayrollRun> findDetailedById(Long id);
}
