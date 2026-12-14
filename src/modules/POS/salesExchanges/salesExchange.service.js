import { getDatabasePool } from '../../../database/connection.js';
import * as exRepo from './salesExchange.repository.js';
import * as retRepo from '../salesReturns/salesReturn.repository.js';
import * as saleRepo from '../sales/sale.repository.js';
import {
  createSalesReturnInTransaction,
  postLockedSalesReturnInTransaction,
  insertReturnRefundsInTransaction,
} from '../salesReturns/salesReturn.service.js';
import {
  createSaleInTransaction,
  postLockedSaleInTransaction,
} from '../sales/sale.service.js';
import { SALES_RETURN_STATUSES, SALES_RETURN_SETTLEMENT_TYPES } from '../salesReturns/salesReturn.types.js';
import { SALE_STATUSES, SALE_TYPES } from '../sales/sale.types.js';
import {
  SALES_EXCHANGE_STATUSES,
  EXCHANGE_DIFFERENCE_SETTLEMENTS,
} from './salesExchange.types.js';
import { toSalesExchangeDTO, toSalesExchangesDTO } from './salesExchange.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import { postLedgerEntryInTransaction } from '../../Customer management/customerTransactions/customerTransaction.service.js';
import { CUSTOMER_TRANSACTION_TYPES } from '../../Customer management/customerTransactions/customerTransaction.types.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  normalizeUpperCode,
  buildYearPrefix,
  generateNextPrefixedCode,
  roundMoney,
  roundQty,
} from '../shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const hydrateExchangeDTO = async (companyId, row, db = null) => {
  if (!row) return null;
  const items = await exRepo.findSalesExchangeItems(companyId, row.id, db);
  return toSalesExchangeDTO({ ...row, items });
};

export const getSalesExchanges = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await exRepo.findSalesExchanges({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    sales_exchanges: toSalesExchangesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSalesExchangeStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  const raw = await exRepo.getSalesExchangeStats(effectiveCompanyId, branchId);
  return {
    total_exchanges: Number(raw.total_exchanges || 0),
    draft_count: Number(raw.draft_count || 0),
    posted_count: Number(raw.posted_count || 0),
    cancelled_count: Number(raw.cancelled_count || 0),
    total_returned_amount: roundMoney(raw.total_returned_amount),
    total_replacement_amount: roundMoney(raw.total_replacement_amount),
    net_customer_difference: roundMoney(raw.net_customer_difference),
  };
};

export const getSalesExchangeById = async (id, user = null) => {
  const row = await exRepo.findSalesExchangeById(id);
  if (!row) throw new NotFoundError(`Sales exchange with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return hydrateExchangeDTO(row.company_id, row);
};

export const postLockedExchangeInTransaction = async (
  client,
  lockedExchange,
  options = {},
  userOrId = null
) => {
  const { userId } = resolveActorContext(userOrId);
  if (lockedExchange.status !== SALES_EXCHANGE_STATUSES.DRAFT) {
    throw new BadRequestError(
      `Only 'draft' sales exchanges can be posted (current status: '${lockedExchange.status}')`
    );
  }

  const companyId = Number(lockedExchange.company_id);
  const branchId = Number(lockedExchange.branch_id);

  let salesReturn = await retRepo.lockSalesReturnById(lockedExchange.sales_return_id, client);
  if (!salesReturn || Number(salesReturn.company_id) !== companyId) {
    throw new NotFoundError(`Linked sales return #${lockedExchange.sales_return_id} not found`);
  }

  if (salesReturn.status === SALES_RETURN_STATUSES.CANCELLED) {
    throw new BadRequestError('Cannot post exchange against a cancelled sales return');
  }

  if (salesReturn.status === SALES_RETURN_STATUSES.DRAFT) {
    salesReturn = await postLockedSalesReturnInTransaction(
      client,
      salesReturn,
      { source_type: 'sales_exchange_return' },
      userOrId
    );
  }

  const returnedAmount = roundMoney(salesReturn.grand_total);
  let replacementAmount = roundMoney(lockedExchange.replacement_amount);

  let replacementSale = null;
  if (lockedExchange.replacement_sale_id) {
    replacementSale = await saleRepo.lockSaleById(lockedExchange.replacement_sale_id, client);
    if (!replacementSale || Number(replacementSale.company_id) !== companyId) {
      throw new NotFoundError(`Replacement sale #${lockedExchange.replacement_sale_id} not found`);
    }
    if (replacementSale.status === SALE_STATUSES.CANCELLED) {
      throw new BadRequestError('Cannot post exchange with a cancelled replacement sale');
    }

    replacementAmount = roundMoney(replacementSale.grand_total);
    if (replacementSale.status === SALE_STATUSES.DRAFT || replacementSale.status === SALE_STATUSES.HELD) {
      replacementSale = await postLockedSaleInTransaction(
        client,
        replacementSale,
        {
          pos_session_id: options.pos_session_id ?? replacementSale.pos_session_id,
          payments: options.payments || [],
          exchangeCreditOffset: returnedAmount,
          source_type: 'sales_exchange_replacement',
        },
        userOrId
      );
    }
  }

  const customerDifference = roundMoney(replacementAmount - returnedAmount);
  const refunds = options.refunds || [];
  const diffSettlement = options.difference_settlement || EXCHANGE_DIFFERENCE_SETTLEMENTS.AUTO;

  if (customerDifference < -0.01) {
    const refundDue = roundMoney(Math.abs(customerDifference));

    if (refunds.length > 0) {
      const sumRefunds = roundMoney(refunds.reduce((s, r) => s + Number(r.refund_amount || 0), 0));
      if (Math.abs(sumRefunds - refundDue) > 0.01) {
        throw new BadRequestError(
          `Cheaper replacement refund (₹${sumRefunds}) must equal exchange difference (₹${refundDue})`
        );
      }
      await insertReturnRefundsInTransaction(client, salesReturn, refunds, userId);

      if (salesReturn.customer_id) {
        await postLedgerEntryInTransaction(
          client,
          {
            company_id: companyId,
            branch_id: branchId,
            customer_id: salesReturn.customer_id,
            transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
            reference_type: 'sales_exchange_refund',
            reference_id: lockedExchange.id,
            reference_no: lockedExchange.exchange_number,
            debit_amount: refundDue,
            credit_amount: 0,
            description: `Refund paid for cheaper exchange ${lockedExchange.exchange_number}`,
          },
          userId
        );
      }
    } else if (
      diffSettlement === EXCHANGE_DIFFERENCE_SETTLEMENTS.CUSTOMER_CREDIT ||
      (diffSettlement === EXCHANGE_DIFFERENCE_SETTLEMENTS.AUTO && salesReturn.customer_id)
    ) {
      if (!salesReturn.customer_id) {
        throw new BadRequestError(
          `Cheaper replacement exchange for a Walk-in customer must explicitly record a refund for the ₹${refundDue} difference`
        );
      }
      // Customer ledger retains the -refundDue net credit cleanly (return credit - replacement sale debit)
    } else {
      throw new BadRequestError(
        `Exchange difference is -₹${refundDue} (replacement cheaper than return); provide refunds[] or use customer_credit for a registered customer`
      );
    }
  } else if (refunds.length > 0) {
    throw new BadRequestError(
      'Return refunds can only be attached when replacement amount is less than returned amount'
    );
  }

  await exRepo.updateSalesExchangeHeader(
    lockedExchange.id,
    {
      returned_amount: returnedAmount,
      replacement_amount: replacementAmount,
      status: SALES_EXCHANGE_STATUSES.POSTED,
      posted_by: userId,
      posted_at: new Date(),
      ...(options.notes !== undefined ? { notes: options.notes } : {}),
    },
    client
  );

  return exRepo.findSalesExchangeById(lockedExchange.id, client);
};

export const createSalesExchange = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let salesReturn;
    if (data.sales_return_id) {
      salesReturn = await retRepo.findSalesReturnById(data.sales_return_id, client);
      if (!salesReturn) {
        throw new NotFoundError(`Sales return with ID ${data.sales_return_id} not found`);
      }
      assertTenantAccess(user, salesReturn.company_id);
      if (requestedCompanyId !== null && Number(salesReturn.company_id) !== Number(requestedCompanyId)) {
        throw new BadRequestError(`Sales return #${data.sales_return_id} belongs to another company`);
      }
      if (salesReturn.settlement_type !== SALES_RETURN_SETTLEMENT_TYPES.EXCHANGE) {
        throw new BadRequestError(
          `Sales return ${salesReturn.return_number} has settlement_type '${salesReturn.settlement_type}', expected 'exchange'`
        );
      }
    } else {
      salesReturn = await createSalesReturnInTransaction(
        client,
        {
          company_id: requestedCompanyId ?? undefined,
          branch_id: data.branch_id,
          original_sale_id: data.original_sale_id,
          stock_location_id: data.stock_location_id,
          return_date: data.exchange_date,
          return_reason: data.return_reason,
          settlement_type: SALES_RETURN_SETTLEMENT_TYPES.EXCHANGE,
          status: SALES_RETURN_STATUSES.DRAFT,
          items: data.return_items,
          notes: data.notes,
        },
        userOrId
      );
    }

    const companyId = Number(salesReturn.company_id);
    const branchId = Number(salesReturn.branch_id);

    let replacementSale = null;
    if (data.replacement_sale_id) {
      replacementSale = await saleRepo.findSaleById(data.replacement_sale_id, client);
      if (!replacementSale || Number(replacementSale.company_id) !== companyId) {
        throw new NotFoundError(`Replacement sale #${data.replacement_sale_id} not found`);
      }
    } else if (Array.isArray(data.replacement_items) && data.replacement_items.length > 0) {
      replacementSale = await createSaleInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          pos_register_id: data.pos_register_id ?? null,
          pos_session_id: data.pos_session_id ?? null,
          stock_location_id: data.stock_location_id ?? salesReturn.stock_location_id,
          customer_id: salesReturn.customer_id ?? null,
          sale_type: SALE_TYPES.POS,
          sale_date: data.exchange_date ?? null,
          status: SALE_STATUSES.DRAFT,
          bill_discount_amount: data.bill_discount_amount ?? 0,
          cess_amount: data.cess_amount ?? 0,
          round_off: data.round_off ?? 0,
          items: data.replacement_items,
          notes: `Replacement sale for return ${salesReturn.return_number}`,
        },
        userOrId
      );
    }

    const exchangeNumber = data.exchange_number
      ? normalizeUpperCode(data.exchange_number)
      : await generateNextPrefixedCode(
          client,
          'sales_exchanges',
          'exchange_number',
          companyId,
          buildYearPrefix('EXC-', data.exchange_date),
          4
        );

    const dupNo = await exRepo.existsByExchangeNumber(companyId, branchId, exchangeNumber, null, client);
    if (dupNo) {
      throw new ConflictError(`Sales exchange number '${exchangeNumber}' already exists in this branch`);
    }

    const returnedAmount = roundMoney(salesReturn.grand_total);
    const replacementAmount = replacementSale ? roundMoney(replacementSale.grand_total) : 0;

    const exchangeId = await exRepo.createSalesExchangeHeader(
      {
        company_id: companyId,
        branch_id: branchId,
        exchange_number: exchangeNumber,
        sales_return_id: salesReturn.id,
        replacement_sale_id: replacementSale ? replacementSale.id : null,
        exchange_date: data.exchange_date ?? null,
        returned_amount: returnedAmount,
        replacement_amount: replacementAmount,
        notes: data.notes ?? null,
        created_by: userId,
      },
      client
    );

    const returnItems = await retRepo.findSalesReturnItems(companyId, salesReturn.id, client);
    const replItems = replacementSale
      ? await saleRepo.findSaleItems(companyId, replacementSale.id, client)
      : [];

    let mapItems;
    if (Array.isArray(data.exchange_items) && data.exchange_items.length > 0) {
      const validRetIds = new Set(returnItems.map((i) => Number(i.id)));
      const validReplIds = new Set(replItems.map((i) => Number(i.id)));
      mapItems = data.exchange_items.map((m) => {
        if (!validRetIds.has(Number(m.sales_return_item_id))) {
          throw new BadRequestError(
            `sales_return_item_id #${m.sales_return_item_id} does not belong to sales return ${salesReturn.return_number}`
          );
        }
        if (m.replacement_sale_item_id && !validReplIds.has(Number(m.replacement_sale_item_id))) {
          throw new BadRequestError(
            `replacement_sale_item_id #${m.replacement_sale_item_id} does not belong to replacement sale`
          );
        }
        return m;
      });
    } else {
      mapItems = returnItems.map((retItem, idx) => {
        const pairedRepl = replItems[idx] || null;
        return {
          sales_return_item_id: retItem.id,
          replacement_sale_item_id: pairedRepl ? pairedRepl.id : null,
          returned_quantity: roundQty(retItem.return_quantity),
          replacement_quantity: pairedRepl ? roundQty(pairedRepl.quantity) : 0,
        };
      });
    }

    await exRepo.replaceSalesExchangeItems(companyId, exchangeId, mapItems, client);

    let resultRow;
    if (data.status === SALES_EXCHANGE_STATUSES.POSTED) {
      const locked = await exRepo.lockSalesExchangeById(exchangeId, client);
      resultRow = await postLockedExchangeInTransaction(
        client,
        locked,
        {
          pos_session_id: data.pos_session_id,
          payments: data.payments || [],
          refunds: data.refunds || [],
          difference_settlement: data.difference_settlement,
        },
        userOrId
      );
    } else {
      resultRow = await exRepo.findSalesExchangeById(exchangeId, client);
    }

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'sales_exchanges',
      entityType: 'SalesExchange',
      entityId: resultRow.id,
      entityName: resultRow.exchange_number,
      companyId: resultRow.company_id,
      userId,
      description: `Created ${resultRow.status} sales exchange ${resultRow.exchange_number}`,
      oldData: null,
      newData: resultRow,
      requestContext,
    });

    return hydrateExchangeDTO(resultRow.company_id, resultRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postSalesExchange = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await exRepo.lockSalesExchangeById(id, client);
    if (!locked) throw new NotFoundError(`Sales exchange with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    const posted = await postLockedExchangeInTransaction(client, locked, data, userOrId);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'sales_exchanges',
      entityType: 'SalesExchange',
      entityId: posted.id,
      entityName: posted.exchange_number,
      companyId: posted.company_id,
      userId,
      description: `Posted sales exchange ${posted.exchange_number}`,
      oldData: locked,
      newData: posted,
      requestContext,
    });

    return hydrateExchangeDTO(posted.company_id, posted);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelSalesExchange = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await exRepo.lockSalesExchangeById(id, client);
    if (!locked) throw new NotFoundError(`Sales exchange with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALES_EXCHANGE_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only 'draft' sales exchanges can be cancelled (current status: '${locked.status}')`
      );
    }

    await exRepo.updateSalesExchangeHeader(locked.id, { status: SALES_EXCHANGE_STATUSES.CANCELLED }, client);
    const cancelled = await exRepo.findSalesExchangeById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'sales_exchanges',
      entityType: 'SalesExchange',
      entityId: cancelled.id,
      entityName: cancelled.exchange_number,
      companyId: cancelled.company_id,
      userId,
      description: `Cancelled draft sales exchange ${cancelled.exchange_number}`,
      oldData: locked,
      newData: cancelled,
      requestContext,
    });

    return hydrateExchangeDTO(cancelled.company_id, cancelled);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
