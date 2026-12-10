import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_DOCUMENT_SORT_FIELDS } from './supplierDocument.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_SUPPLIER_DOCUMENT_BASE = `
  SELECT
    sd.*,
    s.supplier_code,
    s.supplier_name
  FROM supplier_documents sd
  JOIN suppliers s ON sd.company_id = s.company_id AND sd.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_DOCUMENT_SORT_FIELDS.ID]: 'sd.id',
  [SUPPLIER_DOCUMENT_SORT_FIELDS.DOCUMENT_TYPE]: 'sd.document_type',
  [SUPPLIER_DOCUMENT_SORT_FIELDS.FILE_NAME]: 'sd.file_name',
  [SUPPLIER_DOCUMENT_SORT_FIELDS.EXPIRY_DATE]: 'sd.expiry_date',
  [SUPPLIER_DOCUMENT_SORT_FIELDS.UPLOADED_AT]: 'sd.uploaded_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    supplier_id,
    document_type,
    expiring_within_days,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sd.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`sd.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (document_type) {
    conditions.push(`LOWER(sd.document_type) = LOWER($${idx++})`);
    values.push(document_type);
  }
  if (expiring_within_days !== undefined && expiring_within_days !== null) {
    conditions.push(
      `sd.expiry_date IS NOT NULL AND sd.expiry_date <= (CURRENT_DATE + ($${idx++}::INT * INTERVAL '1 day'))`
    );
    values.push(Number(expiring_within_days));
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sd.document_type ILIKE $${idx}
      OR COALESCE(sd.document_number, '') ILIKE $${idx}
      OR sd.file_name ILIKE $${idx}
      OR s.supplier_code ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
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

export const findSupplierDocuments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM supplier_documents sd
      JOIN suppliers s ON sd.company_id = s.company_id AND sd.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sd.uploaded_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_SUPPLIER_DOCUMENT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order} NULLS LAST, sd.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findDocumentsBySupplierId = async (supplierId, companyId = null) => {
  const pool = getPool();
  const conditions = ['sd.supplier_id = $1'];
  const values = [supplierId];
  if (companyId !== null && companyId !== undefined) {
    conditions.push('sd.company_id = $2');
    values.push(companyId);
  }
  const result = await pool.query(
    `
      ${SELECT_SUPPLIER_DOCUMENT_BASE}
      WHERE ${conditions.join(' AND ')}
      ORDER BY sd.uploaded_at DESC, sd.id DESC
    `,
    values
  );
  return result.rows;
};

export const findDocumentById = async (id, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      ${SELECT_SUPPLIER_DOCUMENT_BASE}
      WHERE sd.id = $1
    `,
    [id]
  );
  return result.rows[0] || null;
};

export const createSupplierDocument = async (data, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      INSERT INTO supplier_documents (
        company_id,
        supplier_id,
        document_type,
        document_number,
        file_name,
        file_key,
        file_url,
        mime_type,
        file_size,
        expiry_date,
        uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `,
    [
      data.company_id,
      data.supplier_id,
      data.document_type,
      data.document_number ?? null,
      data.file_name,
      data.file_key,
      data.file_url ?? null,
      data.mime_type ?? null,
      data.file_size ?? null,
      data.expiry_date ?? null,
      data.uploaded_by ?? null,
    ]
  );

  return findDocumentById(result.rows[0].id, client);
};

export const updateSupplierDocument = async (id, data, db = null) => {
  const client = db || getPool();
  const allowedFields = [
    'document_type',
    'document_number',
    'file_name',
    'file_key',
    'file_url',
    'mime_type',
    'file_size',
    'expiry_date',
  ];

  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }

  if (updates.length === 0) {
    return findDocumentById(id, client);
  }

  values.push(id);
  const result = await client.query(
    `
      UPDATE supplier_documents
      SET ${updates.join(', ')}
      WHERE id = $${idx}
      RETURNING id
    `,
    values
  );

  if (result.rows.length === 0) return null;
  return findDocumentById(result.rows[0].id, client);
};

export const deleteSupplierDocument = async (id, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    'DELETE FROM supplier_documents WHERE id = $1 RETURNING *',
    [id]
  );
  return result.rows[0] || null;
};

