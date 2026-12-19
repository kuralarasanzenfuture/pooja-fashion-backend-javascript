import { getDatabasePool } from '../../../database/connection.js';
import { SALARY_HISTORY_SORT_FIELDS } from './employeeSalaryHistory.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    esh.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name
  FROM employee_salary_history esh
  JOIN employees e ON e.company_id = esh.company_id AND e.id = esh.employee_id
`;

const VALID_SORT_COLUMNS = {
  [SALARY_HISTORY_SORT_FIELDS.ID]: 'esh.id',
  [SALARY_HISTORY_SORT_FIELDS.EMPLOYEE_ID]: 'esh.employee_id',
  [SALARY_HISTORY_SORT_FIELDS.SALARY_TYPE]: 'esh.salary_type',
  [SALARY_HISTORY_SORT_FIELDS.BASIC_SALARY]: 'esh.basic_salary',
  [SALARY_HISTORY_SORT_FIELDS.GROSS_SALARY]: 'esh.gross_salary',
  [SALARY_HISTORY_SORT_FIELDS.NET_SALARY]: 'esh.net_salary',
  [SALARY_HISTORY_SORT_FIELDS.EFFECTIVE_FROM]: 'esh.effective_from',
  [SALARY_HISTORY_SORT_FIELDS.CREATED_AT]: 'esh.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`esh.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`esh.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.salary_type) {
    conditions.push(`esh.salary_type = $${idx++}`);
    values.push(filters.salary_type);
  }
  if (filters.current_only === true || filters.current_only === 'true') {
    conditions.push(`esh.effective_from <= CURRENT_DATE AND (esh.effective_to IS NULL OR esh.effective_to >= CURRENT_DATE)`);
  }
  if (filters.from_date) {
    conditions.push(`esh.effective_from >= $${idx++}`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`esh.effective_from <= $${idx++}`);
    values.push(filters.to_date);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR COALESCE(esh.revision_reason, '') ILIKE $${idx}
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

export const findSalaryHistory = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_salary_history esh
      JOIN employees e ON e.company_id = esh.company_id AND e.id = esh.employee_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'esh.effective_from';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, esh.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllSalaryHistory = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY esh.effective_from DESC, esh.id DESC`,
    values
  );
  return res.rows;
};

export const findSalaryHistoryByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE esh.company_id = $1 AND esh.employee_id = $2 ORDER BY esh.effective_from DESC, esh.id DESC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findCurrentSalaryByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_BASE}
      WHERE esh.company_id = $1
        AND esh.employee_id = $2
        AND esh.effective_from <= CURRENT_DATE
        AND (esh.effective_to IS NULL OR esh.effective_to >= CURRENT_DATE)
      ORDER BY esh.effective_from DESC, esh.id DESC
      LIMIT 1
    `,
    [companyId, employeeId]
  );
  return res.rows[0] || null;
};

export const findSalaryHistoryById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE esh.id = $1`, [id]);
  return res.rows[0] || null;
};

export const closeOpenPreviousSalaries = async (
  companyId,
  employeeId,
  previousEffectiveTo,
  beforeDate,
  client
) => {
  if (!previousEffectiveTo || !beforeDate) return;
  await client.query(
    `
      UPDATE employee_salary_history
      SET effective_to = $1
      WHERE company_id = $2
        AND employee_id = $3
        AND effective_to IS NULL
        AND effective_from < $4
    `,
    [previousEffectiveTo, companyId, employeeId, beforeDate]
  );
};

export const createSalaryHistory = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_salary_history (
        company_id, employee_id, salary_type,
        basic_salary, allowances, deductions, gross_salary, net_salary,
        effective_from, effective_to, revision_reason, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.salary_type,
      data.basic_salary,
      data.allowances,
      data.deductions,
      data.gross_salary,
      data.net_salary,
      data.effective_from,
      data.effective_to ?? null,
      data.revision_reason ?? null,
      data.created_by ?? null,
    ]
  );
  return findSalaryHistoryById(res.rows[0].id, client);
};

export const updateSalaryHistory = async (id, data, client) => {
  const fields = [
    'salary_type',
    'basic_salary',
    'allowances',
    'deductions',
    'gross_salary',
    'net_salary',
    'effective_from',
    'effective_to',
    'revision_reason',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findSalaryHistoryById(id, client);

  values.push(id);
  await client.query(
    `UPDATE employee_salary_history SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findSalaryHistoryById(id, client);
};

export const deleteSalaryHistory = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_salary_history WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getSalaryStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_records,
        COUNT(DISTINCT employee_id)::INT AS covered_employees,
        COUNT(*) FILTER (WHERE effective_to IS NULL OR effective_to >= CURRENT_DATE)::INT AS active_structures,
        COALESCE(SUM(net_salary) FILTER (WHERE effective_from <= CURRENT_DATE AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)), 0)::NUMERIC(18,2) AS current_total_net_payroll
      FROM employee_salary_history
      ${where}
    `,
    values
  );
  return (
    res.rows[0] || {
      total_records: 0,
      covered_employees: 0,
      active_structures: 0,
      current_total_net_payroll: 0,
    }
  );
};
