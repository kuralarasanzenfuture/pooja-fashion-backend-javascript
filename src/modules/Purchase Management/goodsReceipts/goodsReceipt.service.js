import { getDatabasePool } from '../../../database/connection.js';
import * as grnRepo from './goodsReceipt.repository.js';
import { GOODS_RECEIPT_STATUSES } from './goodsReceipt.types.js';
import { toGoodsReceiptDTO, toGoodsReceiptsDTO } from './goodsReceipt.mapper.js';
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
  verifyStockLocationBelongsToCompany,
  verifyPurchaseOrderInCompany,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';
import { postStockMovementInTransaction } from '../../Stock Management/shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareGrnItems = async (client, companyId, rawItems = [], purchaseOrderId = null) => {
  const prepared = [];

  for (const item of rawItems) {
    const variant = await verifyProductVariantInCompany(
      client,
      item.product_id,
      item.variant_id,
      companyId
    );
    const unitId = item.unit_id || variant.default_unit_id;
    await verifyUnitInCompany(client, unitId, companyId);

    if (item.purchase_order_item_id) {
      const poItemRes = await client.query(
        `
          SELECT * FROM purchase_order_items
          WHERE company_id = $1 AND id = $2
        `,
        [companyId, item.purchase_order_item_id]
      );
      if (poItemRes.rowCount === 0) {
        throw new NotFoundError(`Purchase order item #${item.purchase_order_item_id} not found`);
      }
      const poItem = poItemRes.rows[0];
      if (purchaseOrderId && Number(poItem.purchase_order_id) !== Number(purchaseOrderId)) {
        throw new BadRequestError(
          `PO item #${item.purchase_order_item_id} does not belong to purchase order #${purchaseOrderId}`
        );
      }
      if (Number(poItem.variant_id) !== Number(variant.variant_id)) {
        throw new BadRequestError(
          `PO item #${item.purchase_order_item_id} variant mismatch`
        );
      }
    }

    const received = roundQty(item.received_quantity);
    const rejected = roundQty(item.rejected_quantity || 0);
    const accepted =
      item.accepted_quantity !== undefined && item.accepted_quantity !== null
        ? roundQty(item.accepted_quantity)
        : roundQty(received - rejected);

    if (accepted < 0 || roundQty(accepted + rejected) > received) {
      throw new BadRequestError(
        `Accepted (${accepted}) + rejected (${rejected}) exceeds received (${received})`
      );
    }

    prepared.push({
      purchase_order_item_id: item.purchase_order_item_id ?? null,
      product_id: variant.product_id,
      variant_id: variant.variant_id,
      unit_id: unitId,
      received_quantity: received,
      accepted_quantity: accepted,
      rejected_quantity: rejected,
      unit_cost: roundMoney(item.unit_cost || 0),
      rejection_reason: item.rejection_reason ?? null,
    });
  }

  return prepared;
};

const postGrnInTransaction = async (client, lockedGrn, items, user, userId) => {
  if (lockedGrn.purchase_order_id) {
    const poRes = await client.query(
      'SELECT * FROM purchase_orders WHERE company_id = $1 AND id = $2 FOR UPDATE',
      [lockedGrn.company_id, lockedGrn.purchase_order_id]
    );
    if (poRes.rowCount === 0) {
      throw new NotFoundError(`Purchase order #${lockedGrn.purchase_order_id} not found`);
    }
    if (poRes.rows[0].order_status === 'cancelled') {
      throw new BadRequestError('Cannot post GRN against a cancelled purchase order');
    }
  }

  for (const item of items) {
    const acceptedQty = roundQty(item.accepted_quantity || 0);

    if (acceptedQty > 0) {
      await postStockMovementInTransaction(
        client,
        {
          company_id: lockedGrn.company_id,
          branch_id: lockedGrn.branch_id,
          stock_location_id: lockedGrn.stock_location_id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          movement_type: 'purchase_receipt',
          source_type: 'goods_receipt',
          source_id: lockedGrn.id,
          source_item_id: item.id,
          quantity_in: acceptedQty,
          quantity_out: 0,
          unit_cost: Number(item.unit_cost || 0),
          remarks: `Received via GRN ${lockedGrn.grn_number}`,
        },
        user,
        userId
      );
    }

    if (item.purchase_order_item_id && acceptedQty > 0) {
      const poItemRes = await client.query(
        `
          SELECT * FROM purchase_order_items
          WHERE company_id = $1 AND id = $2
          FOR UPDATE
        `,
        [lockedGrn.company_id, item.purchase_order_item_id]
      );
      if (poItemRes.rowCount === 0) {
        throw new NotFoundError(`Purchase order item #${item.purchase_order_item_id} not found`);
      }

      const poItem = poItemRes.rows[0];
      const newReceived = roundQty(Number(poItem.received_quantity || 0) + acceptedQty);
      if (newReceived > roundQty(poItem.ordered_quantity)) {
        throw new BadRequestError(
          `Accepted quantity (${acceptedQty}) exceeds remaining open PO quantity on item #${poItem.id}`
        );
      }

      await client.query(
        `UPDATE purchase_order_items SET received_quantity = $1 WHERE id = $2`,
        [newReceived, poItem.id]
      );
    }
  }

  if (lockedGrn.purchase_order_id) {
    const poItemsRes = await client.query(
      `
        SELECT ordered_quantity, received_quantity
        FROM purchase_order_items
        WHERE company_id = $1 AND purchase_order_id = $2
      `,
      [lockedGrn.company_id, lockedGrn.purchase_order_id]
    );
    const poItems = poItemsRes.rows;
    const allCompleted =
      poItems.length > 0 &&
      poItems.every((r) => roundQty(r.received_quantity) >= roundQty(r.ordered_quantity));
    const anyReceived = poItems.some((r) => roundQty(r.received_quantity) > 0);

    if (allCompleted || anyReceived) {
      await client.query(
        `UPDATE purchase_orders SET order_status = $1, updated_at = NOW() WHERE id = $2`,
        [allCompleted ? 'completed' : 'partially_received', lockedGrn.purchase_order_id]
      );
    }
  }

  await client.query(
    `
      UPDATE goods_receipts
      SET status = 'posted',
          posted_by = $1,
          posted_at = NOW(),
          updated_at = NOW()
      WHERE id = $2
    `,
    [userId, lockedGrn.id]
  );
};

export const getGoodsReceipts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await grnRepo.findGoodsReceipts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    goods_receipts: toGoodsReceiptsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getGoodsReceiptsByPoId = async (poId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const po = await verifyPurchaseOrderInCompany(pool, poId, effectiveCompanyId);
  assertTenantAccess(user, po.company_id);

  const rows = await grnRepo.findGoodsReceiptsByPoId(po.company_id, po.id);
  return toGoodsReceiptsDTO(rows);
};

export const getGoodsReceiptById = async (id, user = null) => {
  const row = await grnRepo.findGoodsReceiptById(id);
  if (!row) {
    throw new NotFoundError(`Goods receipt with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toGoodsReceiptDTO(row);
};

export const createGoodsReceipt = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create goods receipt');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const location = await verifyStockLocationBelongsToCompany(
      client,
      data.stock_location_id,
      companyId
    );
    const branchId = await resolveBranchForCompany(
      client,
      companyId,
      data.branch_id || location.branch_id,
      user
    );
    await verifySupplierBelongsToCompany(client, data.supplier_id, companyId);

    if (data.purchase_order_id) {
      const po = await verifyPurchaseOrderInCompany(client, data.purchase_order_id, companyId);
      if (Number(po.supplier_id) !== Number(data.supplier_id)) {
        throw new BadRequestError(
          `Purchase order #${po.id} belongs to supplier #${po.supplier_id}, not supplier #${data.supplier_id}`
        );
      }
      if (po.order_status === 'cancelled') {
        throw new BadRequestError('Cannot create GRN for a cancelled purchase order');
      }
    }

    let grnNumber;
    if (data.grn_number) {
      grnNumber = normalizeUpperCode(data.grn_number);
      const dup = await grnRepo.existsByGrnNumber(companyId, branchId, grnNumber, client);
      if (dup) {
        throw new ConflictError(`GRN number '${grnNumber}' already exists in branch #${branchId}`);
      }
    } else {
      grnNumber = await generateNextPrefixedCode(
        client,
        'goods_receipts',
        'grn_number',
        companyId,
        'GRN-',
        5
      );
    }

    const preparedItems = await prepareGrnItems(
      client,
      companyId,
      data.items,
      data.purchase_order_id
    );

    const grnId = await grnRepo.createGoodsReceipt(
      {
        company_id: companyId,
        branch_id: branchId,
        supplier_id: data.supplier_id,
        purchase_order_id: data.purchase_order_id,
        stock_location_id: location.id,
        grn_number: grnNumber,
        receipt_date: data.receipt_date,
        supplier_delivery_reference: data.supplier_delivery_reference,
        notes: data.notes,
        received_by: userId,
      },
      client
    );

    await grnRepo.insertGoodsReceiptItems(companyId, grnId, preparedItems, client);

    if (data.post_immediately) {
      const locked = await grnRepo.lockGoodsReceiptById(grnId, client);
      const items = await grnRepo.findGoodsReceiptItems(companyId, grnId, client);
      await postGrnInTransaction(client, locked, items, user, userId);
    }

    const created = await grnRepo.findGoodsReceiptById(grnId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'goods_receipts',
      entityType: 'GoodsReceipt',
      entityId: created.id,
      entityName: created.grn_number,
      companyId: created.company_id,
      userId,
      description: `Created ${created.status} GRN ${created.grn_number}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toGoodsReceiptDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateGoodsReceipt = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await grnRepo.lockGoodsReceiptById(id, client);
    if (!locked) throw new NotFoundError(`Goods receipt with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== GOODS_RECEIPT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft GRNs can be edited (status: '${locked.status}')`);
    }

    if (data.stock_location_id) {
      await verifyStockLocationBelongsToCompany(client, data.stock_location_id, locked.company_id);
    }

    const nextPoId =
      data.purchase_order_id !== undefined ? data.purchase_order_id : locked.purchase_order_id;
    if (nextPoId) {
      await verifyPurchaseOrderInCompany(client, nextPoId, locked.company_id);
    }

    const oldSnapshot = await grnRepo.findGoodsReceiptById(id, client);
    await grnRepo.updateGoodsReceiptHeader(id, data, client);

    if (Array.isArray(data.items)) {
      const prepared = await prepareGrnItems(client, locked.company_id, data.items, nextPoId);
      await grnRepo.deleteGoodsReceiptItems(locked.company_id, id, client);
      await grnRepo.insertGoodsReceiptItems(locked.company_id, id, prepared, client);
    }

    const updated = await grnRepo.findGoodsReceiptById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'goods_receipts',
      entityType: 'GoodsReceipt',
      entityId: id,
      entityName: updated.grn_number,
      companyId: locked.company_id,
      userId,
      description: `Updated draft GRN ${updated.grn_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toGoodsReceiptDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postGoodsReceipt = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await grnRepo.lockGoodsReceiptById(id, client);
    if (!locked) throw new NotFoundError(`Goods receipt with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== GOODS_RECEIPT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft GRNs can be posted (status: '${locked.status}')`);
    }

    const items = await grnRepo.findGoodsReceiptItems(locked.company_id, locked.id, client);
    if (items.length === 0) {
      throw new BadRequestError('Cannot post a GRN with zero items');
    }

    await postGrnInTransaction(client, locked, items, user, userId);

    const updated = await grnRepo.findGoodsReceiptById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'goods_receipts',
      entityType: 'GoodsReceipt',
      entityId: updated.id,
      entityName: updated.grn_number,
      companyId: updated.company_id,
      userId,
      description: `Posted GRN ${updated.grn_number} into stock_balances and stock_movements`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toGoodsReceiptDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelGoodsReceipt = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await grnRepo.lockGoodsReceiptById(id, client);
    if (!locked) throw new NotFoundError(`Goods receipt with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== GOODS_RECEIPT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft GRNs can be cancelled (status: '${locked.status}')`);
    }

    await client.query(
      `UPDATE goods_receipts SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [id]
    );
    const updated = await grnRepo.findGoodsReceiptById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'goods_receipts',
      entityType: 'GoodsReceipt',
      entityId: id,
      entityName: updated.grn_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled draft GRN ${updated.grn_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toGoodsReceiptDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteGoodsReceipt = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await grnRepo.findGoodsReceiptById(id, client);
    if (!existing) throw new NotFoundError(`Goods receipt with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== GOODS_RECEIPT_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft GRNs can be deleted');
    }

    const linked = await grnRepo.hasLinkedPurchaseInvoices(existing.company_id, id, client);
    if (linked) {
      throw new ConflictError('Cannot delete GRN referenced by purchase invoices');
    }

    await grnRepo.deleteDraftGoodsReceipt(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'goods_receipts',
      entityType: 'GoodsReceipt',
      entityId: id,
      entityName: existing.grn_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft GRN ${existing.grn_number}`,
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
