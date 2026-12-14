import { getDatabasePool } from '../../database/connection.js';
import { BARCODE_TEMPLATE_SORT_FIELDS } from './barcodeTemplate.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const VALID_SORT = new Set(BARCODE_TEMPLATE_SORT_FIELDS);

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`bt.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.barcode_type) {
    conditions.push(`bt.barcode_type = $${idx++}`);
    values.push(filters.barcode_type);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`bt.is_active = $${idx++}`);
    values.push(Boolean(filters.is_active));
  }
  if (filters.search) {
    conditions.push(
      `(bt.template_code ILIKE $${idx} OR bt.template_name ILIKE $${idx} OR bt.prefix ILIKE $${idx} OR bt.description ILIKE $${idx})`
    );
    values.push(`%${filters.search}%`);
    idx++;
  }
  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findAll = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 50));
  const offset = (page - 1) * limit;
  const sortBy = VALID_SORT.has(filters.sortBy) ? `bt.${filters.sortBy}` : 'bt.is_default';
  const dir = String(filters.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const { whereClause, values, nextIdx } = buildWhere(filters);

  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM barcode_templates bt ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await pool.query(
    `SELECT bt.*, c.company_name, c.company_code
     FROM barcode_templates bt
     JOIN companies c ON c.id = bt.company_id
     ${whereClause}
     ORDER BY bt.is_default DESC, ${sortBy} ${dir}, bt.id ASC
     LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findById = async (id, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT bt.*, c.company_name, c.company_code
     FROM barcode_templates bt
     JOIN companies c ON c.id = bt.company_id
     WHERE bt.id = $1`,
    [id]
  );
  return res.rows[0] || null;
};

export const findByCode = async (companyId, templateCode, excludeId = null, client = null) => {
  const runner = client || getPool();
  const vals = [companyId, templateCode];
  let q = `SELECT id FROM barcode_templates WHERE company_id = $1 AND template_code = $2`;
  if (excludeId) {
    q += ` AND id <> $3`;
    vals.push(excludeId);
  }
  const res = await runner.query(q, vals);
  return res.rows[0] || null;
};

export const clearDefaultForCompany = async (companyId, client = null) => {
  const runner = client || getPool();
  await runner.query(
    `UPDATE barcode_templates SET is_default = FALSE, updated_at = NOW() WHERE company_id = $1 AND is_default = TRUE`,
    [companyId]
  );
};

export const create = async (data, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `INSERT INTO barcode_templates (
      company_id, template_code, template_name, barcode_type, prefix, code_length,
      padding_char, separator, include_check_digit, bar_width_px, bar_height_px,
      font_size_px, quiet_zone_px, show_human_readable, text_align,
      foreground_color, background_color, description, is_default, is_active, created_by
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
    ) RETURNING id`,
    [
      data.company_id,
      data.template_code,
      data.template_name,
      data.barcode_type || 'INTERNAL',
      data.prefix ?? '890',
      data.code_length ?? 13,
      data.padding_char ?? '0',
      data.separator ?? '',
      data.include_check_digit !== false,
      data.bar_width_px ?? 2,
      data.bar_height_px ?? 36,
      data.font_size_px ?? 11,
      data.quiet_zone_px ?? 8,
      data.show_human_readable !== false,
      data.text_align || 'center',
      data.foreground_color || '#0f172a',
      data.background_color || '#ffffff',
      data.description || null,
      Boolean(data.is_default),
      data.is_active !== false,
      data.created_by || null,
    ]
  );
  return findById(res.rows[0].id, runner);
};

export const update = async (id, data, client = null) => {
  const runner = client || getPool();
  const cols = [
    'template_code',
    'template_name',
    'barcode_type',
    'prefix',
    'code_length',
    'padding_char',
    'separator',
    'include_check_digit',
    'bar_width_px',
    'bar_height_px',
    'font_size_px',
    'quiet_zone_px',
    'show_human_readable',
    'text_align',
    'foreground_color',
    'background_color',
    'description',
    'is_default',
    'is_active',
  ];
  const sets = [];
  const vals = [];
  let idx = 1;
  for (const col of cols) {
    if (data[col] !== undefined) {
      sets.push(`${col} = $${idx++}`);
      vals.push(data[col]);
    }
  }
  if (sets.length === 0) return findById(id, runner);
  sets.push('updated_at = NOW()');
  vals.push(id);
  const res = await runner.query(
    `UPDATE barcode_templates SET ${sets.join(', ')} WHERE id = $${idx} RETURNING id`,
    vals
  );
  if (res.rowCount === 0) return null;
  return findById(id, runner);
};

export const remove = async (id) => {
  const pool = getPool();
  const res = await pool.query(`DELETE FROM barcode_templates WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};
