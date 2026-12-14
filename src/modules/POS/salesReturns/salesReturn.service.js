import { getDatabasePool } from '../../../database/connection.js';
import * as retRepo from './salesReturn.repository.js';
import * as saleRepo from '../sales/sale.repository.js';
import { SALE_STATUSES } from '../sales/sale.types.js';
import {
  SALES_RETURN_STATUSES,
  SALES_RETURN_SETTLEMENT_TYPES,
  STOCK_DISPOSITIONS,
} from './salesReturn.types.js';
import { toSalesReturnDTO, toSalesReturnsDTO, toSalesReturnRefundDTO } from './salesReturn.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import { postStockMovementInTransaction } from '../../Stock Management/shared/stockPosting.engine.js';
import { postLedgerEntryInTransaction } from '../../Customer management/customerTransactions/customerTransaction.service.js';
import { CUSTOMER_TRANSACTION_TYPES } from '../../Customer management/customerTransactions/customerTransaction.types.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyStockLocationBelongsToCompany,
  verifyPaymentMethodInCompany,
  verifyProductVariantInCompany,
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

const hydrateSalesReturnDTO = async (companyId, row, db = null) => {
  if (!row) return null;
  const [items, refunds] = await Promise.all([
    retRepo.findSalesReturnItems(companyId, row.id, db),
    retRepo.findSalesReturnRefunds(companyId, row.id, db),
  ]);
  return toSalesReturnDTO({ ...row, items, refunds });
};

export const getSalesReturns = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await retRepo.findSalesReturns({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    sales_returns: toSalesReturnsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSalesReturnsBySaleId = async (saleId, user = null) => {
  const pool = getPool();
  const sale = await saleRepo.findSaleById(saleId, pool);
  if (!sale) throw new NotFoundError(`Sale with ID ${saleId} not found`);
  assertTenantAccess(user, sale.company_id);

  const rows = await retRepo.findSalesReturnsBySaleId(sale.company_id, sale.id, pool);
  return toSalesReturnsDTO(rows);
};

export const getSalesReturnStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  const raw = await retRepo.getSalesReturnStats(effectiveCompanyId, branchId);
  return {
    total_returns: Number(raw.total_returns || 0),
    draft_count: Number(raw.draft_count || 0),
    posted_count: Number(raw.posted_count || 0),
    cancelled_count: Number(raw.cancelled_count || 0),
    total_returned_amount: roundMoney(raw.total_returned_amount),
  };
};

export const getSalesReturnById = async (id, user = null) => {
  const row = await retRepo.findSalesReturnById(id);
  if (!row) throw new NotFoundError(`Sales return with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return hydrateSalesReturnDTO(row.company_id, row);
};

const prepareReturnLinesInTransaction = async (client, companyId, originalSaleId, rawItems = []) => {
  const origItems = await saleRepo.findSaleItems(companyId, originalSaleId, client);
  const origById = new Map(origItems.map((i) => [Number(i.id), i]));
  const seenOrigItemIds = new Set();

  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;
  let grandTotal = 0;
  const prepared = [];

  for (const input of rawItems) {
    const origItemId = Number(input.original_sale_item_id);
    if (seenOrigItemIds.has(origItemId)) {
      throw new BadRequestError(`Duplicate original_sale_item_id ${origItemId} in return payload`);
    }
    seenOrigItemIds.add(origItemId);

    const origItem = origById.get(origItemId);
    if (!origItem) {
      throw new NotFoundError(
        `Original sale item #${origItemId} does not belong to sale #${originalSaleId}`
      );
    }

    const origQty = roundQty(origItem.quantity);
    const retQty = roundQty(input.return_quantity);
    const alreadyReturned = roundQty(
      await retRepo.getPostedReturnedQtyForItem(companyId, origItemId, client)
    );
    const remainingReturnable = roundQty(Math.max(0, origQty - alreadyReturned));

    if (retQty > remainingReturnable + 0.0001) {
      throw new BadRequestError(
        `Return quantity (${retQty}) exceeds remaining returnable quantity (${remainingReturnable}) for "${origItem.product_name_snapshot}"`
      );
    }

    const isFullLine = Math.abs(retQty - origQty) < 0.0001;
    const ratio = origQty > 0 ? retQty / origQty : 0;

    const unitPrice = roundMoney(origItem.unit_price);
    const lineGross = roundMoney(unitPrice * retQty);
    const lineDiscount = isFullLine
      ? roundMoney(origItem.discount_amount)
      : roundMoney(Number(origItem.discount_amount || 0) * ratio);
    const lineTaxable = roundMoney(lineGross - lineDiscount);

    const origTaxSum = roundMoney(
      Number(origItem.cgst_amount || 0) +
        Number(origItem.sgst_amount || 0) +
        Number(origItem.igst_amount || 0)
    );
    const lineTax = isFullLine ? origTaxSum : roundMoney(origTaxSum * ratio);
    const lineTotal = roundMoney(lineTaxable + lineTax);

    subtotal = roundMoney(subtotal + lineGross);
    discountTotal = roundMoney(discountTotal + lineDiscount);
    taxTotal = roundMoney(taxTotal + lineTax);
    grandTotal = roundMoney(grandTotal + lineTotal);

    prepared.push({
      original_sale_item_id: origItemId,
      product_id: Number(origItem.product_id),
      variant_id: Number(origItem.variant_id),
      sku_snapshot: origItem.sku_snapshot ?? null,
      product_name_snapshot: origItem.product_name_snapshot,
      return_quantity: retQty,
      unit_price: unitPrice,
      unit_cost: roundMoney(origItem.unit_cost || 0),
      discount_amount: lineDiscount,
      taxable_amount: lineTaxable,
      tax_amount: lineTax,
      line_total: lineTotal,
      stock_disposition: input.stock_disposition || STOCK_DISPOSITIONS.RESALABLE,
      remarks: input.remarks ?? null,
    });
  }

  return {
    items: prepared,
    totals: { subtotal, discount_amount: discountTotal, tax_amount: taxTotal, grand_total: grandTotal },
  };
};

export const insertReturnRefundsInTransaction = async (
  client,
  lockedReturn,
  refunds = [],
  userId = null
) => {
  const companyId = Number(lockedReturn.company_id);
  const branchId = Number(lockedReturn.branch_id);
  const existingRefunded = roundMoney(
    await retRepo.getRefundedTotalForReturn(companyId, lockedReturn.id, client)
  );
  const incomingTotal = roundMoney(
    refunds.reduce((sum, r) => sum + Number(r.refund_amount || 0), 0)
  );
  const returnTotal = roundMoney(lockedReturn.grand_total);

  if (existingRefunded + incomingTotal > returnTotal + 0.01) {
    throw new BadRequestError(
      `Total refund amount (₹${existingRefunded + incomingTotal}) exceeds return grand total (₹${returnTotal})`
    );
  }

  const inserted = [];
  for (const r of refunds) {
    const method = await verifyPaymentMethodInCompany(client, r.payment_method_id, companyId, {
      requireActive: true,
    });
    if (method.requires_reference && (!r.reference_number || !String(r.reference_number).trim())) {
      throw new BadRequestError(
        `Reference number is required for refund method "${method.method_name}"`
      );
    }
    if (method.method_type === 'customer_credit') {
      throw new BadRequestError('Refund payout cannot use customer_credit payment method; set settlement_type=customer_credit instead');
    }

    const refundNumber = r.refund_number
      ? normalizeUpperCode(r.refund_number)
      : await generateNextPrefixedCode(
          client,
          'sales_return_refunds',
          'refund_number',
          companyId,
          buildYearPrefix('SRF-', r.refund_date),
          4
        );

    const dupRefNo = await retRepo.existsByRefundNumber(companyId, refundNumber, client);
    if (dupRefNo) {
      throw new ConflictError(`Refund number '${refundNumber}' already exists in this company`);
    }

    const row = await retRepo.insertSalesReturnRefund(
      {
        company_id: companyId,
        branch_id: branchId,
        sales_return_id: lockedReturn.id,
        payment_method_id: method.id,
        refund_number: refundNumber,
        refund_date: r.refund_date ?? null,
        refund_amount: roundMoney(r.refund_amount),
        reference_number: r.reference_number ? String(r.reference_number).trim() : null,
        notes: r.notes ?? null,
        created_by: userId,
      },
      client
    );
    inserted.push({ ...row, method_code: method.method_code, method_name: method.method_name, method_type: method.method_type });
  }

  return { inserted, incomingTotal };
};

export const postLockedSalesReturnInTransaction = async (
  client,
  lockedReturn,
  options = {},
  userOrId = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  if (lockedReturn.status !== SALES_RETURN_STATUSES.DRAFT) {
    throw new BadRequestError(
      `Only 'draft' sales returns can be posted (current status: '${lockedReturn.status}')`
    );
  }

  const companyId = Number(lockedReturn.company_id);
  const branchId = Number(lockedReturn.branch_id);

  const originalSale = await saleRepo.lockSaleById(lockedReturn.original_sale_id, client);
  if (!originalSale || Number(originalSale.company_id) !== companyId) {
    throw new NotFoundError(`Original sale #${lockedReturn.original_sale_id} not found`);
  }
  if (
    originalSale.status !== SALE_STATUSES.POSTED &&
    originalSale.status !== SALE_STATUSES.PARTIALLY_RETURNED
  ) {
    throw new BadRequestError(
      `Returns can only be posted against 'posted' or 'partially_returned' sales (current: '${originalSale.status}')`
    );
  }

  const returnItems = await retRepo.findSalesReturnItems(companyId, lockedReturn.id, client);
  if (returnItems.length === 0) {
    throw new BadRequestError(`Sales return ${lockedReturn.return_number} has no items to post`);
  }

  const origItems = await saleRepo.findSaleItems(companyId, originalSale.id, client);
  const origById = new Map(origItems.map((i) => [Number(i.id), i]));

  for (const item of returnItems) {
    const origItem = origById.get(Number(item.original_sale_item_id));
    if (!origItem) {
      throw new BadRequestError(`Original sale item #${item.original_sale_item_id} missing on sale`);
    }

    const alreadyReturned = roundQty(
      await retRepo.getPostedReturnedQtyForItem(companyId, origItem.id, client)
    );
    const retQty = roundQty(item.return_quantity);
    if (alreadyReturned + retQty > roundQty(origItem.quantity) + 0.0001) {
      throw new BadRequestError(
        `Return quantity (${retQty}) exceeds remaining returnable quantity for "${item.product_name_snapshot}"`
      );
    }

    if (item.stock_disposition !== STOCK_DISPOSITIONS.NO_RESTOCK) {
      const variantMeta = await verifyProductVariantInCompany(
        client,
        item.product_id,
        item.variant_id,
        companyId
      );
      if (variantMeta.track_stock !== false) {
        let targetLocationId = Number(lockedReturn.stock_location_id);
        if (
          item.stock_disposition === STOCK_DISPOSITIONS.DAMAGED ||
          item.stock_disposition === STOCK_DISPOSITIONS.QUARANTINE
        ) {
          const dispLoc = await retRepo.findDispositionStockLocation(
            companyId,
            branchId,
            item.stock_disposition,
            client
          );
          if (dispLoc) {
            targetLocationId = Number(dispLoc.id);
          }
        }

        await postStockMovementInTransaction(
          client,
          {
            company_id: companyId,
            branch_id: branchId,
            stock_location_id: targetLocationId,
            product_id: item.product_id,
            variant_id: item.variant_id,
            movement_type: 'sale_return',
            source_type: options.source_type || 'sales_return',
            source_id: lockedReturn.id,
            source_item_id: item.id,
            quantity_in: retQty,
            unit_cost: roundMoney(origItem.unit_cost || 0),
            remarks: `Return ${lockedReturn.return_number} (${item.stock_disposition}) from ${originalSale.sale_number}`,
          },
          user,
          userId
        );
      }
    }
  }

  let refundedAmount = 0;
  if (Array.isArray(options.refunds) && options.refunds.length > 0) {
    const res = await insertReturnRefundsInTransaction(client, lockedReturn, options.refunds, userId);
    refundedAmount = res.incomingTotal;
  }

  await retRepo.updateSalesReturnHeader(
    lockedReturn.id,
    {
      status: SALES_RETURN_STATUSES.POSTED,
      posted_by: userId,
      posted_at: new Date(),
      ...(options.notes !== undefined ? { notes: options.notes } : {}),
    },
    client
  );

  // Sync original sale status (`partially_returned` vs `returned`)
  const { totalSold, totalReturned } = await retRepo.getSaleSoldVsReturnedSummary(
    companyId,
    originalSale.id,
    client
  );
  const nextSaleStatus =
    totalReturned >= totalSold && totalSold > 0
      ? SALE_STATUSES.RETURNED
      : SALE_STATUSES.PARTIALLY_RETURNED;
  await saleRepo.updateSaleHeader(originalSale.id, { status: nextSaleStatus }, client);

  if (lockedReturn.customer_id && !options.skipCustomerLedger) {
    const returnGrandTotal = roundMoney(lockedReturn.grand_total);
    if (returnGrandTotal > 0) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          customer_id: lockedReturn.customer_id,
          transaction_date: lockedReturn.return_date,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.SALES_RETURN,
          reference_type: 'sales_return',
          reference_id: lockedReturn.id,
          reference_no: lockedReturn.return_number,
          debit_amount: 0,
          credit_amount: returnGrandTotal,
          description: `Sales return ${lockedReturn.return_number} against ${originalSale.invoice_number || originalSale.sale_number}`,
        },
        userId
      );
    }

    if (refundedAmount > 0) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          customer_id: lockedReturn.customer_id,
          transaction_date: lockedReturn.return_date,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
          reference_type: 'sales_return_refund',
          reference_id: lockedReturn.id,
          reference_no: lockedReturn.return_number,
          debit_amount: refundedAmount,
          credit_amount: 0,
          description: `Refund paid out for sales return ${lockedReturn.return_number}`,
        },
        userId
      );
    }
  }

  return retRepo.findSalesReturnById(lockedReturn.id, client);
};

export const createSalesReturnInTransaction = async (
  client,
  data,
  userOrId = null,
  internalOptions = {}
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const originalSale = await saleRepo.lockSaleById(data.original_sale_id, client);
  if (!originalSale) {
    throw new NotFoundError(`Original sale #${data.original_sale_id} not found`);
  }
  assertTenantAccess(user, originalSale.company_id);

  if (requestedCompanyId !== null && Number(originalSale.company_id) !== Number(requestedCompanyId)) {
    throw new BadRequestError(`Original sale #${data.original_sale_id} belongs to another company`);
  }

  const companyId = Number(originalSale.company_id);
  const branchId = Number(originalSale.branch_id);

  const settlementType = data.settlement_type || SALES_RETURN_SETTLEMENT_TYPES.REFUND;
  if (settlementType === SALES_RETURN_SETTLEMENT_TYPES.CUSTOMER_CREDIT && !originalSale.customer_id) {
    throw new BadRequestError(
      'Customer credit settlement requires a registered customer on the original sale'
    );
  }

  const stockLocationId = data.stock_location_id
    ? Number(data.stock_location_id)
    : Number(originalSale.stock_location_id);
  const loc = await verifyStockLocationBelongsToCompany(client, stockLocationId, companyId);
  if (Number(loc.branch_id) !== branchId) {
    throw new BadRequestError('Return stock location must belong to the same branch as the sale');
  }

  const { items, totals } = await prepareReturnLinesInTransaction(
    client,
    companyId,
    originalSale.id,
    data.items
  );

  const returnNumber = data.return_number
    ? normalizeUpperCode(data.return_number)
    : await generateNextPrefixedCode(
        client,
        'sales_returns',
        'return_number',
        companyId,
        buildYearPrefix('SRET-', data.return_date),
        4
      );

  const dupNo = await retRepo.existsByReturnNumber(companyId, branchId, returnNumber, null, client);
  if (dupNo) {
    throw new ConflictError(`Sales return number '${returnNumber}' already exists in this branch`);
  }

  const returnId = await retRepo.createSalesReturnHeader(
    {
      company_id: companyId,
      branch_id: branchId,
      original_sale_id: originalSale.id,
      customer_id: originalSale.customer_id ?? null,
      stock_location_id: stockLocationId,
      return_number: returnNumber,
      return_date: data.return_date ?? null,
      return_reason: data.return_reason || 'other',
      settlement_type: settlementType,
      ...totals,
      notes: data.notes ?? null,
      created_by: userId,
    },
    client
  );

  await retRepo.replaceSalesReturnItems(companyId, returnId, items, client);

  const targetStatus = data.status || SALES_RETURN_STATUSES.POSTED;
  if (targetStatus === SALES_RETURN_STATUSES.POSTED) {
    const lockedReturn = await retRepo.lockSalesReturnById(returnId, client);
    return postLockedSalesReturnInTransaction(
      client,
      lockedReturn,
      {
        refunds: data.refunds || [],
        source_type: internalOptions.source_type || 'sales_return',
        skipCustomerLedger: internalOptions.skipCustomerLedger || false,
      },
      userOrId
    );
  }

  return retRepo.findSalesReturnById(returnId, client);
};

export const createSalesReturn = async (data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const createdRow = await createSalesReturnInTransaction(client, data, userOrId);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'sales_returns',
      entityType: 'SalesReturn',
      entityId: createdRow.id,
      entityName: createdRow.return_number,
      companyId: createdRow.company_id,
      userId,
      description: `Created ${createdRow.status} sales return ${createdRow.return_number}`,
      oldData: null,
      newData: createdRow,
      requestContext,
    });

    return hydrateSalesReturnDTO(createdRow.company_id, createdRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSalesReturn = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockSalesReturnById(id, client);
    if (!locked) throw new NotFoundError(`Sales return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALES_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only 'draft' sales returns can be modified (current status: '${locked.status}')`
      );
    }

    const companyId = Number(locked.company_id);
    const branchId = Number(locked.branch_id);

    let stockLocationId = locked.stock_location_id;
    if (data.stock_location_id !== undefined) {
      const loc = await verifyStockLocationBelongsToCompany(client, data.stock_location_id, companyId);
      if (Number(loc.branch_id) !== branchId) {
        throw new BadRequestError('Return stock location must belong to the same branch');
      }
      stockLocationId = loc.id;
    }

    const nextSettlement = data.settlement_type ?? locked.settlement_type;
    if (nextSettlement === SALES_RETURN_SETTLEMENT_TYPES.CUSTOMER_CREDIT && !locked.customer_id) {
      throw new BadRequestError('Customer credit settlement requires a registered customer');
    }

    let totalsUpdate = {};
    if (data.items) {
      const { items, totals } = await prepareReturnLinesInTransaction(
        client,
        companyId,
        locked.original_sale_id,
        data.items
      );
      await retRepo.replaceSalesReturnItems(companyId, locked.id, items, client);
      totalsUpdate = totals;
    }

    await retRepo.updateSalesReturnHeader(
      locked.id,
      {
        stock_location_id: stockLocationId,
        return_date: data.return_date ?? locked.return_date,
        return_reason: data.return_reason ?? locked.return_reason,
        settlement_type: nextSettlement,
        notes: data.notes !== undefined ? data.notes : locked.notes,
        ...totalsUpdate,
      },
      client
    );

    const updated = await retRepo.findSalesReturnById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'sales_returns',
      entityType: 'SalesReturn',
      entityId: updated.id,
      entityName: updated.return_number,
      companyId: updated.company_id,
      userId,
      description: `Updated draft sales return ${updated.return_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return hydrateSalesReturnDTO(updated.company_id, updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postSalesReturn = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockSalesReturnById(id, client);
    if (!locked) throw new NotFoundError(`Sales return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    const posted = await postLockedSalesReturnInTransaction(client, locked, data, userOrId);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'sales_returns',
      entityType: 'SalesReturn',
      entityId: posted.id,
      entityName: posted.return_number,
      companyId: posted.company_id,
      userId,
      description: `Posted sales return ${posted.return_number}`,
      oldData: locked,
      newData: posted,
      requestContext,
    });

    return hydrateSalesReturnDTO(posted.company_id, posted);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const addSalesReturnRefunds = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockSalesReturnById(id, client);
    if (!locked) throw new NotFoundError(`Sales return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALES_RETURN_STATUSES.POSTED) {
      throw new BadRequestError('Refunds can only be added to posted sales returns');
    }

    const { inserted, incomingTotal } = await insertReturnRefundsInTransaction(
      client,
      locked,
      data.refunds,
      userId
    );

    if (locked.customer_id && incomingTotal > 0) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          customer_id: locked.customer_id,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
          reference_type: 'sales_return_refund',
          reference_id: locked.id,
          reference_no: locked.return_number,
          debit_amount: incomingTotal,
          credit_amount: 0,
          description: `Refund paid out for sales return ${locked.return_number}`,
        },
        userId
      );
    }

    const updated = await retRepo.findSalesReturnById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'REFUND',
      module: 'sales_returns',
      entityType: 'SalesReturn',
      entityId: updated.id,
      entityName: updated.return_number,
      companyId: updated.company_id,
      userId,
      description: `Recorded refund payout of ₹${incomingTotal} for return ${updated.return_number}`,
      oldData: locked,
      newData: inserted,
      requestContext,
    });

    return {
      sales_return: await hydrateSalesReturnDTO(updated.company_id, updated),
      added_refunds: inserted.map(toSalesReturnRefundDTO),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelSalesReturn = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockSalesReturnById(id, client);
    if (!locked) throw new NotFoundError(`Sales return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALES_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only 'draft' sales returns can be cancelled (current status: '${locked.status}')`
      );
    }

    await retRepo.updateSalesReturnHeader(
      locked.id,
      { status: SALES_RETURN_STATUSES.CANCELLED },
      client
    );
    const cancelled = await retRepo.findSalesReturnById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'sales_returns',
      entityType: 'SalesReturn',
      entityId: cancelled.id,
      entityName: cancelled.return_number,
      companyId: cancelled.company_id,
      userId,
      description: `Cancelled draft sales return ${cancelled.return_number}`,
      oldData: locked,
      newData: cancelled,
      requestContext,
    });

    return hydrateSalesReturnDTO(cancelled.company_id, cancelled);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
