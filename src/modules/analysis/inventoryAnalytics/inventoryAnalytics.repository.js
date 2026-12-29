import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const buildInvScope = (filters, startIdx = 1) => {
  const conds = [];
  const vals = [];
  let idx = startIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`sb.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    conds.push(`sl.branch_id = $${idx++}`);
    vals.push(filters.branch_id);
  }
  if (filters.stock_location_id) {
    conds.push(`sb.stock_location_id = $${idx++}`);
    vals.push(filters.stock_location_id);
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

  return {
    conds,
    vals,
    nextIdx: idx,
    whereSql: conds.length ? `WHERE ${conds.join(' AND ')}` : '',
    andSql: conds.length ? `AND ${conds.join(' AND ')}` : '',
  };
};

export const fetchInventoryKpisAndHealth = async (filters = {}, db = null) => {
  const client = db || getPool();
  const threshold = Number(filters.threshold ?? 10);
  const invScope = buildInvScope(filters, 1);

  const { scopeSql: sScope, values: sVals } = buildScopeSql('s', filters, 4);
  const cogsParams = [filters.timezone, filters.from_date, filters.to_date, ...sVals];

  const invSaleConds = buildInvScope(filters, 4);
  const deadParams = [filters.timezone, filters.from_date, filters.to_date, ...invSaleConds.vals];

  const threshIdx = invScope.nextIdx;

  const [stockSummaryRes, healthRes, cogsRes, deadRes, categoryRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS stock_balance_rows,
          COUNT(DISTINCT sb.variant_id)::INT AS stocked_variants,
          COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS total_on_hand,
          COALESCE(SUM(sb.quantity_reserved), 0)::NUMERIC(18,3) AS total_reserved,
          COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS total_available,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS total_cost_value,
          COALESCE(SUM(sb.quantity_on_hand * COALESCE(rp.selling_price, rp.mrp, sb.average_cost)), 0)::NUMERIC(18,2) AS total_retail_value
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
        JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
        JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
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
        ${invScope.whereSql}
      `,
      invScope.vals
    ),
    client.query(
      `
        WITH variant_health AS (
          SELECT
            pv.id AS variant_id,
            COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_qty,
            COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS stock_value
          FROM stock_balances sb
          JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
          JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
          JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
          ${invScope.whereSql}
          GROUP BY pv.id
        ),
        bucketed AS (
          SELECT
            CASE
              WHEN available_qty <= 0 THEN 'out_of_stock'
              WHEN available_qty <= ($${threshIdx}::NUMERIC * 0.3) THEN 'critical'
              WHEN available_qty <= $${threshIdx}::NUMERIC THEN 'low_stock'
              WHEN available_qty > ($${threshIdx}::NUMERIC * 5) THEN 'overstocked'
              ELSE 'healthy'
            END AS health_bucket,
            stock_value,
            available_qty
          FROM variant_health
        )
        SELECT
          health_bucket,
          COUNT(*)::INT AS variant_count,
          COALESCE(SUM(available_qty), 0)::NUMERIC(18,3) AS quantity,
          COALESCE(SUM(stock_value), 0)::NUMERIC(18,2) AS stock_value
        FROM bucketed
        GROUP BY health_bucket
      `,
      [...invScope.vals, threshold]
    ),
    client.query(
      `
        SELECT
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS period_cogs,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS period_units_sold
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
      `,
      cogsParams
    ),
    client.query(
      `
        SELECT
          COUNT(DISTINCT sb.variant_id)::INT AS dead_variant_count,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS dead_stock_value
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
        JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
        JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
        WHERE sb.quantity_on_hand > 0
          ${invSaleConds.andSql}
          AND NOT EXISTS (
            SELECT 1
            FROM sales_items si
            JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
            WHERE s.company_id = sb.company_id
              AND si.variant_id = sb.variant_id
              AND s.status IN ${FINALIZED_SQL}
              AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
          )
      `,
      deadParams
    ),
    client.query(
      `
        SELECT
          c.id AS category_id,
          c.category_code,
          c.category_name,
          COUNT(DISTINCT sb.variant_id)::INT AS variant_count,
          COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
          COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_quantity,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS cost_value
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
        JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
        JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
        LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
        WHERE sb.quantity_on_hand > 0 ${invScope.andSql}
        GROUP BY c.id, c.category_code, c.category_name
        ORDER BY cost_value DESC
      `,
      invScope.vals
    ),
  ]);

  return {
    stockSummary: stockSummaryRes.rows[0] || {},
    healthBuckets: healthRes.rows,
    cogsSummary: cogsRes.rows[0] || {},
    deadSummary: deadRes.rows[0] || {},
    categoryAllocation: categoryRes.rows,
  };
};

export const fetchInventoryAgingAndLocations = async (filters = {}, db = null) => {
  const client = db || getPool();
  const invTzScope = buildInvScope(filters, 2);
  const invPlainScope = buildInvScope(filters, 1);

  const [agingRes, locationsRes] = await Promise.all([
    client.query(
      `
        WITH last_inbound AS (
          SELECT
            sm.company_id,
            sm.stock_location_id,
            sm.variant_id,
            MAX(sm.movement_date) AS last_in_date
          FROM stock_movements sm
          WHERE sm.movement_type IN ('purchase_receipt', 'opening_stock', 'transfer_in', 'adjustment_in')
          GROUP BY sm.company_id, sm.stock_location_id, sm.variant_id
        ),
        aged AS (
          SELECT
            GREATEST(
              0,
              ((NOW() AT TIME ZONE $1)::DATE - (COALESCE(li.last_in_date, sb.updated_at) AT TIME ZONE $1)::DATE)
            )::INT AS age_days,
            sb.quantity_on_hand,
            (sb.quantity_on_hand * sb.average_cost)::NUMERIC(18,2) AS cost_value
          FROM stock_balances sb
          JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
          JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
          JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
          LEFT JOIN last_inbound li
            ON li.company_id = sb.company_id
           AND li.stock_location_id = sb.stock_location_id
           AND li.variant_id = sb.variant_id
          WHERE sb.quantity_on_hand > 0 ${invTzScope.andSql}
        ),
        buckets AS (
          SELECT
            CASE
              WHEN age_days <= 30 THEN '0_30_DAYS'
              WHEN age_days <= 60 THEN '31_60_DAYS'
              WHEN age_days <= 90 THEN '61_90_DAYS'
              ELSE '90_PLUS_DAYS'
            END AS aging_bucket,
            quantity_on_hand,
            cost_value
          FROM aged
        )
        SELECT
          aging_bucket,
          COUNT(*)::INT AS balance_rows,
          COALESCE(SUM(quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
          COALESCE(SUM(cost_value), 0)::NUMERIC(18,2) AS cost_value
        FROM buckets
        GROUP BY aging_bucket
      `,
      [filters.timezone, ...invTzScope.vals]
    ),
    client.query(
      `
        SELECT
          sl.id AS stock_location_id,
          sl.location_code,
          sl.location_name,
          sl.location_type,
          b.id AS branch_id,
          b.branch_name,
          COUNT(DISTINCT sb.variant_id)::INT AS variant_count,
          COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS quantity_on_hand,
          COALESCE(SUM(sb.quantity_reserved), 0)::NUMERIC(18,3) AS quantity_reserved,
          COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_quantity,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS cost_value
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
        JOIN branches b ON b.company_id = sl.company_id AND b.id = sl.branch_id
        JOIN products p ON p.company_id = sb.company_id AND p.id = sb.product_id
        JOIN product_variants pv ON pv.company_id = sb.company_id AND pv.id = sb.variant_id
        ${invPlainScope.whereSql}
        GROUP BY sl.id, sl.location_code, sl.location_name, sl.location_type, b.id, b.branch_name
        ORDER BY cost_value DESC
      `,
      invPlainScope.vals
    ),
  ]);

  return {
    agingBuckets: agingRes.rows,
    locations: locationsRes.rows,
  };
};

export const fetchInventoryTurnoverItems = async (filters = {}, db = null) => {
  const client = db || getPool();
  const invConds = [];
  const pConds = [`p.track_stock = TRUE`, `p.is_active = TRUE`];
  const vals = [filters.timezone, filters.from_date, filters.to_date];
  let idx = 4;

  const { scopeSql: sScope, values: sVals, nextIdx } = buildScopeSql('s', filters, idx);
  vals.push(...sVals);
  idx = nextIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    pConds.push(`p.company_id = $${idx}`);
    invConds.push(`sb.company_id = $${idx}`);
    vals.push(filters.company_id);
    idx++;
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    invConds.push(`sl.branch_id = $${idx++}`);
    vals.push(filters.branch_id);
  }
  if (filters.stock_location_id) {
    invConds.push(`sb.stock_location_id = $${idx++}`);
    vals.push(filters.stock_location_id);
  }
  if (filters.category_id) {
    pConds.push(`p.category_id = $${idx++}`);
    vals.push(filters.category_id);
  }
  if (filters.brand_id) {
    pConds.push(`p.brand_id = $${idx++}`);
    vals.push(filters.brand_id);
  }
  if (filters.search) {
    pConds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const invWhere = invConds.length ? `WHERE ${invConds.join(' AND ')}` : '';
  const pWhere = pConds.join(' AND ');

  const res = await client.query(
    `
      WITH sold_agg AS (
        SELECT
          si.product_id,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS sales_revenue
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY si.product_id
      ),
      stock_agg AS (
        SELECT
          sb.product_id,
          COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS on_hand_qty,
          COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS available_qty,
          COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS stock_cost_value
        FROM stock_balances sb
        JOIN stock_locations sl ON sl.company_id = sb.company_id AND sl.id = sb.stock_location_id
        ${invWhere}
        GROUP BY sb.product_id
      )
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        c.category_name,
        br.brand_name,
        COALESCE(sa.units_sold, 0)::NUMERIC(18,3) AS units_sold,
        COALESCE(sa.cogs_amount, 0)::NUMERIC(18,2) AS cogs_amount,
        COALESCE(sa.sales_revenue, 0)::NUMERIC(18,2) AS sales_revenue,
        COALESCE(st.on_hand_qty, 0)::NUMERIC(18,3) AS on_hand_qty,
        COALESCE(st.available_qty, 0)::NUMERIC(18,3) AS available_qty,
        COALESCE(st.stock_cost_value, 0)::NUMERIC(18,2) AS stock_cost_value
      FROM products p
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN sold_agg sa ON sa.product_id = p.id
      LEFT JOIN stock_agg st ON st.product_id = p.id
      WHERE ${pWhere}
        AND (COALESCE(sa.units_sold, 0) > 0 OR COALESCE(st.on_hand_qty, 0) > 0)
      ORDER BY stock_cost_value DESC, units_sold DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...vals, filters.limit, filters.offset]
  );

  return res.rows;
};
