package com.orvanta.erp.hr;

/** Small enums of the HR module, kept together for discoverability. */
public final class HrEnums {
    private HrEnums() {
    }

    public enum EmployeeStatus { ACTIVE, PROBATION, TERMINATED }

    public enum LeaveStatus { PENDING, APPROVED, REJECTED, CANCELLED }

    public enum PayrollStatus { DRAFT, POSTED }

    /** Yearly entitlement in days; {@code -1} means unlimited (unpaid leave is deducted from pay instead). */
    public enum LeaveType {
        ANNUAL(18), SICK(14), CASUAL(10), UNPAID(-1);

        public final int entitlement;

        LeaveType(int entitlement) {
            this.entitlement = entitlement;
        }
    }
}
