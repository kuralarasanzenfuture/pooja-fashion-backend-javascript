import { getDatabasePool } from '../../../database/connection.js';
import { EMERGENCY_CONTACT_SORT_FIELDS } from './employeeEmergencyContact.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    eec.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name
  FROM employee_emergency_contacts eec
  JOIN employees e ON e.company_id = eec.company_id AND e.id = eec.employee_id
`;

const VALID_SORT_COLUMNS = {
  [EMERGENCY_CONTACT_SORT_FIELDS.ID]: 'eec.id',
  [EMERGENCY_CONTACT_SORT_FIELDS.EMPLOYEE_ID]: 'eec.employee_id',
  [EMERGENCY_CONTACT_SORT_FIELDS.CONTACT_NAME]: 'eec.contact_name',
  [EMERGENCY_CONTACT_SORT_FIELDS.RELATIONSHIP]: 'eec.relationship',
  [EMERGENCY_CONTACT_SORT_FIELDS.IS_PRIMARY]: 'eec.is_primary',
  [EMERGENCY_CONTACT_SORT_FIELDS.CREATED_AT]: 'eec.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`eec.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`eec.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.relationship) {
    conditions.push(`eec.relationship = $${idx++}`);
    values.push(filters.relationship);
  }
  if (filters.is_primary !== undefined && filters.is_primary !== null) {
    conditions.push(`eec.is_primary = $${idx++}`);
    values.push(filters.is_primary === true || filters.is_primary === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      eec.contact_name ILIKE $${idx}
      OR eec.mobile ILIKE $${idx}
      OR eec.relationship ILIKE $${idx}
      OR e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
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

export const findContacts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_emergency_contacts eec
      JOIN employees e ON e.company_id = eec.company_id AND e.id = eec.employee_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'eec.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, eec.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllContacts = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY eec.is_primary DESC, eec.id ASC`,
    values
  );
  return res.rows;
};

export const findContactsByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE eec.company_id = $1 AND eec.employee_id = $2 ORDER BY eec.is_primary DESC, eec.id ASC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findContactById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE eec.id = $1`, [id]);
  return res.rows[0] || null;
};

export const clearPrimaryContact = async (companyId, employeeId, excludeId = null, client) => {
  await client.query(
    `
      UPDATE employee_emergency_contacts
      SET is_primary = FALSE
      WHERE company_id = $1 AND employee_id = $2 AND is_primary = TRUE
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, employeeId, excludeId] : [companyId, employeeId]
  );
};

export const createContact = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_emergency_contacts (
        company_id, employee_id, contact_name, relationship,
        mobile, alternate_mobile, is_primary
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.contact_name,
      data.relationship,
      data.mobile,
      data.alternate_mobile ?? null,
      Boolean(data.is_primary),
    ]
  );
  return findContactById(res.rows[0].id, client);
};

export const updateContact = async (id, data, client) => {
  const fields = ['contact_name', 'relationship', 'mobile', 'alternate_mobile', 'is_primary'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findContactById(id, client);

  values.push(id);
  await client.query(
    `UPDATE employee_emergency_contacts SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findContactById(id, client);
};

export const deleteContact = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_emergency_contacts WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};
