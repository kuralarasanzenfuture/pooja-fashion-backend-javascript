import { getDatabasePool } from '../../../database/connection.js';
import * as sessionRepo from './posSession.repository.js';
import { toPosSessionDTO, toPosSessionsDTO } from './posSession.mapper.js';
import { POS_SESSION_STATUSES } from './posSession.types.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyPosRegisterInCompany,
  verifyCashierUserExists,
  normalizeUpperCode,
  buildYearPrefix,
  generateNextPrefixedCode,
  roundMoney,
} from '../shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPosSessions = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await sessionRepo.findPosSessions({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    sessions: toPosSessionsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getOpenPosSessions = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  const rows = await sessionRepo.findOpenSessions(effectiveCompanyId, branchId);
  return toPosSessionsDTO(rows);
};

export const getActiveSessionForRegister = async (registerId, user = null) => {
  const pool = getPool();
  const register = await verifyPosRegisterInCompany(pool, registerId);
  assertTenantAccess(user, register.company_id);

  const active = await sessionRepo.findActiveSessionByRegister(register.company_id, register.id, pool);
  if (!active) {
    throw new NotFoundError(`No open session found on POS register ${register.register_code}`);
  }
  return toPosSessionDTO(active);
};

export const getPosSessionStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  const raw = await sessionRepo.getPosSessionStats(effectiveCompanyId, branchId);
  return {
    total_sessions: Number(raw.total_sessions || 0),
    open_sessions: Number(raw.open_sessions || 0),
    closed_sessions: Number(raw.closed_sessions || 0),
    cancelled_sessions: Number(raw.cancelled_sessions || 0),
    total_closed_expected_cash: Number(raw.total_closed_expected_cash || 0),
    total_closed_actual_cash: Number(raw.total_closed_actual_cash || 0),
  };
};

export const getPosSessionById = async (id, user = null) => {
  const row = await sessionRepo.findPosSessionById(id);
  if (!row) throw new NotFoundError(`POS session with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toPosSessionDTO(row);
};

export const buildSessionSummaryData = async (sessionRow, db = null) => {
  const { paymentBreakdown, cashRefunds, salesCounts } = await sessionRepo.getSessionFinancialSummary(
    sessionRow,
    db
  );

  const cashSalesRow = paymentBreakdown.find((p) => p.method_type === 'cash');
  const cashSales = roundMoney(Number(cashSalesRow?.total_amount || 0));
  const openingCash = roundMoney(sessionRow.opening_cash);
  const expectedCash = roundMoney(openingCash + cashSales - cashRefunds);

  return {
    opening_cash: openingCash,
    cash_sales: cashSales,
    cash_refunds: roundMoney(cashRefunds),
    expected_cash: expectedCash,
    posted_sales_count: Number(salesCounts.posted_sales_count || 0),
    held_sales_count: Number(salesCounts.held_sales_count || 0),
    total_sales_amount: roundMoney(salesCounts.total_sales_amount),
    payment_breakdown: paymentBreakdown.map((p) => ({
      payment_method_id: String(p.payment_method_id),
      method_code: p.method_code,
      method_name: p.method_name,
      method_type: p.method_type,
      payment_count: Number(p.payment_count || 0),
      total_amount: roundMoney(p.total_amount),
    })),
  };
};

export const getPosSessionSummary = async (id, user = null) => {
  const row = await sessionRepo.findPosSessionById(id);
  if (!row) throw new NotFoundError(`POS session with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);

  const summary = await buildSessionSummaryData(row);
  return {
    session: toPosSessionDTO(row),
    summary,
  };
};

export const openPosSession = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const register = await verifyPosRegisterInCompany(
      client,
      data.pos_register_id,
      requestedCompanyId,
      { requireActive: true, lock: true }
    );
    assertTenantAccess(user, register.company_id);

    const companyId = Number(register.company_id);
    const branchId = Number(register.branch_id);

    const existingOpen = await sessionRepo.findActiveSessionByRegister(companyId, register.id, client);
    if (existingOpen) {
      throw new ConflictError(
        `POS register ${register.register_code} already has an open session (${existingOpen.session_number})`
      );
    }

    const cashierUserId = data.cashier_user_id ? Number(data.cashier_user_id) : userId;
    if (!cashierUserId) {
      throw new BadRequestError('cashier_user_id is required to open a POS session');
    }
    await verifyCashierUserExists(client, cashierUserId, companyId);

    const sessionNumber = data.session_number
      ? normalizeUpperCode(data.session_number)
      : await generateNextPrefixedCode(
          client,
          'pos_register_sessions',
          'session_number',
          companyId,
          buildYearPrefix('SES-', data.opened_at),
          4
        );

    const dupNo = await sessionRepo.existsBySessionNumber(companyId, branchId, sessionNumber, client);
    if (dupNo) {
      throw new ConflictError(`Session number '${sessionNumber}' already exists in this branch`);
    }

    const created = await sessionRepo.createPosSession(
      {
        company_id: companyId,
        branch_id: branchId,
        pos_register_id: register.id,
        session_number: sessionNumber,
        cashier_user_id: cashierUserId,
        opened_at: data.opened_at ?? null,
        opening_cash: roundMoney(data.opening_cash ?? 0),
        opening_notes: data.opening_notes ?? null,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'pos_register_sessions',
      entityType: 'PosRegisterSession',
      entityId: created.id,
      entityName: `${created.session_number} (${register.register_code})`,
      companyId: created.company_id,
      userId,
      description: `Opened POS session ${created.session_number} on register ${register.register_code}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPosSessionDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const closePosSession = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await sessionRepo.lockPosSessionById(id, client);
    if (!locked) throw new NotFoundError(`POS session with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== POS_SESSION_STATUSES.OPEN) {
      throw new BadRequestError(
        `Cannot close POS session ${locked.session_number} (current status: '${locked.status}')`
      );
    }

    const summary = await buildSessionSummaryData(locked, client);
    const actualCash = roundMoney(data.actual_cash);
    const cashDifference = roundMoney(actualCash - summary.expected_cash);

    const closed = await sessionRepo.closePosSession(
      locked.id,
      {
        closed_at: data.closed_at ?? null,
        expected_cash: summary.expected_cash,
        actual_cash: actualCash,
        cash_difference: cashDifference,
        closing_notes: data.closing_notes ?? null,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CLOSE',
      module: 'pos_register_sessions',
      entityType: 'PosRegisterSession',
      entityId: closed.id,
      entityName: closed.session_number,
      companyId: closed.company_id,
      userId,
      description: `Closed POS session ${closed.session_number} (expected=${summary.expected_cash}, actual=${actualCash}, diff=${cashDifference})`,
      oldData: locked,
      newData: closed,
      requestContext,
    });

    return {
      session: toPosSessionDTO(closed),
      summary,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelPosSession = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await sessionRepo.lockPosSessionById(id, client);
    if (!locked) throw new NotFoundError(`POS session with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== POS_SESSION_STATUSES.OPEN) {
      throw new BadRequestError(`Only open sessions can be cancelled (current: '${locked.status}')`);
    }

    const activeActivity = await sessionRepo.hasLinkedSalesOrPayments(
      locked.company_id,
      locked.id,
      client
    );
    if (activeActivity) {
      throw new ConflictError(
        `POS session ${locked.session_number} already has sales or payments; close it instead of cancelling`
      );
    }

    const cancelled = await sessionRepo.cancelPosSession(locked.id, data.closing_notes ?? null, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'pos_register_sessions',
      entityType: 'PosRegisterSession',
      entityId: cancelled.id,
      entityName: cancelled.session_number,
      companyId: cancelled.company_id,
      userId,
      description: `Cancelled empty POS session ${cancelled.session_number}`,
      oldData: locked,
      newData: cancelled,
      requestContext,
    });

    return toPosSessionDTO(cancelled);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
