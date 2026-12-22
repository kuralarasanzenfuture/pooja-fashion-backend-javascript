import { getDatabasePool } from '../../../database/connection.js';
import { ATTENDANCE_SORT_FIELDS } from './employeeAttendance.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    ea.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
    b.branch_code,
    b.branch_name,
    es.shift_code,
    es.shift_name,
    es.start_time AS shift_start_time,
    es.end_time AS shift_end_time
  FROM employee_attendance ea
  JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
  JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
  LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
`;

const VALID_SORT_COLUMNS = {
  [ATTENDANCE_SORT_FIELDS.ID]: 'ea.id',
  [ATTENDANCE_SORT_FIELDS.EMPLOYEE_ID]: 'ea.employee_id',
  [ATTENDANCE_SORT_FIELDS.BRANCH_ID]: 'ea.branch_id',
  [ATTENDANCE_SORT_FIELDS.SHIFT_ID]: 'ea.shift_id',
  [ATTENDANCE_SORT_FIELDS.ATTENDANCE_DATE]: 'ea.attendance_date',
  [ATTENDANCE_SORT_FIELDS.ATTENDANCE_STATUS]: 'ea.attendance_status',
  [ATTENDANCE_SORT_FIELDS.TOTAL_WORK_MINUTES]: 'ea.total_work_minutes',
  [ATTENDANCE_SORT_FIELDS.OVERTIME_MINUTES]: 'ea.overtime_minutes',
  [ATTENDANCE_SORT_FIELDS.LATE_MINUTES]: 'ea.late_minutes',
  [ATTENDANCE_SORT_FIELDS.EARLY_DEPARTURE_MINUTES]: 'ea.early_departure_minutes',
  [ATTENDANCE_SORT_FIELDS.CREATED_AT]: 'ea.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`ea.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`ea.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.branch_id) {
    conditions.push(`ea.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }
  if (filters.shift_id) {
    conditions.push(`ea.shift_id = $${idx++}`);
    values.push(filters.shift_id);
  }
  if (filters.attendance_status) {
    conditions.push(`ea.attendance_status = $${idx++}`);
    values.push(filters.attendance_status);
  }
  if (filters.attendance_date) {
    conditions.push(`ea.attendance_date = $${idx++}::date`);
    values.push(filters.attendance_date);
  }
  if (filters.from_date) {
    conditions.push(`ea.attendance_date >= $${idx++}::date`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`ea.attendance_date <= $${idx++}::date`);
    values.push(filters.to_date);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR b.branch_code ILIKE $${idx}
      OR b.branch_name ILIKE $${idx}
      OR COALESCE(es.shift_code, '') ILIKE $${idx}
      OR COALESCE(es.shift_name, '') ILIKE $${idx}
      OR COALESCE(ea.remarks, '') ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findAttendance = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_attendance ea
      JOIN employees e ON e.company_id = ea.company_id AND e.id = ea.employee_id
      JOIN branches b ON b.company_id = ea.company_id AND b.id = ea.branch_id
      LEFT JOIN employee_shifts es ON es.company_id = ea.company_id AND es.id = ea.shift_id
      ${whereClause}
    `,
    values
  );

  const total = Number(countRes.rows[0]?.total || 0);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ea.attendance_date';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const dataRes = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, ea.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findAllAttendance = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ea.attendance_date';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, ea.id DESC
    `,
    values
  );
  return res.rows;
};

export const findAttendanceById = async (id, client = null) => {
  const db = client || getPool();
  const res = await db.query(`${SELECT_BASE} WHERE ea.id = $1`, [id]);
  return res.rows[0] || null;
};

export const findAttendanceByEmployeeAndDate = async (
  companyId,
  employeeId,
  attendanceDate,
  client = null
) => {
  const db = client || getPool();
  const res = await db.query(
    `
      ${SELECT_BASE}
      WHERE ea.company_id = $1
        AND ea.employee_id = $2
        AND ea.attendance_date = $3::date
      LIMIT 1
    `,
    [companyId, employeeId, attendanceDate]
  );
  return res.rows[0] || null;
};

export const findAttendanceByEmployeeId = async (
  companyId,
  employeeId,
  filters = {},
  client = null
) => {
  const db = client || getPool();
  const conditions = ['ea.company_id = $1', 'ea.employee_id = $2'];
  const values = [companyId, employeeId];
  let idx = 3;

  if (filters.from_date) {
    conditions.push(`ea.attendance_date >= $${idx++}::date`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`ea.attendance_date <= $${idx++}::date`);
    values.push(filters.to_date);
  }
  if (filters.attendance_status) {
    conditions.push(`ea.attendance_status = $${idx++}`);
    values.push(filters.attendance_status);
  }

  const res = await db.query(
    `
      ${SELECT_BASE}
      WHERE ${conditions.join(' AND ')}
      ORDER BY ea.attendance_date DESC, ea.id DESC
    `,
    values
  );
  return res.rows;
};

export const createAttendance = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_attendance (
        company_id,
        branch_id,
        employee_id,
        attendance_date,
        shift_id,
        attendance_status,
        first_check_in,
        last_check_out,
        total_work_minutes,
        overtime_minutes,
        late_minutes,
        early_departure_minutes,
        remarks,
        marked_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `,
    [
      data.company_id,
      data.branch_id,
      data.employee_id,
      data.attendance_date,
      data.shift_id ?? null,
      data.attendance_status,
      data.first_check_in ?? null,
      data.last_check_out ?? null,
      data.total_work_minutes ?? 0,
      data.overtime_minutes ?? 0,
      data.late_minutes ?? 0,
      data.early_departure_minutes ?? 0,
      data.remarks ?? null,
      data.marked_by ?? null,
    ]
  );
  return res.rows[0];
};

export const upsertAttendance = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_attendance (
        company_id,
        branch_id,
        employee_id,
        attendance_date,
        shift_id,
        attendance_status,
        first_check_in,
        last_check_out,
        total_work_minutes,
        overtime_minutes,
        late_minutes,
        early_departure_minutes,
        remarks,
        marked_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (company_id, employee_id, attendance_date)
      DO UPDATE SET
        branch_id = EXCLUDED.branch_id,
        shift_id = EXCLUDED.shift_id,
        attendance_status = EXCLUDED.attendance_status,
        first_check_in = EXCLUDED.first_check_in,
        last_check_out = EXCLUDED.last_check_out,
        total_work_minutes = EXCLUDED.total_work_minutes,
        overtime_minutes = EXCLUDED.overtime_minutes,
        late_minutes = EXCLUDED.late_minutes,
        early_departure_minutes = EXCLUDED.early_departure_minutes,
        remarks = COALESCE(EXCLUDED.remarks, employee_attendance.remarks),
        marked_by = COALESCE(EXCLUDED.marked_by, employee_attendance.marked_by),
        updated_at = NOW()
      RETURNING *
    `,
    [
      data.company_id,
      data.branch_id,
      data.employee_id,
      data.attendance_date,
      data.shift_id ?? null,
      data.attendance_status,
      data.first_check_in ?? null,
      data.last_check_out ?? null,
      data.total_work_minutes ?? 0,
      data.overtime_minutes ?? 0,
      data.late_minutes ?? 0,
      data.early_departure_minutes ?? 0,
      data.remarks ?? null,
      data.marked_by ?? null,
    ]
  );
  return res.rows[0];
};

export const updateAttendance = async (id, companyId, updates, client) => {
  const fields = [];
  const values = [];
  let idx = 1;

  const allowed = [
    'branch_id',
    'shift_id',
    'attendance_status',
    'first_check_in',
    'last_check_out',
    'total_work_minutes',
    'overtime_minutes',
    'late_minutes',
    'early_departure_minutes',
    'remarks',
    'marked_by',
  ];

  for (const key of allowed) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = $${idx++}`);
      values.push(updates[key]);
    }
  }

  if (fields.length === 0) return findAttendanceById(id, client);

  fields.push(`updated_at = NOW()`);
  values.push(id, companyId);

  const res = await client.query(
    `
      UPDATE employee_attendance
      SET ${fields.join(', ')}
      WHERE id = $${idx++} AND company_id = $${idx}
      RETURNING *
    `,
    values
  );
  return res.rows[0] || null;
};

export const deleteAttendance = async (id, companyId, client) => {
  const res = await client.query(
    `DELETE FROM employee_attendance WHERE id = $1 AND company_id = $2 RETURNING id`,
    [id, companyId]
  );
  return res.rowCount > 0;
};

export const getAttendanceStats = async (companyId = null, filters = {}) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;

  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${idx++}`);
    values.push(companyId);
  }
  if (filters.branch_id) {
    conditions.push(`branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }
  if (filters.attendance_date) {
    conditions.push(`attendance_date = $${idx++}::date`);
    values.push(filters.attendance_date);
  }
  if (filters.from_date) {
    conditions.push(`attendance_date >= $${idx++}::date`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`attendance_date <= $${idx++}::date`);
    values.push(filters.to_date);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_records,
        COUNT(*) FILTER (WHERE attendance_status = 'present')::INT AS present_count,
        COUNT(*) FILTER (WHERE attendance_status = 'late')::INT AS late_count,
        COUNT(*) FILTER (WHERE attendance_status = 'absent')::INT AS absent_count,
        COUNT(*) FILTER (WHERE attendance_status = 'half_day')::INT AS half_day_count,
        COUNT(*) FILTER (WHERE attendance_status = 'leave')::INT AS leave_count,
        COUNT(*) FILTER (WHERE attendance_status = 'holiday')::INT AS holiday_count,
        COUNT(*) FILTER (WHERE attendance_status = 'week_off')::INT AS week_off_count,
        COALESCE(SUM(total_work_minutes), 0)::INT AS total_work_minutes,
        COALESCE(SUM(overtime_minutes), 0)::INT AS total_overtime_minutes,
        COALESCE(SUM(late_minutes), 0)::INT AS total_late_minutes,
        COALESCE(SUM(early_departure_minutes), 0)::INT AS total_early_departure_minutes
      FROM employee_attendance
      ${whereClause}
    `,
    values
  );

  return (
    res.rows[0] || {
      total_records: 0,
      present_count: 0,
      late_count: 0,
      absent_count: 0,
      half_day_count: 0,
      leave_count: 0,
      holiday_count: 0,
      week_off_count: 0,
      total_work_minutes: 0,
      total_overtime_minutes: 0,
      total_late_minutes: 0,
      total_early_departure_minutes: 0,
    }
  );
};

export const resolvePrimaryOrActiveBranchForEmployee = async (companyId, employeeId, client) => {
  const res = await client.query(
    `
      SELECT branch_id
      FROM employee_branch_assignments
      WHERE company_id = $1
        AND employee_id = $2
        AND assignment_status = 'active'
      ORDER BY is_primary DESC, effective_from DESC, id DESC
      LIMIT 1
    `,
    [companyId, employeeId]
  );
  return res.rows[0]?.branch_id ? Number(res.rows[0].branch_id) : null;
};

export const findDailyQueueRows = async (
  companyId = null,
  { attendance_date, branch_id, department_id, search, timeZone = 'Asia/Kolkata' } = {}
) => {
  const pool = getPool();
  const values = [attendance_date, timeZone];
  const conditions = [`(e.employment_status = 'active' OR ea.id IS NOT NULL)`];
  let idx = 3;

  if (companyId !== null && companyId !== undefined) {
    conditions.push(`e.company_id = $${idx++}`);
    values.push(companyId);
  }
  if (department_id) {
    conditions.push(`e.department_id = $${idx++}`);
    values.push(department_id);
  }
  if (branch_id) {
    conditions.push(`COALESCE(ea.branch_id, ba.branch_id, sa.branch_id) = $${idx++}`);
    values.push(branch_id);
  }
  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.middle_name, '') ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR COALESCE(d.department_name, '') ILIKE $${idx}
      OR COALESCE(ed.designation_name, '') ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  const res = await pool.query(
    `
      SELECT
        e.id AS employee_id,
        e.company_id,
        e.employee_code,
        NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
        e.employment_status,
        e.profile_image_url,
        e.department_id,
        d.department_code,
        d.department_name,
        e.designation_id,
        ed.designation_code,
        ed.designation_name,

        COALESCE(ea.branch_id, ba.branch_id, sa.branch_id) AS resolved_branch_id,
        COALESCE(att_b.branch_code, ba.branch_code, sa.branch_code) AS resolved_branch_code,
        COALESCE(att_b.branch_name, ba.branch_name, sa.branch_name) AS resolved_branch_name,

        COALESCE(ea.shift_id, sa.shift_id) AS resolved_shift_id,
        COALESCE(att_es.shift_code, sa.shift_code) AS resolved_shift_code,
        COALESCE(att_es.shift_name, sa.shift_name) AS resolved_shift_name,
        COALESCE(att_es.start_time, sa.start_time) AS resolved_shift_start_time,
        COALESCE(att_es.end_time, sa.end_time) AS resolved_shift_end_time,
        COALESCE(att_es.grace_minutes, sa.grace_minutes, 0) AS resolved_shift_grace_minutes,

        ea.id AS attendance_id,
        ea.attendance_date,
        ea.attendance_status,
        ea.first_check_in,
        ea.last_check_out,
        ea.total_work_minutes,
        ea.overtime_minutes,
        ea.late_minutes,
        ea.early_departure_minutes,
        ea.remarks,

        logs_agg.check_in_source,
        logs_agg.check_out_source,
        COALESCE(logs_agg.log_count, 0)::INT AS log_count
      FROM employees e
      LEFT JOIN departments d
        ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_designations ed
        ON ed.company_id = e.company_id AND ed.id = e.designation_id
      LEFT JOIN LATERAL (
        SELECT eba.branch_id, b.branch_code, b.branch_name
        FROM employee_branch_assignments eba
        JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
        WHERE eba.company_id = e.company_id
          AND eba.employee_id = e.id
          AND eba.assignment_status = 'active'
        ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC
        LIMIT 1
      ) ba ON TRUE
      LEFT JOIN LATERAL (
        SELECT
          esa.branch_id,
          b.branch_code,
          b.branch_name,
          esa.shift_id,
          es.shift_code,
          es.shift_name,
          es.start_time,
          es.end_time,
          es.grace_minutes
        FROM employee_shift_assignments esa
        JOIN employee_shifts es ON es.company_id = esa.company_id AND es.id = esa.shift_id
        LEFT JOIN branches b ON b.company_id = esa.company_id AND b.id = esa.branch_id
        WHERE esa.company_id = e.company_id
          AND esa.employee_id = e.id
          AND esa.assignment_status = 'active'
          AND es.is_active = TRUE
        ORDER BY
          CASE
            WHEN esa.effective_from <= $1::date
             AND (esa.effective_to IS NULL OR esa.effective_to >= $1::date)
            THEN 0
            ELSE 1
          END,
          CASE WHEN ba.branch_id IS NOT NULL AND esa.branch_id = ba.branch_id THEN 0 ELSE 1 END,
          esa.effective_from DESC,
          esa.id DESC
        LIMIT 1
      ) sa ON TRUE
      LEFT JOIN employee_attendance ea
        ON ea.company_id = e.company_id
       AND ea.employee_id = e.id
       AND ea.attendance_date = $1::date
      LEFT JOIN branches att_b
        ON att_b.company_id = ea.company_id AND att_b.id = ea.branch_id
      LEFT JOIN employee_shifts att_es
        ON att_es.company_id = ea.company_id AND att_es.id = ea.shift_id
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*)::INT AS log_count,
          MAX(attendance_source) FILTER (WHERE attendance_event = 'check_in') AS check_in_source,
          MAX(attendance_source) FILTER (WHERE attendance_event = 'check_out') AS check_out_source
        FROM employee_attendance_logs eal
        WHERE eal.company_id = e.company_id
          AND eal.employee_id = e.id
          AND (eal.event_time AT TIME ZONE $2)::date = $1::date
      ) logs_agg ON TRUE
      WHERE ${conditions.join(' AND ')}
      ORDER BY LOWER(COALESCE(e.first_name, '')) ASC, LOWER(COALESCE(e.last_name, '')) ASC, e.id ASC
    `,
    values
  );

  return res.rows;
};
