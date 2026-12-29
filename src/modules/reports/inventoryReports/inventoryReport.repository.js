import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/reports.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const buildInventoryScope = (filters = {}, startIdx = 1, locAlias = 'sl', pAlias = 'p') => {
  const conds = [];
  const vals = [];
  let idx = startIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`${pAlias}.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    conds.push(`${locAlias}.branch_id = $${idx++}`);
    vals.push(filters.branch_id);
  }
  if (filters.stock_location_id) {
    conds.push(`${locAlias}.id = $${idx++}`);
    vals.push(filters.stock_location_id);
  }
  if (filters.category_id) {
    conds.push(`${pAlias}.category_id = $${idx++}`);
    vals.push(filters.category_id);
  }
  if (filters.brand_id) {
    conds.push(`${pAlias}.brand_id = $${idx++}`);
    vals.push(filters.brand_id);
  }
  if (filters.product_id) {
    conds.push(`${pAlias}.id = $${idx++}`);
    vals.push(filters.product_id);
  }

  return { conds, vals, nextIdx: idx };
};

export const fetchCurrentStockReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { conds, vals, nextIdx } = buildInventoryScope(filters, 1);
  let idx = nextIdx;

  if (!filters.include_zero) {
    conds.push(`(sb.quantity_on_hand <> 0 OR sb.quantity_reserved > 0)`);
  }
  if (filters.search) {
    conds.push(`(
      p.product_name ILIKE $${idx}
      OR p.product_code ILIKE $${idx}
      OR COALESCE(pv.variant_name, '') ILIKE $${idx}
      OR COALESCE(pv.variant_code, '') ILIKE $${idx}
      OR COALESCE(pvi_sku.sku, '') ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
    )`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const baseJoins = `
    FROM stock_balances sb
    JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
    JOIN branches b ON b.company_id = sl.company_id AND b.id = sl.branch_id
    JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
    JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
    LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
    LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
    LEFT JOIN LATERAL (
      SELECT pvi.sku
      FROM product_variant_items pvi
      WHERE pvi.company_id = pv.company_id AND pvi.variant_id = pv.id
      ORDER BY pvi.is_default DESC, pvi.id ASC
      LIMIT 1
    ) pvi_sku ON TRUE
    ${whereSql}
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_records,
          COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS total_on_hand,
          COALESCE(SUM(sb.quantity_reserved), 0)::NUMERIC(18,3) AS total_reserved,
          COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS total_available,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS total_stock_value
        ${baseJoins}
      `,
      vals
    ),
    client.query(
      `
        SELECT
          sb.id AS stock_balance_id,
          sl.id AS stock_location_id,
          sl.location_code,
          sl.location_name,
          sl.location_type,
          b.id AS branch_id,
          b.branch_name,
          p.id AS product_id,
          p.product_code,
          p.product_name,
          pv.id AS variant_id,
          pv.variant_code,
          pv.variant_name,
          COALESCE(pvi_sku.sku, pv.variant_code, p.product_code) AS sku,
          c.category_name,
          br.brand_name,
          sb.quantity_on_hand,
          sb.quantity_reserved,
          sb.available_quantity,
          sb.average_cost,
          (sb.quantity_on_hand * sb.average_cost)::NUMERIC(18,2) AS stock_value,
          sb.updated_at
        ${baseJoins}
        ORDER BY stock_value DESC, p.product_name ASC, pv.id ASC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_records || 0), summary };
};

export const fetchStockMovementReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const needsTimezone = Boolean(filters.from_date || filters.to_date);
  const conds = [];
  const vals = needsTimezone ? [filters.timezone] : [];
  let idx = needsTimezone ? 2 : 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`sm.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    conds.push(`sm.branch_id = $${idx++}`);
    vals.push(filters.branch_id);
  }
  if (filters.stock_location_id) {
    conds.push(`sm.stock_location_id = $${idx++}`);
    vals.push(filters.stock_location_id);
  }
  if (filters.product_id) {
    conds.push(`sm.product_id = $${idx++}`);
    vals.push(filters.product_id);
  }
  if (filters.variant_id) {
    conds.push(`sm.variant_id = $${idx++}`);
    vals.push(filters.variant_id);
  }
  if (filters.movement_type) {
    conds.push(`sm.movement_type = $${idx++}`);
    vals.push(filters.movement_type);
  }
  if (filters.from_date) {
    conds.push(`(sm.movement_date AT TIME ZONE $1)::DATE >= $${idx++}::DATE`);
    vals.push(filters.from_date);
  }
  if (filters.to_date) {
    conds.push(`(sm.movement_date AT TIME ZONE $1)::DATE <= $${idx++}::DATE`);
    vals.push(filters.to_date);
  }
  if (filters.search) {
    conds.push(`(
      sm.movement_number ILIKE $${idx}
      OR p.product_name ILIKE $${idx}
      OR p.product_code ILIKE $${idx}
      OR COALESCE(pv.variant_name, '') ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
    )`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const baseFrom = `
    FROM stock_movements sm
    JOIN stock_locations sl ON sl.company_id = sm.company_id AND sl.id = sm.stock_location_id
    JOIN branches b ON b.company_id = sm.company_id AND b.id = sm.branch_id
    JOIN products p ON p.company_id = sm.company_id AND p.id = sm.product_id
    JOIN product_variants pv ON pv.company_id = sm.company_id AND pv.id = sm.variant_id
    ${whereSql}
  `;

  const [summaryRes, byTypeRes, rowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_movements,
          COALESCE(SUM(sm.quantity_in), 0)::NUMERIC(18,3) AS total_quantity_in,
          COALESCE(SUM(sm.quantity_out), 0)::NUMERIC(18,3) AS total_quantity_out,
          (COALESCE(SUM(sm.quantity_in), 0) - COALESCE(SUM(sm.quantity_out), 0))::NUMERIC(18,3) AS net_quantity_change,
          COALESCE(SUM(sm.quantity_in * sm.unit_cost), 0)::NUMERIC(18,2) AS total_in_value,
          COALESCE(SUM(sm.quantity_out * sm.unit_cost), 0)::NUMERIC(18,2) AS total_out_value
        ${baseFrom}
      `,
      vals
    ),
    client.query(
      `
        SELECT
          sm.movement_type,
          COUNT(*)::INT AS count,
          COALESCE(SUM(sm.quantity_in), 0)::NUMERIC(18,3) AS quantity_in,
          COALESCE(SUM(sm.quantity_out), 0)::NUMERIC(18,3) AS quantity_out
        ${baseFrom}
        GROUP BY sm.movement_type
        ORDER BY count DESC
      `,
      vals
    ),
    client.query(
      `
        SELECT
          sm.*,
          b.branch_name,
          sl.location_name,
          p.product_code,
          p.product_name,
          pv.variant_code,
          pv.variant_name
        ${baseFrom}
        ORDER BY sm.movement_date DESC, sm.id DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return {
    rows: rowsRes.rows,
    byType: byTypeRes.rows,
    total: Number(summary.total_movements || 0),
    summary,
  };
};

export const fetchStockValuationReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { conds, vals, nextIdx } = buildInventoryScope(filters, 1);
  let idx = nextIdx;
  conds.push(`sb.quantity_on_hand > 0`);

  if (filters.search) {
    conds.push(`(
      p.product_name ILIKE $${idx}
      OR p.product_code ILIKE $${idx}
      OR COALESCE(c.category_name, '') ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
    )`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const groupBy = filters.group_by || 'product';

  let groupCols = `base_rows.product_id AS group_id, base_rows.product_code AS group_code, base_rows.product_name AS group_name, base_rows.category_name, base_rows.brand_name`;
  let groupByClause = `base_rows.product_id, base_rows.product_code, base_rows.product_name, base_rows.category_name, base_rows.brand_name`;
  if (groupBy === 'category') {
    groupCols = `base_rows.category_id AS group_id, base_rows.category_code AS group_code, base_rows.category_name AS group_name`;
    groupByClause = `base_rows.category_id, base_rows.category_code, base_rows.category_name`;
  } else if (groupBy === 'location') {
    groupCols = `base_rows.stock_location_id AS group_id, base_rows.location_code AS group_code, base_rows.location_name AS group_name, base_rows.branch_name`;
    groupByClause = `base_rows.stock_location_id, base_rows.location_code, base_rows.location_name, base_rows.branch_name`;
  } else if (groupBy === 'variant') {
    groupCols = `base_rows.variant_id AS group_id, COALESCE(base_rows.variant_code, base_rows.product_code) AS group_code, CONCAT(base_rows.product_name, COALESCE(' - ' || base_rows.variant_name, '')) AS group_name, base_rows.category_name, base_rows.brand_name`;
    groupByClause = `base_rows.variant_id, base_rows.variant_code, base_rows.product_code, base_rows.product_name, base_rows.variant_name, base_rows.category_name, base_rows.brand_name`;
  }

  const baseCte = `
    WITH base_rows AS (
      SELECT
        sb.*,
        sl.location_code,
        sl.location_name,
        b.branch_name,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name,
        c.id AS category_id,
        c.category_code,
        c.category_name,
        br.brand_name,
        COALESCE(rp.selling_price, rp.mrp, sb.average_cost)::NUMERIC(18,2) AS retail_price
      FROM stock_balances sb
      JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
      JOIN branches b ON b.company_id = sl.company_id AND b.id = sl.branch_id
      JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
      JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN LATERAL (
        SELECT pp.selling_price, pp.mrp
        FROM product_prices pp
        WHERE pp.company_id = sb.company_id
          AND pp.variant_id = sb.variant_id
          AND pp.price_type = 'RETAIL'
          AND pp.is_active = TRUE
          AND (pp.effective_to IS NULL OR pp.effective_to >= NOW())
        ORDER BY pp.effective_from DESC, pp.id DESC
        LIMIT 1
      ) rp ON TRUE
      ${whereSql}
    ),
    grouped AS (
      SELECT
        ${groupCols},
        COUNT(DISTINCT base_rows.variant_id)::INT AS variant_count,
        COALESCE(SUM(base_rows.quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
        COALESCE(SUM(base_rows.quantity_reserved), 0)::NUMERIC(18,3) AS quantity_reserved,
        COALESCE(SUM(base_rows.available_quantity), 0)::NUMERIC(18,3) AS available_quantity,
        COALESCE(SUM(base_rows.quantity_on_hand * base_rows.average_cost), 0)::NUMERIC(18,2) AS cost_value,
        COALESCE(SUM(base_rows.quantity_on_hand * base_rows.retail_price), 0)::NUMERIC(18,2) AS retail_value
      FROM base_rows
      GROUP BY ${groupByClause}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          COUNT(*)::INT AS total_groups,
          COALESCE(SUM(quantity_on_hand), 0)::NUMERIC(18,3) AS total_on_hand,
          COALESCE(SUM(quantity_reserved), 0)::NUMERIC(18,3) AS total_reserved,
          COALESCE(SUM(available_quantity), 0)::NUMERIC(18,3) AS total_available,
          COALESCE(SUM(cost_value), 0)::NUMERIC(18,2) AS total_cost_value,
          COALESCE(SUM(retail_value), 0)::NUMERIC(18,2) AS total_retail_value
        FROM grouped
      `,
      vals
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM grouped
        ORDER BY cost_value DESC, quantity_on_hand DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_groups || 0), summary, groupBy };
};

export const fetchLowStockReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const threshold = Number(filters.threshold ?? 10);
  const conds = [`p.track_stock = TRUE`, `p.is_active = TRUE`, `pv.is_active = TRUE`];
  const vals = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`p.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.category_id) {
    conds.push(`p.category_id = $${idx++}`);
    vals.push(filters.category_id);
  }
  if (filters.brand_id) {
    conds.push(`p.brand_id = $${idx++}`);
    vals.push(filters.brand_id);
  }
  if (filters.search) {
    conds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx} OR COALESCE(pv.variant_name, '') ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const branchJoinCond = filters.branch_id
    ? `AND sl.branch_id = $${idx++}`
    : '';
  if (filters.branch_id) vals.push(filters.branch_id);

  const locJoinCond = filters.stock_location_id
    ? `AND sb.stock_location_id = $${idx++}`
    : '';
  if (filters.stock_location_id) vals.push(filters.stock_location_id);

  const threshParamIdx = idx++;
  vals.push(threshold);

  const baseCte = `
    WITH agg AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        pv.id AS variant_id,
        pv.variant_code,
        pv.variant_name,
        c.category_name,
        br.brand_name,
        COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
        COALESCE(SUM(sb.quantity_reserved), 0)::NUMERIC(18,3) AS quantity_reserved,
        COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_quantity,
        COALESCE(MAX(sb.average_cost), 0)::NUMERIC(18,2) AS average_cost
      FROM product_variants pv
      JOIN products p ON p.company_id = pv.company_id AND p.id = pv.product_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN stock_balances sb
        ON sb.company_id = pv.company_id
       AND sb.variant_id = pv.id
       ${locJoinCond}
      LEFT JOIN stock_locations sl
        ON sl.company_id = sb.company_id
       AND sl.id = sb.stock_location_id
       ${branchJoinCond}
      WHERE ${conds.join(' AND ')}
        ${filters.branch_id ? `AND (sb.id IS NULL OR sl.id IS NOT NULL)` : ''}
      GROUP BY p.id, p.product_code, p.product_name, pv.id, pv.variant_code, pv.variant_name, c.category_name, br.brand_name
      HAVING COALESCE(SUM(sb.available_quantity), 0) <= $${threshParamIdx}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          COUNT(*)::INT AS total_low_stock_variants,
          COUNT(*) FILTER (WHERE available_quantity <= 0)::INT AS out_of_stock_count,
          COUNT(*) FILTER (WHERE available_quantity > 0)::INT AS low_stock_count
        FROM agg
      `,
      vals
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM agg
        ORDER BY available_quantity ASC, product_name ASC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return {
    rows: rowsRes.rows,
    total: Number(summary.total_low_stock_variants || 0),
    summary: { ...summary, threshold },
  };
};

export const fetchDeadStockReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const deadDays = Number(filters.dead_days || filters.days || 90);
  const scoped = buildInventoryScope(filters, 5);
  let pIdx = scoped.nextIdx;
  const searchConds = [...scoped.conds];
  const searchVals = [...scoped.vals];
  if (filters.search) {
    searchConds.push(`(p.product_name ILIKE $${pIdx} OR p.product_code ILIKE $${pIdx} OR COALESCE(pv.variant_name, '') ILIKE $${pIdx})`);
    searchVals.push(`%${filters.search}%`);
    pIdx++;
  }
  const scopeSql = searchConds.length ? `AND ${searchConds.join(' AND ')}` : '';
  const queryParams = [filters.timezone, filters.from_date, filters.to_date, deadDays, ...searchVals];

  const baseCte = `
    WITH bounds AS (
      SELECT
        COALESCE($2::DATE, ((NOW() AT TIME ZONE $1)::DATE - ($4::INT - 1))) AS start_d,
        COALESCE($3::DATE, (NOW() AT TIME ZONE $1)::DATE) AS end_d
    ),
    recent_sales AS (
      SELECT DISTINCT si.variant_id
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      CROSS JOIN bounds
      WHERE s.status IN ${FINALIZED_SQL}
        AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN bounds.start_d AND bounds.end_d
    ),
    last_sale_map AS (
      SELECT
        si.variant_id,
        MAX((s.sale_date AT TIME ZONE $1)::DATE) AS last_sale_date
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      WHERE s.status IN ${FINALIZED_SQL}
      GROUP BY si.variant_id
    ),
    dead_rows AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        pv.id AS variant_id,
        pv.variant_code,
        pv.variant_name,
        c.category_name,
        br.brand_name,
        COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
        COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_quantity,
        COALESCE(AVG(sb.average_cost), 0)::NUMERIC(18,2) AS average_cost,
        COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS tied_up_capital,
        lsm.last_sale_date
      FROM stock_balances sb
      JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
      JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
      JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN last_sale_map lsm ON lsm.variant_id = pv.id
      WHERE sb.quantity_on_hand > 0
        AND NOT EXISTS (SELECT 1 FROM recent_sales rs WHERE rs.variant_id = pv.id)
        ${scopeSql}
      GROUP BY p.id, p.product_code, p.product_name, pv.id, pv.variant_code, pv.variant_name, c.category_name, br.brand_name, lsm.last_sale_date
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          COUNT(*)::INT AS total_dead_variants,
          COALESCE(SUM(quantity_on_hand), 0)::NUMERIC(18,3) AS total_dead_quantity,
          COALESCE(SUM(tied_up_capital), 0)::NUMERIC(18,2) AS total_tied_up_capital
        FROM dead_rows
      `,
      queryParams
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM dead_rows
        ORDER BY tied_up_capital DESC, quantity_on_hand DESC
        LIMIT $${pIdx} OFFSET $${pIdx + 1}
      `,
      [...queryParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return {
    rows: rowsRes.rows,
    total: Number(summary.total_dead_variants || 0),
    summary: { ...summary, lookback_days: deadDays },
  };
};

export const fetchProductVelocityReport = async (
  filters = {},
  mode = 'fast',
  db = null
) => {
  const client = db || getPool();
  const days = Number(filters.days || 30);
  const { conds, vals, nextIdx } = buildInventoryScope(filters, 5, 'sl_filter', 'p');
  // Actually for products query we filter p.company_id, p.category_id, p.brand_id directly (no sl_filter required)
  void conds;
  void vals;
  void nextIdx;

  const pConds = [`p.is_active = TRUE`];
  const pVals = [filters.timezone, filters.from_date, filters.to_date, days];
  let idx = 5;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    pConds.push(`p.company_id = $${idx++}`);
    pVals.push(filters.company_id);
  }
  if (filters.category_id) {
    pConds.push(`p.category_id = $${idx++}`);
    pVals.push(filters.category_id);
  }
  if (filters.brand_id) {
    pConds.push(`p.brand_id = $${idx++}`);
    pVals.push(filters.brand_id);
  }
  if (filters.search) {
    pConds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx})`);
    pVals.push(`%${filters.search}%`);
    idx++;
  }

  const branchSalesSql = filters.branch_id
    ? `AND s.branch_id = $${idx++}`
    : '';
  if (filters.branch_id) pVals.push(filters.branch_id);

  const havingSql =
    mode === 'fast'
      ? `HAVING COALESCE(SUM(sa.qty_sold), 0) > 0`
      : filters.include_zero_sales === false
        ? `HAVING COALESCE(MAX(sb_agg.on_hand), 0) > 0 AND COALESCE(SUM(sa.qty_sold), 0) > 0 AND COALESCE(SUM(sa.qty_sold), 0) <= ${Number(filters.slow_threshold ?? 5)}`
        : `HAVING COALESCE(MAX(sb_agg.on_hand), 0) > 0 AND COALESCE(SUM(sa.qty_sold), 0) <= ${Number(filters.slow_threshold ?? 5)}`;

  const orderSql =
    mode === 'fast'
      ? `ORDER BY quantity_sold DESC, total_revenue DESC`
      : `ORDER BY quantity_sold ASC, current_stock_value DESC`;

  const baseCte = `
    WITH bounds AS (
      SELECT
        COALESCE($2::DATE, ((NOW() AT TIME ZONE $1)::DATE - ($4::INT - 1))) AS start_d,
        COALESCE($3::DATE, (NOW() AT TIME ZONE $1)::DATE) AS end_d
    ),
    sales_agg AS (
      SELECT
        si.product_id,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS qty_sold,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS revenue
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      CROSS JOIN bounds
      WHERE s.status IN ${FINALIZED_SQL}
        AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN bounds.start_d AND bounds.end_d
        ${branchSalesSql}
      GROUP BY si.product_id
    ),
    stock_agg AS (
      SELECT
        sb.product_id,
        COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS on_hand,
        COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available,
        COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS stock_val
      FROM stock_balances sb
      GROUP BY sb.product_id
    ),
    combined AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        c.category_name,
        br.brand_name,
        COALESCE(SUM(sa.invoice_count), 0)::INT AS invoice_count,
        COALESCE(SUM(sa.qty_sold), 0)::NUMERIC(18,3) AS quantity_sold,
        COALESCE(SUM(sa.revenue), 0)::NUMERIC(18,2) AS total_revenue,
        COALESCE(MAX(sb_agg.on_hand), 0)::NUMERIC(18,3) AS current_on_hand,
        COALESCE(MAX(sb_agg.available), 0)::NUMERIC(18,3) AS current_available,
        COALESCE(MAX(sb_agg.stock_val), 0)::NUMERIC(18,2) AS current_stock_value
      FROM products p
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN sales_agg sa ON sa.product_id = p.id
      LEFT JOIN stock_agg sb_agg ON sb_agg.product_id = p.id
      WHERE ${pConds.join(' AND ')}
      GROUP BY p.id, p.product_code, p.product_name, c.category_name, br.brand_name
      ${havingSql}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          COUNT(*)::INT AS total_products,
          COALESCE(SUM(quantity_sold), 0)::NUMERIC(18,3) AS total_quantity_sold,
          COALESCE(SUM(total_revenue), 0)::NUMERIC(18,2) AS total_revenue,
          COALESCE(SUM(current_stock_value), 0)::NUMERIC(18,2) AS total_stock_value
        FROM combined
      `,
      pVals
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM combined
        ${orderSql}
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...pVals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return {
    rows: rowsRes.rows,
    total: Number(summary.total_products || 0),
    summary: { ...summary, period_days: days, mode },
  };
};
