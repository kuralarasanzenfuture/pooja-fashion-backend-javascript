import { getDatabasePool } from '../../../database/connection.js';
import * as poRepo from './purchaseOrder.repository.js';
import { PURCHASE_ORDER_STATUSES } from './purchaseOrder.types.js';
import { toPurchaseOrderDTO, toPurchaseOrdersDTO } from './purchaseOrder.mapper.js';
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
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  roundQty,
  roundMoney,
  roundUnitCost,
} from '../shared/purchaseManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareOrderLinesAndTotals = async (client, companyId, rawItems = [], headerDiscountOverride = undefined) => {
  const preparedItems = [];
  let subtotal = 0;
  let itemsDiscountSum = 0;
  let itemsTaxSum = 0;
  let linesTotalSum = 0;

  for (const item of rawItems) {
    const variant = await verifyProductVariantInCompany(
      client,
      item.product_id,
      item.variant_id,
      companyId
    );

    const unitId = item.unit_id || variant.default_unit_id;
    await verifyUnitInCompany(client, unitId, companyId);

    const qty = roundQty(item.ordered_quantity);
    const unitCost = roundUnitCost(item.unit_cost);
    const gross = roundMoney(qty * unitCost);
    const itemDiscount = roundMoney(item.discount_amount || 0);
    if (itemDiscount > gross) {
      throw new BadRequestError(`Item discount (${itemDiscount}) cannot exceed gross amount (${gross})`);
    }

    const taxable = roundMoney(gross - itemDiscount);
    const taxRate = Number(item.tax_rate || 0);
    const taxAmount =
      item.tax_amount !== undefined && item.tax_amount !== null
        ? roundMoney(item.tax_amount)
        : roundMoney(taxable * (taxRate / 100));
    const lineTotal =
      item.line_total !== undefined && item.line_total !== null
        ? roundMoney(item.line_total)
        : roundMoney(taxable + taxAmount);

    const sku = item.sku || variant.default_sku || variant.variant_code || variant.product_code;
    const productName = item.product_name || variant.product_name;
    const variantName =
      item.variant_name !== undefined ? item.variant_name : variant.variant_name || null;

    subtotal = roundMoney(subtotal + gross);
    itemsDiscountSum = roundMoney(itemsDiscountSum + itemDiscount);
    itemsTaxSum = roundMoney(itemsTaxSum + taxAmount);
    linesTotalSum = roundMoney(linesTotalSum + lineTotal);

    preparedItems.push({
      product_id: variant.product_id,
      variant_id: variant.variant_id,
      unit_id: unitId,
      sku,
      product_name: productName,
      variant_name: variantName,
      ordered_quantity: qty,
      unit_cost: unitCost,
      discount_amount: itemDiscount,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      line_total: lineTotal,
      remarks: item.remarks ?? null,
    });
  }

  const totalDiscount =
    headerDiscountOverride !== undefined && headerDiscountOverride !== null
      ? roundMoney(headerDiscountOverride)
      : itemsDiscountSum;

  const extraHeaderDiscount = roundMoney(Math.max(0, totalDiscount - itemsDiscountSum));
  const grandTotal = roundMoney(Math.max(0, linesTotalSum - extraHeaderDiscount));

  return {
    preparedItems,
    subtotal,
    discount_amount: totalDiscount,
    tax_amount: itemsTaxSum,
    grand_total: grandTotal,
  };
};

export const getPurchaseOrders = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await poRepo.findPurchaseOrders({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    purchase_orders: toPurchaseOrdersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getPurchaseOrderStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const raw = await poRepo.findPurchaseOrderStats(effectiveCompanyId, query.branch_id || null);
  return {
    total_orders: Number(raw.total_orders || 0),
    draft_orders: Number(raw.draft_orders || 0),
    open_orders: Number(raw.open_orders || 0),
    partially_received_orders: Number(raw.partially_received_orders || 0),
    completed_orders: Number(raw.completed_orders || 0),
    active_order_value: Number(raw.active_order_value || 0),
  };
};

export const getPurchaseOrdersBySupplier = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId, effectiveCompanyId);
  assertTenantAccess(user, supplier.company_id);

  const rows = await poRepo.findPurchaseOrdersBySupplierId(supplier.company_id, supplier.id);
  return toPurchaseOrdersDTO(rows);
};

export const getPurchaseOrderById = async (id, user = null) => {
  const row = await poRepo.findPurchaseOrderById(id);
  if (!row) {
    throw new NotFoundError(`Purchase order with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toPurchaseOrderDTO(row);
};

export const createPurchaseOrder = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create purchase order');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);
    await verifySupplierBelongsToCompany(client, data.supplier_id, companyId);

    let orderNo;
    if (data.order_no) {
      orderNo = normalizeUpperCode(data.order_no);
      const dup = await poRepo.existsByOrderNo(companyId, branchId, orderNo, client);
      if (dup) {
        throw new ConflictError(`Order number '${orderNo}' already exists in branch #${branchId}`);
      }
    } else {
      orderNo = await generateNextPrefixedCode(
        client,
        'purchase_orders',
        'order_no',
        companyId,
        'PO-',
        5
      );
    }

    const { preparedItems, subtotal, discount_amount, tax_amount, grand_total } =
      await prepareOrderLinesAndTotals(client, companyId, data.items, data.discount_amount);

    const status = data.order_status || PURCHASE_ORDER_STATUSES.DRAFT;
    const isApproved = status === PURCHASE_ORDER_STATUSES.APPROVED;

    const orderId = await poRepo.createPurchaseOrder(
      {
        company_id: companyId,
        branch_id: branchId,
        supplier_id: data.supplier_id,
        order_no: orderNo,
        order_date: data.order_date,
        expected_delivery_date: data.expected_delivery_date,
        supplier_reference: data.supplier_reference,
        order_status: status,
        subtotal,
        discount_amount,
        tax_amount,
        grand_total,
        notes: data.notes,
        created_by: userId,
        approved_by: isApproved ? userId : null,
        approved_at: isApproved ? new Date().toISOString() : null,
      },
      client
    );

    await poRepo.insertPurchaseOrderItems(companyId, orderId, preparedItems, client);

    const created = await poRepo.findPurchaseOrderById(orderId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: created.id,
      entityName: created.order_no,
      companyId: created.company_id,
      userId,
      description: `Created ${created.order_status} purchase order ${created.order_no} (₹${created.grand_total})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPurchaseOrderDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePurchaseOrder = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await poRepo.lockPurchaseOrderById(id, client);
    if (!locked) {
      throw new NotFoundError(`Purchase order with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.order_status !== PURCHASE_ORDER_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only draft purchase orders can be updated (current status: '${locked.order_status}')`
      );
    }

    if (data.supplier_id) {
      await verifySupplierBelongsToCompany(client, data.supplier_id, locked.company_id);
    }

    const oldSnapshot = await poRepo.findPurchaseOrderById(id, client);

    let updatePayload = { ...data };
    if (Array.isArray(data.items)) {
      const { preparedItems, subtotal, discount_amount, tax_amount, grand_total } =
        await prepareOrderLinesAndTotals(
          client,
          locked.company_id,
          data.items,
          data.discount_amount
        );

      await poRepo.deletePurchaseOrderItems(locked.company_id, id, client);
      await poRepo.insertPurchaseOrderItems(locked.company_id, id, preparedItems, client);

      updatePayload = {
        ...updatePayload,
        subtotal,
        discount_amount,
        tax_amount,
        grand_total,
      };
    }

    await poRepo.updatePurchaseOrderHeader(id, updatePayload, client);
    const updated = await poRepo.findPurchaseOrderById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: id,
      entityName: updated.order_no,
      companyId: locked.company_id,
      userId,
      description: `Updated draft purchase order ${updated.order_no}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toPurchaseOrderDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const sendPurchaseOrder = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await poRepo.lockPurchaseOrderById(id, client);
    if (!locked) throw new NotFoundError(`Purchase order with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.order_status !== PURCHASE_ORDER_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft POs can be marked sent (status: '${locked.order_status}')`);
    }

    await client.query(
      `UPDATE purchase_orders SET order_status = 'sent', updated_at = NOW() WHERE id = $1`,
      [id]
    );
    const updated = await poRepo.findPurchaseOrderById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: id,
      entityName: updated.order_no,
      companyId: locked.company_id,
      userId,
      description: `Marked purchase order ${updated.order_no} as sent`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseOrderDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const approvePurchaseOrder = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await poRepo.lockPurchaseOrderById(id, client);
    if (!locked) throw new NotFoundError(`Purchase order with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (
      locked.order_status !== PURCHASE_ORDER_STATUSES.DRAFT &&
      locked.order_status !== PURCHASE_ORDER_STATUSES.SENT
    ) {
      throw new BadRequestError(
        `Purchase order must be draft or sent to approve (status: '${locked.order_status}')`
      );
    }

    await client.query(
      `
        UPDATE purchase_orders
        SET order_status = 'approved',
            approved_by = $1,
            approved_at = NOW(),
            updated_at = NOW()
        WHERE id = $2
      `,
      [userId, id]
    );

    const updated = await poRepo.findPurchaseOrderById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'APPROVE',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: id,
      entityName: updated.order_no,
      companyId: locked.company_id,
      userId,
      description: `Approved purchase order ${updated.order_no}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseOrderDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelPurchaseOrder = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await poRepo.lockPurchaseOrderById(id, client);
    if (!locked) throw new NotFoundError(`Purchase order with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (
      locked.order_status === PURCHASE_ORDER_STATUSES.COMPLETED ||
      locked.order_status === PURCHASE_ORDER_STATUSES.PARTIALLY_RECEIVED ||
      locked.order_status === PURCHASE_ORDER_STATUSES.CANCELLED
    ) {
      throw new BadRequestError(
        `Purchase order with status '${locked.order_status}' cannot be cancelled`
      );
    }

    await client.query(
      `UPDATE purchase_orders SET order_status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [id]
    );
    const updated = await poRepo.findPurchaseOrderById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: id,
      entityName: updated.order_no,
      companyId: locked.company_id,
      userId,
      description: `Cancelled purchase order ${updated.order_no}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchaseOrderDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deletePurchaseOrder = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await poRepo.findPurchaseOrderById(id, client);
    if (!existing) throw new NotFoundError(`Purchase order with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    if (existing.order_status !== PURCHASE_ORDER_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft purchase orders can be deleted');
    }

    const isLinked = await poRepo.hasLinkedReceiptsOrInvoices(existing.company_id, id, client);
    if (isLinked) {
      throw new ConflictError('Cannot delete purchase order referenced by goods receipts or invoices');
    }

    await poRepo.deleteDraftOrder(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'purchase_orders',
      entityType: 'PurchaseOrder',
      entityId: id,
      entityName: existing.order_no,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft purchase order ${existing.order_no}`,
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
