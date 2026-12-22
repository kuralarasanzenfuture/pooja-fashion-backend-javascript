import {
  ATTENDANCE_DEFAULT_TIMEZONE,
  formatDateOnly,
  formatTimeShort,
  getLocalDateAndMinutes,
  roundMoney,
  toIsoString,
  toNumber,
} from '../shared/employeeManagement.utils.js';

const computeRatePct = (numerator, denominator) => {
  const num = Number(numerator || 0);
  const den = Number(denominator || 0);
  if (!(den > 0)) return 0;
  return roundMoney((num / den) * 100);
};

export const toEmployeeDashboardSummaryDTO = ({
  workforceRow = {},
  todayRow = {},
  periodRow = {},
  payrollRow = {},
  docsRow = {},
}) => {
  const rosterCount = Number(todayRow.roster_count || 0);
  const todayPresent = Number(todayRow.present_count || 0);
  const todayLate = Number(todayRow.late_count || 0);
  const todayHalfDay = Number(todayRow.half_day_count || 0);
  const todayWorking = todayPresent + todayLate + todayHalfDay;

  const periodPresent = Number(periodRow.present_count || 0);
  const periodLate = Number(periodRow.late_count || 0);
  const periodAbsent = Number(periodRow.absent_count || 0);
  const periodHalfDay = Number(periodRow.half_day_count || 0);
  const periodLeave = Number(periodRow.leave_count || 0);
  const periodWorked = periodPresent + periodLate + periodHalfDay;
  const periodWorkingDenom = periodWorked + periodAbsent + periodLeave;

  const salariedCount = Number(payrollRow.salaried_employees_count || 0);
  const monthlyNetPayroll = roundMoney(toNumber(payrollRow.estimated_monthly_net, 0));

  return {
    reference_date: formatDateOnly(todayRow.reference_date),
    workforce: {
      total_employees: Number(workforceRow.total_employees || 0),
      active_employees: Number(workforceRow.active_employees || 0),
      inactive_employees: Number(workforceRow.inactive_employees || 0),
      separated_employees: Number(workforceRow.separated_employees || 0),
      permanent_count: Number(workforceRow.permanent_count || 0),
      probation_count: Number(workforceRow.probation_count || 0),
      non_permanent_count: Number(workforceRow.non_permanent_count || 0),
      joined_this_month: Number(workforceRow.joined_this_month || 0),
      left_this_month: Number(workforceRow.left_this_month || 0),
    },
    today: {
      roster_count: rosterCount,
      marked_count: Number(todayRow.marked_count || 0),
      unmarked_count: Number(todayRow.unmarked_count || 0),
      checked_in_count: Number(todayRow.checked_in_count || 0),
      checked_out_count: Number(todayRow.checked_out_count || 0),
      pending_check_out_count: Number(todayRow.pending_check_out_count || 0),
      not_checked_in_count: Number(todayRow.not_checked_in_count || 0),
      present_count: todayPresent,
      late_count: todayLate,
      absent_count: Number(todayRow.absent_count || 0),
      half_day_count: todayHalfDay,
      leave_count: Number(todayRow.leave_count || 0),
      holiday_count: Number(todayRow.holiday_count || 0),
      week_off_count: Number(todayRow.week_off_count || 0),
      working_count: todayWorking,
      attendance_rate_pct: computeRatePct(todayWorking, rosterCount),
      punctuality_rate_pct: computeRatePct(todayPresent, todayWorking),
      today_work_minutes: Number(todayRow.today_work_minutes || 0),
      today_overtime_minutes: Number(todayRow.today_overtime_minutes || 0),
      today_late_minutes: Number(todayRow.today_late_minutes || 0),
    },
    period: {
      period_start: formatDateOnly(periodRow.period_start),
      period_end: formatDateOnly(periodRow.period_end),
      total_records: Number(periodRow.total_records || 0),
      present_count: periodPresent,
      late_count: periodLate,
      absent_count: periodAbsent,
      half_day_count: periodHalfDay,
      leave_count: periodLeave,
      holiday_count: Number(periodRow.holiday_count || 0),
      week_off_count: Number(periodRow.week_off_count || 0),
      worked_days: periodWorked,
      attendance_rate_pct: computeRatePct(periodWorked, periodWorkingDenom),
      punctuality_rate_pct: computeRatePct(periodPresent, periodWorked),
      total_work_minutes: Number(periodRow.total_work_minutes || 0),
      total_overtime_minutes: Number(periodRow.total_overtime_minutes || 0),
      total_late_minutes: Number(periodRow.total_late_minutes || 0),
      total_early_departure_minutes: Number(periodRow.total_early_departure_minutes || 0),
    },
    payroll: {
      salaried_employees_count: salariedCount,
      estimated_monthly_gross: roundMoney(toNumber(payrollRow.estimated_monthly_gross, 0)),
      estimated_monthly_net: monthlyNetPayroll,
      average_monthly_net: salariedCount > 0 ? roundMoney(monthlyNetPayroll / salariedCount) : 0,
      monthly_staff_count: Number(payrollRow.monthly_staff_count || 0),
      daily_staff_count: Number(payrollRow.daily_staff_count || 0),
      hourly_staff_count: Number(payrollRow.hourly_staff_count || 0),
      annual_staff_count: Number(payrollRow.annual_staff_count || 0),
    },
    compliance: {
      total_documents: Number(docsRow.total_documents || 0),
      verified_count: Number(docsRow.verified_count || 0),
      pending_count: Number(docsRow.pending_count || 0),
      rejected_count: Number(docsRow.rejected_count || 0),
      expired_count: Number(docsRow.expired_count || 0),
      expiring_soon_count: Number(docsRow.expiring_soon_count || 0),
    },
  };
};

export const toAttendanceTrendDTO = (rows = []) =>
  rows.map((r) => {
    const present = Number(r.present_count || 0);
    const late = Number(r.late_count || 0);
    const halfDay = Number(r.half_day_count || 0);
    const absent = Number(r.absent_count || 0);
    const leave = Number(r.leave_count || 0);
    const working = present + late + halfDay;
    const denom = working + absent + leave;
    return {
      date: formatDateOnly(r.att_day),
      total_marked: Number(r.total_marked || 0),
      present_count: present,
      late_count: late,
      absent_count: absent,
      half_day_count: halfDay,
      leave_count: leave,
      holiday_count: Number(r.holiday_count || 0),
      week_off_count: Number(r.week_off_count || 0),
      working_count: working,
      attendance_rate_pct: computeRatePct(working, denom),
      total_work_minutes: Number(r.total_work_minutes || 0),
      total_overtime_minutes: Number(r.total_overtime_minutes || 0),
      total_late_minutes: Number(r.total_late_minutes || 0),
    };
  });

export const toDepartmentBreakdownDTO = (rows = []) =>
  rows.map((r) => ({
    department_id: String(r.department_id),
    department_code: r.department_code || null,
    department_name: r.department_name,
    active_employees: Number(r.active_employees || 0),
    today_present: Number(r.today_present || 0),
    today_late: Number(r.today_late || 0),
    today_absent_or_leave: Number(r.today_absent_or_leave || 0),
    period_worked_days: Number(r.period_worked_days || 0),
    period_working_days: Number(r.period_working_days || 0),
    period_attendance_rate_pct: computeRatePct(r.period_worked_days, r.period_working_days),
    period_work_minutes: Number(r.period_work_minutes || 0),
    monthly_net_payroll: roundMoney(toNumber(r.monthly_net_payroll, 0)),
  }));

export const toBranchBreakdownDTO = (rows = []) =>
  rows.map((r) => ({
    branch_id: String(r.branch_id),
    branch_code: r.branch_code || null,
    branch_name: r.branch_name,
    assigned_staff_count: Number(r.assigned_staff_count || 0),
    today_present: Number(r.today_present || 0),
    today_late: Number(r.today_late || 0),
    today_absent_or_leave: Number(r.today_absent_or_leave || 0),
    period_worked_days: Number(r.period_worked_days || 0),
    period_working_days: Number(r.period_working_days || 0),
    period_attendance_rate_pct: computeRatePct(r.period_worked_days, r.period_working_days),
    period_work_minutes: Number(r.period_work_minutes || 0),
    period_overtime_minutes: Number(r.period_overtime_minutes || 0),
  }));

export const toShiftBreakdownDTO = (rows = []) =>
  rows.map((r) => {
    const onTime = Number(r.today_on_time || 0);
    const late = Number(r.today_late || 0);
    const totalCheckedIn = onTime + late;
    return {
      shift_id: String(r.shift_id),
      shift_code: r.shift_code || null,
      shift_name: r.shift_name,
      start_time: formatTimeShort(r.start_time),
      end_time: formatTimeShort(r.end_time),
      assigned_staff_count: Number(r.assigned_staff_count || 0),
      today_on_time: onTime,
      today_late: late,
      today_punctuality_pct: computeRatePct(onTime, totalCheckedIn),
    };
  });

export const toTodayLivePulseDTO = (
  { lateArrivals = [], pendingCheckouts = [], recentPunches = [] },
  tz = ATTENDANCE_DEFAULT_TIMEZONE
) => ({
  late_arrivals: lateArrivals.map((r) => {
    const checkInLocal = r.first_check_in ? getLocalDateAndMinutes(r.first_check_in, tz) : null;
    return {
      attendance_id: String(r.id),
      employee_id: String(r.employee_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      profile_image_url: r.profile_image_url || null,
      department_name: r.department_name || null,
      branch_name: r.branch_name || null,
      shift_name: r.shift_name || null,
      check_in_time: checkInLocal ? checkInLocal.hhmm : null,
      late_minutes: Number(r.late_minutes || 0),
      attendance_status: r.attendance_status,
    };
  }),
  pending_checkouts: pendingCheckouts.map((r) => {
    const checkInLocal = r.first_check_in ? getLocalDateAndMinutes(r.first_check_in, tz) : null;
    return {
      attendance_id: String(r.id),
      employee_id: String(r.employee_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      profile_image_url: r.profile_image_url || null,
      department_name: r.department_name || null,
      branch_name: r.branch_name || null,
      shift_name: r.shift_name || null,
      check_in_time: checkInLocal ? checkInLocal.hhmm : null,
      attendance_status: r.attendance_status,
    };
  }),
  recent_punches: recentPunches.map((r) => {
    const localInfo = r.event_time ? getLocalDateAndMinutes(r.event_time, tz) : null;
    return {
      id: String(r.id),
      employee_id: String(r.employee_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      profile_image_url: r.profile_image_url || null,
      branch_name: r.branch_name || null,
      attendance_event: r.attendance_event,
      attendance_source: r.attendance_source,
      event_date: localInfo ? localInfo.date : null,
      event_time_local: localInfo ? localInfo.hhmm : null,
      device_name: r.device_name || null,
    };
  }),
});

export const toHrAlertsDTO = ({
  expiringDocuments = [],
  pendingDocuments = [],
  unassignedShiftEmployees = [],
  recentHires = [],
}) => ({
  expiring_documents: expiringDocuments.map((d) => ({
    id: String(d.id),
    employee_id: String(d.employee_id),
    employee_code: d.employee_code || null,
    employee_name: d.employee_name || null,
    document_type: d.document_type,
    file_name: d.file_name,
    expiry_date: formatDateOnly(d.expiry_date),
    days_until_expiry: Number(d.days_until_expiry ?? 0),
    is_expired: Number(d.days_until_expiry ?? 0) < 0,
  })),
  pending_documents: pendingDocuments.map((d) => ({
    id: String(d.id),
    employee_id: String(d.employee_id),
    employee_code: d.employee_code || null,
    employee_name: d.employee_name || null,
    document_type: d.document_type,
    file_name: d.file_name,
    verification_status: d.verification_status,
    uploaded_at: toIsoString(d.uploaded_at),
  })),
  unassigned_shift_employees: unassignedShiftEmployees.map((e) => ({
    employee_id: String(e.employee_id),
    employee_code: e.employee_code || null,
    employee_name: e.employee_name || null,
    department_name: e.department_name || null,
    designation_name: e.designation_name || null,
  })),
  recent_hires: recentHires.map((e) => ({
    employee_id: String(e.employee_id),
    employee_code: e.employee_code || null,
    employee_name: e.employee_name || null,
    joining_date: formatDateOnly(e.joining_date),
    employment_type: e.employment_type,
    profile_image_url: e.profile_image_url || null,
    department_name: e.department_name || null,
    designation_name: e.designation_name || null,
  })),
});
