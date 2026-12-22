import { getDatabasePool } from '../../../database/connection.js';
import { DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE } from './employeeDashboard.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const scopeArgs = (filters = {}) => ({
  companyId:
    filters.company_id !== undefined && filters.company_id !== null
      ? Number(filters.company_id)
      : null,
  branchId: filters.branch_id ? Number(filters.branch_id) : null,
  departmentId: filters.department_id ? Number(filters.department_id) : null,
  tz: filters.timezone || DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE,
  asOfDate: filters.as_of_date || null,
  fromDate: filters.from_date || null,
  toDate: filters.to_date || null,
  days: Math.min(366, Math.max(1, Number(filters.days) || 30)),
  limit: Math.min(100, Math.max(1, Number(filters.limit) || 10)),
});

export const fetchWorkforceSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COUNT(*)::INT AS total_employees,
        COUNT(*) FILTER (WHERE e.employment_status = 'active')::INT AS active_employees,
        COUNT(*) FILTER (WHERE e.employment_status = 'inactive')::INT AS inactive_employees,
        COUNT(*) FILTER (
          WHERE e.employment_status IN ('resigned', 'terminated', 'retired')
        )::INT AS separated_employees,
        COUNT(*) FILTER (
          WHERE e.employment_status = 'active' AND e.employment_type = 'permanent'
        )::INT AS permanent_count,
        COUNT(*) FILTER (
          WHERE e.employment_status = 'active' AND e.employment_type = 'probation'
        )::INT AS probation_count,
        COUNT(*) FILTER (
          WHERE e.employment_status = 'active'
            AND e.employment_type IN ('contract', 'temporary', 'part_time', 'intern')
        )::INT AS non_permanent_count,
        COUNT(*) FILTER (
          WHERE e.joining_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND e.joining_date <= ref.d
        )::INT AS joined_this_month,
        COUNT(*) FILTER (
          WHERE e.leaving_date IS NOT NULL
            AND e.leaving_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND e.leaving_date <= ref.d
        )::INT AS left_this_month
      FROM employees e
      CROSS JOIN ref
      WHERE ($3::BIGINT IS NULL OR e.company_id = $3)
        AND ($4::BIGINT IS NULL OR e.department_id = $4)
        AND (
          $5::BIGINT IS NULL
          OR EXISTS (
            SELECT 1
            FROM employee_branch_assignments eba
            WHERE eba.company_id = e.company_id
              AND eba.employee_id = e.id
              AND eba.branch_id = $5
              AND eba.assignment_status = 'active'
          )
        )
    `,
    [asOfDate, tz, companyId, departmentId, branchId]
  );

  return res.rows[0] || {};
};

export const fetchTodayAttendanceSnapshotRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      roster AS (
        SELECT
          e.id AS employee_id,
          ea.id AS attendance_id,
          ea.attendance_status,
          ea.first_check_in,
          ea.last_check_out,
          ea.total_work_minutes,
          ea.overtime_minutes,
          ea.late_minutes,
          ea.early_departure_minutes
        FROM employees e
        CROSS JOIN ref
        LEFT JOIN LATERAL (
          SELECT eba.branch_id
          FROM employee_branch_assignments eba
          WHERE eba.company_id = e.company_id
            AND eba.employee_id = e.id
            AND eba.assignment_status = 'active'
          ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC
          LIMIT 1
        ) ba ON TRUE
        LEFT JOIN employee_attendance ea
          ON ea.company_id = e.company_id
         AND ea.employee_id = e.id
         AND ea.attendance_date = ref.d
        WHERE (e.employment_status = 'active' OR ea.id IS NOT NULL)
          AND ($3::BIGINT IS NULL OR e.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND ($5::BIGINT IS NULL OR COALESCE(ea.branch_id, ba.branch_id) = $5)
      )
      SELECT
        (SELECT d FROM ref) AS reference_date,
        COUNT(*)::INT AS roster_count,
        COUNT(*) FILTER (WHERE attendance_id IS NOT NULL)::INT AS marked_count,
        COUNT(*) FILTER (WHERE attendance_id IS NULL)::INT AS unmarked_count,
        COUNT(*) FILTER (WHERE first_check_in IS NOT NULL)::INT AS checked_in_count,
        COUNT(*) FILTER (WHERE last_check_out IS NOT NULL)::INT AS checked_out_count,
        COUNT(*) FILTER (
          WHERE first_check_in IS NOT NULL
            AND last_check_out IS NULL
            AND COALESCE(attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
        )::INT AS pending_check_out_count,
        COUNT(*) FILTER (
          WHERE first_check_in IS NULL
            AND COALESCE(attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
        )::INT AS not_checked_in_count,
        COUNT(*) FILTER (WHERE attendance_status = 'present')::INT AS present_count,
        COUNT(*) FILTER (WHERE attendance_status = 'late')::INT AS late_count,
        COUNT(*) FILTER (WHERE attendance_status = 'absent')::INT AS absent_count,
        COUNT(*) FILTER (WHERE attendance_status = 'half_day')::INT AS half_day_count,
        COUNT(*) FILTER (WHERE attendance_status = 'leave')::INT AS leave_count,
        COUNT(*) FILTER (WHERE attendance_status = 'holiday')::INT AS holiday_count,
        COUNT(*) FILTER (WHERE attendance_status = 'week_off')::INT AS week_off_count,
        COALESCE(SUM(total_work_minutes), 0)::INT AS today_work_minutes,
        COALESCE(SUM(overtime_minutes), 0)::INT AS today_overtime_minutes,
        COALESCE(SUM(late_minutes), 0)::INT AS today_late_minutes
      FROM roster
    `,
    [asOfDate, tz, companyId, departmentId, branchId]
  );

  return res.rows[0] || {};
};

export const fetchPeriodAttendanceMetricsRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, fromDate, toDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT
        (SELECT start_d FROM bounds) AS period_start,
        (SELECT end_d FROM bounds) AS period_end,
        COUNT(*)::INT AS total_records,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'present')::INT AS present_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'late')::INT AS late_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'absent')::INT AS absent_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'half_day')::INT AS half_day_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'leave')::INT AS leave_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'holiday')::INT AS holiday_count,
        COUNT(*) FILTER (WHERE ea.attendance_status = 'week_off')::INT AS week_off_count,
        COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
        COALESCE(SUM(ea.overtime_minutes), 0)::INT AS total_overtime_minutes,
        COALESCE(SUM(ea.late_minutes), 0)::INT AS total_late_minutes,
        COALESCE(SUM(ea.early_departure_minutes), 0)::INT AS total_early_departure_minutes
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      CROSS JOIN bounds
      WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
        AND ($5::BIGINT IS NULL OR ea.company_id = $5)
        AND ($6::BIGINT IS NULL OR e.department_id = $6)
        AND ($7::BIGINT IS NULL OR ea.branch_id = $7)
    `,
    [asOfDate, tz, fromDate, toDate, companyId, departmentId, branchId]
  );

  return res.rows[0] || {};
};

export const fetchPayrollSnapshotRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      current_salaries AS (
        SELECT DISTINCT ON (esh.company_id, esh.employee_id)
          esh.employee_id,
          esh.salary_type,
          esh.basic_salary,
          esh.allowances,
          esh.deductions,
          esh.gross_salary,
          esh.net_salary
        FROM employee_salary_history esh
        JOIN employees e ON e.company_id = esh.company_id AND e.id = esh.employee_id
        CROSS JOIN ref
        WHERE e.employment_status = 'active'
          AND esh.effective_from <= ref.d
          AND (esh.effective_to IS NULL OR esh.effective_to >= ref.d)
          AND ($3::BIGINT IS NULL OR e.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND (
            $5::BIGINT IS NULL
            OR EXISTS (
              SELECT 1
              FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $5
                AND eba.assignment_status = 'active'
            )
          )
        ORDER BY esh.company_id, esh.employee_id, esh.effective_from DESC, esh.id DESC
      )
      SELECT
        COUNT(*)::INT AS salaried_employees_count,
        COALESCE(SUM(
          CASE salary_type::TEXT
            WHEN 'monthly' THEN gross_salary
            WHEN 'annual' THEN gross_salary / 12.0
            WHEN 'daily' THEN gross_salary * 26.0
            WHEN 'hourly' THEN gross_salary * 208.0
            ELSE gross_salary
          END
        ), 0)::NUMERIC(18,2) AS estimated_monthly_gross,
        COALESCE(SUM(
          CASE salary_type::TEXT
            WHEN 'monthly' THEN net_salary
            WHEN 'annual' THEN net_salary / 12.0
            WHEN 'daily' THEN net_salary * 26.0
            WHEN 'hourly' THEN net_salary * 208.0
            ELSE net_salary
          END
        ), 0)::NUMERIC(18,2) AS estimated_monthly_net,
        COUNT(*) FILTER (WHERE salary_type = 'monthly')::INT AS monthly_staff_count,
        COUNT(*) FILTER (WHERE salary_type = 'daily')::INT AS daily_staff_count,
        COUNT(*) FILTER (WHERE salary_type = 'hourly')::INT AS hourly_staff_count,
        COUNT(*) FILTER (WHERE salary_type = 'annual')::INT AS annual_staff_count
      FROM current_salaries
    `,
    [asOfDate, tz, companyId, departmentId, branchId]
  );

  return res.rows[0] || {};
};

export const fetchDocumentComplianceRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COUNT(*)::INT AS total_documents,
        COUNT(*) FILTER (WHERE edoc.verification_status = 'verified')::INT AS verified_count,
        COUNT(*) FILTER (WHERE edoc.verification_status = 'pending')::INT AS pending_count,
        COUNT(*) FILTER (WHERE edoc.verification_status = 'rejected')::INT AS rejected_count,
        COUNT(*) FILTER (
          WHERE edoc.expiry_date IS NOT NULL AND edoc.expiry_date < ref.d
        )::INT AS expired_count,
        COUNT(*) FILTER (
          WHERE edoc.expiry_date IS NOT NULL
            AND edoc.expiry_date >= ref.d
            AND edoc.expiry_date <= (ref.d + INTERVAL '30 days')::DATE
        )::INT AS expiring_soon_count
      FROM employee_documents edoc
      JOIN employees e ON e.company_id = edoc.company_id AND e.id = edoc.employee_id
      CROSS JOIN ref
      WHERE ($3::BIGINT IS NULL OR edoc.company_id = $3)
        AND ($4::BIGINT IS NULL OR e.department_id = $4)
        AND (
          $5::BIGINT IS NULL
          OR EXISTS (
            SELECT 1
            FROM employee_branch_assignments eba
            WHERE eba.company_id = e.company_id
              AND eba.employee_id = e.id
              AND eba.branch_id = $5
              AND eba.assignment_status = 'active'
          )
        )
    `,
    [asOfDate, tz, companyId, departmentId, branchId]
  );

  return res.rows[0] || {};
};

export const fetchDailyAttendanceTrend = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, fromDate, toDate, days } =
    scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      bounds AS (
        SELECT
          COALESCE($3::DATE, (COALESCE($4::DATE, ref.d) - ($5::INT - 1))) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      ),
      day_series AS (
        SELECT generate_series(bounds.start_d, bounds.end_d, INTERVAL '1 day')::DATE AS att_day
        FROM bounds
      ),
      agg AS (
        SELECT
          ea.attendance_date AS att_day,
          COUNT(*)::INT AS total_marked,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'present')::INT AS present_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'late')::INT AS late_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'absent')::INT AS absent_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'half_day')::INT AS half_day_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'leave')::INT AS leave_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'holiday')::INT AS holiday_count,
          COUNT(*) FILTER (WHERE ea.attendance_status = 'week_off')::INT AS week_off_count,
          COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
          COALESCE(SUM(ea.overtime_minutes), 0)::INT AS total_overtime_minutes,
          COALESCE(SUM(ea.late_minutes), 0)::INT AS total_late_minutes
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ($6::BIGINT IS NULL OR ea.company_id = $6)
          AND ($7::BIGINT IS NULL OR e.department_id = $7)
          AND ($8::BIGINT IS NULL OR ea.branch_id = $8)
        GROUP BY ea.attendance_date
      )
      SELECT
        ds.att_day,
        COALESCE(a.total_marked, 0)::INT AS total_marked,
        COALESCE(a.present_count, 0)::INT AS present_count,
        COALESCE(a.late_count, 0)::INT AS late_count,
        COALESCE(a.absent_count, 0)::INT AS absent_count,
        COALESCE(a.half_day_count, 0)::INT AS half_day_count,
        COALESCE(a.leave_count, 0)::INT AS leave_count,
        COALESCE(a.holiday_count, 0)::INT AS holiday_count,
        COALESCE(a.week_off_count, 0)::INT AS week_off_count,
        COALESCE(a.total_work_minutes, 0)::INT AS total_work_minutes,
        COALESCE(a.total_overtime_minutes, 0)::INT AS total_overtime_minutes,
        COALESCE(a.total_late_minutes, 0)::INT AS total_late_minutes
      FROM day_series ds
      LEFT JOIN agg a ON a.att_day = ds.att_day
      ORDER BY ds.att_day ASC
    `,
    [asOfDate, tz, fromDate, toDate, days, companyId, departmentId, branchId]
  );

  return res.rows;
};

export const fetchDepartmentBreakdown = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, fromDate, toDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      ),
      active_emps AS (
        SELECT e.id, e.company_id, e.department_id
        FROM employees e
        WHERE e.employment_status = 'active'
          AND ($5::BIGINT IS NULL OR e.company_id = $5)
          AND ($6::BIGINT IS NULL OR e.department_id = $6)
          AND (
            $7::BIGINT IS NULL
            OR EXISTS (
              SELECT 1
              FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $7
                AND eba.assignment_status = 'active'
            )
          )
      ),
      dept_payroll AS (
        SELECT DISTINCT ON (esh.company_id, esh.employee_id)
          ae.department_id,
          CASE esh.salary_type::TEXT
            WHEN 'monthly' THEN esh.net_salary
            WHEN 'annual' THEN esh.net_salary / 12.0
            WHEN 'daily' THEN esh.net_salary * 26.0
            WHEN 'hourly' THEN esh.net_salary * 208.0
            ELSE esh.net_salary
          END AS monthly_net
        FROM active_emps ae
        JOIN employee_salary_history esh
          ON esh.company_id = ae.company_id AND esh.employee_id = ae.id
        CROSS JOIN ref
        WHERE esh.effective_from <= ref.d
          AND (esh.effective_to IS NULL OR esh.effective_to >= ref.d)
        ORDER BY esh.company_id, esh.employee_id, esh.effective_from DESC, esh.id DESC
      )
      SELECT
        d.id AS department_id,
        d.department_code,
        d.department_name,
        COUNT(DISTINCT ae.id)::INT AS active_employees,
        COUNT(DISTINCT ae.id) FILTER (
          WHERE today_att.attendance_status IN ('present', 'late', 'half_day')
        )::INT AS today_present,
        COUNT(DISTINCT ae.id) FILTER (
          WHERE today_att.attendance_status = 'late'
        )::INT AS today_late,
        COUNT(DISTINCT ae.id) FILTER (
          WHERE today_att.attendance_status IN ('absent', 'leave')
        )::INT AS today_absent_or_leave,
        COALESCE(period_agg.worked_days, 0)::INT AS period_worked_days,
        COALESCE(period_agg.marked_working_days, 0)::INT AS period_working_days,
        COALESCE(period_agg.total_work_minutes, 0)::INT AS period_work_minutes,
        COALESCE(pay_agg.monthly_net_total, 0)::NUMERIC(18,2) AS monthly_net_payroll
      FROM departments d
      LEFT JOIN active_emps ae
        ON ae.company_id = d.company_id AND ae.department_id = d.id
      LEFT JOIN ref ON TRUE
      LEFT JOIN employee_attendance today_att
        ON today_att.company_id = ae.company_id
       AND today_att.employee_id = ae.id
       AND today_att.attendance_date = ref.d
      LEFT JOIN (
        SELECT
          e2.department_id,
          COUNT(*) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day'))::INT AS worked_days,
          COUNT(*) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day', 'absent', 'leave'))::INT AS marked_working_days,
          COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes
        FROM employee_attendance ea
        JOIN employees e2 ON e2.company_id = ea.company_id AND e2.id = ea.employee_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ($5::BIGINT IS NULL OR ea.company_id = $5)
          AND ($7::BIGINT IS NULL OR ea.branch_id = $7)
        GROUP BY e2.department_id
      ) period_agg ON period_agg.department_id = d.id
      LEFT JOIN (
        SELECT department_id, COALESCE(SUM(monthly_net), 0)::NUMERIC(18,2) AS monthly_net_total
        FROM dept_payroll
        GROUP BY department_id
      ) pay_agg ON pay_agg.department_id = d.id
      WHERE COALESCE(d.is_active, TRUE) = TRUE
        AND ($5::BIGINT IS NULL OR d.company_id = $5)
        AND ($6::BIGINT IS NULL OR d.id = $6)
      GROUP BY
        d.id,
        d.department_code,
        d.department_name,
        period_agg.worked_days,
        period_agg.marked_working_days,
        period_agg.total_work_minutes,
        pay_agg.monthly_net_total
      ORDER BY active_employees DESC, d.department_name ASC
    `,
    [asOfDate, tz, fromDate, toDate, companyId, departmentId, branchId]
  );

  return res.rows;
};

export const fetchBranchBreakdown = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, fromDate, toDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT
        b.id AS branch_id,
        b.branch_code,
        b.branch_name,
        COUNT(DISTINCT emp.id)::INT AS assigned_staff_count,
        COUNT(DISTINCT today_ea.employee_id) FILTER (
          WHERE today_ea.attendance_status IN ('present', 'late', 'half_day')
        )::INT AS today_present,
        COUNT(DISTINCT today_ea.employee_id) FILTER (
          WHERE today_ea.attendance_status = 'late'
        )::INT AS today_late,
        COUNT(DISTINCT today_ea.employee_id) FILTER (
          WHERE today_ea.attendance_status IN ('absent', 'leave')
        )::INT AS today_absent_or_leave,
        COALESCE(period_agg.worked_days, 0)::INT AS period_worked_days,
        COALESCE(period_agg.marked_working_days, 0)::INT AS period_working_days,
        COALESCE(period_agg.total_work_minutes, 0)::INT AS period_work_minutes,
        COALESCE(period_agg.total_overtime_minutes, 0)::INT AS period_overtime_minutes
      FROM branches b
      LEFT JOIN employee_branch_assignments eba
        ON eba.company_id = b.company_id
       AND eba.branch_id = b.id
       AND eba.assignment_status = 'active'
      LEFT JOIN employees emp
        ON emp.company_id = eba.company_id
       AND emp.id = eba.employee_id
       AND emp.employment_status = 'active'
       AND ($6::BIGINT IS NULL OR emp.department_id = $6)
      LEFT JOIN ref ON TRUE
      LEFT JOIN employee_attendance today_ea
        ON today_ea.company_id = b.company_id
       AND today_ea.branch_id = b.id
       AND today_ea.attendance_date = ref.d
       AND ($6::BIGINT IS NULL OR EXISTS (
          SELECT 1 FROM employees e_f
          WHERE e_f.id = today_ea.employee_id AND e_f.department_id = $6
       ))
      LEFT JOIN (
        SELECT
          ea.branch_id,
          COUNT(*) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day'))::INT AS worked_days,
          COUNT(*) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day', 'absent', 'leave'))::INT AS marked_working_days,
          COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
          COALESCE(SUM(ea.overtime_minutes), 0)::INT AS total_overtime_minutes
        FROM employee_attendance ea
        JOIN employees e2 ON e2.company_id = ea.company_id AND e2.id = ea.employee_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ($5::BIGINT IS NULL OR ea.company_id = $5)
          AND ($6::BIGINT IS NULL OR e2.department_id = $6)
        GROUP BY ea.branch_id
      ) period_agg ON period_agg.branch_id = b.id
      WHERE LOWER(COALESCE(b.status::TEXT, 'active')) = 'active'
        AND ($5::BIGINT IS NULL OR b.company_id = $5)
        AND ($7::BIGINT IS NULL OR b.id = $7)
      GROUP BY
        b.id,
        b.branch_code,
        b.branch_name,
        period_agg.worked_days,
        period_agg.marked_working_days,
        period_agg.total_work_minutes,
        period_agg.total_overtime_minutes
      ORDER BY assigned_staff_count DESC, b.branch_name ASC
    `,
    [asOfDate, tz, fromDate, toDate, companyId, departmentId, branchId]
  );

  return res.rows;
};

export const fetchShiftBreakdown = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate } = scopeArgs(filters);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        es.id AS shift_id,
        es.shift_code,
        es.shift_name,
        es.start_time,
        es.end_time,
        COUNT(DISTINCT e.id)::INT AS assigned_staff_count,
        COUNT(DISTINCT today_ea.employee_id) FILTER (
          WHERE today_ea.attendance_status = 'present'
        )::INT AS today_on_time,
        COUNT(DISTINCT today_ea.employee_id) FILTER (
          WHERE today_ea.attendance_status = 'late'
        )::INT AS today_late
      FROM employee_shifts es
      LEFT JOIN ref ON TRUE
      LEFT JOIN employee_shift_assignments esa
        ON esa.company_id = es.company_id
       AND esa.shift_id = es.id
       AND esa.assignment_status = 'active'
       AND esa.effective_from <= ref.d
       AND (esa.effective_to IS NULL OR esa.effective_to >= ref.d)
       AND ($5::BIGINT IS NULL OR esa.branch_id = $5)
      LEFT JOIN employees e
        ON e.company_id = esa.company_id
       AND e.id = esa.employee_id
       AND e.employment_status = 'active'
       AND ($4::BIGINT IS NULL OR e.department_id = $4)
      LEFT JOIN employee_attendance today_ea
        ON today_ea.company_id = es.company_id
       AND today_ea.shift_id = es.id
       AND today_ea.attendance_date = ref.d
       AND ($5::BIGINT IS NULL OR today_ea.branch_id = $5)
       AND (
         $4::BIGINT IS NULL
         OR EXISTS (
           SELECT 1
           FROM employees e_f
           WHERE e_f.company_id = today_ea.company_id
             AND e_f.id = today_ea.employee_id
             AND e_f.department_id = $4
         )
       )
      WHERE COALESCE(es.is_active, TRUE) = TRUE
        AND ($3::BIGINT IS NULL OR es.company_id = $3)
      GROUP BY es.id, es.shift_code, es.shift_name, es.start_time, es.end_time
      ORDER BY assigned_staff_count DESC, es.start_time ASC
    `,
    [asOfDate, tz, companyId, departmentId, branchId]
  );

  return res.rows;
};

export const fetchTodayLivePulse = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, limit } = scopeArgs(filters);

  const [lateArrivalsRes, pendingCheckoutRes, recentPunchesRes] = await Promise.all([
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d)
        SELECT
          ea.id,
          ea.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          e.profile_image_url,
          d.department_name,
          b.branch_name,
          es.shift_name,
          ea.first_check_in,
          ea.late_minutes,
          ea.attendance_status
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
        LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
        CROSS JOIN ref
        WHERE ea.attendance_date = ref.d
          AND (ea.attendance_status = 'late' OR ea.late_minutes > 0)
          AND ($3::BIGINT IS NULL OR ea.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND ($5::BIGINT IS NULL OR ea.branch_id = $5)
        ORDER BY ea.late_minutes DESC, ea.first_check_in ASC
        LIMIT $6
      `,
      [asOfDate, tz, companyId, departmentId, branchId, limit]
    ),
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d)
        SELECT
          ea.id,
          ea.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          e.profile_image_url,
          d.department_name,
          b.branch_name,
          es.shift_name,
          ea.first_check_in,
          ea.attendance_status
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
        LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
        CROSS JOIN ref
        WHERE ea.attendance_date = ref.d
          AND ea.first_check_in IS NOT NULL
          AND ea.last_check_out IS NULL
          AND COALESCE(ea.attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
          AND ($3::BIGINT IS NULL OR ea.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND ($5::BIGINT IS NULL OR ea.branch_id = $5)
        ORDER BY ea.first_check_in ASC
        LIMIT $6
      `,
      [asOfDate, tz, companyId, departmentId, branchId, limit]
    ),
    client.query(
      `
        SELECT
          eal.id,
          eal.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          e.profile_image_url,
          b.branch_name,
          eal.attendance_event,
          eal.attendance_source,
          eal.event_time,
          eal.device_name
        FROM employee_attendance_logs eal
        JOIN employees e ON e.company_id = eal.company_id AND e.id = eal.employee_id
        LEFT JOIN branches b ON b.company_id = eal.company_id AND b.id = eal.branch_id
        WHERE ($1::DATE IS NULL OR (eal.event_time AT TIME ZONE $2)::DATE <= $1::DATE)
          AND ($3::BIGINT IS NULL OR eal.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND ($5::BIGINT IS NULL OR eal.branch_id = $5)
        ORDER BY eal.event_time DESC, eal.id DESC
        LIMIT $6
      `,
      [asOfDate, tz, companyId, departmentId, branchId, limit]
    ),
  ]);

  return {
    lateArrivals: lateArrivalsRes.rows,
    pendingCheckouts: pendingCheckoutRes.rows,
    recentPunches: recentPunchesRes.rows,
  };
};

export const fetchHrAlerts = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { companyId, branchId, departmentId, tz, asOfDate, limit } = scopeArgs(filters);

  const [expiringDocsRes, pendingDocsRes, unassignedShiftRes, recentHiresRes] = await Promise.all([
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d)
        SELECT
          edoc.id,
          edoc.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          edoc.document_type,
          edoc.file_name,
          edoc.expiry_date,
          (edoc.expiry_date - ref.d)::INT AS days_until_expiry
        FROM employee_documents edoc
        JOIN employees e ON e.company_id = edoc.company_id AND e.id = edoc.employee_id
        CROSS JOIN ref
        WHERE e.employment_status = 'active'
          AND edoc.expiry_date IS NOT NULL
          AND edoc.expiry_date <= (ref.d + INTERVAL '30 days')::DATE
          AND ($3::BIGINT IS NULL OR edoc.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND (
            $5::BIGINT IS NULL
            OR EXISTS (
              SELECT 1 FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $5
                AND eba.assignment_status = 'active'
            )
          )
        ORDER BY edoc.expiry_date ASC
        LIMIT $6
      `,
      [asOfDate, tz, companyId, departmentId, branchId, limit]
    ),
    client.query(
      `
        SELECT
          edoc.id,
          edoc.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          edoc.document_type,
          edoc.file_name,
          edoc.verification_status,
          edoc.uploaded_at
        FROM employee_documents edoc
        JOIN employees e ON e.company_id = edoc.company_id AND e.id = edoc.employee_id
        WHERE edoc.verification_status = 'pending'
          AND e.employment_status = 'active'
          AND ($1::BIGINT IS NULL OR edoc.company_id = $1)
          AND ($2::BIGINT IS NULL OR e.department_id = $2)
          AND (
            $3::BIGINT IS NULL
            OR EXISTS (
              SELECT 1 FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $3
                AND eba.assignment_status = 'active'
            )
          )
        ORDER BY edoc.uploaded_at ASC
        LIMIT $4
      `,
      [companyId, departmentId, branchId, limit]
    ),
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d)
        SELECT
          e.id AS employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          d.department_name,
          ed.designation_name
        FROM employees e
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
        CROSS JOIN ref
        WHERE e.employment_status = 'active'
          AND ($3::BIGINT IS NULL OR e.company_id = $3)
          AND ($4::BIGINT IS NULL OR e.department_id = $4)
          AND (
            $5::BIGINT IS NULL
            OR EXISTS (
              SELECT 1 FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $5
                AND eba.assignment_status = 'active'
            )
          )
          AND NOT EXISTS (
            SELECT 1
            FROM employee_shift_assignments esa
            WHERE esa.company_id = e.company_id
              AND esa.employee_id = e.id
              AND esa.assignment_status = 'active'
              AND esa.effective_from <= ref.d
              AND (esa.effective_to IS NULL OR esa.effective_to >= ref.d)
          )
        ORDER BY e.first_name ASC, e.id ASC
        LIMIT $6
      `,
      [asOfDate, tz, companyId, departmentId, branchId, limit]
    ),
    client.query(
      `
        SELECT
          e.id AS employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          e.joining_date,
          e.employment_type,
          e.profile_image_url,
          d.department_name,
          ed.designation_name
        FROM employees e
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
        WHERE e.employment_status = 'active'
          AND ($1::BIGINT IS NULL OR e.company_id = $1)
          AND ($2::BIGINT IS NULL OR e.department_id = $2)
          AND (
            $3::BIGINT IS NULL
            OR EXISTS (
              SELECT 1 FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $3
                AND eba.assignment_status = 'active'
            )
          )
        ORDER BY e.joining_date DESC NULLS LAST, e.id DESC
        LIMIT $4
      `,
      [companyId, departmentId, branchId, limit]
    ),
  ]);

  return {
    expiringDocuments: expiringDocsRes.rows,
    pendingDocuments: pendingDocsRes.rows,
    unassignedShiftEmployees: unassignedShiftRes.rows,
    recentHires: recentHiresRes.rows,
  };
};
