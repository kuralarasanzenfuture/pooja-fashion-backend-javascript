import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const BASE_ITEM_SELECT = `
  SELECT 
    pvi.*,
    c.company_name,
    c.company_code,
    p.product_code,
    p.product_name,
    pv.variant_code,
    pv.variant_name,
    sg.size_group_name,
    sg.size_group_code,
    s.size_name,
    s.size_code,
    u.unit_name,
    u.unit_code,
    lp.selling_price AS active_selling_price,
    lp.mrp AS active_mrp,
    lp.price_type AS active_price_type
  FROM product_variant_items pvi
  JOIN companies c ON pvi.company_id = c.id
  JOIN products p ON pvi.product_id = p.id
  JOIN product_variants pv ON pvi.variant_id = pv.id
  LEFT JOIN size_groups sg ON pvi.size_group_id = sg.id
  LEFT JOIN sizes s ON pvi.size_id = s.id
  JOIN units u ON pvi.unit_id = u.id
  LEFT JOIN LATERAL (
    SELECT selling_price, mrp, price_type
    FROM product_prices pp
    WHERE pp.variant_item_id = pvi.id
      AND pp.is_active = TRUE
    ORDER BY (pp.price_type = 'RETAIL') DESC, pp.effective_from DESC
    LIMIT 1
  ) lp ON TRUE
`;

export const findAll = async ({
  limit = 10,
  offset = 0,
  search,
  companyId,
  productId,
  variantId,
  sizeGroupId,
  sizeId,
  unitId,
  isDefault,
  isActive,
  sortBy = 'sku',
  sortOrder = 'ASC',
} = {}) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (companyId !== undefined && companyId !== null) {
    conditions.push(`pvi.company_id = $${paramIndex++}`);
    values.push(companyId);
  }

  if (productId !== undefined && productId !== null) {
    conditions.push(`pvi.product_id = $${paramIndex++}`);
    values.push(productId);
  }

  if (variantId !== undefined && variantId !== null) {
    conditions.push(`pvi.variant_id = $${paramIndex++}`);
    values.push(variantId);
  }

  if (sizeGroupId !== undefined && sizeGroupId !== null) {
    conditions.push(`pvi.size_group_id = $${paramIndex++}`);
    values.push(sizeGroupId);
  }

  if (sizeId !== undefined && sizeId !== null) {
    conditions.push(`pvi.size_id = $${paramIndex++}`);
    values.push(sizeId);
  }

  if (unitId !== undefined && unitId !== null) {
    conditions.push(`pvi.unit_id = $${paramIndex++}`);
    values.push(unitId);
  }

  if (isDefault !== undefined && isDefault !== null) {
    conditions.push(`pvi.is_default = $${paramIndex++}`);
    values.push(isDefault);
  }

  if (isActive !== undefined && isActive !== null) {
    conditions.push(`pvi.is_active = $${paramIndex++}`);
    values.push(isActive);
  }

  if (search) {
    conditions.push(`(pvi.sku ILIKE $${paramIndex} OR pv.variant_name ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const allowedSortColumns = {
    id: 'pvi.id',
    sku: 'pvi.sku',
    created_at: 'pvi.created_at',
    updated_at: 'pvi.updated_at',
    is_active: 'pvi.is_active',
    is_default: 'pvi.is_default',
  };

  const orderColumn = allowedSortColumns[sortBy] || 'pvi.sku';
  const direction = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const countQuery = `
    SELECT COUNT(*) AS total
    FROM product_variant_items pvi
    JOIN product_variants pv ON pvi.variant_id = pv.id
    ${whereClause}
  `;

  const dataQuery = `
    ${BASE_ITEM_SELECT}
    ${whereClause}
    ORDER BY ${orderColumn} ${direction}
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;

  const [countResult, dataResult] = await Promise.all([
    pool.query(countQuery, values),
    pool.query(dataQuery, [...values, limit, offset]),
  ]);

  const total = parseInt(countResult.rows[0]?.total || 0, 10);
  return { rows: dataResult.rows, total };
};

export const findById = async (id, client = null) => {
  const db = client || getPool();
  const query = `${BASE_ITEM_SELECT} WHERE pvi.id = $1`;
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export const findBySku = async (companyId, sku, client = null) => {
  const db = client || getPool();
  const query = `${BASE_ITEM_SELECT} WHERE pvi.company_id = $1 AND LOWER(pvi.sku) = LOWER($2)`;
  const result = await db.query(query, [companyId, sku]);
  return result.rows[0] || null;
};

export const findByVariantId = async (variantId, client = null) => {
  const db = client || getPool();
  const query = `${BASE_ITEM_SELECT} WHERE pvi.variant_id = $1 ORDER BY pvi.is_default DESC, pvi.id ASC`;
  const result = await db.query(query, [variantId]);
  return result.rows;
};

export const findByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `${BASE_ITEM_SELECT} WHERE pvi.product_id = $1 ORDER BY pvi.variant_id ASC, pvi.is_default DESC, pvi.id ASC`;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const existsBySku = async (companyId, sku, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = 'SELECT 1 FROM product_variant_items WHERE company_id = $1 AND LOWER(sku) = LOWER($2)';
  const values = [companyId, sku];

  if (excludeId) {
    query += ' AND id != $3';
    values.push(excludeId);
  }

  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const existsByVariantAndSize = async (variantId, sizeId, excludeId = null, client = null) => {
  if (!sizeId) return false;
  const db = client || getPool();
  let query = 'SELECT 1 FROM product_variant_items WHERE variant_id = $1 AND size_id = $2';
  const values = [variantId, sizeId];

  if (excludeId) {
    query += ' AND id != $3';
    values.push(excludeId);
  }

  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const clearDefaultForVariant = async (variantId, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = `
    UPDATE product_variant_items
    SET is_default = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE variant_id = $1 AND is_default = TRUE
  `;
  const values = [variantId];
  if (excludeId) {
    query += ' AND id != $2';
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const hasPrices = async (itemId, client = null) => {
  const db = client || getPool();
  const result = await db.query('SELECT 1 FROM product_prices WHERE variant_item_id = $1 LIMIT 1', [itemId]);
  return result.rowCount > 0;
};

export const create = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_variant_items (
      company_id, product_id, variant_id, size_group_id, size_id,
      sku, unit_id, track_stock, allow_negative_stock,
      is_default, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING id
  `;

  const values = [
    data.company_id,
    data.product_id,
    data.variant_id,
    data.size_group_id || null,
    data.size_id || null,
    data.sku,
    data.unit_id,
    data.track_stock !== undefined ? Boolean(data.track_stock) : true,
    data.allow_negative_stock !== undefined ? Boolean(data.allow_negative_stock) : false,
    data.is_default !== undefined ? Boolean(data.is_default) : false,
    data.is_active !== undefined ? Boolean(data.is_active) : true,
    data.created_by || null,
  ];

  const result = await db.query(query, values);
  return findById(result.rows[0].id, db);
};

export const update = async (id, data, client = null) => {
  const db = client || getPool();
  const fields = [];
  const values = [];
  let paramIndex = 1;

  const updatableColumns = [
    'size_group_id',
    'size_id',
    'sku',
    'unit_id',
    'track_stock',
    'allow_negative_stock',
    'is_default',
    'is_active',
    'updated_by',
  ];

  for (const col of updatableColumns) {
    if (data[col] !== undefined) {
      fields.push(`${col} = $${paramIndex++}`);
      values.push(data[col]);
    }
  }

  if (fields.length === 0) {
    return findById(id, db);
  }

  fields.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  const query = `
    UPDATE product_variant_items
    SET ${fields.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id
  `;

  const result = await db.query(query, values);
  if (result.rowCount === 0) return null;
  return findById(id, db);
};

export const updateStatus = async (id, isActive, updatedBy = null, client = null) => {
  const db = client || getPool();
  const query = `
    UPDATE product_variant_items
    SET is_active = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $3
    RETURNING id
  `;
  const result = await db.query(query, [isActive, updatedBy, id]);
  if (result.rowCount === 0) return null;
  return findById(id, db);
};

export const deleteById = async (id, client = null) => {
  const db = client || getPool();
  const query = 'DELETE FROM product_variant_items WHERE id = $1 RETURNING *';
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export default {
  findAll,
  findById,
  findBySku,
  findByVariantId,
  findByProductId,
  existsBySku,
  create,
  update,
  updateStatus,
  deleteById,
};
