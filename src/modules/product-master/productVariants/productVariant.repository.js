import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const BASE_VARIANT_SELECT = `
  SELECT 
    pv.*,
    c.company_name,
    c.company_code,
    p.product_code,
    p.product_name,
    p.default_unit_id,
    def_item.id AS default_item_id,
    COALESCE(def_item.sku, pv.variant_code) AS sku,
    def_item.size_group_id,
    def_item.size_id,
    COALESCE(def_item.unit_id, p.default_unit_id) AS unit_id,
    COALESCE(def_item.track_stock, p.track_stock, TRUE) AS track_stock,
    COALESCE(def_item.allow_negative_stock, p.allow_negative_stock, FALSE) AS allow_negative_stock,
    sg.size_group_name,
    sg.size_group_code,
    s.size_name,
    s.size_code,
    col.color_name,
    col.color_code,
    col.hex_code AS color_hex_code,
    m.material_name,
    m.material_code,
    u.unit_name,
    u.unit_code,
    u.unit_code AS unit_symbol,
    (
      SELECT COUNT(*)::int
      FROM product_variant_items pvi_cnt
      WHERE pvi_cnt.variant_id = pv.id
    ) AS items_count,
    (
      SELECT COALESCE(
        json_agg(
          json_build_object(
            'id', pvi_all.id,
            'sku', pvi_all.sku,
            'size_group_id', pvi_all.size_group_id,
            'size_id', pvi_all.size_id,
            'size_name', s_all.size_name,
            'size_code', s_all.size_code,
            'unit_id', pvi_all.unit_id,
            'unit_name', u_all.unit_name,
            'unit_code', u_all.unit_code,
            'is_default', pvi_all.is_default,
            'is_active', pvi_all.is_active
          )
          ORDER BY pvi_all.is_default DESC, pvi_all.id ASC
        ),
        '[]'::json
      )
      FROM product_variant_items pvi_all
      LEFT JOIN sizes s_all ON s_all.id = pvi_all.size_id
      LEFT JOIN units u_all ON u_all.id = pvi_all.unit_id
      WHERE pvi_all.variant_id = pv.id
    ) AS sizes_summary,
    (
      SELECT pi.image_url
      FROM product_images pi
      WHERE pi.product_id = pv.product_id
        AND (pi.variant_id = pv.id OR pi.variant_id IS NULL)
        AND pi.is_active = TRUE
      ORDER BY (CASE WHEN pi.variant_id = pv.id THEN 0 ELSE 1 END) ASC, pi.is_primary DESC, pi.display_order ASC, pi.id ASC
      LIMIT 1
    ) AS default_image,
    (
      SELECT COUNT(*)::int
      FROM product_images pi_cnt
      WHERE pi_cnt.variant_id = pv.id AND pi_cnt.is_active = TRUE
    ) AS images_count,
    (
      SELECT pb.barcode
      FROM product_barcodes pb
      WHERE pb.variant_id = pv.id AND pb.is_active = TRUE
      ORDER BY pb.is_primary DESC, pb.id ASC
      LIMIT 1
    ) AS primary_barcode,
    (
      SELECT pb.barcode_type
      FROM product_barcodes pb
      WHERE pb.variant_id = pv.id AND pb.is_active = TRUE
      ORDER BY pb.is_primary DESC, pb.id ASC
      LIMIT 1
    ) AS primary_barcode_type,
    (
      SELECT COUNT(*)::int
      FROM product_barcodes pb
      WHERE pb.variant_id = pv.id
    ) AS barcode_count,
    (
      SELECT pp.selling_price
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.price_type = 'RETAIL' AND pp.is_active = TRUE
      ORDER BY pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_retail_price,
    (
      SELECT pp.selling_price
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.price_type = 'WHOLESALE' AND pp.is_active = TRUE
      ORDER BY pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_wholesale_price,
    (
      SELECT pp.mrp
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.is_active = TRUE
      ORDER BY (CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END), pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_mrp,
    (
      SELECT pp.purchase_price
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.is_active = TRUE
      ORDER BY (CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END), pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_purchase_price,
    (
      SELECT pp.cost_price
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.is_active = TRUE
      ORDER BY (CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END), pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_cost_price,
    (
      SELECT pp.min_selling_price
      FROM product_prices pp
      WHERE pp.variant_id = pv.id AND pp.is_active = TRUE
      ORDER BY (CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END), pp.effective_from DESC, pp.id DESC
      LIMIT 1
    ) AS active_min_selling_price,
    (
      SELECT COUNT(*)::int
      FROM product_prices pp
      WHERE pp.variant_id = pv.id
    ) AS price_count,
    (
      SELECT pt.tax_id
      FROM product_taxes pt
      WHERE pt.product_id = pv.product_id AND (pt.variant_id = pv.id OR pt.variant_id IS NULL) AND pt.is_active = TRUE
      ORDER BY (CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END), pt.is_primary DESC, pt.id ASC
      LIMIT 1
    ) AS primary_tax_id,
    (
      SELECT t.tax_name
      FROM product_taxes pt
      JOIN taxes t ON t.id = pt.tax_id
      WHERE pt.product_id = pv.product_id AND (pt.variant_id = pv.id OR pt.variant_id IS NULL) AND pt.is_active = TRUE
      ORDER BY (CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END), pt.is_primary DESC, pt.id ASC
      LIMIT 1
    ) AS primary_tax_name,
    (
      SELECT t.rate
      FROM product_taxes pt
      JOIN taxes t ON t.id = pt.tax_id
      WHERE pt.product_id = pv.product_id AND (pt.variant_id = pv.id OR pt.variant_id IS NULL) AND pt.is_active = TRUE
      ORDER BY (CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END), pt.is_primary DESC, pt.id ASC
      LIMIT 1
    ) AS primary_tax_rate,
    stk.stock_on_hand,
    stk.stock_reserved,
    stk.stock_available,
    stk.sellable_stock,
    stk.damaged_stock,
    stk.stock_locations_count
  FROM product_variants pv
  JOIN companies c ON pv.company_id = c.id
  JOIN products p ON pv.product_id = p.id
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
  LEFT JOIN LATERAL (
    SELECT *
    FROM product_variant_items pvi
    WHERE pvi.variant_id = pv.id
    ORDER BY pvi.is_default DESC, pvi.id ASC
    LIMIT 1
  ) def_item ON TRUE
  LEFT JOIN size_groups sg ON def_item.size_group_id = sg.id
  LEFT JOIN sizes s ON def_item.size_id = s.id
  LEFT JOIN colors col ON pv.color_id = col.id
  LEFT JOIN materials m ON pv.material_id = m.id
  LEFT JOIN units u ON COALESCE(def_item.unit_id, p.default_unit_id) = u.id
`;

/**
 * Find paginated list of product variants with filters
 */
export const findAll = async ({
  limit = 10,
  offset = 0,
  search,
  companyId,
  productId,
  sizeGroupId,
  sizeId,
  colorId,
  materialId,
  unitId,
  isDefault,
  trackStock,
  allowNegativeStock,
  isActive,
  hasBarcode,
  hasPrice,
  stockStatus,
  sortBy = 'id',
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (companyId !== undefined && companyId !== null) {
    conditions.push(`pv.company_id = $${paramIndex++}`);
    values.push(companyId);
  }

  if (productId !== undefined && productId !== null) {
    conditions.push(`pv.product_id = $${paramIndex++}`);
    values.push(productId);
  }

  if (sizeGroupId !== undefined && sizeGroupId !== null) {
    conditions.push(
      `EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.size_group_id = $${paramIndex++})`
    );
    values.push(sizeGroupId);
  }

  if (sizeId !== undefined && sizeId !== null) {
    conditions.push(
      `EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.size_id = $${paramIndex++})`
    );
    values.push(sizeId);
  }

  if (colorId !== undefined && colorId !== null) {
    conditions.push(`pv.color_id = $${paramIndex++}`);
    values.push(colorId);
  }

  if (materialId !== undefined && materialId !== null) {
    conditions.push(`pv.material_id = $${paramIndex++}`);
    values.push(materialId);
  }

  if (unitId !== undefined && unitId !== null) {
    conditions.push(
      `EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.unit_id = $${paramIndex++})`
    );
    values.push(unitId);
  }

  if (isDefault !== undefined && isDefault !== null) {
    conditions.push(`pv.is_default = $${paramIndex++}`);
    values.push(isDefault);
  }

  if (trackStock !== undefined && trackStock !== null) {
    conditions.push(
      `EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.track_stock = $${paramIndex++})`
    );
    values.push(trackStock);
  }

  if (allowNegativeStock !== undefined && allowNegativeStock !== null) {
    conditions.push(
      `EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.allow_negative_stock = $${paramIndex++})`
    );
    values.push(allowNegativeStock);
  }

  if (isActive !== undefined && isActive !== null) {
    conditions.push(`pv.is_active = $${paramIndex++}`);
    values.push(isActive);
  }

  if (hasBarcode === true) {
    conditions.push(`EXISTS (SELECT 1 FROM product_barcodes pb WHERE pb.variant_id = pv.id AND pb.is_active = TRUE)`);
  } else if (hasBarcode === false) {
    conditions.push(`NOT EXISTS (SELECT 1 FROM product_barcodes pb WHERE pb.variant_id = pv.id AND pb.is_active = TRUE)`);
  }

  if (hasPrice === true) {
    conditions.push(`EXISTS (SELECT 1 FROM product_prices pp WHERE pp.variant_id = pv.id AND pp.is_active = TRUE)`);
  } else if (hasPrice === false) {
    conditions.push(`NOT EXISTS (SELECT 1 FROM product_prices pp WHERE pp.variant_id = pv.id AND pp.is_active = TRUE)`);
  }

  if (stockStatus === 'in_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.variant_id = pv.id), 0) > 0`);
  } else if (stockStatus === 'low_stock') {
    conditions.push(`(
      COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.variant_id = pv.id), 0) > 0
      AND COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.variant_id = pv.id), 0) <= 10
    )`);
  } else if (stockStatus === 'out_of_stock') {
    conditions.push(`COALESCE((SELECT SUM(sb.available_quantity) FROM stock_balances sb WHERE sb.variant_id = pv.id), 0) <= 0`);
  }

  if (search) {
    conditions.push(
      `(pv.variant_name ILIKE $${paramIndex} OR pv.variant_code ILIKE $${paramIndex} OR pv.model_no ILIKE $${paramIndex} OR pv.style_code ILIKE $${paramIndex} OR p.product_name ILIKE $${paramIndex} OR p.product_code ILIKE $${paramIndex} OR col.color_name ILIKE $${paramIndex} OR m.material_name ILIKE $${paramIndex} OR EXISTS (SELECT 1 FROM product_variant_items pvi WHERE pvi.variant_id = pv.id AND pvi.sku ILIKE $${paramIndex}) OR EXISTS (SELECT 1 FROM product_barcodes pb WHERE pb.variant_id = pv.id AND pb.barcode ILIKE $${paramIndex}))`
    );
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const allowedSortColumns = {
    id: 'pv.id',
    sku: 'COALESCE(def_item.sku, pv.variant_code)',
    variant_code: 'pv.variant_code',
    variant_name: 'pv.variant_name',
    product_id: 'pv.product_id',
    color_id: 'pv.color_id',
    material_id: 'pv.material_id',
    selling_price: `(SELECT pp.selling_price FROM product_prices pp WHERE pp.variant_id = pv.id AND pp.is_active = TRUE ORDER BY CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END, pp.effective_from DESC LIMIT 1)`,
    mrp: `(SELECT pp.mrp FROM product_prices pp WHERE pp.variant_id = pv.id AND pp.is_active = TRUE ORDER BY CASE WHEN pp.price_type = 'RETAIL' THEN 0 ELSE 1 END, pp.effective_from DESC LIMIT 1)`,
    stock_available: `COALESCE(stk.stock_available, 0)`,
    stock_on_hand: `COALESCE(stk.stock_on_hand, 0)`,
    is_default: 'pv.is_default',
    is_active: 'pv.is_active',
    created_at: 'pv.created_at',
  };

  const orderColumn = allowedSortColumns[sortBy] || 'pv.id';
  const direction = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const countQuery = `
    SELECT COUNT(pv.id) AS total
    FROM product_variants pv
    JOIN companies c ON pv.company_id = c.id
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN colors col ON pv.color_id = col.id
    LEFT JOIN materials m ON pv.material_id = m.id
    ${whereClause}
  `;

  const dataQuery = `
    ${BASE_VARIANT_SELECT}
    ${whereClause}
    ORDER BY ${orderColumn} ${direction} NULLS LAST, pv.id DESC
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
 * Find single product variant by primary key ID
 */
export const findById = async (id, client = null) => {
  const runner = client || getPool();
  const query = `
    ${BASE_VARIANT_SELECT}
    WHERE pv.id = $1
  `;
  const result = await runner.query(query, [id]);
  return result.rows[0] || null;
};

/**
 * Find product variant by company ID and SKU (resolves via product_variant_items)
 */
export const findBySku = async (companyId, sku) => {
  const pool = getPool();
  const query = `
    SELECT variant_id
    FROM product_variant_items
    WHERE company_id = $1 AND LOWER(sku) = LOWER($2)
    LIMIT 1
  `;
  const res = await pool.query(query, [companyId, sku]);
  if (!res.rows[0]) return null;
  return findById(res.rows[0].variant_id);
};

/**
 * Find all product variants for a given product
 */
export const findByProductId = async (productId, { isActive = null } = {}) => {
  const pool = getPool();
  const conditions = ['pv.product_id = $1'];
  const values = [productId];

  if (isActive !== null && isActive !== undefined) {
    conditions.push('pv.is_active = $2');
    values.push(isActive);
  }

  const query = `
    ${BASE_VARIANT_SELECT}
    WHERE ${conditions.join(' AND ')}
    ORDER BY pv.is_default DESC, pv.id ASC
  `;
  const result = await pool.query(query, values);
  return result.rows;
};

/**
 * Fetch complete composite details for a variant (Items, Prices, Price History, Barcodes, Images, Taxes)
 */
export const findFullVariantById = async (id, client = null) => {
  const db = client || getPool();
  const variant = await findById(id, db);
  if (!variant) return null;

  const [itemsRes, barcodesRes, pricesRes, historyRes, imagesRes, taxesRes, stockRes] = await Promise.all([
    db.query(
      `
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
      LEFT JOIN size_groups sg ON pvi.size_group_id = sg.id
      LEFT JOIN sizes s ON pvi.size_id = s.id
      JOIN units u ON pvi.unit_id = u.id
      WHERE pvi.variant_id = $1
      ORDER BY pvi.is_default DESC, pvi.id ASC
      `,
      [id]
    ),
    db.query(
      `
      SELECT pb.*
      FROM product_barcodes pb
      WHERE pb.variant_id = $1
      ORDER BY pb.is_primary DESC, pb.id ASC
      `,
      [id]
    ),
    db.query(
      `
      SELECT
        pp.*,
        pvi.sku AS variant_sku,
        pvi.size_id,
        s.size_name,
        s.size_code,
        u.unit_name,
        u.unit_code,
        u_creator.username AS created_by_name,
        u_updater.username AS updated_by_name
      FROM product_prices pp
      LEFT JOIN product_variant_items pvi ON pp.variant_item_id = pvi.id
      LEFT JOIN sizes s ON pvi.size_id = s.id
      LEFT JOIN units u ON pvi.unit_id = u.id
      LEFT JOIN users u_creator ON pp.created_by = u_creator.id
      LEFT JOIN users u_updater ON pp.updated_by = u_updater.id
      WHERE pp.variant_id = $1
      ORDER BY pp.is_active DESC, pp.effective_from DESC, pp.id DESC
      `,
      [id]
    ),
    db.query(
      `
      SELECT
        pph.*,
        u.username AS changed_by_name
      FROM product_price_history pph
      LEFT JOIN users u ON pph.changed_by = u.id
      WHERE pph.variant_id = $1
      ORDER BY pph.changed_at DESC, pph.id DESC
      LIMIT 50
      `,
      [id]
    ).catch((err) => {
      if (err?.code === '42P01') return { rows: [] };
      throw err;
    }),
    db.query(
      `
      SELECT pi.*
      FROM product_images pi
      WHERE pi.variant_id = $1
      ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC
      `,
      [id]
    ),
    db.query(
      `
      SELECT
        pt.*,
        t.tax_code,
        t.tax_name,
        t.tax_type,
        t.rate,
        t.cgst_rate,
        t.sgst_rate,
        t.igst_rate,
        t.cess_rate,
        t.is_inclusive
      FROM product_taxes pt
      JOIN taxes t ON pt.tax_id = t.id
      WHERE pt.product_id = $1 AND (pt.variant_id = $2 OR pt.variant_id IS NULL)
      ORDER BY (CASE WHEN pt.variant_id = $2 THEN 0 ELSE 1 END) ASC, pt.is_primary DESC, pt.id ASC
      `,
      [variant.product_id, id]
    ),
    db.query(
      `
      SELECT
        sb.id,
        sb.stock_location_id,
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
      WHERE sb.variant_id = $1
      ORDER BY sl.is_default DESC, sb.available_quantity DESC, sl.location_name ASC
      `,
      [id]
    ).catch((err) => {
      if (err?.code === '42P01') return { rows: [] };
      throw err;
    }),
  ]);

  return {
    variant,
    items: itemsRes.rows,
    barcodes: barcodesRes.rows,
    prices: pricesRes.rows,
    priceHistory: historyRes.rows,
    images: imagesRes.rows,
    taxes: taxesRes.rows,
    stockBalances: stockRes.rows,
  };
};

/**
 * Check if SKU already exists for this company in product_variant_items
 */
export const existsBySku = async (companyId, sku, excludeItemId = null, client = null) => {
  const runner = client || getPool();
  let query = `
    SELECT 1 FROM product_variant_items 
    WHERE company_id = $1 AND LOWER(sku) = LOWER($2)
  `;
  const values = [companyId, sku];

  if (excludeItemId) {
    query += ' AND id <> $3';
    values.push(excludeItemId);
  }

  const result = await runner.query(query, values);
  return result.rowCount > 0;
};

/**
 * Count variants for a product
 */
export const countByProductId = async (productId, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    'SELECT COUNT(*)::int AS count FROM product_variants WHERE product_id = $1',
    [productId]
  );
  return res.rows[0]?.count || 0;
};

/**
 * Clear default flag for all variants of a product
 */
export const clearDefault = async (productId, client = null) => {
  const runner = client || getPool();
  const query = `
    UPDATE product_variants
    SET is_default = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE product_id = $1 AND is_default = TRUE
  `;
  await runner.query(query, [productId]);
};

/**
 * Count dependent price histories & prices referencing product variant
 */
export const countPriceHistories = async (variantId) => {
  const pool = getPool();
  try {
    const query = 'SELECT COUNT(*) AS count FROM product_price_history WHERE variant_id = $1';
    const result = await pool.query(query, [variantId]);
    return parseInt(result.rows[0]?.count || 0, 10);
  } catch (error) {
    if (error.code === '42P01') return 0;
    throw error;
  }
};

export const countPrices = async (variantId) => {
  const pool = getPool();
  const result = await pool.query('SELECT COUNT(*)::int AS count FROM product_prices WHERE variant_id = $1', [variantId]);
  return result.rows[0]?.count || 0;
};

/**
 * Create a new product variant record (strictly product_variants columns)
 */
export const create = async (data, client = null) => {
  const runner = client || getPool();
  const query = `
    INSERT INTO product_variants (
      company_id,
      product_id,
      variant_code,
      variant_name,
      color_id,
      material_id,
      model_no,
      style_code,
      is_default,
      is_active,
      created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
    )
    RETURNING id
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
    data.is_default !== undefined ? Boolean(data.is_default) : false,
    data.is_active !== undefined ? Boolean(data.is_active) : true,
    data.created_by || null,
  ];

  const result = await runner.query(query, values);
  return findById(result.rows[0].id, runner);
};

/**
 * Update an existing product variant record (strictly product_variants columns)
 */
export const update = async (id, data, client = null) => {
  const runner = client || getPool();
  const fields = [];
  const values = [];
  let paramIndex = 1;

  const updatableColumns = [
    'company_id',
    'product_id',
    'variant_code',
    'variant_name',
    'color_id',
    'material_id',
    'model_no',
    'style_code',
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
    return findById(id, runner);
  }

  fields.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id);

  const query = `
    UPDATE product_variants
    SET ${fields.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id
  `;

  const result = await runner.query(query, values);
  if (result.rowCount === 0) {
    return null;
  }

  return findById(id, runner);
};

/**
 * Update product variant active status
 */
export const updateStatus = async (id, isActive, updatedBy = null) => {
  const pool = getPool();
  const query = `
    UPDATE product_variants
    SET is_active = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $3
    RETURNING id
  `;
  const result = await pool.query(query, [isActive, updatedBy, id]);
  if (result.rowCount === 0) {
    return null;
  }
  return findById(id);
};

/**
 * Delete product variant and cleanup dependent child variant_items/barcodes/images/taxes cleanly
 */
export const deleteById = async (id, client = null) => {
  const runner = client || getPool();
  await runner.query('DELETE FROM product_barcodes WHERE variant_id = $1', [id]);
  await runner.query('DELETE FROM product_images WHERE variant_id = $1', [id]);
  await runner.query('DELETE FROM product_taxes WHERE variant_id = $1', [id]);
  await runner.query('DELETE FROM product_discounts WHERE variant_id = $1', [id]);
  await runner.query('DELETE FROM product_variant_items WHERE variant_id = $1', [id]);
  const query = 'DELETE FROM product_variants WHERE id = $1 RETURNING *';
  const result = await runner.query(query, [id]);
  return result.rows[0] || null;
};

export default {
  findAll,
  findById,
  findFullVariantById,
  findBySku,
  findByProductId,
  existsBySku,
  countByProductId,
  clearDefault,
  countPriceHistories,
  countPrices,
  create,
  update,
  updateStatus,
  deleteById,
};
