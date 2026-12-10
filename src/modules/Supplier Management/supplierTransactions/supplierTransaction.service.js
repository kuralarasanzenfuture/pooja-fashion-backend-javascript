import { getDatabasePool } from '../../../database/connection.js';
import * as txRepo from './supplierTransaction.repository.js';
import { SUPPLIER_TRANSACTION_TYPES } from './supplierTransaction.types.js';
import {
  toSupplierTransactionDTO,
  toSupplierTransactionsDTO,
  toSupplierOutstandingDTO,
} from './supplierTransaction.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  resolveBranchForCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  verifySupplierBelongsToCompany,
  toNumber,
} from '../shared/supplierManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getSupplierTransactions = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await txRepo.findSupplierTransactions({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    transactions: toSupplierTransactionsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierTransactionById = async (id, user = null) => {
  const row = await txRepo.findSupplierTransactionById(id);
  if (!row) {
    throw new NotFoundError(`Supplier transaction with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierTransactionDTO(row);
};

export const getSupplierBalance = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const summary = await txRepo.getSupplierBalanceSummary(supplier.company_id, supplier.id);
  const dto = toSupplierOutstandingDTO(summary);

  return {
    ...dto,
    transaction_count: Number(summary?.transaction_count || 0),
    last_transaction_date: summary?.last_transaction_date
      ? String(summary.last_transaction_date).slice(0, 10)
      : null,
  };
};

export const getSupplierStatement = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const { openingBalance, rows } = await txRepo.getSupplierStatement(
    supplier.company_id,
    supplier.id,
    query
  );
  const entries = toSupplierTransactionsDTO(rows);

  const periodDebit = entries.reduce((sum, e) => sum + toNumber(e.debit_amount, 0), 0);
  const periodCredit = entries.reduce((sum, e) => sum + toNumber(e.credit_amount, 0), 0);
  const closingBalance =
    entries.length > 0
      ? toNumber(entries[entries.length - 1].running_balance, openingBalance)
      : openingBalance;

  return {
    supplier: {
      id: String(supplier.id),
      company_id: String(supplier.company_id),
      supplier_code: supplier.supplier_code,
      supplier_name: supplier.supplier_name,
      display_name: supplier.display_name || supplier.supplier_name,
      phone: supplier.phone || null,
      credit_limit: toNumber(supplier.credit_limit, 0),
      credit_days: parseInt(supplier.credit_days ?? 0, 10),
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
  const { rows, total, page, limit } = await txRepo.findOutstandingSuppliers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    report: rows.map(toSupplierOutstandingDTO),
    meta: formatPaginationMeta(total, page, limit),
  };
};

/**
 * Shared internal transactional helper so purchases, payments, returns, and manual entries
 * reuse one ledger insertion path enforcing branch resolution and unique transaction_no.
 */
export const postSupplierLedgerEntryInTransaction = async (
  client,
  data,
  user = null,
  userId = null
) => {
  const branchId = await resolveBranchForCompany(
    client,
    data.company_id,
    data.branch_id,
    user
  );
  const scopedActorId = await resolveCompanyScopedActorId(
    client,
    user,
    userId,
    data.company_id
  );

  const transactionNo = data.transaction_no
    ? normalizeUpperCode(data.transaction_no)
    : await generateNextPrefixedCode(
        client,
        'supplier_transactions',
        'transaction_no',
        data.company_id,
        'ST-',
        5
      );

  if (data.transaction_no) {
    const duplicate = await txRepo.existsByTransactionNo(
      data.company_id,
      branchId,
      transactionNo,
      client
    );
    if (duplicate) {
      throw new ConflictError(
        `Transaction number '${transactionNo}' already exists in branch #${branchId}`
      );
    }
  }

  return txRepo.createSupplierTransaction(
    {
      ...data,
      branch_id: branchId,
      transaction_no: transactionNo,
      created_by: scopedActorId,
    },
    client
  );
};

export const createSupplierTransaction = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const supplier = await verifySupplierBelongsToCompany(
      client,
      data.supplier_id,
      requestedCompanyId
    );
    assertTenantAccess(user, supplier.company_id);

    const companyId = Number(supplier.company_id);

    const created = await postSupplierLedgerEntryInTransaction(
      client,
      {
        ...data,
        company_id: companyId,
      },
      user,
      userId
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'supplier_transactions',
      entityType: 'SupplierTransaction',
      entityId: created.id,
      entityName: `${created.transaction_no} (${created.transaction_type})`,
      companyId: created.company_id,
      userId,
      description: `Posted ${created.transaction_type} ledger entry ${created.transaction_no} for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSupplierTransactionDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const recordSupplierPayment = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const supplier = await verifySupplierBelongsToCompany(
      client,
      data.supplier_id,
      requestedCompanyId
    );
    assertTenantAccess(user, supplier.company_id);

    const companyId = Number(supplier.company_id);
    const amount = Number(data.amount);

    const created = await postSupplierLedgerEntryInTransaction(
      client,
      {
        company_id: companyId,
        branch_id: data.branch_id ?? null,
        supplier_id: supplier.id,
        transaction_no: data.transaction_no,
        transaction_date: data.transaction_date,
        transaction_type: SUPPLIER_TRANSACTION_TYPES.PAYMENT,
        reference_type: data.reference_type || 'payment',
        reference_id: data.reference_id ?? null,
        reference_no: data.reference_no ?? null,
        debit_amount: amount,
        credit_amount: 0,
        description:
          data.description || `Supplier payment to ${supplier.supplier_name} (${supplier.supplier_code})`,
      },
      user,
      userId
    );

    const summary = await txRepo.getSupplierBalanceSummary(companyId, supplier.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'supplier_transactions',
      entityType: 'SupplierTransaction',
      entityId: created.id,
      entityName: `${created.transaction_no} (payment)`,
      companyId: created.company_id,
      userId,
      description: `Recorded payment ${created.transaction_no} of ${amount} for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return {
      transaction: toSupplierTransactionDTO(created),
      balance_summary: toSupplierOutstandingDTO(summary),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const reverseSupplierTransaction = async (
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

    const original = await txRepo.findSupplierTransactionById(id, client);
    if (!original) {
      throw new NotFoundError(`Supplier transaction with ID ${id} not found`);
    }
    assertTenantAccess(user, original.company_id);

    if (original.reference_type === 'transaction_reversal') {
      throw new BadRequestError('A reversal entry cannot be reversed again');
    }

    const alreadyReversed = await txRepo.hasReversalEntry(original.company_id, original.id, client);
    if (alreadyReversed) {
      throw new ConflictError(`Transaction ${original.transaction_no} has already been reversed`);
    }

    const origDebit = toNumber(original.debit_amount, 0);
    const origCredit = toNumber(original.credit_amount, 0);

    const reversal = await postSupplierLedgerEntryInTransaction(
      client,
      {
        company_id: original.company_id,
        branch_id: original.branch_id,
        supplier_id: original.supplier_id,
        transaction_date: data.transaction_date || null,
        transaction_type: SUPPLIER_TRANSACTION_TYPES.ADJUSTMENT,
        reference_type: 'transaction_reversal',
        reference_id: original.id,
        reference_no: original.transaction_no,
        debit_amount: origCredit,
        credit_amount: origDebit,
        description:
          data.description ||
          `Reversal of ${original.transaction_no} (${original.transaction_type})`,
      },
      user,
      userId
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'REVERSE',
      module: 'supplier_transactions',
      entityType: 'SupplierTransaction',
      entityId: reversal.id,
      entityName: `${reversal.transaction_no} (reversal of ${original.transaction_no})`,
      companyId: reversal.company_id,
      userId,
      description: `Created reversal entry ${reversal.transaction_no} for supplier transaction ${original.transaction_no}`,
      oldData: original,
      newData: reversal,
      requestContext,
    });

    return toSupplierTransactionDTO(reversal);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

