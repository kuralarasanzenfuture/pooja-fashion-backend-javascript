import { getDatabasePool } from '../../../database/connection.js';
import * as invoiceRepo from './purchaseInvoice.repository.js';
import { PURCHASE_INVOICE_STATUSES } from './purchaseInvoice.types.js';
import { toPurchaseInvoiceDTO, toPurchaseInvoicesDTO } from './purchaseInvoice.mapper.js';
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
  verifyCompanyExists,
  verifySupplierBelongsToCompany,
  verifyPurchaseOrderInCompany,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';
import { postSupplierLedgerEntryInTransaction } from '../../Supplier Management/supplierTransactions/supplierTransaction.service.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareInvoiceLinesAndTotals = async (client, companyId, rawItems = [], headerCharges = {}) => {
  const preparedItems = [];
  let subtotal = 0;
  let itemsDiscount = 0;
  let taxableSum = 0;
  let cgstSum = 0;
  let sgstSum = 0;
  let igstSum = 0;
  let linesSum = 0;

  for (const item of rawItems) {
    const variant = await verifyProductVariantInCompany(
      client,
      item.product_id,
      item.variant_id,
      companyId
    );
    const unitId = item.unit_id || variant.default_unit_id;
    await verifyUnitInCompany(client, unitId, companyId);

    if (item.goods_receipt_item_id) {
      const grnItemRes = await client.query(
        'SELECT id FROM goods_receipt_items WHERE company_id = $1 AND id = $2',
        [companyId, item.goods_receipt_item_id]
      );
      if (grnItemRes.rowCount === 0) {
        throw new NotFoundError(`Goods receipt item #${item.goods_receipt_item_id} not found`);
      }
    }

    const qty = roundQty(item.quantity);
    const unitCost = roundMoney(item.unit_cost || 0);
    const gross = roundMoney(qty * unitCost);
    const discount = roundMoney(item.discount_amount || 0);
    if (discount > gross) {
      throw new BadRequestError(`Item discount (${discount}) exceeds gross amount (${gross})`);
    }

    const taxable =
      item.taxable_amount !== undefined && item.taxable_amount !== null
        ? roundMoney(item.taxable_amount)
        : roundMoney(gross - discount);
    const cgst = roundMoney(item.cgst_amount || 0);
    const sgst = roundMoney(item.sgst_amount || 0);
    const igst = roundMoney(item.igst_amount || 0);
    const lineTotal =
      item.line_total !== undefined && item.line_total !== null
        ? roundMoney(item.line_total)
        : roundMoney(taxable + cgst + sgst + igst);

    subtotal = roundMoney(subtotal + gross);
    itemsDiscount = roundMoney(itemsDiscount + discount);
    taxableSum = roundMoney(taxableSum + taxable);
    cgstSum = roundMoney(cgstSum + cgst);
    sgstSum = roundMoney(sgstSum + sgst);
    igstSum = roundMoney(igstSum + igst);
    linesSum = roundMoney(linesSum + lineTotal);

    preparedItems.push({
      goods_receipt_item_id: item.goods_receipt_item_id ?? null,
      product_id: variant.product_id,
      variant_id: variant.variant_id,
      unit_id: unitId,
      sku_snapshot:
        item.sku_snapshot || variant.default_sku || variant.variant_code || variant.product_code,
      product_name_snapshot: item.product_name_snapshot || variant.product_name,
      variant_name_snapshot:
        item.variant_name_snapshot !== undefined
          ? item.variant_name_snapshot
          : variant.variant_name || null,
      quantity: qty,
      unit_cost: unitCost,
      discount_amount: discount,
      taxable_amount: taxable,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      line_total: lineTotal,
    });
  }

  const totalDiscount =
    headerCharges.discount_amount !== undefined && headerCharges.discount_amount !== null
      ? roundMoney(headerCharges.discount_amount)
      : itemsDiscount;
  const extraDiscount = roundMoney(Math.max(0, totalDiscount - itemsDiscount));
  const cess = roundMoney(headerCharges.cess_amount || 0);
  const freight = roundMoney(headerCharges.freight_amount || 0);
  const otherCharges = roundMoney(headerCharges.other_charges || 0);
  const roundOff = roundMoney(headerCharges.round_off || 0);
  const grandTotal = roundMoney(
    Math.max(0, linesSum - extraDiscount + cess + freight + otherCharges + roundOff)
  );

  return {
    preparedItems,
    subtotal,
    discount_amount: totalDiscount,
    taxable_amount: roundMoney(Math.max(0, taxableSum - extraDiscount)),
    cgst_amount: cgstSum,
    sgst_amount: sgstSum,
    igst_amount: igstSum,
    cess_amount: cess,
    freight_amount: freight,
    other_charges: otherCharges,
    round_off: roundOff,
    grand_total: grandTotal,
  };
};

const postInvoiceToLedgerInTransaction = async (client, lockedInvoice, user, userId) => {
  await client.query(
    `
      UPDATE purchase_invoices
      SET status = 'posted',
          posted_by = $1,
          posted_at = NOW(),
          updated_at = NOW()
      WHERE id = $2
    `,
    [userId, lockedInvoice.id]
  );

  if (Number(lockedInvoice.grand_total) > 0) {
    await postSupplierLedgerEntryInTransaction(
      client,
      {
        company_id: lockedInvoice.company_id,
        branch_id: lockedInvoice.branch_id,
        supplier_id: lockedInvoice.supplier_id,
        transaction_date: lockedInvoice.invoice_date,
        transaction_type: 'purchase',
        reference_type: 'purchase_invoice',
        reference_id: lockedInvoice.id,
        reference_no: lockedInvoice.invoice_number,
        debit_amount: 0,
        credit_amount: Number(lockedInvoice.grand_total),
        description: `Purchase invoice ${lockedInvoice.invoice_number} (Supplier Bill: ${lockedInvoice.supplier_invoice_number})`,
      },
      user,
      userId
    );
  }
};

export const getPurchaseInvoices = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await invoiceRepo.findPurchaseInvoices({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    purchase_invoices: toPurchaseInvoicesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getUnpaidPurchaseInvoices = async (query = {}, user = null) => {
  return getPurchaseInvoices({ ...query, only_unpaid: true }, user);
};

export const getPurchaseInvoicesBySupplier = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId, effectiveCompanyId);
  assertTenantAccess(user, supplier.company_id);

  const rows = await invoiceRepo.findPurchaseInvoicesBySupplierId(supplier.company_id, supplier.id);
  return toPurchaseInvoicesDTO(rows);
};

export const getPurchaseInvoiceById = async (id, user = null) => {
  const row = await invoiceRepo.findPurchaseInvoiceById(id);
  if (!row) {
    throw new NotFoundError(`Purchase invoice with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toPurchaseInvoiceDTO(row);
};

export const createPurchaseInvoice = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create purchase invoice');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);
    await verifySupplierBelongsToCompany(client, data.supplier_id, companyId);

    if (data.purchase_order_id) {
      const po = await verifyPurchaseOrderInCompany(client, data.purchase_order_id, companyId);
      if (Number(po.supplier_id) !== Number(data.supplier_id)) {
        throw new BadRequestError(`Purchase order #${po.id} belongs to a different supplier`);
      }
    }

    if (data.goods_receipt_id) {
      const grnRes = await client.query(
        'SELECT id, supplier_id FROM goods_receipts WHERE company_id = $1 AND id = $2',
        [companyId, data.goods_receipt_id]
      );
      if (grnRes.rowCount === 0) {
        throw new NotFoundError(`Goods receipt #${data.goods_receipt_id} not found`);
      }
      if (Number(grnRes.rows[0].supplier_id) !== Number(data.supplier_id)) {
        throw new BadRequestError(`GRN #${data.goods_receipt_id} belongs to a different supplier`);
      }
    }

    let supplierInvoiceNumber =
      data.supplier_invoice_number && String(data.supplier_invoice_number).trim()
        ? String(data.supplier_invoice_number).trim()
        : null;

    if (supplierInvoiceNumber) {
      const dupSupplierInv = await invoiceRepo.existsBySupplierInvoiceNumber(
        companyId,
        data.supplier_id,
        supplierInvoiceNumber,
        null,
        client
      );
      if (dupSupplierInv) {
        throw new ConflictError(
          `Supplier invoice number '${supplierInvoiceNumber}' has already been recorded for this supplier`
        );
      }
    } else {
      const parsedDate = data.invoice_date ? new Date(data.invoice_date) : new Date();
      const billYear = Number.isNaN(parsedDate.getTime())
        ? new Date().getFullYear()
        : parsedDate.getFullYear();
      supplierInvoiceNumber = await generateNextPrefixedCode(
        client,
        'purchase_invoices',
        'supplier_invoice_number',
        companyId,
        `SUP-INV-${billYear}-`,
        3
      );
    }

    let invoiceNumber;
    if (data.invoice_number) {
      invoiceNumber = normalizeUpperCode(data.invoice_number);
      const dupInv = await invoiceRepo.existsByInvoiceNumber(
        companyId,
        branchId,
        invoiceNumber,
        client
      );
      if (dupInv) {
        throw new ConflictError(`Invoice number '${invoiceNumber}' already exists in branch #${branchId}`);
      }
    } else {
      invoiceNumber = await generateNextPrefixedCode(
        client,
        'purchase_invoices',
        'invoice_number',
        companyId,
        'PINV-',
        5
      );
    }

    const totals = await prepareInvoiceLinesAndTotals(client, companyId, data.items, data);

    const invoiceId = await invoiceRepo.createPurchaseInvoice(
      {
        company_id: companyId,
        branch_id: branchId,
        supplier_id: data.supplier_id,
        purchase_order_id: data.purchase_order_id,
        goods_receipt_id: data.goods_receipt_id,
        invoice_number: invoiceNumber,
        supplier_invoice_number: supplierInvoiceNumber,
        invoice_date: data.invoice_date,
        due_date: data.due_date,
        ...totals,
        notes: data.notes,
      },
      client
    );

    await invoiceRepo.insertPurchaseInvoiceItems(companyId, invoiceId, totals.preparedItems, client);

    if (data.post_immediately) {
      const locked = await invoiceRepo.lockPurchaseInvoiceById(invoiceId, client);
      await postInvoiceToLedgerInTransaction(client, locked, user, userId);
    }

    const created = await invoiceRepo.findPurchaseInvoiceById(invoiceId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_invoices',
      entityType: 'PurchaseInvoice',
      entityId: created.id,
      entityName: `${created.invoice_number} (${created.supplier_invoice_number})`,
      companyId: created.company_id,
      userId,
      description: `Created ${created.status} purchase invoice ${created.invoice_number} (₹${created.grand_total})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPurchaseInvoiceDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePurchaseInvoice = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await invoiceRepo.lockPurchaseInvoiceById(id, client);
    if (!locked) throw new NotFoundError(`Purchase invoice with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_INVOICE_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft purchase invoices can be updated (status: '${locked.status}')`);
    }

    if (data.supplier_invoice_number) {
      const dup = await invoiceRepo.existsBySupplierInvoiceNumber(
        locked.company_id,
        locked.supplier_id,
        data.supplier_invoice_number,
        id,
        client
      );
      if (dup) {
        throw new ConflictError(
          `Supplier invoice number '${data.supplier_invoice_number}' is already recorded`
        );
      }
    }

    const oldSnapshot = await invoiceRepo.findPurchaseInvoiceById(id, client);
    let updatePayload = { ...data };

    if (Array.isArray(data.items)) {
      const totals = await prepareInvoiceLinesAndTotals(client, locked.company_id, data.items, {
        discount_amount: data.discount_amount,
        cess_amount: data.cess_amount ?? locked.cess_amount,
        freight_amount: data.freight_amount ?? locked.freight_amount,
        other_charges: data.other_charges ?? locked.other_charges,
        round_off: data.round_off ?? locked.round_off,
      });
      await invoiceRepo.deletePurchaseInvoiceItems(locked.company_id, id, client);
      await invoiceRepo.insertPurchaseInvoiceItems(
        locked.company_id,
        id,
        totals.preparedItems,
        client
      );
      updatePayload = { ...updatePayload, ...totals };
    }

    await invoiceRepo.updatePurchaseInvoiceHeader(id, updatePayload, client);
    const updated = await invoiceRepo.findPurchaseInvoiceById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'purchase_invoices',
      entityType: 'PurchaseInvoice',
      entityId: id,
      entityName: updated.invoice_number,
      companyId: locked.company_id,
      userId,
      description: `Updated draft purchase invoice ${updated.invoice_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toPurchaseInvoiceDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postPurchaseInvoice = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await invoiceRepo.lockPurchaseInvoiceById(id, client);
    if (!locked) throw new NotFoundError(`Purchase invoice with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_INVOICE_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft purchase invoices can be posted (status: '${locked.status}')`);
    }

    await postInvoiceToLedgerInTransaction(client, locked, user, userId);

    const updated = await invoiceRepo.findPurchaseInvoiceById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'purchase_invoices',
      entityType: 'PurchaseInvoice',
      entityId: updated.id,
      entityName: updated.invoice_number,
      companyId: updated.company_id,
      userId,
      description: `Posted purchase invoice ${updated.invoice_number} to supplier payable ledger`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseInvoiceDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelPurchaseInvoice = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await invoiceRepo.lockPurchaseInvoiceById(id, client);
    if (!locked) throw new NotFoundError(`Purchase invoice with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status === PURCHASE_INVOICE_STATUSES.CANCELLED) {
      throw new BadRequestError('Purchase invoice is already cancelled');
    }

    if (locked.status === PURCHASE_INVOICE_STATUSES.DRAFT) {
      await client.query(
        `UPDATE purchase_invoices SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [id]
      );
    } else {
      const { paidAmount } = await invoiceRepo.getInvoiceSettlementTotals(
        locked.company_id,
        locked.id,
        client
      );
      if (paidAmount > 0) {
        throw new ConflictError(
          'Cannot cancel an invoice with posted payment allocations; cancel or deallocate payments first'
        );
      }
      const hasReturns = await invoiceRepo.hasLinkedReturns(locked.company_id, locked.id, client);
      if (hasReturns) {
        throw new ConflictError('Cannot cancel an invoice that has linked purchase returns');
      }

      await client.query(
        `UPDATE purchase_invoices SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [id]
      );

      if (Number(locked.grand_total) > 0) {
        await postSupplierLedgerEntryInTransaction(
          client,
          {
            company_id: locked.company_id,
            branch_id: locked.branch_id,
            supplier_id: locked.supplier_id,
            transaction_type: 'adjustment',
            reference_type: 'purchase_invoice_cancel',
            reference_id: locked.id,
            reference_no: locked.invoice_number,
            debit_amount: Number(locked.grand_total),
            credit_amount: 0,
            description: `Cancellation reversal of purchase invoice ${locked.invoice_number}`,
          },
          user,
          userId
        );
      }
    }

    const updated = await invoiceRepo.findPurchaseInvoiceById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'purchase_invoices',
      entityType: 'PurchaseInvoice',
      entityId: id,
      entityName: updated.invoice_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled purchase invoice ${updated.invoice_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseInvoiceDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deletePurchaseInvoice = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await invoiceRepo.findPurchaseInvoiceById(id, client);
    if (!existing) throw new NotFoundError(`Purchase invoice with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== PURCHASE_INVOICE_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft purchase invoices can be deleted');
    }

    await invoiceRepo.deleteDraftInvoice(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'purchase_invoices',
      entityType: 'PurchaseInvoice',
      entityId: id,
      entityName: existing.invoice_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft purchase invoice ${existing.invoice_number}`,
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
