import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_DOCUMENT_SORT_FIELDS } from './customerDocument.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_CUSTOMER_DOCUMENT_BASE = `
  SELECT
    cd.*,
    c.customer_code,
    c.display_name AS customer_name
  FROM customer_documents cd
  JOIN customers c ON cd.company_id = c.company_id AND cd.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_DOCUMENT_SORT_FIELDS.ID]: 'cd.id',
  [CUSTOMER_DOCUMENT_SORT_FIELDS.DOCUMENT_TYPE]: 'cd.document_type',
  [CUSTOMER_DOCUMENT_SORT_FIELDS.FILE_NAME]: 'cd.file_name',
  [CUSTOMER_DOCUMENT_SORT_FIELDS.UPLOADED_AT]: 'cd.uploaded_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, customer_id, document_type, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`cd.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`cd.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (document_type) {
    conditions.push(`UPPER(cd.document_type) = UPPER($${idx++})`);
    values.push(document_type);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      cd.document_type ILIKE $${idx}
      OR COALESCE(cd.document_number, '') ILIKE $${idx}
      OR cd.file_name ILIKE $${idx}
      OR COALESCE(cd.remarks, '') ILIKE $${idx}
      OR c.display_name ILIKE $${idx}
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

export const findCustomerDocuments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customer_documents cd
      JOIN customers c ON cd.company_id = c.company_id AND cd.customer_id = c.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cd.uploaded_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_CUSTOMER_DOCUMENT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cd.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findDocumentsByCustomerId = async (customerId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [customerId];
  let query = `${SELECT_CUSTOMER_DOCUMENT_BASE} WHERE cd.customer_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND cd.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY cd.uploaded_at DESC, cd.id DESC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findDocumentById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_CUSTOMER_DOCUMENT_BASE} WHERE cd.id = $1`, [id]);
  return result.rows[0] || null;
};

export const createCustomerDocument = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_documents (
        company_id, customer_id, document_type, document_number,
        file_name, file_key, file_url, mime_type, file_size, remarks, uploaded_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `,
    [
      data.company_id,
      data.customer_id,
      data.document_type,
      data.document_number ?? null,
      data.file_name,
      data.file_key,
      data.file_url ?? null,
      data.mime_type ?? null,
      data.file_size ?? null,
      data.remarks ?? null,
      data.uploaded_by ?? null,
    ]
  );
  return findDocumentById(result.rows[0].id, db);
};

export const updateCustomerDocument = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'document_type',
    'document_number',
    'file_name',
    'file_key',
    'file_url',
    'mime_type',
    'file_size',
    'remarks',
  ];

  const clauses = [];
  const values = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      clauses.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }

  if (clauses.length === 0) {
    return findDocumentById(id, db);
  }

  values.push(id);
  const result = await db.query(
    `UPDATE customer_documents SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findDocumentById(id, db);
};

export const deleteCustomerDocument = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM customer_documents WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

