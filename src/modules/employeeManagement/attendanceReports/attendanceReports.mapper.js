import {
  ATTENDANCE_DEFAULT_TIMEZONE,
  formatDateOnly,
  formatTimeShort,
  getLocalDateAndMinutes,
  roundMoney,
} from '../shared/employeeManagement.utils.js';

const computeRatePct = (numerator, denominator) => {
  const num = Number(numerator || 0);
  const den = Number(denominator || 0);
  if (!(den > 0)) return 0;
  return roundMoney((num / den) * 100);
};

const statusToMusterCode = (status) => {
  switch (String(status || '').toLowerCase()) {
    case 'present':
      return 'P';
    case 'absent':
      return 'A';
    case 'late':
      return 'L';
    case 'half_day':
      return 'HD';
    case 'leave':
      return 'LV';
    case 'holiday':
      return 'H';
    case 'week_off':
      return 'WO';
    default:
      return '-';
  }
};

export const toReportSummaryDTO = (row = {}) => {
  const present = Number(row.present_count || 0);
  const late = Number(row.late_count || 0);
  const absent = Number(row.absent_count || 0);
  const halfDay = Number(row.half_day_count || 0);
  const leave = Number(row.leave_count || 0);
  const workedDays = present + late + halfDay;
  const workingDenom = workedDays + absent + leave;

  return {
    from_date: formatDateOnly(row.from_date),
    to_date: formatDateOnly(row.to_date),
    total_records: Number(row.total_records || 0),
    distinct_employees: Number(row.distinct_employees || 0),
    present_count: present,
    late_count: late,
    absent_count: absent,
    half_day_count: halfDay,
    leave_count: leave,
    holiday_count: Number(row.holiday_count || 0),
    week_off_count: Number(row.week_off_count || 0),
    worked_days: workedDays,
    missing_checkout_count: Number(row.missing_checkout_count || 0),
    overall_attendance_rate_pct: computeRatePct(workedDays, workingDenom),
    punctuality_rate_pct: computeRatePct(present, workedDays),
    total_work_minutes: Number(row.total_work_minutes || 0),
    total_overtime_minutes: Number(row.total_overtime_minutes || 0),
    total_late_minutes: Number(row.total_late_minutes || 0),
    total_early_departure_minutes: Number(row.total_early_departure_minutes || 0),
  };
};

export const toEmployeeSummaryReportRowsDTO = (rows = []) =>
  rows.map((r) => {
    const present = Number(r.present_days || 0);
    const late = Number(r.late_days || 0);
    const half = Number(r.half_days || 0);
    const absent = Number(r.absent_days || 0);
    const leave = Number(r.leave_days || 0);
    const worked = Number(r.worked_days || present + late + half);
    const workingDenom = worked + absent + leave;
    const totalWorkMins = Number(r.total_work_minutes || 0);

    return {
      period_start: formatDateOnly(r.period_start),
      period_end: formatDateOnly(r.period_end),
      employee_id: String(r.employee_id),
      company_id: String(r.company_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      employment_status: r.employment_status,
      profile_image_url: r.profile_image_url || null,
      department_code: r.department_code || null,
      department_name: r.department_name || null,
      designation_code: r.designation_code || null,
      designation_name: r.designation_name || null,
      branch_code: r.primary_branch_code || null,
      branch_name: r.primary_branch_name || null,
      shift_code: r.shift_code || null,
      shift_name: r.shift_name || null,
      recorded_days: Number(r.recorded_days || 0),
      present_days: present,
      late_days: late,
      absent_days: absent,
      half_days: half,
      leave_days: leave,
      holiday_days: Number(r.holiday_days || 0),
      week_off_days: Number(r.week_off_days || 0),
      worked_days: worked,
      total_work_minutes: totalWorkMins,
      avg_work_minutes_per_day: worked > 0 ? Math.round(totalWorkMins / worked) : 0,
      overtime_minutes: Number(r.overtime_minutes || 0),
      late_minutes: Number(r.late_minutes || 0),
      early_departure_minutes: Number(r.early_departure_minutes || 0),
      attendance_rate_pct: computeRatePct(worked, workingDenom),
      punctuality_rate_pct: computeRatePct(present, worked),
      first_attendance_date: formatDateOnly(r.first_attendance_date),
      last_attendance_date: formatDateOnly(r.last_attendance_date),
    };
  });

export const toDailyRegisterRowsDTO = (rows = [], tz = ATTENDANCE_DEFAULT_TIMEZONE) =>
  rows.map((r) => {
    const checkInLocal = r.first_check_in ? getLocalDateAndMinutes(r.first_check_in, tz) : null;
    const checkOutLocal = r.last_check_out ? getLocalDateAndMinutes(r.last_check_out, tz) : null;

    return {
      id: String(r.id),
      employee_id: String(r.employee_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      department_code: r.department_code || null,
      department_name: r.department_name || null,
      designation_name: r.designation_name || null,
      branch_code: r.branch_code || null,
      branch_name: r.branch_name || null,
      shift_code: r.shift_code || null,
      shift_name: r.shift_name || null,
      shift_start_time: formatTimeShort(r.shift_start_time),
      shift_end_time: formatTimeShort(r.shift_end_time),
      attendance_date: formatDateOnly(r.attendance_date),
      attendance_status: r.attendance_status,
      check_in_time: checkInLocal ? checkInLocal.hhmm : null,
      check_out_time: checkOutLocal ? checkOutLocal.hhmm : null,
      total_work_minutes: Number(r.total_work_minutes || 0),
      overtime_minutes: Number(r.overtime_minutes || 0),
      late_minutes: Number(r.late_minutes || 0),
      early_departure_minutes: Number(r.early_departure_minutes || 0),
      attendance_source: r.attendance_source || 'manual',
      punch_count: Number(r.punch_count || 0),
      remarks: r.remarks || null,
    };
  });

export const toDepartmentBranchSummaryDTO = ({ departments = [], branches = [] }) => ({
  departments: departments.map((d) => {
    const worked = Number(d.worked_days || 0);
    const present = Number(d.present_days || 0);
    const absent = Number(d.absent_days || 0);
    const leave = Number(d.leave_days || 0);
    return {
      department_id: String(d.department_id),
      department_code: d.department_code || null,
      department_name: d.department_name,
      active_employees: Number(d.active_employees || 0),
      recorded_days: Number(d.recorded_days || 0),
      present_days: present,
      late_days: Number(d.late_days || 0),
      absent_days: absent,
      half_days: Number(d.half_days || 0),
      leave_days: leave,
      worked_days: worked,
      attendance_rate_pct: computeRatePct(worked, worked + absent + leave),
      punctuality_rate_pct: computeRatePct(present, worked),
      total_work_minutes: Number(d.total_work_minutes || 0),
      overtime_minutes: Number(d.overtime_minutes || 0),
      late_minutes: Number(d.late_minutes || 0),
    };
  }),
  branches: branches.map((b) => {
    const worked = Number(b.worked_days || 0);
    const present = Number(b.present_days || 0);
    const absent = Number(b.absent_days || 0);
    const leave = Number(b.leave_days || 0);
    return {
      branch_id: String(b.branch_id),
      branch_code: b.branch_code || null,
      branch_name: b.branch_name,
      assigned_staff_count: Number(b.assigned_staff_count || 0),
      recorded_days: Number(b.recorded_days || 0),
      present_days: present,
      late_days: Number(b.late_days || 0),
      absent_days: absent,
      half_days: Number(b.half_days || 0),
      leave_days: leave,
      worked_days: worked,
      attendance_rate_pct: computeRatePct(worked, worked + absent + leave),
      punctuality_rate_pct: computeRatePct(present, worked),
      total_work_minutes: Number(b.total_work_minutes || 0),
      overtime_minutes: Number(b.overtime_minutes || 0),
      late_minutes: Number(b.late_minutes || 0),
    };
  }),
});

export const toMonthlyMusterSheetDTO = ({ meta, employees = [], records = [] }) => {
  const startStr = formatDateOnly(meta.start_d);
  const endStr = formatDateOnly(meta.end_d);
  const days = [];

  if (startStr && endStr) {
    const cursor = new Date(`${startStr}T00:00:00Z`);
    const endDate = new Date(`${endStr}T00:00:00Z`);
    const dayNames = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    while (cursor <= endDate) {
      const iso = cursor.toISOString().slice(0, 10);
      const dow = cursor.getUTCDay();
      days.push({
        day: cursor.getUTCDate(),
        date: iso,
        weekday: dayNames[dow],
        is_weekend: dow === 0 || dow === 6,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  const recordMap = new Map();
  for (const r of records) {
    const dateKey = formatDateOnly(r.attendance_date);
    recordMap.set(`${r.employee_id}_${dateKey}`, r);
  }

  const rows = employees.map((emp) => {
    const daily = {};
    let present = 0;
    let late = 0;
    let absent = 0;
    let halfDay = 0;
    let leave = 0;
    let holiday = 0;
    let weekOff = 0;
    let totalWorkMins = 0;
    let overtimeMins = 0;
    let lateMins = 0;

    for (const d of days) {
      const rec = recordMap.get(`${emp.employee_id}_${d.date}`);
      const code = rec ? statusToMusterCode(rec.attendance_status) : '-';
      daily[d.date] = code;
      if (rec) {
        totalWorkMins += Number(rec.total_work_minutes || 0);
        overtimeMins += Number(rec.overtime_minutes || 0);
        lateMins += Number(rec.late_minutes || 0);
        switch (rec.attendance_status) {
          case 'present':
            present += 1;
            break;
          case 'late':
            late += 1;
            break;
          case 'absent':
            absent += 1;
            break;
          case 'half_day':
            halfDay += 1;
            break;
          case 'leave':
            leave += 1;
            break;
          case 'holiday':
            holiday += 1;
            break;
          case 'week_off':
            weekOff += 1;
            break;
          default:
            break;
        }
      }
    }

    const worked = present + late + halfDay;
    const denom = worked + absent + leave;

    return {
      employee_id: String(emp.employee_id),
      employee_code: emp.employee_code || null,
      employee_name: emp.employee_name || null,
      department_name: emp.department_name || null,
      designation_name: emp.designation_name || null,
      branch_name: emp.primary_branch_name || null,
      daily,
      totals: {
        present,
        late,
        absent,
        half_day: halfDay,
        leave,
        holiday,
        week_off: weekOff,
        worked_days: worked,
        attendance_rate_pct: computeRatePct(worked, denom),
        total_work_minutes: totalWorkMins,
        overtime_minutes: overtimeMins,
        late_minutes: lateMins,
      },
    };
  });

  return {
    year: Number(meta.yr),
    month: Number(meta.mo),
    start_date: startStr,
    end_date: endStr,
    days,
    rows,
  };
};

export const toPunchExceptionsDTO = (
  { sourceSummary = [], missingCheckouts = [] },
  tz = ATTENDANCE_DEFAULT_TIMEZONE
) => ({
  source_breakdown: sourceSummary.map((s) => ({
    attendance_source: s.attendance_source,
    total_logs: Number(s.total_logs || 0),
    check_in_logs: Number(s.check_in_logs || 0),
    check_out_logs: Number(s.check_out_logs || 0),
  })),
  missing_checkouts: missingCheckouts.map((r) => {
    const checkInLocal = r.first_check_in ? getLocalDateAndMinutes(r.first_check_in, tz) : null;
    return {
      id: String(r.id),
      attendance_date: formatDateOnly(r.attendance_date),
      employee_id: String(r.employee_id),
      employee_code: r.employee_code || null,
      employee_name: r.employee_name || null,
      department_name: r.department_name || null,
      branch_name: r.branch_name || null,
      shift_name: r.shift_name || null,
      check_in_time: checkInLocal ? checkInLocal.hhmm : null,
      attendance_status: r.attendance_status,
      late_minutes: Number(r.late_minutes || 0),
      remarks: r.remarks || null,
    };
  }),
});
