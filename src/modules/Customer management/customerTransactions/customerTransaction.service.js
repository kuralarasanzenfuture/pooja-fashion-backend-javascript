import { getDatabasePool } from '../../../database/connection.js';
import * as txRepo from './customerTransaction.repository.js';
import { CUSTOMER_TRANSACTION_TYPES } from './customerTransaction.types.js';
import {
  toCustomerTransactionDTO,
  toCustomerTransactionsDTO,
  toCustomerOutstandingDTO,
} from './customerTransaction.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  normalizeUpperCode,
  generateNextPrefixedCode,
  verifyCustomerBelongsToCompany,
  verifyBranchBelongsToCompany,
  toNumber,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomerTransactions = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await txRepo.findCustomerTransactions({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    transactions: toCustomerTransactionsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerTransactionById = async (id, user = null) => {
  const row = await txRepo.findCustomerTransactionById(id);
  if (!row) {
    throw new NotFoundError(`Customer transaction with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerTransactionDTO(row);
};

export const getCustomerBalance = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const summary = await txRepo.getCustomerBalanceSummary(customer.company_id, customer.id);
  const dto = toCustomerOutstandingDTO(summary);

  return {
    ...dto,
    transaction_count: Number(summary?.transaction_count || 0),
    last_transaction_date: summary?.last_transaction_date
      ? new Date(summary.last_transaction_date).toISOString()
      : null,
  };
};

export const getCustomerStatement = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const { openingBalance, rows } = await txRepo.getCustomerStatement(
    customer.company_id,
    customer.id,
    query
  );
  const entries = toCustomerTransactionsDTO(rows);

  const periodDebit = entries.reduce((sum, e) => sum + toNumber(e.debit_amount, 0), 0);
  const periodCredit = entries.reduce((sum, e) => sum + toNumber(e.credit_amount, 0), 0);
  const closingBalance =
    entries.length > 0
      ? toNumber(entries[entries.length - 1].running_balance, openingBalance)
      : openingBalance;

  return {
    customer: {
      id: String(customer.id),
      company_id: String(customer.company_id),
      customer_code: customer.customer_code,
      display_name: customer.display_name,
      phone: customer.phone || null,
      credit_limit: toNumber(customer.credit_limit, 0),
      credit_days: parseInt(customer.credit_days ?? 0, 10),
    },
    opening_balance: Number(openingBalance.toFixed(2)),
    period_debit: Number(periodDebit.toFixed(2)),
    period_credit: Number(periodCredit.toFixed(2)),
    closing_balance: Number(closingBalance.toFixed(2)),
    entries,
  };
};

export const getOutstandingReport = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await txRepo.findOutstandingCustomers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    report: rows.map(toCustomerOutstandingDTO),
    meta: formatPaginationMeta(total, page, limit),
  };
};

/**
 * Shared internal transactional helper so sales/receipts/manual entries reuse one ledger insertion path.
 */
export const postLedgerEntryInTransaction = async (client, data, userId = null) => {
  const transactionNo = data.transaction_no
    ? normalizeUpperCode(data.transaction_no)
    : await generateNextPrefixedCode(
        client,
        'customer_transactions',
        'transaction_no',
        data.company_id,
        'CT-',
        5
      );

  if (data.transaction_no) {
    const duplicate = await txRepo.existsByTransactionNo(data.company_id, transactionNo, client);
    if (duplicate) {
      throw new ConflictError(`Transaction number '${transactionNo}' already exists in this company`);
    }
  }

  return txRepo.createCustomerTransaction(
    {
      ...data,
      transaction_no: transactionNo,
      created_by: userId,
    },
    client
  );
};

export const createCustomerTransaction = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const customer = await verifyCustomerBelongsToCompany(
      client,
      data.customer_id,
      requestedCompanyId
    );
    assertTenantAccess(user, customer.company_id);

    const companyId = Number(customer.company_id);
    if (data.branch_id) {
      await verifyBranchBelongsToCompany(client, data.branch_id, companyId);
    }

    const created = await postLedgerEntryInTransaction(
      client,
      {
        ...data,
        company_id: companyId,
      },
      userId
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customer_transactions',
      entityType: 'CustomerTransaction',
      entityId: created.id,
      entityName: `${created.transaction_no} (${created.transaction_type})`,
      companyId: created.company_id,
      userId,
      description: `Posted ${created.transaction_type} ledger entry ${created.transaction_no} for customer #${created.customer_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toCustomerTransactionDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const reverseCustomerTransaction = async (
  id,
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const original = await txRepo.findCustomerTransactionById(id, client);
    if (!original) {
      throw new NotFoundError(`Customer transaction with ID ${id} not found`);
    }
    assertTenantAccess(user, original.company_id);

    if (original.reference_type === 'customer_transaction_reversal') {
      throw new BadRequestError('A reversal entry cannot be reversed again');
    }

    const alreadyReversed = await txRepo.hasReversalEntry(original.company_id, original.id, client);
    if (alreadyReversed) {
      throw new ConflictError(`Transaction ${original.transaction_no} has already been reversed`);
    }

    const origDebit = toNumber(original.debit_amount, 0);
    const origCredit = toNumber(original.credit_amount, 0);

    const reversal = await postLedgerEntryInTransaction(
      client,
      {
        company_id: original.company_id,
        branch_id: original.branch_id,
        customer_id: original.customer_id,
        transaction_date: data.transaction_date || null,
        transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
        reference_type: 'customer_transaction_reversal',
        reference_id: original.id,
        reference_no: original.transaction_no,
        debit_amount: origCredit,
        credit_amount: origDebit,
        description:
          data.description || `Reversal of ${original.transaction_type} transaction ${original.transaction_no}`,
      },
      userId
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customer_transactions',
      entityType: 'CustomerTransaction',
      entityId: reversal.id,
      entityName: `${reversal.transaction_no} (REVERSAL)`,
      companyId: reversal.company_id,
      userId,
      description: `Created reversal entry ${reversal.transaction_no} against ${original.transaction_no}`,
      oldData: original,
      newData: reversal,
      requestContext,
    });

    return toCustomerTransactionDTO(reversal);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

