import { getDatabasePool } from '../../../database/connection.js';
import { ATTENDANCE_LOG_SORT_FIELDS } from './employeeAttendanceLog.types.js';
import { ATTENDANCE_DEFAULT_TIMEZONE } from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    eal.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
    b.branch_code,
    b.branch_name
  FROM employee_attendance_logs eal
  JOIN employees e ON e.company_id = eal.company_id AND e.id = eal.employee_id
  JOIN branches b ON b.company_id = eal.company_id AND b.id = eal.branch_id
`;

const VALID_SORT_COLUMNS = {
  [ATTENDANCE_LOG_SORT_FIELDS.ID]: 'eal.id',
  [ATTENDANCE_LOG_SORT_FIELDS.EMPLOYEE_ID]: 'eal.employee_id',
  [ATTENDANCE_LOG_SORT_FIELDS.BRANCH_ID]: 'eal.branch_id',
  [ATTENDANCE_LOG_SORT_FIELDS.ATTENDANCE_EVENT]: 'eal.attendance_event',
  [ATTENDANCE_LOG_SORT_FIELDS.ATTENDANCE_SOURCE]: 'eal.attendance_source',
  [ATTENDANCE_LOG_SORT_FIELDS.EVENT_TIME]: 'eal.event_time',
  [ATTENDANCE_LOG_SORT_FIELDS.CREATED_AT]: 'eal.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`eal.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`eal.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.branch_id) {
    conditions.push(`eal.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }
  if (filters.attendance_event) {
    conditions.push(`eal.attendance_event = $${idx++}`);
    values.push(filters.attendance_event);
  }
  if (filters.attendance_source) {
    conditions.push(`eal.attendance_source = $${idx++}`);
    values.push(filters.attendance_source);
  }
  if (filters.device_identifier) {
    conditions.push(`eal.device_identifier = $${idx++}`);
    values.push(filters.device_identifier);
  }
  if (filters.from_date) {
    conditions.push(
      `(eal.event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date >= $${idx++}::date`
    );
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(
      `(eal.event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date <= $${idx++}::date`
    );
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
      OR COALESCE(eal.device_name, '') ILIKE $${idx}
      OR COALESCE(eal.device_identifier, '') ILIKE $${idx}
      OR COALESCE(eal.external_event_id, '') ILIKE $${idx}
      OR COALESCE(eal.remarks, '') ILIKE $${idx}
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

export const findAttendanceLogs = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_attendance_logs eal
      JOIN employees e ON e.company_id = eal.company_id AND e.id = eal.employee_id
      JOIN branches b ON b.company_id = eal.company_id AND b.id = eal.branch_id
      ${whereClause}
    `,
    values
  );

  const total = Number(countRes.rows[0]?.total || 0);
  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'eal.event_time';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const dataRes = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, eal.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findAllAttendanceLogs = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'eal.event_time';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, eal.id DESC
    `,
    values
  );
  return res.rows;
};

export const findAttendanceLogById = async (id, client = null) => {
  const db = client || getPool();
  const res = await db.query(`${SELECT_BASE} WHERE eal.id = $1`, [id]);
  return res.rows[0] || null;
};

export const findAttendanceLogsByEmployeeId = async (
  companyId,
  employeeId,
  filters = {},
  client = null
) => {
  const db = client || getPool();
  const conditions = ['eal.company_id = $1', 'eal.employee_id = $2'];
  const values = [companyId, employeeId];
  let idx = 3;

  if (filters.from_date) {
    conditions.push(
      `(eal.event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date >= $${idx++}::date`
    );
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(
      `(eal.event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date <= $${idx++}::date`
    );
    values.push(filters.to_date);
  }
  if (filters.attendance_event) {
    conditions.push(`eal.attendance_event = $${idx++}`);
    values.push(filters.attendance_event);
  }

  const res = await db.query(
    `
      ${SELECT_BASE}
      WHERE ${conditions.join(' AND ')}
      ORDER BY eal.event_time DESC, eal.id DESC
    `,
    values
  );
  return res.rows;
};

export const findAttendanceLogByExternalEvent = async (
  companyId,
  attendanceSource,
  externalEventId,
  client = null
) => {
  const db = client || getPool();
  const res = await db.query(
    `
      ${SELECT_BASE}
      WHERE eal.company_id = $1
        AND eal.attendance_source = $2
        AND eal.external_event_id = $3
      LIMIT 1
    `,
    [companyId, attendanceSource, externalEventId]
  );
  return res.rows[0] || null;
};

export const findDailyCheckInOutBounds = async (
  companyId,
  employeeId,
  attendanceDate,
  timeZone = ATTENDANCE_DEFAULT_TIMEZONE,
  client = null
) => {
  const db = client || getPool();
  const res = await db.query(
    `
      SELECT
        MIN(event_time) FILTER (WHERE attendance_event = 'check_in') AS first_check_in,
        MAX(event_time) FILTER (WHERE attendance_event = 'check_out') AS last_check_out,
        COUNT(*)::INT AS log_count
      FROM employee_attendance_logs
      WHERE company_id = $1
        AND employee_id = $2
        AND (event_time AT TIME ZONE $4)::date = $3::date
    `,
    [companyId, employeeId, attendanceDate, timeZone]
  );
  return res.rows[0] || { first_check_in: null, last_check_out: null, log_count: 0 };
};

export const createAttendanceLog = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_attendance_logs (
        company_id,
        branch_id,
        employee_id,
        attendance_event,
        event_time,
        attendance_source,
        device_name,
        device_identifier,
        external_event_id,
        latitude,
        longitude,
        remarks,
        recorded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `,
    [
      data.company_id,
      data.branch_id,
      data.employee_id,
      data.attendance_event,
      data.event_time,
      data.attendance_source ?? 'manual',
      data.device_name ?? null,
      data.device_identifier ?? null,
      data.external_event_id ?? null,
      data.latitude ?? null,
      data.longitude ?? null,
      data.remarks ?? null,
      data.recorded_by ?? null,
    ]
  );
  return res.rows[0];
};

export const deleteAttendanceLog = async (id, companyId, client) => {
  const res = await client.query(
    `DELETE FROM employee_attendance_logs WHERE id = $1 AND company_id = $2 RETURNING id`,
    [id, companyId]
  );
  return res.rowCount > 0;
};

export const getAttendanceLogStats = async (companyId = null, filters = {}) => {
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
  if (filters.from_date) {
    conditions.push(
      `(event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date >= $${idx++}::date`
    );
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(
      `(event_time AT TIME ZONE '${ATTENDANCE_DEFAULT_TIMEZONE}')::date <= $${idx++}::date`
    );
    values.push(filters.to_date);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_logs,
        COUNT(*) FILTER (WHERE attendance_event = 'check_in')::INT AS check_in_count,
        COUNT(*) FILTER (WHERE attendance_event = 'check_out')::INT AS check_out_count,
        COUNT(*) FILTER (WHERE attendance_event = 'break_start')::INT AS break_start_count,
        COUNT(*) FILTER (WHERE attendance_event = 'break_end')::INT AS break_end_count,
        COUNT(*) FILTER (WHERE attendance_source = 'manual')::INT AS manual_count,
        COUNT(*) FILTER (WHERE attendance_source = 'biometric')::INT AS biometric_count,
        COUNT(*) FILTER (WHERE attendance_source = 'rfid')::INT AS rfid_count,
        COUNT(*) FILTER (WHERE attendance_source = 'mobile')::INT AS mobile_count,
        COUNT(*) FILTER (WHERE attendance_source = 'web')::INT AS web_count
      FROM employee_attendance_logs
      ${whereClause}
    `,
    values
  );

  return res.rows[0] || {
    total_logs: 0,
    check_in_count: 0,
    check_out_count: 0,
    break_start_count: 0,
    break_end_count: 0,
    manual_count: 0,
    biometric_count: 0,
    rfid_count: 0,
    mobile_count: 0,
    web_count: 0,
  };
};
