import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const PRODUCT_STOCK_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(SUM(sb.quantity_on_hand), 0)::numeric(14,3) AS stock_on_hand,
      COALESCE(SUM(sb.quantity_reserved), 0)::numeric(14,3) AS stock_reserved,
      COALESCE(SUM(sb.available_quantity), 0)::numeric(14,3) AS stock_available,
      COALESCE(SUM(CASE WHEN sl.location_type NOT IN ('damaged', 'quarantine', 'lost') THEN sb.available_quantity ELSE 0 END), 0)::numeric(14,3) AS sellable_stock,
      COALESCE(SUM(CASE WHEN sl.location_type IN ('damaged', 'quarantine', 'lost') THEN sb.quantity_on_hand ELSE 0 END), 0)::numeric(14,3) AS damaged_stock,
      COUNT(*) FILTER (WHERE sb.quantity_on_hand <> 0 OR sb.quantity_reserved <> 0)::int AS stock_locations_count
    FROM stock_balances sb
    LEFT JOIN stock_locations sl ON sl.id = sb.stock_location_id
    WHERE sb.product_id = p.id
  ) stk ON TRUE
`;

const BASE_PRODUCT_SELECT = `
  SELECT 
    p.*,
    c.company_name,
    c.company_code,
    cat.category_name,
    cat.category_code,
    sub.subcategory_name,
    sub.subcategory_code,
    b.brand_name,
    b.brand_code,
    pt.type_name,
    pt.type_code,
    u.unit_name,
    u.unit_code,
    u.unit_code AS unit_symbol,
    (
      SELECT pi.image_url 
      FROM product_images pi 
      WHERE pi.product_id = p.id 
      ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC 
      LIMIT 1
    ) AS default_image,
    stk.stock_on_hand,
    stk.stock_reserved,
    stk.stock_available,
    stk.sellable_stock,
    stk.damaged_stock,
    stk.stock_locations_count
  FROM products p
  JOIN companies c ON c.id = p.company_id
  JOIN categories cat ON cat.id = p.category_id
  LEFT JOIN subcategories sub ON sub.id = p.subcategory_id
  LEFT JOIN brands b ON b.id = p.brand_id
  LEFT JOIN product_types pt ON pt.id = p.product_type_id
  JOIN units u ON u.id = p.default_unit_id
  ${PRODUCT_STOCK_LATERAL}
`;

/**
 * Find paginated list of products with filters
 */
export const findAll = async ({
  limit = 10,
  offset = 0,
  search,
  companyId,
  categoryId,
  subcategoryId,
  brandId,
  productTypeId,
  defaultUnitId,
  isVariantProduct,
  trackStock,
  allowNegativeStock,
  isActive,
  stockStatus,
  sortBy = 'product_name',
  sortOrder = 'ASC',
} = {}) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (companyId !== undefined && companyId !== null) {
    conditions.push(`p.company_id = $${paramIndex++}`);
    values.push(companyId);
  }

  if (categoryId !== undefined && categoryId !== null) {
    conditions.push(`p.category_id = $${paramIndex++}`);
    values.push(categoryId);
  }

  if (subcategoryId !== undefined && subcategoryId !== null) {
    conditions.push(`p.subcategory_id = $${paramIndex++}`);
    values.push(subcategoryId);
  }

  if (brandId !== undefined && brandId !== null) {
    conditions.push(`p.brand_id = $${paramIndex++}`);
    values.push(brandId);
  }

  if (productTypeId !== undefined && productTypeId !== null) {
    conditions.push(`p.product_type_id = $${paramIndex++}`);
    values.push(productTypeId);
  }

  if (defaultUnitId !== undefined && defaultUnitId !== null) {
    conditions.push(`p.default_unit_id = $${paramIndex++}`);
    values.push(defaultUnitId);
  }

  if (isVariantProduct !== undefined && isVariantProduct !== null) {
    conditions.push(`p.is_variant_product = $${paramIndex++}`);
    values.push(isVariantProduct);
  }

  if (trackStock !== undefined && trackStock !== null) {
    conditions.push(`p.track_stock = $${paramIndex++}`);
    values.push(trackStock);
  }

  if (allowNegativeStock !== undefined && allowNegativeStock !== null) {
    conditions.push(`p.allow_negative_stock = $${paramIndex++}`);
    values.push(allowNegativeStock);
  }

  if (isActive !== undefined && isActive !== null) {
    conditions.push(`p.is_active = $${paramIndex++}`);
    values.push(isActive);
  }

  if (stockStatus === 'in_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) > 0`);
  } else if (stockStatus === 'low_stock') {
    conditions.push(`(
      COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) > 0
      AND COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) <= 10
    )`);
  } else if (stockStatus === 'out_of_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) <= 0`);
  }

  if (search) {
    conditions.push(
      `(p.product_name ILIKE $${paramIndex} OR p.product_code ILIKE $${paramIndex} OR c.company_name ILIKE $${paramIndex} OR b.brand_name ILIKE $${paramIndex})`
    );
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const allowedSortColumns = {
    id: 'p.id',
    product_code: 'p.product_code',
    product_name: 'p.product_name',
    stock_available: 'COALESCE(stk.stock_available, 0)',
    stock_on_hand: 'COALESCE(stk.stock_on_hand, 0)',
    created_at: 'p.created_at',
    is_active: 'p.is_active',
  };

  const orderColumn = allowedSortColumns[sortBy] || 'p.product_name';
  const direction = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const countQuery = `
    SELECT COUNT(*) AS total
    FROM products p
    JOIN companies c ON c.id = p.company_id
    JOIN categories cat ON cat.id = p.category_id
    LEFT JOIN subcategories sub ON sub.id = p.subcategory_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN product_types pt ON pt.id = p.product_type_id
    JOIN units u ON u.id = p.default_unit_id
    ${whereClause}
  `;

  const dataQuery = `
    SELECT 
      p.*,
      c.company_name,
      c.company_code,
      cat.category_name,
      cat.category_code,
      sub.subcategory_name,
      sub.subcategory_code,
      b.brand_name,
      b.brand_code,
      pt.type_name,
      pt.type_code,
      u.unit_name,
      u.unit_code,
      u.unit_code AS unit_symbol,
      (
        SELECT pi.image_url 
        FROM product_images pi 
        WHERE pi.product_id = p.id 
        ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC 
        LIMIT 1
      ) AS default_image,
      (
        SELECT COUNT(*) 
        FROM product_variants pv 
        WHERE pv.product_id = p.id
      ) AS variant_count,
      (
        SELECT pp.selling_price 
        FROM product_prices pp 
        JOIN product_variants pv ON pv.id = pp.variant_id 
        WHERE pv.product_id = p.id AND pp.is_active = TRUE 
        ORDER BY pp.selling_price ASC 
        LIMIT 1
      ) AS representative_price,
      stk.stock_on_hand,
      stk.stock_reserved,
      stk.stock_available,
      stk.sellable_stock,
      stk.damaged_stock,
      stk.stock_locations_count
    FROM products p
    JOIN companies c ON c.id = p.company_id
    JOIN categories cat ON cat.id = p.category_id
    LEFT JOIN subcategories sub ON sub.id = p.subcategory_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN product_types pt ON pt.id = p.product_type_id
    JOIN units u ON u.id = p.default_unit_id
    ${PRODUCT_STOCK_LATERAL}
    ${whereClause}
    ORDER BY ${orderColumn} ${direction}, p.product_name ASC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;

  const [countResult, dataResult] = await Promise.all([
    pool.query(countQuery, values),
    pool.query(dataQuery, [...values, limit, offset]),
  ]);

  const total = parseInt(countResult.rows[0]?.total || 0, 10);
  return { rows: dataResult.rows, total };
};

/**
 * Find all products without pagination (for dropdowns)
 */
export const findAllUnpaginated = async ({
  companyId,
  categoryId,
  brandId,
  isActive = true,
  search,
} = {}) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (companyId !== undefined && companyId !== null) {
    conditions.push(`p.company_id = $${paramIndex++}`);
    values.push(companyId);
  }

  if (categoryId !== undefined && categoryId !== null) {
    conditions.push(`p.category_id = $${paramIndex++}`);
    values.push(categoryId);
  }

  if (brandId !== undefined && brandId !== null) {
    conditions.push(`p.brand_id = $${paramIndex++}`);
    values.push(brandId);
  }

  if (isActive !== undefined && isActive !== null) {
    conditions.push(`p.is_active = $${paramIndex++}`);
    values.push(isActive);
  }

  if (stockStatus === 'in_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) > 0`);
  } else if (stockStatus === 'low_stock') {
    conditions.push(`(
      COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) > 0
      AND COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) <= 10
    )`);
  } else if (stockStatus === 'out_of_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.product_id = p.id), 0) <= 0`);
  }

  if (search) {
    conditions.push(`(p.product_name ILIKE $${paramIndex} OR p.product_code ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const query = `
    ${BASE_PRODUCT_SELECT}
    ${whereClause}
    ORDER BY p.product_name ASC
  `;

  const result = await pool.query(query, values);
  return result.rows;
};

/**
 * Find single product by primary key ID
 */
export const findById = async (id, client = null) => {
  const pool = client || getPool();
  const query = `
    ${BASE_PRODUCT_SELECT}
    WHERE p.id = $1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] || null;
};

/**
 * Find product by company ID and product code
 */
export const findByCode = async (companyId, productCode, client = null) => {
  const pool = client || getPool();
  const query = `
    ${BASE_PRODUCT_SELECT}
    WHERE p.company_id = $1 AND LOWER(p.product_code) = LOWER($2)
  `;
  const result = await pool.query(query, [companyId, productCode]);
  return result.rows[0] || null;
};

/**
 * Find product by company ID and product name
 */
export const findByName = async (companyId, productName, client = null) => {
  const pool = client || getPool();
  const query = `
    ${BASE_PRODUCT_SELECT}
    WHERE p.company_id = $1 AND LOWER(p.product_name) = LOWER($2)
  `;
  const result = await pool.query(query, [companyId, productName]);
  return result.rows[0] || null;
};

/**
 * Check if product code already exists for this company
 */
export const existsByCode = async (companyId, productCode, excludeId = null, client = null) => {
  const pool = client || getPool();
  let query = `
    SELECT 1 FROM products 
    WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)
  `;
  const values = [companyId, productCode];

  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }

  const result = await pool.query(query, values);
  return result.rowCount > 0;
};

/**
 * Check if product name already exists for this company
 */
export const existsByName = async (companyId, productName, excludeId = null, client = null) => {
  const pool = client || getPool();
  let query = `
    SELECT 1 FROM products 
    WHERE company_id = $1 AND LOWER(product_name) = LOWER($2)
  `;
  const values = [companyId, productName];

  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }

  const result = await pool.query(query, values);
  return result.rowCount > 0;
};

/**
 * Count active variants for product (to safeguard delete)
 */
export const countVariants = async (productId, client = null) => {
  const pool = client || getPool();
  try {
    const query = 'SELECT COUNT(*) AS count FROM product_variants WHERE product_id = $1';
    const result = await pool.query(query, [productId]);
    return parseInt(result.rows[0]?.count || 0, 10);
  } catch (error) {
    if (error.code === '42P01') {
      return 0;
    }
    throw error;
  }
};

/**
 * Find highest sequence number for a product code prefix (e.g. PF-MEN-)
 */
export const findNextSequenceForPrefix = async (companyId, prefix, client = null) => {
  const pool = client || getPool();
  const query = `
    SELECT product_code 
    FROM products 
    WHERE company_id = $1 AND product_code ILIKE $2
    ORDER BY id DESC
  `;
  const result = await pool.query(query, [companyId, `${prefix}-%`]);
  let maxSeq = 0;
  for (const row of result.rows) {
    const match = row.product_code.match(new RegExp(`^${prefix}-(\\d+)`, 'i'));
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return maxSeq + 1;
};

/**
 * Create a new product
 */
export const create = async (data, client = null) => {
  const pool = client || getPool();
  const query = `
    INSERT INTO products (
      company_id,
      product_code,
      product_name,
      category_id,
      subcategory_id,
      brand_id,
      product_type_id,
      description,
      short_description,
      manufacturer_name,
      manufacturer_part_no,
      default_unit_id,
      is_variant_product,
      track_stock,
      allow_negative_stock,
      is_active,
      created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
    )
    RETURNING id
  `;

  const values = [
    data.company_id,
    data.product_code,
    data.product_name,
    data.category_id,
    data.subcategory_id || null,
    data.brand_id || null,
    data.product_type_id || null,
    data.description || null,
    data.short_description || null,
    data.manufacturer_name || null,
    data.manufacturer_part_no || null,
    data.default_unit_id,
    data.is_variant_product !== undefined ? data.is_variant_product : true,
    data.track_stock !== undefined ? data.track_stock : true,
    data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];

  const result = await pool.query(query, values);
  return findById(result.rows[0].id, pool);
};

/**
 * Update an existing product
 */
export const update = async (id, data, client = null) => {
  const pool = client || getPool();
  const fields = [];
  const values = [];
  let paramIndex = 1;

  const updatableColumns = [
    'company_id',
    'product_code',
    'product_name',
    'category_id',
    'subcategory_id',
    'brand_id',
    'product_type_id',
    'description',
    'short_description',
    'manufacturer_name',
    'manufacturer_part_no',
    'default_unit_id',
    'is_variant_product',
    'track_stock',
    'allow_negative_stock',
    'is_active',
    'updated_by',
  ];

  for (const column of updatableColumns) {
    if (data[column] !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(data[column]);
    }
  }

  if (fields.length === 0) {
    return findById(id, pool);
  }

  fields.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id);

  const query = `
    UPDATE products
    SET ${fields.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id
  `;

  const result = await pool.query(query, values);
  if (result.rowCount === 0) {
    return null;
  }

  return findById(id, pool);
};

/**
 * Update product active status
 */
export const updateStatus = async (id, isActive, updatedBy = null, client = null) => {
  const pool = client || getPool();
  const query = `
    UPDATE products
    SET is_active = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $3
    RETURNING id
  `;
  const result = await pool.query(query, [isActive, updatedBy, id]);
  if (result.rowCount === 0) {
    return null;
  }
  return findById(id, pool);
};

/**
 * Delete product by ID
 */
export const deleteById = async (id, client = null) => {
  const pool = client || getPool();
  const query = 'DELETE FROM products WHERE id = $1 RETURNING *';
  const result = await pool.query(query, [id]);
  return result.rows[0] || null;
};

// ============================================================================
// SUB-RESOURCES FOR THE UNIFIED 3-TIER PRODUCT MODULE
// ============================================================================

export const findVariantsByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pv.*,
      c.color_name,
      c.color_code,
      c.hex_code,
      m.material_name,
      m.material_code,
      stk.stock_on_hand,
      stk.stock_reserved,
      stk.stock_available,
      stk.sellable_stock,
      stk.damaged_stock,
      stk.stock_locations_count
    FROM product_variants pv
    LEFT JOIN colors c ON c.id = pv.color_id
    LEFT JOIN materials m ON m.id = pv.material_id
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(SUM(sb.quantity_on_hand), 0)::numeric(14,3) AS stock_on_hand,
        COALESCE(SUM(sb.quantity_reserved), 0)::numeric(14,3) AS stock_reserved,
        COALESCE(SUM(sb.available_quantity), 0)::numeric(14,3) AS stock_available,
        COALESCE(SUM(CASE WHEN sl.location_type NOT IN ('damaged', 'quarantine', 'lost') THEN sb.available_quantity ELSE 0 END), 0)::numeric(14,3) AS sellable_stock,
        COALESCE(SUM(CASE WHEN sl.location_type IN ('damaged', 'quarantine', 'lost') THEN sb.quantity_on_hand ELSE 0 END), 0)::numeric(14,3) AS damaged_stock,
        COUNT(*) FILTER (WHERE sb.quantity_on_hand <> 0 OR sb.quantity_reserved <> 0)::int AS stock_locations_count
      FROM stock_balances sb
      LEFT JOIN stock_locations sl ON sl.id = sb.stock_location_id
      WHERE sb.variant_id = pv.id
    ) stk ON TRUE
    WHERE pv.product_id = $1
    ORDER BY pv.is_default DESC, pv.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findVariantById = async (id, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pv.*,
      c.color_name,
      c.color_code,
      c.hex_code,
      m.material_name,
      m.material_code
    FROM product_variants pv
    LEFT JOIN colors c ON c.id = pv.color_id
    LEFT JOIN materials m ON m.id = pv.material_id
    WHERE pv.id = $1
  `;
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export const findVariantItemsByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pvi.*,
      sg.size_group_name,
      sg.size_group_code,
      s.size_name,
      s.size_code,
      u.unit_name,
      u.unit_code,
      u.unit_code AS unit_symbol,
      pv.variant_name,
      pv.variant_code
    FROM product_variant_items pvi
    JOIN product_variants pv ON pv.id = pvi.variant_id
    LEFT JOIN size_groups sg ON sg.id = pvi.size_group_id
    LEFT JOIN sizes s ON s.id = pvi.size_id
    JOIN units u ON u.id = pvi.unit_id
    WHERE pvi.product_id = $1
    ORDER BY pvi.is_default DESC, pvi.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findVariantItemsByVariantId = async (variantId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pvi.*,
      sg.size_group_name,
      sg.size_group_code,
      s.size_name,
      s.size_code,
      u.unit_name,
      u.unit_code,
      u.unit_code AS unit_symbol
    FROM product_variant_items pvi
    LEFT JOIN size_groups sg ON sg.id = pvi.size_group_id
    LEFT JOIN sizes s ON s.id = pvi.size_id
    JOIN units u ON u.id = pvi.unit_id
    WHERE pvi.variant_id = $1
    ORDER BY pvi.is_default DESC, pvi.id ASC
  `;
  const result = await db.query(query, [variantId]);
  return result.rows;
};

export const findVariantItemById = async (id, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pvi.*,
      sg.size_group_name,
      sg.size_group_code,
      s.size_name,
      s.size_code,
      u.unit_name,
      u.unit_code,
      u.unit_code AS unit_symbol,
      pv.variant_name,
      pv.variant_code
    FROM product_variant_items pvi
    JOIN product_variants pv ON pv.id = pvi.variant_id
    LEFT JOIN size_groups sg ON sg.id = pvi.size_group_id
    LEFT JOIN sizes s ON s.id = pvi.size_id
    JOIN units u ON u.id = pvi.unit_id
    WHERE pvi.id = $1
  `;
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export const existsItemBySku = async (companyId, sku, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = `
    SELECT 1 FROM product_variant_items 
    WHERE company_id = $1 AND LOWER(sku) = LOWER($2)
  `;
  const values = [companyId, sku];

  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }

  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const insertVariantItem = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_variant_items (
      company_id, product_id, variant_id, size_group_id, size_id,
      sku, unit_id, track_stock, allow_negative_stock,
      is_default, is_active, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
    ) RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_id,
    data.size_group_id || null,
    data.size_id || null,
    data.sku,
    data.unit_id,
    data.track_stock !== undefined ? data.track_stock : true,
    data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
    data.is_default !== undefined ? data.is_default : false,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export const updateVariantItem = async (id, data, client = null) => {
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

  for (const column of updatableColumns) {
    if (data[column] !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(data[column]);
    }
  }

  if (fields.length === 0) {
    return findVariantItemById(id, db);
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
  return findVariantItemById(id, db);
};

export const deleteVariantItem = async (id, client = null) => {
  const db = client || getPool();
  const query = 'DELETE FROM product_variant_items WHERE id = $1 RETURNING *';
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export const findBarcodesByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pb.*,
      pv.variant_name,
      pv.variant_code,
      (
        SELECT pvi.sku 
        FROM product_variant_items pvi 
        WHERE pvi.variant_id = pb.variant_id 
        ORDER BY pvi.is_default DESC, pvi.id ASC 
        LIMIT 1
      ) AS variant_sku
    FROM product_barcodes pb
    JOIN product_variants pv ON pv.id = pb.variant_id
    WHERE pb.product_id = $1
    ORDER BY pb.is_primary DESC, pb.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findImagesByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pi.*,
      (
        SELECT pvi.sku 
        FROM product_variant_items pvi 
        WHERE pvi.variant_id = pi.variant_id 
        ORDER BY pvi.is_default DESC, pvi.id ASC 
        LIMIT 1
      ) AS variant_sku
    FROM product_images pi
    LEFT JOIN product_variants pv ON pv.id = pi.variant_id
    WHERE pi.product_id = $1
    ORDER BY pi.display_order ASC, pi.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findPricesByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pp.*,
      pv.variant_name,
      pv.variant_code,
      (
        SELECT pvi.sku 
        FROM product_variant_items pvi 
        WHERE pvi.variant_id = pp.variant_id 
        ORDER BY pvi.is_default DESC, pvi.id ASC 
        LIMIT 1
      ) AS variant_sku
    FROM product_prices pp
    JOIN product_variants pv ON pv.id = pp.variant_id
    WHERE pp.product_id = $1
    ORDER BY pp.variant_id ASC, pp.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findTaxesByProductId = async (productId, client = null) => {
  const db = client || getPool();
  const query = `
    SELECT 
      pt.*,
      t.tax_code,
      t.tax_name,
      t.rate,
      t.cgst_rate,
      t.sgst_rate,
      t.igst_rate,
      (
        SELECT pvi.sku 
        FROM product_variant_items pvi 
        WHERE pvi.variant_id = pt.variant_id 
        ORDER BY pvi.is_default DESC, pvi.id ASC 
        LIMIT 1
      ) AS variant_sku
    FROM product_taxes pt
    JOIN taxes t ON t.id = pt.tax_id
    LEFT JOIN product_variants pv ON pv.id = pt.variant_id
    WHERE pt.product_id = $1
    ORDER BY pt.is_primary DESC, pt.id ASC
  `;
  const result = await db.query(query, [productId]);
  return result.rows;
};

export const findFullProductById = async (id, client = null) => {
  const db = client || getPool();
  const product = await findById(id, db);
  if (!product) return null;

  const [variants, items, barcodes, images, prices, taxes, stockRes] = await Promise.all([
    findVariantsByProductId(id, db),
    findVariantItemsByProductId(id, db),
    findBarcodesByProductId(id, db),
    findImagesByProductId(id, db),
    findPricesByProductId(id, db),
    findTaxesByProductId(id, db),
    db
      .query(
        `
        SELECT
          sb.id,
          sb.stock_location_id,
          sb.product_id,
          sb.variant_id,
          sb.quantity_on_hand,
          sb.quantity_reserved,
          sb.available_quantity,
          sb.average_cost,
          sb.updated_at,
          sl.location_code,
          sl.location_name,
          sl.location_type,
          sl.is_default AS is_default_location,
          b.id AS branch_id,
          b.branch_code,
          b.branch_name
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.id = sb.stock_location_id
        LEFT JOIN branches b ON b.id = sl.branch_id
        WHERE sb.product_id = $1
        ORDER BY sl.is_default DESC, sb.available_quantity DESC, sl.location_name ASC
        `,
        [id]
      )
      .catch((err) => {
        if (err?.code === '42P01') return { rows: [] };
        throw err;
      }),
  ]);

  const enrichedVariants = variants.map((v) => {
    const variantItems = items.filter((it) => Number(it.variant_id) === Number(v.id));
    const defaultItem = variantItems.find((it) => it.is_default) || variantItems[0] || null;
    return {
      ...v,
      items: variantItems,
      sku: defaultItem?.sku || v.variant_code || null,
      size_id: defaultItem?.size_id ? Number(defaultItem.size_id) : null,
      size_name: defaultItem?.size_name || null,
      size_code: defaultItem?.size_code || null,
      size_group_id: defaultItem?.size_group_id ? Number(defaultItem.size_group_id) : null,
      size_group_name: defaultItem?.size_group_name || null,
      unit_id: defaultItem?.unit_id ? Number(defaultItem.unit_id) : null,
      unit_name: defaultItem?.unit_name || null,
      unit_code: defaultItem?.unit_code || null,
      track_stock: defaultItem ? Boolean(defaultItem.track_stock) : true,
      allow_negative_stock: defaultItem ? Boolean(defaultItem.allow_negative_stock) : false,
    };
  });

  return {
    product,
    variants: enrichedVariants,
    items,
    barcodes,
    images,
    prices,
    taxes,
    stockBalances: stockRes.rows,
  };
};

export const insertVariant = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_variants (
      company_id, product_id, variant_code, variant_name,
      color_id, material_id, model_no, style_code,
      is_default, is_active, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
    ) RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_code || null,
    data.variant_name || null,
    data.color_id || null,
    data.material_id || null,
    data.model_no || null,
    data.style_code || null,
    data.is_default !== undefined ? data.is_default : false,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export const insertBarcode = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_barcodes (
      company_id, product_id, variant_id, variant_item_id, barcode, barcode_type, is_primary, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_id,
    data.variant_item_id,
    data.barcode,
    data.barcode_type || 'INTERNAL',
    data.is_primary !== undefined ? data.is_primary : true,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export const existsBarcode = async (companyId, barcode, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = `
    SELECT 1 FROM product_barcodes 
    WHERE company_id = $1 AND barcode = $2
  `;
  const values = [companyId, barcode];
  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }
  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const insertImage = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_images (
      company_id, product_id, variant_id, image_url, image_key, original_file_name, mime_type, file_size, width, height, alt_text, display_order, is_primary, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_id || null,
    data.image_url,
    data.image_key || null,
    data.original_file_name || null,
    data.mime_type || null,
    data.file_size || null,
    data.width || null,
    data.height || null,
    data.alt_text || null,
    data.display_order || 0,
    data.is_primary !== undefined ? data.is_primary : false,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export const insertPrice = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_prices (
      company_id, product_id, variant_id, variant_item_id, price_type, purchase_price, cost_price, mrp, selling_price, min_selling_price, currency_code, effective_from, effective_to, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12, CURRENT_TIMESTAMP), $13, $14, $15)
    RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_id,
    data.variant_item_id,
    data.price_type || 'RETAIL',
    data.purchase_price !== undefined ? data.purchase_price : null,
    data.cost_price !== undefined ? data.cost_price : null,
    data.mrp !== undefined ? data.mrp : null,
    data.selling_price !== undefined ? data.selling_price : null,
    data.min_selling_price !== undefined ? data.min_selling_price : null,
    data.currency_code || 'INR',
    data.effective_from || null,
    data.effective_to || null,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export const insertTax = async (data, client = null) => {
  const db = client || getPool();
  const query = `
    INSERT INTO product_taxes (
      company_id, product_id, variant_id, tax_id, is_primary, effective_from, effective_to, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, COALESCE($6, CURRENT_TIMESTAMP), $7, $8, $9)
    RETURNING *
  `;
  const values = [
    data.company_id,
    data.product_id,
    data.variant_id || null,
    data.tax_id,
    data.is_primary !== undefined ? data.is_primary : true,
    data.effective_from || null,
    data.effective_to || null,
    data.is_active !== undefined ? data.is_active : true,
    data.created_by || null,
  ];
  const result = await db.query(query, values);
  return result.rows[0];
};

export default {
  findAll,
  findById,
  findByCode,
  findByName,
  existsByCode,
  existsByName,
  countVariants,
  findNextSequenceForPrefix,
  create,
  update,
  updateStatus,
  deleteById,
  findVariantsByProductId,
  findVariantById,
  findVariantItemsByProductId,
  findVariantItemsByVariantId,
  findVariantItemById,
  existsItemBySku,
  insertVariantItem,
  updateVariantItem,
  deleteVariantItem,
  findBarcodesByProductId,
  existsBarcode,
  findImagesByProductId,
  findPricesByProductId,
  findTaxesByProductId,
  findFullProductById,
  insertVariant,
  insertBarcode,
  insertImage,
  insertPrice,
  insertTax,
};
