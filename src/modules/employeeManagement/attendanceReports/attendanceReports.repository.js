import { getDatabasePool } from '../../../database/connection.js';
import {
  DAILY_REGISTER_SORT_FIELDS,
  DEFAULT_REPORT_TIMEZONE,
  EMPLOYEE_SUMMARY_SORT_FIELDS,
} from './attendanceReports.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const normalizeScope = (filters = {}) => ({
  companyId:
    filters.company_id !== undefined && filters.company_id !== null
      ? Number(filters.company_id)
      : null,
  branchId: filters.branch_id ? Number(filters.branch_id) : null,
  departmentId: filters.department_id ? Number(filters.department_id) : null,
  designationId: filters.designation_id ? Number(filters.designation_id) : null,
  shiftId: filters.shift_id ? Number(filters.shift_id) : null,
  employeeId: filters.employee_id ? Number(filters.employee_id) : null,
  employmentStatus: filters.employment_status || null,
  fromDate: filters.from_date || null,
  toDate: filters.to_date || null,
  asOfDate: filters.as_of_date || null,
  tz: filters.timezone || DEFAULT_REPORT_TIMEZONE,
  search: filters.search && String(filters.search).trim() ? `%${String(filters.search).trim()}%` : null,
  page: Math.max(1, Number(filters.page) || 1),
  limit: Math.min(1000, Math.max(1, Number(filters.limit) || 25)),
});

export const fetchReportSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);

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
      filtered_att AS (
        SELECT ea.*
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ($5::BIGINT IS NULL OR ea.company_id = $5)
          AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
          AND ($7::BIGINT IS NULL OR e.department_id = $7)
          AND ($8::BIGINT IS NULL OR e.designation_id = $8)
          AND ($9::BIGINT IS NULL OR ea.shift_id = $9)
          AND ($10::BIGINT IS NULL OR ea.employee_id = $10)
          AND ($11::TEXT IS NULL OR e.employment_status::TEXT = $11)
      )
      SELECT
        (SELECT start_d FROM bounds) AS from_date,
        (SELECT end_d FROM bounds) AS to_date,
        COUNT(*)::INT AS total_records,
        COUNT(DISTINCT employee_id)::INT AS distinct_employees,
        COUNT(*) FILTER (WHERE attendance_status = 'present')::INT AS present_count,
        COUNT(*) FILTER (WHERE attendance_status = 'late')::INT AS late_count,
        COUNT(*) FILTER (WHERE attendance_status = 'absent')::INT AS absent_count,
        COUNT(*) FILTER (WHERE attendance_status = 'half_day')::INT AS half_day_count,
        COUNT(*) FILTER (WHERE attendance_status = 'leave')::INT AS leave_count,
        COUNT(*) FILTER (WHERE attendance_status = 'holiday')::INT AS holiday_count,
        COUNT(*) FILTER (WHERE attendance_status = 'week_off')::INT AS week_off_count,
        COUNT(*) FILTER (
          WHERE first_check_in IS NOT NULL
            AND last_check_out IS NULL
            AND COALESCE(attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
        )::INT AS missing_checkout_count,
        COALESCE(SUM(total_work_minutes), 0)::INT AS total_work_minutes,
        COALESCE(SUM(overtime_minutes), 0)::INT AS total_overtime_minutes,
        COALESCE(SUM(late_minutes), 0)::INT AS total_late_minutes,
        COALESCE(SUM(early_departure_minutes), 0)::INT AS total_early_departure_minutes
      FROM filtered_att
    `,
    [
      s.asOfDate,
      s.tz,
      s.fromDate,
      s.toDate,
      s.companyId,
      s.branchId,
      s.departmentId,
      s.designationId,
      s.shiftId,
      s.employeeId,
      s.employmentStatus,
    ]
  );

  return res.rows[0] || {};
};

const EMPLOYEE_SUMMARY_SORT_MAP = {
  [EMPLOYEE_SUMMARY_SORT_FIELDS.EMPLOYEE_CODE]: 'e.employee_code',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.EMPLOYEE_NAME]: 'employee_name',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.PRESENT_DAYS]: 'present_days',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.LATE_DAYS]: 'late_days',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.ABSENT_DAYS]: 'absent_days',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.WORK_MINUTES]: 'total_work_minutes',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.OVERTIME_MINUTES]: 'overtime_minutes',
  [EMPLOYEE_SUMMARY_SORT_FIELDS.LATE_MINUTES]: 'late_minutes',
};

export const fetchEmployeeSummaryReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);
  const offset = (s.page - 1) * s.limit;

  const sortCol =
    EMPLOYEE_SUMMARY_SORT_MAP[filters.sort_by || filters.sortBy] || 'employee_name';
  const sortDir =
    String(filters.sort_order || filters.sortOrder || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const params = [
    s.asOfDate,
    s.tz,
    s.fromDate,
    s.toDate,
    s.companyId,
    s.branchId,
    s.departmentId,
    s.designationId,
    s.shiftId,
    s.employeeId,
    s.employmentStatus,
    s.search,
  ];

  const countParams = [
    s.companyId,
    s.branchId,
    s.departmentId,
    s.designationId,
    s.shiftId,
    s.employeeId,
    s.employmentStatus,
    s.search,
  ];

  const countRes = await client.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employees e
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
      WHERE ($1::BIGINT IS NULL OR e.company_id = $1)
        AND ($3::BIGINT IS NULL OR e.department_id = $3)
        AND ($4::BIGINT IS NULL OR e.designation_id = $4)
        AND ($6::BIGINT IS NULL OR e.id = $6)
        AND (
          ($7::TEXT IS NOT NULL AND e.employment_status::TEXT = $7)
          OR ($7::TEXT IS NULL AND e.employment_status::TEXT = 'active')
        )
        AND (
          $2::BIGINT IS NULL
          OR EXISTS (
            SELECT 1 FROM employee_branch_assignments eba
            WHERE eba.company_id = e.company_id
              AND eba.employee_id = e.id
              AND eba.branch_id = $2
              AND eba.assignment_status = 'active'
          )
        )
        AND (
          $5::BIGINT IS NULL
          OR EXISTS (
            SELECT 1 FROM employee_shift_assignments esa
            WHERE esa.company_id = e.company_id
              AND esa.employee_id = e.id
              AND esa.shift_id = $5
              AND esa.assignment_status = 'active'
          )
        )
        AND (
          $8::TEXT IS NULL
          OR e.employee_code ILIKE $8
          OR e.first_name ILIKE $8
          OR COALESCE(e.last_name, '') ILIKE $8
          OR COALESCE(d.department_name, '') ILIKE $8
          OR COALESCE(ed.designation_name, '') ILIKE $8
        )
    `,
    countParams
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await client.query(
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
        e.id AS employee_id,
        e.company_id,
        e.employee_code,
        NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
        e.employment_status,
        e.profile_image_url,
        d.department_code,
        d.department_name,
        ed.designation_code,
        ed.designation_name,
        pb.branch_code AS primary_branch_code,
        pb.branch_name AS primary_branch_name,
        sh.shift_code,
        sh.shift_name,
        COUNT(ea.id)::INT AS recorded_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'present')::INT AS present_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'late')::INT AS late_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'absent')::INT AS absent_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'half_day')::INT AS half_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'leave')::INT AS leave_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'holiday')::INT AS holiday_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'week_off')::INT AS week_off_days,
        COUNT(ea.id) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day'))::INT AS worked_days,
        COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
        COALESCE(SUM(ea.overtime_minutes), 0)::INT AS overtime_minutes,
        COALESCE(SUM(ea.late_minutes), 0)::INT AS late_minutes,
        COALESCE(SUM(ea.early_departure_minutes), 0)::INT AS early_departure_minutes,
        MIN(ea.attendance_date) AS first_attendance_date,
        MAX(ea.attendance_date) AS last_attendance_date
      FROM employees e
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
      LEFT JOIN LATERAL (
        SELECT b.branch_code, b.branch_name
        FROM employee_branch_assignments eba
        JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
        WHERE eba.company_id = e.company_id
          AND eba.employee_id = e.id
          AND eba.assignment_status = 'active'
        ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC
        LIMIT 1
      ) pb ON TRUE
      LEFT JOIN LATERAL (
        SELECT es.shift_code, es.shift_name
        FROM employee_shift_assignments esa
        JOIN employee_shifts es ON es.company_id = esa.company_id AND es.id = esa.shift_id
        WHERE esa.company_id = e.company_id
          AND esa.employee_id = e.id
          AND esa.assignment_status = 'active'
        ORDER BY esa.effective_from DESC, esa.id DESC
        LIMIT 1
      ) sh ON TRUE
      CROSS JOIN bounds
      LEFT JOIN employee_attendance ea
        ON ea.company_id = e.company_id
       AND ea.employee_id = e.id
       AND ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
       AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
       AND ($9::BIGINT IS NULL OR ea.shift_id = $9)
      WHERE ($5::BIGINT IS NULL OR e.company_id = $5)
        AND ($7::BIGINT IS NULL OR e.department_id = $7)
        AND ($8::BIGINT IS NULL OR e.designation_id = $8)
        AND ($10::BIGINT IS NULL OR e.id = $10)
        AND (
          ($11::TEXT IS NOT NULL AND e.employment_status::TEXT = $11)
          OR ($11::TEXT IS NULL AND e.employment_status::TEXT = 'active')
        )
        AND (
          $6::BIGINT IS NULL
          OR EXISTS (
            SELECT 1 FROM employee_branch_assignments eba
            WHERE eba.company_id = e.company_id
              AND eba.employee_id = e.id
              AND eba.branch_id = $6
              AND eba.assignment_status = 'active'
          )
        )
        AND (
          $9::BIGINT IS NULL
          OR EXISTS (
            SELECT 1 FROM employee_shift_assignments esa
            WHERE esa.company_id = e.company_id
              AND esa.employee_id = e.id
              AND esa.shift_id = $9
              AND esa.assignment_status = 'active'
          )
        )
        AND (
          $12::TEXT IS NULL
          OR e.employee_code ILIKE $12
          OR e.first_name ILIKE $12
          OR COALESCE(e.last_name, '') ILIKE $12
          OR COALESCE(d.department_name, '') ILIKE $12
          OR COALESCE(ed.designation_name, '') ILIKE $12
        )
      GROUP BY
        bounds.start_d,
        bounds.end_d,
        e.id,
        e.company_id,
        e.employee_code,
        e.first_name,
        e.middle_name,
        e.last_name,
        e.employment_status,
        e.profile_image_url,
        d.department_code,
        d.department_name,
        ed.designation_code,
        ed.designation_name,
        pb.branch_code,
        pb.branch_name,
        sh.shift_code,
        sh.shift_name
      ORDER BY ${sortCol} ${sortDir}, e.id ASC
      LIMIT $13 OFFSET $14
    `,
    [...params, s.limit, offset]
  );

  return { rows: dataRes.rows, total, page: s.page, limit: s.limit };
};

const DAILY_REGISTER_SORT_MAP = {
  [DAILY_REGISTER_SORT_FIELDS.ATTENDANCE_DATE]: 'ea.attendance_date',
  [DAILY_REGISTER_SORT_FIELDS.EMPLOYEE_NAME]: 'employee_name',
  [DAILY_REGISTER_SORT_FIELDS.ATTENDANCE_STATUS]: 'ea.attendance_status',
  [DAILY_REGISTER_SORT_FIELDS.WORK_MINUTES]: 'ea.total_work_minutes',
  [DAILY_REGISTER_SORT_FIELDS.LATE_MINUTES]: 'ea.late_minutes',
  [DAILY_REGISTER_SORT_FIELDS.OVERTIME_MINUTES]: 'ea.overtime_minutes',
};

export const fetchDailyRegisterReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);
  const offset = (s.page - 1) * s.limit;
  const attendanceStatus = filters.attendance_status || null;
  const attendanceSource = filters.attendance_source || null;

  const sortCol =
    DAILY_REGISTER_SORT_MAP[filters.sort_by || filters.sortBy] || 'ea.attendance_date';
  const sortDir =
    String(filters.sort_order || filters.sortOrder || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const baseParams = [
    s.asOfDate,
    s.tz,
    s.fromDate,
    s.toDate,
    s.companyId,
    s.branchId,
    s.departmentId,
    s.designationId,
    s.shiftId,
    s.employeeId,
    s.employmentStatus,
    attendanceStatus,
    attendanceSource,
    s.search,
  ];

  const baseWhereSql = `
    WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
      AND ($5::BIGINT IS NULL OR ea.company_id = $5)
      AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
      AND ($7::BIGINT IS NULL OR e.department_id = $7)
      AND ($8::BIGINT IS NULL OR e.designation_id = $8)
      AND ($9::BIGINT IS NULL OR ea.shift_id = $9)
      AND ($10::BIGINT IS NULL OR ea.employee_id = $10)
      AND ($11::TEXT IS NULL OR e.employment_status::TEXT = $11)
      AND ($12::TEXT IS NULL OR ea.attendance_status::TEXT = $12)
      AND (
        $13::TEXT IS NULL
        OR COALESCE(logs_agg.primary_source::TEXT, 'manual') = $13
      )
      AND (
        $14::TEXT IS NULL
        OR e.employee_code ILIKE $14
        OR e.first_name ILIKE $14
        OR COALESCE(e.last_name, '') ILIKE $14
        OR COALESCE(b.branch_name, '') ILIKE $14
        OR COALESCE(d.department_name, '') ILIKE $14
        OR COALESCE(es.shift_name, '') ILIKE $14
        OR COALESCE(ea.remarks, '') ILIKE $14
      )
  `;

  const logsLateralSql = `
    LEFT JOIN LATERAL (
      SELECT
        MAX(eal.attendance_source::TEXT) FILTER (WHERE eal.attendance_event = 'check_in') AS check_in_source,
        MAX(eal.attendance_source::TEXT) FILTER (WHERE eal.attendance_event = 'check_out') AS check_out_source,
        COALESCE(
          MAX(eal.attendance_source::TEXT) FILTER (WHERE eal.attendance_event = 'check_in'),
          MAX(eal.attendance_source::TEXT)
        ) AS primary_source,
        COUNT(*)::INT AS punch_count
      FROM employee_attendance_logs eal
      WHERE eal.company_id = ea.company_id
        AND eal.employee_id = ea.employee_id
        AND (eal.event_time AT TIME ZONE $2)::DATE = ea.attendance_date
    ) logs_agg ON TRUE
  `;

  const countRes = await client.query(
    `
      WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT COUNT(*)::INT AS total
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
      CROSS JOIN bounds
      ${logsLateralSql}
      ${baseWhereSql}
    `,
    baseParams
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await client.query(
    `
      WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT
        ea.*,
        e.employee_code,
        NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
        d.department_code,
        d.department_name,
        ed.designation_name,
        b.branch_code,
        b.branch_name,
        es.shift_code,
        es.shift_name,
        es.start_time AS shift_start_time,
        es.end_time AS shift_end_time,
        COALESCE(logs_agg.primary_source, 'manual') AS attendance_source,
        COALESCE(logs_agg.punch_count, 0)::INT AS punch_count
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
      LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
      CROSS JOIN bounds
      ${logsLateralSql}
      ${baseWhereSql}
      ORDER BY ${sortCol} ${sortDir}, ea.id DESC
      LIMIT $15 OFFSET $16
    `,
    [...baseParams, s.limit, offset]
  );

  return { rows: dataRes.rows, total, page: s.page, limit: s.limit };
};

export const fetchLateOvertimeReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);
  const offset = (s.page - 1) * s.limit;
  const exType = filters.exception_type || 'all';

  let exceptionCondition =
    "(ea.attendance_status = 'late' OR ea.late_minutes > 0 OR ea.overtime_minutes > 0 OR ea.early_departure_minutes > 0)";
  if (exType === 'late') {
    exceptionCondition = "(ea.attendance_status = 'late' OR ea.late_minutes > 0)";
  } else if (exType === 'overtime') {
    exceptionCondition = 'ea.overtime_minutes > 0';
  } else if (exType === 'early_departure') {
    exceptionCondition = 'ea.early_departure_minutes > 0';
  }

  const params = [
    s.asOfDate,
    s.tz,
    s.fromDate,
    s.toDate,
    s.companyId,
    s.branchId,
    s.departmentId,
    s.shiftId,
    s.employeeId,
    s.search,
  ];

  const whereSql = `
    WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
      AND ${exceptionCondition}
      AND ($5::BIGINT IS NULL OR ea.company_id = $5)
      AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
      AND ($7::BIGINT IS NULL OR e.department_id = $7)
      AND ($8::BIGINT IS NULL OR ea.shift_id = $8)
      AND ($9::BIGINT IS NULL OR ea.employee_id = $9)
      AND (
        $10::TEXT IS NULL
        OR e.employee_code ILIKE $10
        OR e.first_name ILIKE $10
        OR COALESCE(e.last_name, '') ILIKE $10
        OR COALESCE(d.department_name, '') ILIKE $10
        OR COALESCE(b.branch_name, '') ILIKE $10
      )
  `;

  const countRes = await client.query(
    `
      WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT COUNT(*)::INT AS total
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      CROSS JOIN bounds
      ${whereSql}
    `,
    params
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await client.query(
    `
      WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
      bounds AS (
        SELECT
          COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
          COALESCE($4::DATE, ref.d) AS end_d
        FROM ref
      )
      SELECT
        ea.*,
        e.employee_code,
        NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
        d.department_name,
        b.branch_name,
        es.shift_code,
        es.shift_name,
        es.start_time AS shift_start_time,
        es.end_time AS shift_end_time
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
      CROSS JOIN bounds
      ${whereSql}
      ORDER BY ea.attendance_date DESC, (ea.late_minutes + ea.overtime_minutes + ea.early_departure_minutes) DESC
      LIMIT $11 OFFSET $12
    `,
    [...params, s.limit, offset]
  );

  return { rows: dataRes.rows, total, page: s.page, limit: s.limit };
};

export const fetchDepartmentAndBranchSummary = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);

  const params = [
    s.asOfDate,
    s.tz,
    s.fromDate,
    s.toDate,
    s.companyId,
    s.branchId,
    s.departmentId,
  ];

  const [deptRes, branchRes] = await Promise.all([
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
        bounds AS (
          SELECT
            COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
            COALESCE($4::DATE, ref.d) AS end_d
          FROM ref
        )
        SELECT
          d.id AS department_id,
          d.department_code,
          d.department_name,
          COUNT(DISTINCT e.id) FILTER (WHERE e.employment_status = 'active')::INT AS active_employees,
          COUNT(ea.id)::INT AS recorded_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'present')::INT AS present_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'late')::INT AS late_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'absent')::INT AS absent_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'half_day')::INT AS half_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'leave')::INT AS leave_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day'))::INT AS worked_days,
          COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
          COALESCE(SUM(ea.overtime_minutes), 0)::INT AS overtime_minutes,
          COALESCE(SUM(ea.late_minutes), 0)::INT AS late_minutes
        FROM departments d
        LEFT JOIN employees e
          ON e.company_id = d.company_id
         AND e.department_id = d.id
        CROSS JOIN bounds
        LEFT JOIN employee_attendance ea
          ON ea.company_id = e.company_id
         AND ea.employee_id = e.id
         AND ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
         AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
        WHERE COALESCE(d.is_active, TRUE) = TRUE
          AND ($5::BIGINT IS NULL OR d.company_id = $5)
          AND ($7::BIGINT IS NULL OR d.id = $7)
        GROUP BY d.id, d.department_code, d.department_name
        ORDER BY active_employees DESC, d.department_name ASC
      `,
      params
    ),
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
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
          COUNT(DISTINCT eba.employee_id)::INT AS assigned_staff_count,
          COUNT(ea.id)::INT AS recorded_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'present')::INT AS present_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'late')::INT AS late_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'absent')::INT AS absent_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'half_day')::INT AS half_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status = 'leave')::INT AS leave_days,
          COUNT(ea.id) FILTER (WHERE ea.attendance_status IN ('present', 'late', 'half_day'))::INT AS worked_days,
          COALESCE(SUM(ea.total_work_minutes), 0)::INT AS total_work_minutes,
          COALESCE(SUM(ea.overtime_minutes), 0)::INT AS overtime_minutes,
          COALESCE(SUM(ea.late_minutes), 0)::INT AS late_minutes
        FROM branches b
        LEFT JOIN employee_branch_assignments eba
          ON eba.company_id = b.company_id
         AND eba.branch_id = b.id
         AND eba.assignment_status = 'active'
        CROSS JOIN bounds
        LEFT JOIN employee_attendance ea
          ON ea.company_id = b.company_id
         AND ea.branch_id = b.id
         AND ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
         AND (
           $7::BIGINT IS NULL
           OR EXISTS (
             SELECT 1 FROM employees e2
             WHERE e2.company_id = ea.company_id
               AND e2.id = ea.employee_id
               AND e2.department_id = $7
           )
         )
        WHERE LOWER(COALESCE(b.status::TEXT, 'active')) = 'active'
          AND ($5::BIGINT IS NULL OR b.company_id = $5)
          AND ($6::BIGINT IS NULL OR b.id = $6)
        GROUP BY b.id, b.branch_code, b.branch_name
        ORDER BY assigned_staff_count DESC, b.branch_name ASC
      `,
      params
    ),
  ]);

  return {
    departments: deptRes.rows,
    branches: branchRes.rows,
  };
};

export const fetchMonthlyMusterSheet = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);
  const year = filters.year ? Number(filters.year) : null;
  const month = filters.month ? Number(filters.month) : null;

  const targetMonthRes = await client.query(
    `
      WITH base AS (
        SELECT
          COALESCE($1::INT, EXTRACT(YEAR FROM (NOW() AT TIME ZONE $3)::DATE)::INT) AS yr,
          COALESCE($2::INT, EXTRACT(MONTH FROM (NOW() AT TIME ZONE $3)::DATE)::INT) AS mo
      )
      SELECT
        yr,
        mo,
        TO_CHAR(MAKE_DATE(yr, mo, 1), 'YYYY-MM-DD') AS start_d,
        TO_CHAR((MAKE_DATE(yr, mo, 1) + INTERVAL '1 month' - INTERVAL '1 day')::DATE, 'YYYY-MM-DD') AS end_d
      FROM base
    `,
    [year, month, s.tz]
  );

  const meta = targetMonthRes.rows[0];

  const [empRes, attRes] = await Promise.all([
    client.query(
      `
        SELECT
          e.id AS employee_id,
          e.company_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          d.department_name,
          ed.designation_name,
          pb.branch_name AS primary_branch_name
        FROM employees e
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
        LEFT JOIN LATERAL (
          SELECT b.branch_name
          FROM employee_branch_assignments eba
          JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
          WHERE eba.company_id = e.company_id
            AND eba.employee_id = e.id
            AND eba.assignment_status = 'active'
          ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC
          LIMIT 1
        ) pb ON TRUE
        WHERE ($1::BIGINT IS NULL OR e.company_id = $1)
          AND ($3::BIGINT IS NULL OR e.department_id = $3)
          AND ($4::BIGINT IS NULL OR e.designation_id = $4)
          AND ($5::BIGINT IS NULL OR e.id = $5)
          AND (
            ($6::TEXT IS NOT NULL AND e.employment_status::TEXT = $6)
            OR ($6::TEXT IS NULL AND e.employment_status::TEXT = 'active')
          )
          AND (
            $2::BIGINT IS NULL
            OR EXISTS (
              SELECT 1 FROM employee_branch_assignments eba
              WHERE eba.company_id = e.company_id
                AND eba.employee_id = e.id
                AND eba.branch_id = $2
                AND eba.assignment_status = 'active'
            )
          )
          AND (
            $7::TEXT IS NULL
            OR e.employee_code ILIKE $7
            OR e.first_name ILIKE $7
            OR COALESCE(e.last_name, '') ILIKE $7
            OR COALESCE(d.department_name, '') ILIKE $7
          )
        ORDER BY LOWER(COALESCE(e.first_name, '')) ASC, LOWER(COALESCE(e.last_name, '')) ASC, e.id ASC
      `,
      [s.companyId, s.branchId, s.departmentId, s.designationId, s.employeeId, s.employmentStatus, s.search]
    ),
    client.query(
      `
        SELECT
          ea.employee_id,
          ea.attendance_date,
          ea.attendance_status,
          ea.total_work_minutes,
          ea.overtime_minutes,
          ea.late_minutes
        FROM employee_attendance ea
        WHERE ea.attendance_date BETWEEN $1::DATE AND $2::DATE
          AND ($3::BIGINT IS NULL OR ea.company_id = $3)
          AND ($4::BIGINT IS NULL OR ea.branch_id = $4)
      `,
      [meta.start_d, meta.end_d, s.companyId, s.branchId]
    ),
  ]);

  return {
    meta,
    employees: empRes.rows,
    records: attRes.rows,
  };
};

export const fetchPunchExceptionsReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const s = normalizeScope(filters);
  const offset = (s.page - 1) * s.limit;

  const params = [
    s.asOfDate,
    s.tz,
    s.fromDate,
    s.toDate,
    s.companyId,
    s.branchId,
    s.departmentId,
    s.employeeId,
    s.search,
  ];

  const [sourceRes, openRes, openCountRes] = await Promise.all([
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
        bounds AS (
          SELECT
            COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
            COALESCE($4::DATE, ref.d) AS end_d
          FROM ref
        )
        SELECT
          eal.attendance_source,
          COUNT(*)::INT AS total_logs,
          COUNT(*) FILTER (WHERE eal.attendance_event = 'check_in')::INT AS check_in_logs,
          COUNT(*) FILTER (WHERE eal.attendance_event = 'check_out')::INT AS check_out_logs
        FROM employee_attendance_logs eal
        JOIN employees e ON e.company_id = eal.company_id AND e.id = eal.employee_id
        CROSS JOIN bounds
        WHERE (eal.event_time AT TIME ZONE $2)::DATE BETWEEN bounds.start_d AND bounds.end_d
          AND ($5::BIGINT IS NULL OR eal.company_id = $5)
          AND ($6::BIGINT IS NULL OR eal.branch_id = $6)
          AND ($7::BIGINT IS NULL OR e.department_id = $7)
          AND ($8::BIGINT IS NULL OR eal.employee_id = $8)
        GROUP BY eal.attendance_source
        ORDER BY total_logs DESC
      `,
      params.slice(0, 8)
    ),
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
        bounds AS (
          SELECT
            COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
            COALESCE($4::DATE, ref.d) AS end_d
          FROM ref
        )
        SELECT
          ea.id,
          ea.attendance_date,
          ea.employee_id,
          e.employee_code,
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
          d.department_name,
          b.branch_name,
          es.shift_name,
          ea.first_check_in,
          ea.attendance_status,
          ea.late_minutes,
          ea.remarks
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
        LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
        LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ea.first_check_in IS NOT NULL
          AND ea.last_check_out IS NULL
          AND COALESCE(ea.attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
          AND ($5::BIGINT IS NULL OR ea.company_id = $5)
          AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
          AND ($7::BIGINT IS NULL OR e.department_id = $7)
          AND ($8::BIGINT IS NULL OR ea.employee_id = $8)
          AND (
            $9::TEXT IS NULL
            OR e.employee_code ILIKE $9
            OR e.first_name ILIKE $9
            OR COALESCE(e.last_name, '') ILIKE $9
            OR COALESCE(b.branch_name, '') ILIKE $9
          )
        ORDER BY ea.attendance_date DESC, ea.first_check_in ASC
        LIMIT $10 OFFSET $11
      `,
      [...params, s.limit, offset]
    ),
    client.query(
      `
        WITH ref AS (SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d),
        bounds AS (
          SELECT
            COALESCE($3::DATE, DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE) AS start_d,
            COALESCE($4::DATE, ref.d) AS end_d
          FROM ref
        )
        SELECT COUNT(*)::INT AS total
        FROM employee_attendance ea
        JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
        JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
        CROSS JOIN bounds
        WHERE ea.attendance_date BETWEEN bounds.start_d AND bounds.end_d
          AND ea.first_check_in IS NOT NULL
          AND ea.last_check_out IS NULL
          AND COALESCE(ea.attendance_status::TEXT, '') NOT IN ('absent', 'leave', 'holiday', 'week_off')
          AND ($5::BIGINT IS NULL OR ea.company_id = $5)
          AND ($6::BIGINT IS NULL OR ea.branch_id = $6)
          AND ($7::BIGINT IS NULL OR e.department_id = $7)
          AND ($8::BIGINT IS NULL OR ea.employee_id = $8)
          AND (
            $9::TEXT IS NULL
            OR e.employee_code ILIKE $9
            OR e.first_name ILIKE $9
            OR COALESCE(e.last_name, '') ILIKE $9
            OR COALESCE(b.branch_name, '') ILIKE $9
          )
      `,
      params
    ),
  ]);

  return {
    sourceSummary: sourceRes.rows,
    missingCheckouts: openRes.rows,
    total: Number(openCountRes.rows[0]?.total || 0),
    page: s.page,
    limit: s.limit,
  };
};
