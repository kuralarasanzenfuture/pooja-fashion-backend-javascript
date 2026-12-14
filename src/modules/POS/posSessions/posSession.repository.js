import { getDatabasePool } from '../../../database/connection.js';
import { POS_SESSION_SORT_FIELDS } from './posSession.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    prs.*,
    b.branch_code,
    b.branch_name,
    pr.register_code,
    pr.register_name,
    pr.stock_location_id,
    u.username AS cashier_username
  FROM pos_register_sessions prs
  JOIN branches b ON prs.company_id = b.company_id AND prs.branch_id = b.id
  JOIN pos_registers pr ON prs.company_id = pr.company_id AND prs.pos_register_id = pr.id
  LEFT JOIN users u ON prs.cashier_user_id = u.id
`;

const VALID_SORT_COLUMNS = {
  [POS_SESSION_SORT_FIELDS.ID]: 'prs.id',
  [POS_SESSION_SORT_FIELDS.SESSION_NUMBER]: 'prs.session_number',
  [POS_SESSION_SORT_FIELDS.OPENED_AT]: 'prs.opened_at',
  [POS_SESSION_SORT_FIELDS.CLOSED_AT]: 'prs.closed_at',
  [POS_SESSION_SORT_FIELDS.STATUS]: 'prs.status',
  [POS_SESSION_SORT_FIELDS.EXPECTED_CASH]: 'prs.expected_cash',
  [POS_SESSION_SORT_FIELDS.CREATED_AT]: 'prs.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`prs.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  const branchId = filters.branch_id || filters.branchId;
  if (branchId) {
    conditions.push(`prs.branch_id = $${idx++}`);
    values.push(branchId);
  }
  if (filters.pos_register_id) {
    conditions.push(`prs.pos_register_id = $${idx++}`);
    values.push(filters.pos_register_id);
  }
  if (filters.cashier_user_id) {
    conditions.push(`prs.cashier_user_id = $${idx++}`);
    values.push(filters.cashier_user_id);
  }
  if (filters.status) {
    conditions.push(`prs.status = $${idx++}`);
    values.push(filters.status);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(prs.session_number ILIKE $${idx} OR pr.register_code ILIKE $${idx} OR COALESCE(u.username, '') ILIKE $${idx})`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findPosSessions = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM pos_register_sessions prs
      JOIN pos_registers pr ON prs.company_id = pr.company_id AND prs.pos_register_id = pr.id
      LEFT JOIN users u ON prs.cashier_user_id = u.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'prs.opened_at';
  const order = String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, prs.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findOpenSessions = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [`prs.status = 'open'`];
  const values = [];
  let idx = 1;
  if (companyId !== null && companyId !== undefined) {
    conditions.push(`prs.company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId) {
    conditions.push(`prs.branch_id = $${idx++}`);
    values.push(branchId);
  }
  const res = await pool.query(
    `${SELECT_BASE} WHERE ${conditions.join(' AND ')} ORDER BY prs.opened_at DESC`,
    values
  );
  return res.rows;
};

export const findActiveSessionByRegister = async (companyId, registerId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_BASE}
      WHERE prs.company_id = $1 AND prs.pos_register_id = $2 AND prs.status = 'open'
      LIMIT 1
    `,
    [companyId, registerId]
  );
  return res.rows[0] || null;
};

export const findPosSessionById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE prs.id = $1`, [id]);
  return res.rows[0] || null;
};

export const lockPosSessionById = async (id, client) => {
  const res = await client.query(`SELECT * FROM pos_register_sessions WHERE id = $1 FOR UPDATE`, [id]);
  return res.rows[0] || null;
};

export const existsBySessionNumber = async (companyId, branchId, sessionNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM pos_register_sessions
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(session_number) = LOWER($3)
    `,
    [companyId, branchId, sessionNumber]
  );
  return res.rowCount > 0;
};

export const createPosSession = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO pos_register_sessions (
        company_id, branch_id, pos_register_id, session_number, cashier_user_id,
        opened_at, opening_cash, expected_cash, status, opening_notes
      )
      VALUES ($1, $2, $3, $4, $5, COALESCE($6::TIMESTAMPTZ, NOW()), $7, $7, 'open', $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.pos_register_id,
      data.session_number,
      data.cashier_user_id,
      data.opened_at ?? null,
      data.opening_cash ?? 0,
      data.opening_notes ?? null,
    ]
  );
  return findPosSessionById(res.rows[0].id, client);
};

export const getSessionFinancialSummary = async (sessionRow, client = null) => {
  const db = client || getPool();
  const paymentRes = await db.query(
    `
      SELECT
        pm.id AS payment_method_id,
        pm.method_code,
        pm.method_name,
        pm.method_type,
        COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2) AS total_amount,
        COUNT(sp.id)::INT AS payment_count
      FROM sales_payments sp
      JOIN payment_methods pm
        ON sp.company_id = pm.company_id AND sp.payment_method_id = pm.id
      WHERE sp.company_id = $1
        AND sp.pos_session_id = $2
        AND sp.status = 'posted'
      GROUP BY pm.id, pm.method_code, pm.method_name, pm.method_type
      ORDER BY pm.method_code ASC
    `,
    [sessionRow.company_id, sessionRow.id]
  );

  const cashRefundRes = await db.query(
    `
      SELECT COALESCE(SUM(srr.refund_amount), 0)::NUMERIC(18,2) AS cash_refunds
      FROM sales_return_refunds srr
      JOIN payment_methods pm
        ON srr.company_id = pm.company_id AND srr.payment_method_id = pm.id
      JOIN sales_returns sr
        ON srr.company_id = sr.company_id AND srr.sales_return_id = sr.id
      JOIN sales s
        ON sr.company_id = s.company_id AND sr.original_sale_id = s.id
      WHERE srr.company_id = $1
        AND srr.status = 'posted'
        AND pm.method_type = 'cash'
        AND s.pos_session_id = $2
        AND srr.refund_date >= $3::TIMESTAMPTZ
        AND ($4::TIMESTAMPTZ IS NULL OR srr.refund_date <= $4::TIMESTAMPTZ)
    `,
    [sessionRow.company_id, sessionRow.id, sessionRow.opened_at, sessionRow.closed_at || null]
  );

  const salesCountRes = await db.query(
    `
      SELECT
        COUNT(*) FILTER (WHERE status IN ('posted', 'partially_returned', 'returned'))::INT AS posted_sales_count,
        COUNT(*) FILTER (WHERE status = 'held')::INT AS held_sales_count,
        COALESCE(SUM(grand_total) FILTER (WHERE status IN ('posted', 'partially_returned', 'returned')), 0)::NUMERIC(18,2) AS total_sales_amount
      FROM sales
      WHERE company_id = $1 AND pos_session_id = $2
    `,
    [sessionRow.company_id, sessionRow.id]
  );

  return {
    paymentBreakdown: paymentRes.rows,
    cashRefunds: Number(cashRefundRes.rows[0]?.cash_refunds || 0),
    salesCounts: salesCountRes.rows[0] || {
      posted_sales_count: 0,
      held_sales_count: 0,
      total_sales_amount: 0,
    },
  };
};

export const closePosSession = async (id, data, client) => {
  await client.query(
    `
      UPDATE pos_register_sessions
      SET status = 'closed',
          closed_at = COALESCE($1::TIMESTAMPTZ, NOW()),
          expected_cash = $2,
          actual_cash = $3,
          cash_difference = $4,
          closing_notes = $5
      WHERE id = $6
    `,
    [
      data.closed_at ?? null,
      data.expected_cash,
      data.actual_cash,
      data.cash_difference,
      data.closing_notes ?? null,
      id,
    ]
  );
  return findPosSessionById(id, client);
};

export const hasLinkedSalesOrPayments = async (companyId, sessionId, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM sales WHERE company_id = $1 AND pos_session_id = $2 AND status <> 'cancelled')
        OR EXISTS (SELECT 1 FROM sales_payments WHERE company_id = $1 AND pos_session_id = $2 AND status = 'posted')
      ) AS has_activity
    `,
    [companyId, sessionId]
  );
  return Boolean(res.rows[0]?.has_activity);
};

export const cancelPosSession = async (id, closingNotes, client) => {
  await client.query(
    `
      UPDATE pos_register_sessions
      SET status = 'cancelled',
          closed_at = NOW(),
          closing_notes = COALESCE($1, closing_notes)
      WHERE id = $2
    `,
    [closingNotes ?? null, id]
  );
  return findPosSessionById(id, client);
};

export const getPosSessionStats = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;
  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId) {
    conditions.push(`branch_id = $${idx++}`);
    values.push(branchId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_sessions,
        COUNT(*) FILTER (WHERE status = 'open')::INT AS open_sessions,
        COUNT(*) FILTER (WHERE status = 'closed')::INT AS closed_sessions,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_sessions,
        COALESCE(SUM(expected_cash) FILTER (WHERE status = 'closed'), 0)::NUMERIC(18,2) AS total_closed_expected_cash,
        COALESCE(SUM(actual_cash) FILTER (WHERE status = 'closed'), 0)::NUMERIC(18,2) AS total_closed_actual_cash
      FROM pos_register_sessions
      ${where}
    `,
    values
  );
  return res.rows[0] || {};
};
