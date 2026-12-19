import { getDatabasePool } from '../../../database/connection.js';
import { EMPLOYEE_DOCUMENT_SORT_FIELDS } from './employeeDocument.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    ed.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name
  FROM employee_documents ed
  JOIN employees e ON e.company_id = ed.company_id AND e.id = ed.employee_id
`;

const VALID_SORT_COLUMNS = {
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.ID]: 'ed.id',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.EMPLOYEE_ID]: 'ed.employee_id',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.DOCUMENT_TYPE]: 'ed.document_type',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.FILE_NAME]: 'ed.file_name',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.VERIFICATION_STATUS]: 'ed.verification_status',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.ISSUE_DATE]: 'ed.issue_date',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.EXPIRY_DATE]: 'ed.expiry_date',
  [EMPLOYEE_DOCUMENT_SORT_FIELDS.UPLOADED_AT]: 'ed.uploaded_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`ed.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`ed.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.document_type) {
    conditions.push(`LOWER(ed.document_type) = LOWER($${idx++})`);
    values.push(filters.document_type);
  }
  if (filters.verification_status) {
    conditions.push(`ed.verification_status = $${idx++}`);
    values.push(filters.verification_status);
  }
  if (filters.expired_only === true || filters.expired_only === 'true') {
    conditions.push(`ed.expiry_date IS NOT NULL AND ed.expiry_date < CURRENT_DATE`);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      ed.document_type ILIKE $${idx}
      OR ed.file_name ILIKE $${idx}
      OR COALESCE(ed.remarks, '') ILIKE $${idx}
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

export const findDocuments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_documents ed
      JOIN employees e ON e.company_id = ed.company_id AND e.id = ed.employee_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ed.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, ed.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllDocuments = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY ed.uploaded_at DESC, ed.id DESC`,
    values
  );
  return res.rows;
};

export const findDocumentsByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE ed.company_id = $1 AND ed.employee_id = $2 ORDER BY ed.uploaded_at DESC, ed.id DESC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findDocumentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE ed.id = $1`, [id]);
  return res.rows[0] || null;
};

export const createDocument = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_documents (
        company_id, employee_id, document_type, document_number_encrypted,
        file_name, file_url, file_key, mime_type, file_size_bytes,
        issue_date, expiry_date, verification_status, remarks, uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.document_type,
      data.document_number_encrypted ?? null,
      data.file_name,
      data.file_url ?? null,
      data.file_key ?? null,
      data.mime_type ?? null,
      data.file_size_bytes ?? null,
      data.issue_date ?? null,
      data.expiry_date ?? null,
      data.verification_status ?? 'pending',
      data.remarks ?? null,
      data.uploaded_by ?? null,
    ]
  );
  return findDocumentById(res.rows[0].id, client);
};

export const updateDocument = async (id, data, client) => {
  const fields = [
    'document_type',
    'document_number_encrypted',
    'file_name',
    'file_url',
    'file_key',
    'mime_type',
    'file_size_bytes',
    'issue_date',
    'expiry_date',
    'verification_status',
    'verified_by',
    'verified_at',
    'remarks',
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
  if (updates.length === 0) return findDocumentById(id, client);

  values.push(id);
  await client.query(
    `UPDATE employee_documents SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findDocumentById(id, client);
};

export const deleteDocument = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_documents WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};
