import { getDatabasePool } from '../../../database/connection.js';
import * as retRepo from './purchaseReturn.repository.js';
import * as invoiceRepo from '../purchaseInvoices/purchaseInvoice.repository.js';
import { syncPurchaseInvoicePaymentStatusInTransaction } from '../purchasePaymentAllocations/purchasePaymentAllocation.service.js';
import {
  PURCHASE_RETURN_SETTLEMENT_TYPES,
  PURCHASE_RETURN_STATUSES,
} from './purchaseReturn.types.js';
import { toPurchaseReturnDTO, toPurchaseReturnsDTO } from './purchaseReturn.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveBranchForCompany,
  resolveDefaultStockLocation,
  verifyStockLocationBelongsToCompany,
  verifyCompanyExists,
  normalizeUpperCode,
  generateNextPrefixedCode,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';
import { postStockMovementInTransaction } from '../../Stock Management/shared/stockPosting.engine.js';
import { postSupplierLedgerEntryInTransaction } from '../../Supplier Management/supplierTransactions/supplierTransaction.service.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareReturnLinesAndTotals = async (client, companyId, invoiceId, rawItems = []) => {
  const prepared = [];
  let subtotal = 0;
  let taxTotal = 0;
  let grandTotal = 0;

  for (const item of rawItems) {
    const invItemRes = await client.query(
      `
        SELECT *
        FROM purchase_invoice_items
        WHERE company_id = $1 AND purchase_invoice_id = $2 AND id = $3
      `,
      [companyId, invoiceId, item.purchase_invoice_item_id]
    );
    if (invItemRes.rowCount === 0) {
      throw new NotFoundError(
        `Purchase invoice item #${item.purchase_invoice_item_id} not found on invoice #${invoiceId}`
      );
    }

    const invItem = invItemRes.rows[0];
    if (item.product_id && Number(item.product_id) !== Number(invItem.product_id)) {
      throw new BadRequestError(
        `Product ID ${item.product_id} does not match invoice item #${invItem.id}`
      );
    }
    if (item.variant_id && Number(item.variant_id) !== Number(invItem.variant_id)) {
      throw new BadRequestError(
        `Variant ID ${item.variant_id} does not match invoice item #${invItem.id}`
      );
    }

    const qty = roundQty(item.quantity);
    const alreadyReturned = await retRepo.getPostedReturnedQtyForInvoiceItem(
      companyId,
      invItem.id,
      client
    );
    const maxReturnable = roundQty(Number(invItem.quantity) - alreadyReturned);
    if (qty > maxReturnable) {
      throw new BadRequestError(
        `Return quantity (${qty}) exceeds returnable invoice quantity (${maxReturnable}) for invoice item #${invItem.id}`
      );
    }

    const unitCost =
      item.unit_cost !== undefined && item.unit_cost !== null
        ? roundMoney(item.unit_cost)
        : roundMoney(invItem.unit_cost);
    const gross = roundMoney(qty * unitCost);

    const origTaxSum =
      Number(invItem.cgst_amount || 0) +
      Number(invItem.sgst_amount || 0) +
      Number(invItem.igst_amount || 0);
    const proratedTax =
      Number(invItem.quantity) > 0
        ? roundMoney((origTaxSum / Number(invItem.quantity)) * qty)
        : 0;
    const taxAmount =
      item.tax_amount !== undefined && item.tax_amount !== null
        ? roundMoney(item.tax_amount)
        : proratedTax;
    const lineTotal =
      item.line_total !== undefined && item.line_total !== null
        ? roundMoney(item.line_total)
        : roundMoney(gross + taxAmount);

    subtotal = roundMoney(subtotal + gross);
    taxTotal = roundMoney(taxTotal + taxAmount);
    grandTotal = roundMoney(grandTotal + lineTotal);

    prepared.push({
      purchase_invoice_item_id: invItem.id,
      product_id: invItem.product_id,
      variant_id: invItem.variant_id,
      quantity: qty,
      unit_cost: unitCost,
      tax_amount: taxAmount,
      line_total: lineTotal,
    });
  }

  return {
    preparedItems: prepared,
    subtotal,
    tax_amount: taxTotal,
    grand_total: grandTotal,
  };
};

const postReturnInTransaction = async (
  client,
  lockedReturn,
  items,
  options = {},
  user = null,
  userId = null
) => {
  const lockedInvoice = await invoiceRepo.lockPurchaseInvoiceById(
    lockedReturn.purchase_invoice_id,
    client
  );
  if (!lockedInvoice || lockedInvoice.status === 'draft' || lockedInvoice.status === 'cancelled') {
    throw new BadRequestError('Purchase invoice must be posted before posting a purchase return');
  }

  for (const item of items) {
    const invItemRes = await client.query(
      'SELECT * FROM purchase_invoice_items WHERE company_id = $1 AND id = $2 FOR UPDATE',
      [lockedReturn.company_id, item.purchase_invoice_item_id]
    );
    const invItem = invItemRes.rows[0];
    const alreadyReturned = await retRepo.getPostedReturnedQtyForInvoiceItem(
      lockedReturn.company_id,
      item.purchase_invoice_item_id,
      client
    );
    const remaining = roundQty(Number(invItem.quantity) - alreadyReturned);
    if (roundQty(item.quantity) > remaining) {
      throw new BadRequestError(
        `Return quantity (${item.quantity}) exceeds remaining returnable quantity (${remaining}) on invoice item #${invItem.id}`
      );
    }
  }

  const shouldDeductStock = options.deduct_stock !== false;
  if (shouldDeductStock) {
    const targetLocation = options.stock_location_id
      ? await verifyStockLocationBelongsToCompany(
          client,
          options.stock_location_id,
          lockedReturn.company_id
        )
      : await resolveDefaultStockLocation(
          client,
          lockedReturn.company_id,
          lockedReturn.branch_id
        );

    for (const item of items) {
      await postStockMovementInTransaction(
        client,
        {
          company_id: lockedReturn.company_id,
          branch_id: lockedReturn.branch_id,
          stock_location_id: targetLocation.id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          movement_type: 'purchase_return',
          source_type: 'purchase_return',
          source_id: lockedReturn.id,
          source_item_id: item.id,
          quantity_in: 0,
          quantity_out: Number(item.quantity),
          unit_cost: Number(item.unit_cost || 0),
          remarks: `Returned to supplier via ${lockedReturn.return_number}`,
        },
        user,
        userId
      );
    }
  }

  await client.query(
    `
      UPDATE purchase_returns
      SET status = 'posted',
          posted_by = $1,
          posted_at = NOW()
      WHERE id = $2
    `,
    [userId, lockedReturn.id]
  );

  if (
    (lockedReturn.settlement_type === PURCHASE_RETURN_SETTLEMENT_TYPES.SUPPLIER_CREDIT ||
      lockedReturn.settlement_type === PURCHASE_RETURN_SETTLEMENT_TYPES.REFUND) &&
    Number(lockedReturn.grand_total) > 0
  ) {
    await postSupplierLedgerEntryInTransaction(
      client,
      {
        company_id: lockedReturn.company_id,
        branch_id: lockedReturn.branch_id,
        supplier_id: lockedReturn.supplier_id,
        transaction_date: lockedReturn.return_date,
        transaction_type: 'purchase_return',
        reference_type: 'purchase_return',
        reference_id: lockedReturn.id,
        reference_no: lockedReturn.return_number,
        debit_amount: Number(lockedReturn.grand_total),
        credit_amount: 0,
        description: `Purchase return ${lockedReturn.return_number} against invoice ${lockedInvoice.invoice_number}`,
      },
      user,
      userId
    );
  }

  if (lockedReturn.settlement_type === PURCHASE_RETURN_SETTLEMENT_TYPES.SUPPLIER_CREDIT) {
    await syncPurchaseInvoicePaymentStatusInTransaction(
      client,
      lockedReturn.company_id,
      lockedInvoice.id,
      lockedInvoice.grand_total
    );
  }
};

export const getPurchaseReturns = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await retRepo.findPurchaseReturns({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    purchase_returns: toPurchaseReturnsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getPurchaseReturnsByInvoice = async (invoiceId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const invRes = await pool.query('SELECT id, company_id FROM purchase_invoices WHERE id = $1', [
    invoiceId,
  ]);
  if (invRes.rowCount === 0) {
    throw new NotFoundError(`Purchase invoice with ID ${invoiceId} not found`);
  }
  const invCompanyId = Number(invRes.rows[0].company_id);
  assertTenantAccess(user, invCompanyId);
  if (effectiveCompanyId !== null && effectiveCompanyId !== invCompanyId) {
    throw new NotFoundError(`Purchase invoice #${invoiceId} not found in company ${effectiveCompanyId}`);
  }

  const rows = await retRepo.findPurchaseReturnsByInvoiceId(invCompanyId, Number(invoiceId));
  return toPurchaseReturnsDTO(rows);
};

export const getPurchaseReturnById = async (id, user = null) => {
  const row = await retRepo.findPurchaseReturnById(id);
  if (!row) {
    throw new NotFoundError(`Purchase return with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toPurchaseReturnDTO(row);
};

export const createPurchaseReturn = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockedInvoice = await invoiceRepo.lockPurchaseInvoiceById(
      data.purchase_invoice_id,
      client
    );
    if (!lockedInvoice) {
      throw new NotFoundError(`Purchase invoice #${data.purchase_invoice_id} not found`);
    }
    assertTenantAccess(user, lockedInvoice.company_id);

    const companyId = Number(lockedInvoice.company_id);
    if (requestedCompanyId !== null && companyId !== requestedCompanyId) {
      throw new BadRequestError(
        `Purchase invoice #${lockedInvoice.id} does not belong to company ${requestedCompanyId}`
      );
    }
    await verifyCompanyExists(client, companyId);

    if (lockedInvoice.status === 'draft' || lockedInvoice.status === 'cancelled') {
      throw new BadRequestError(
        `Purchase returns can only be created against posted invoices (status: '${lockedInvoice.status}')`
      );
    }
    if (data.supplier_id && Number(data.supplier_id) !== Number(lockedInvoice.supplier_id)) {
      throw new BadRequestError('Supplier ID mismatch with referenced purchase invoice');
    }

    const branchId = await resolveBranchForCompany(
      client,
      companyId,
      data.branch_id || lockedInvoice.branch_id,
      user
    );

    let returnNumber;
    if (data.return_number) {
      returnNumber = normalizeUpperCode(data.return_number);
      const dup = await retRepo.existsByReturnNumber(companyId, branchId, returnNumber, client);
      if (dup) {
        throw new ConflictError(`Return number '${returnNumber}' already exists in branch #${branchId}`);
      }
    } else {
      returnNumber = await generateNextPrefixedCode(
        client,
        'purchase_returns',
        'return_number',
        companyId,
        'PRET-',
        5
      );
    }

    const { preparedItems, subtotal, tax_amount, grand_total } =
      await prepareReturnLinesAndTotals(client, companyId, lockedInvoice.id, data.items);

    const returnId = await retRepo.createPurchaseReturn(
      {
        company_id: companyId,
        branch_id: branchId,
        supplier_id: lockedInvoice.supplier_id,
        purchase_invoice_id: lockedInvoice.id,
        return_number: returnNumber,
        supplier_credit_note_number: data.supplier_credit_note_number,
        return_date: data.return_date,
        reason: data.reason,
        settlement_type: data.settlement_type || PURCHASE_RETURN_SETTLEMENT_TYPES.SUPPLIER_CREDIT,
        subtotal,
        tax_amount,
        grand_total,
      },
      client
    );

    await retRepo.insertPurchaseReturnItems(companyId, returnId, preparedItems, client);

    if (data.post_immediately) {
      const lockedRet = await retRepo.lockPurchaseReturnById(returnId, client);
      const items = await retRepo.findPurchaseReturnItems(companyId, returnId, client);
      await postReturnInTransaction(
        client,
        lockedRet,
        items,
        {
          stock_location_id: data.stock_location_id,
          deduct_stock: data.deduct_stock,
        },
        user,
        userId
      );
    }

    const created = await retRepo.findPurchaseReturnById(returnId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_returns',
      entityType: 'PurchaseReturn',
      entityId: created.id,
      entityName: created.return_number,
      companyId: created.company_id,
      userId,
      description: `Created ${created.status} purchase return ${created.return_number} (₹${created.grand_total})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPurchaseReturnDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePurchaseReturn = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockPurchaseReturnById(id, client);
    if (!locked) throw new NotFoundError(`Purchase return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft purchase returns can be updated (status: '${locked.status}')`);
    }

    const oldSnapshot = await retRepo.findPurchaseReturnById(id, client);
    let updatePayload = { ...data };

    if (Array.isArray(data.items)) {
      const { preparedItems, subtotal, tax_amount, grand_total } =
        await prepareReturnLinesAndTotals(
          client,
          locked.company_id,
          locked.purchase_invoice_id,
          data.items
        );
      await retRepo.deletePurchaseReturnItems(locked.company_id, id, client);
      await retRepo.insertPurchaseReturnItems(locked.company_id, id, preparedItems, client);
      updatePayload = { ...updatePayload, subtotal, tax_amount, grand_total };
    }

    await retRepo.updatePurchaseReturnHeader(id, updatePayload, client);
    const updated = await retRepo.findPurchaseReturnById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'purchase_returns',
      entityType: 'PurchaseReturn',
      entityId: id,
      entityName: updated.return_number,
      companyId: locked.company_id,
      userId,
      description: `Updated draft purchase return ${updated.return_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toPurchaseReturnDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postPurchaseReturn = async (
  id,
  options = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockPurchaseReturnById(id, client);
    if (!locked) throw new NotFoundError(`Purchase return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft purchase returns can be posted (status: '${locked.status}')`);
    }

    const items = await retRepo.findPurchaseReturnItems(locked.company_id, locked.id, client);
    if (items.length === 0) {
      throw new BadRequestError('Cannot post a purchase return with zero items');
    }

    await postReturnInTransaction(client, locked, items, options, user, userId);

    const updated = await retRepo.findPurchaseReturnById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'purchase_returns',
      entityType: 'PurchaseReturn',
      entityId: updated.id,
      entityName: updated.return_number,
      companyId: updated.company_id,
      userId,
      description: `Posted purchase return ${updated.return_number} to stock and supplier ledger`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseReturnDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelPurchaseReturn = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await retRepo.lockPurchaseReturnById(id, client);
    if (!locked) throw new NotFoundError(`Purchase return with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft purchase returns can be cancelled (status: '${locked.status}')`);
    }

    await client.query(`UPDATE purchase_returns SET status = 'cancelled' WHERE id = $1`, [id]);
    const updated = await retRepo.findPurchaseReturnById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'purchase_returns',
      entityType: 'PurchaseReturn',
      entityId: id,
      entityName: updated.return_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled draft purchase return ${updated.return_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseReturnDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deletePurchaseReturn = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await retRepo.findPurchaseReturnById(id, client);
    if (!existing) throw new NotFoundError(`Purchase return with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== PURCHASE_RETURN_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft purchase returns can be deleted');
    }

    await retRepo.deleteDraftReturn(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'purchase_returns',
      entityType: 'PurchaseReturn',
      entityId: id,
      entityName: existing.return_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft purchase return ${existing.return_number}`,
      oldData: existing,
      newData: null,
      requestContext,
    });

    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
