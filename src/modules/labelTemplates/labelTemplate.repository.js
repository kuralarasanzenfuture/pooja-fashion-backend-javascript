import { getDatabasePool } from '../../database/connection.js';
import { LABEL_TEMPLATE_SORT_FIELDS } from './labelTemplate.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const VALID_SORT = new Set(LABEL_TEMPLATE_SORT_FIELDS);

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`lt.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.category) {
    conditions.push(`lt.category = $${idx++}`);
    values.push(filters.category);
  }
  if (filters.is_recommended !== undefined && filters.is_recommended !== null) {
    conditions.push(`lt.is_recommended = $${idx++}`);
    values.push(Boolean(filters.is_recommended));
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`lt.is_active = $${idx++}`);
    values.push(Boolean(filters.is_active));
  }
  if (filters.search) {
    conditions.push(
      `(lt.template_code ILIKE $${idx} OR lt.template_name ILIKE $${idx} OR lt.preset_id ILIKE $${idx} OR lt.notes ILIKE $${idx})`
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
  const sortBy = VALID_SORT.has(filters.sortBy) ? `lt.${filters.sortBy}` : 'lt.is_default';
  const dir = String(filters.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM label_templates lt ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await pool.query(
    `SELECT lt.*, c.company_name, c.company_code
     FROM label_templates lt
     JOIN companies c ON c.id = lt.company_id
     ${whereClause}
     ORDER BY lt.is_default DESC, lt.is_first_choice DESC, lt.is_recommended DESC, ${sortBy} ${dir}, lt.id ASC
     LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findById = async (id, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT lt.*, c.company_name, c.company_code
     FROM label_templates lt
     JOIN companies c ON c.id = lt.company_id
     WHERE lt.id = $1`,
    [id]
  );
  return res.rows[0] || null;
};

export const findByCode = async (companyId, templateCode, excludeId = null, client = null) => {
  const runner = client || getPool();
  const vals = [companyId, templateCode];
  let q = `SELECT id FROM label_templates WHERE company_id = $1 AND template_code = $2`;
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
    `UPDATE label_templates SET is_default = FALSE, updated_at = NOW() WHERE company_id = $1 AND is_default = TRUE`,
    [companyId]
  );
};

export const create = async (data, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `INSERT INTO label_templates (
      company_id, template_code, template_name, category, preset_id, print_target,
      label_width_mm, label_height_mm, cols, rows, gap_mm, page_margin_mm, price_group,
      show_business_image, business_image_size, image_source, show_barcode, barcode_height,
      show_qr_code, qr_size, show_product_name, product_name_size, show_sku, sku_size,
      show_variation, variation_size, show_price, price_size, show_business_name,
      business_name_size, custom_business_name, show_packing_date, packing_date_size,
      show_label_border, is_recommended, is_first_choice, is_default, is_active, notes, created_by
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
      $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40
    ) RETURNING id`,
    [
      data.company_id,
      data.template_code,
      data.template_name,
      data.category || 'custom',
      data.preset_id || 'roll_50x25',
      data.print_target || 'sheet',
      data.label_width_mm ?? 50,
      data.label_height_mm ?? 25,
      data.cols ?? 1,
      data.rows ?? 1,
      data.gap_mm ?? 2,
      data.page_margin_mm ?? 6,
      data.price_group || 'RETAIL',
      Boolean(data.show_business_image),
      data.business_image_size ?? 20,
      data.image_source || 'company_logo',
      data.show_barcode !== false,
      data.barcode_height ?? 26,
      Boolean(data.show_qr_code),
      data.qr_size ?? 34,
      data.show_product_name !== false,
      data.product_name_size ?? 9,
      Boolean(data.show_sku),
      data.sku_size ?? 8,
      data.show_variation !== false,
      data.variation_size ?? 8,
      data.show_price !== false,
      data.price_size ?? 10,
      data.show_business_name !== false,
      data.business_name_size ?? 9,
      data.custom_business_name || null,
      Boolean(data.show_packing_date),
      data.packing_date_size ?? 8,
      data.show_label_border !== false,
      Boolean(data.is_recommended),
      Boolean(data.is_first_choice),
      Boolean(data.is_default),
      data.is_active !== false,
      data.notes || null,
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
    'category',
    'preset_id',
    'print_target',
    'label_width_mm',
    'label_height_mm',
    'cols',
    'rows',
    'gap_mm',
    'page_margin_mm',
    'price_group',
    'show_business_image',
    'business_image_size',
    'image_source',
    'show_barcode',
    'barcode_height',
    'show_qr_code',
    'qr_size',
    'show_product_name',
    'product_name_size',
    'show_sku',
    'sku_size',
    'show_variation',
    'variation_size',
    'show_price',
    'price_size',
    'show_business_name',
    'business_name_size',
    'custom_business_name',
    'show_packing_date',
    'packing_date_size',
    'show_label_border',
    'is_recommended',
    'is_first_choice',
    'is_default',
    'is_active',
    'notes',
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
    `UPDATE label_templates SET ${sets.join(', ')} WHERE id = $${idx} RETURNING id`,
    vals
  );
  if (res.rowCount === 0) return null;
  return findById(id, runner);
};

export const remove = async (id) => {
  const pool = getPool();
  const res = await pool.query(`DELETE FROM label_templates WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};
