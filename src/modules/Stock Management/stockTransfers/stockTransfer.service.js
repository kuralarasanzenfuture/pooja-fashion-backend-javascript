import { getDatabasePool } from '../../../database/connection.js';
import * as transferRepo from './stockTransfer.repository.js';
import { STOCK_TRANSFER_STATUSES } from './stockTransfer.types.js';
import { toStockTransferDTO, toStockTransfersDTO } from './stockTransfer.mapper.js';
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
  verifyStockLocationBelongsToCompany,
  verifyProductVariantInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  roundQty,
} from '../shared/stockManagement.utils.js';
import { postStockMovementInTransaction } from '../shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getStockTransfers = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await transferRepo.findStockTransfers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    transfers: toStockTransfersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getStockTransferById = async (id, user = null) => {
  const row = await transferRepo.findStockTransferById(id);
  if (!row) {
    throw new NotFoundError(`Stock transfer with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockTransferDTO(row);
};

export const createStockTransfer = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create stock transfer');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const fromLoc = await verifyStockLocationBelongsToCompany(
      client,
      data.from_location_id,
      companyId
    );
    await verifyStockLocationBelongsToCompany(client, data.to_location_id, companyId);
    if (Number(data.from_location_id) === Number(data.to_location_id)) {
      throw new BadRequestError('Source and destination locations must be different');
    }

    const branchId = await resolveBranchForCompany(
      client,
      companyId,
      data.branch_id || fromLoc.branch_id,
      user
    );

    for (const item of data.items) {
      await verifyProductVariantInCompany(client, item.product_id, item.variant_id, companyId);
    }

    let transferNumber;
    if (data.transfer_number) {
      transferNumber = normalizeUpperCode(data.transfer_number);
      const duplicate = await transferRepo.existsByTransferNumber(
        companyId,
        branchId,
        transferNumber,
        client
      );
      if (duplicate) {
        throw new ConflictError(
          `Transfer number '${transferNumber}' already exists in branch #${branchId}`
        );
      }
    } else {
      transferNumber = await generateNextPrefixedCode(
        client,
        'stock_transfers',
        'transfer_number',
        companyId,
        'TRF-',
        5
      );
    }

    const transferId = await transferRepo.createStockTransfer(
      {
        company_id: companyId,
        branch_id: branchId,
        transfer_number: transferNumber,
        transfer_date: data.transfer_date,
        from_location_id: data.from_location_id,
        to_location_id: data.to_location_id,
        notes: data.notes,
        created_by: userId,
      },
      client
    );

    await transferRepo.insertTransferItems(companyId, transferId, data.items, client);

    const created = await transferRepo.findStockTransferById(transferId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: created.id,
      entityName: created.transfer_number,
      companyId: created.company_id,
      userId,
      description: `Created draft stock transfer ${created.transfer_number} (${created.from_location_name} -> ${created.to_location_name})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toStockTransferDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateStockTransfer = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const locked = await transferRepo.lockStockTransferById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock transfer with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_TRANSFER_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft transfers can be edited (current status: '${locked.status}')`);
    }

    const nextFrom = data.from_location_id || locked.from_location_id;
    const nextTo = data.to_location_id || locked.to_location_id;
    if (Number(nextFrom) === Number(nextTo)) {
      throw new BadRequestError('Source and destination locations must be different');
    }

    if (data.from_location_id) {
      await verifyStockLocationBelongsToCompany(client, data.from_location_id, locked.company_id);
    }
    if (data.to_location_id) {
      await verifyStockLocationBelongsToCompany(client, data.to_location_id, locked.company_id);
    }

    const oldSnapshot = await transferRepo.findStockTransferById(id, client);

    await transferRepo.updateStockTransferHeader(id, data, client);
    if (Array.isArray(data.items)) {
      for (const item of data.items) {
        await verifyProductVariantInCompany(
          client,
          item.product_id,
          item.variant_id,
          locked.company_id
        );
      }
      await transferRepo.deleteTransferItems(locked.company_id, id, client);
      await transferRepo.insertTransferItems(locked.company_id, id, data.items, client);
    }

    const updated = await transferRepo.findStockTransferById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: id,
      entityName: updated.transfer_number,
      companyId: locked.company_id,
      userId,
      description: `Updated draft stock transfer ${updated.transfer_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toStockTransferDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const shipStockTransfer = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const locked = await transferRepo.lockStockTransferById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock transfer with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_TRANSFER_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft stock transfers can be shipped (status: '${locked.status}')`);
    }

    const items = await transferRepo.findStockTransferItems(locked.company_id, locked.id, client);
    if (items.length === 0) {
      throw new BadRequestError('Cannot ship a stock transfer with zero items');
    }

    for (const item of items) {
      await postStockMovementInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          stock_location_id: locked.from_location_id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          movement_type: 'transfer_out',
          source_type: 'stock_transfer',
          source_id: locked.id,
          source_item_id: item.id,
          quantity_in: 0,
          quantity_out: Number(item.transfer_quantity),
          unit_cost: Number(item.unit_cost || 0),
          remarks: `Shipped via stock transfer ${locked.transfer_number}`,
        },
        user,
        userId
      );
    }

    await client.query(
      `
        UPDATE stock_transfers
        SET status = 'shipped',
            shipped_by = $1,
            shipped_at = NOW()
        WHERE id = $2
      `,
      [userId, locked.id]
    );

    const updated = await transferRepo.findStockTransferById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'SHIP',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: updated.id,
      entityName: updated.transfer_number,
      companyId: updated.company_id,
      userId,
      description: `Shipped stock transfer ${updated.transfer_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockTransferDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const receiveStockTransfer = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const locked = await transferRepo.lockStockTransferById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock transfer with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (
      locked.status !== STOCK_TRANSFER_STATUSES.SHIPPED &&
      locked.status !== STOCK_TRANSFER_STATUSES.PARTIALLY_RECEIVED
    ) {
      throw new BadRequestError(
        `Transfer must be 'shipped' or 'partially_received' to receive stock (status: '${locked.status}')`
      );
    }

    const items = await transferRepo.findStockTransferItems(locked.company_id, locked.id, client);
    const itemsById = new Map(items.map((it) => [String(it.id), it]));

    const receivePlan =
      Array.isArray(data.items) && data.items.length > 0
        ? data.items.map((entry) => ({
            itemId: String(entry.item_id || entry.transfer_item_id),
            qty: roundQty(entry.receive_quantity),
          }))
        : items
            .map((it) => ({
              itemId: String(it.id),
              qty: roundQty(Number(it.transfer_quantity) - Number(it.received_quantity || 0)),
            }))
            .filter((entry) => entry.qty > 0);

    if (receivePlan.length === 0) {
      throw new BadRequestError('No pending transfer quantities remain to be received');
    }

    for (const plan of receivePlan) {
      const targetItem = itemsById.get(plan.itemId);
      if (!targetItem) {
        throw new NotFoundError(`Transfer item #${plan.itemId} does not belong to transfer #${id}`);
      }

      const transferQty = roundQty(targetItem.transfer_quantity);
      const alreadyReceived = roundQty(targetItem.received_quantity || 0);
      const pending = roundQty(transferQty - alreadyReceived);

      if (plan.qty <= 0 || plan.qty > pending) {
        throw new BadRequestError(
          `Receive quantity (${plan.qty}) exceeds remaining shipped quantity (${pending}) for transfer item #${targetItem.id}`
        );
      }

      const newReceived = roundQty(alreadyReceived + plan.qty);
      await client.query(
        `UPDATE stock_transfer_items SET received_quantity = $1 WHERE id = $2`,
        [newReceived, targetItem.id]
      );
      targetItem.received_quantity = newReceived;

      await postStockMovementInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          stock_location_id: locked.to_location_id,
          product_id: targetItem.product_id,
          variant_id: targetItem.variant_id,
          movement_type: 'transfer_in',
          source_type: 'stock_transfer',
          source_id: locked.id,
          source_item_id: targetItem.id,
          quantity_in: plan.qty,
          quantity_out: 0,
          unit_cost: Number(targetItem.unit_cost || 0),
          remarks: `Received via stock transfer ${locked.transfer_number}`,
        },
        user,
        userId
      );
    }

    const allReceived = items.every(
      (it) => roundQty(it.received_quantity || 0) >= roundQty(it.transfer_quantity)
    );
    const nextStatus = allReceived
      ? STOCK_TRANSFER_STATUSES.RECEIVED
      : STOCK_TRANSFER_STATUSES.PARTIALLY_RECEIVED;

    await client.query(
      `
        UPDATE stock_transfers
        SET status = $1,
            received_by = $2,
            received_at = NOW()
        WHERE id = $3
      `,
      [nextStatus, userId, locked.id]
    );

    const updated = await transferRepo.findStockTransferById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'RECEIVE',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: updated.id,
      entityName: updated.transfer_number,
      companyId: updated.company_id,
      userId,
      description: `Marked stock transfer ${updated.transfer_number} as ${nextStatus}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockTransferDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelStockTransfer = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await transferRepo.lockStockTransferById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock transfer with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_TRANSFER_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only draft transfers can be cancelled cleanly (current status: '${locked.status}')`
      );
    }

    await client.query(`UPDATE stock_transfers SET status = 'cancelled' WHERE id = $1`, [id]);
    const updated = await transferRepo.findStockTransferById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: id,
      entityName: updated.transfer_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled draft stock transfer ${updated.transfer_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockTransferDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteStockTransfer = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await transferRepo.findStockTransferById(id, client);
    if (!existing) {
      throw new NotFoundError(`Stock transfer with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== STOCK_TRANSFER_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft stock transfers can be deleted');
    }

    await transferRepo.deleteDraftTransfer(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'stock_transfers',
      entityType: 'StockTransfer',
      entityId: id,
      entityName: existing.transfer_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft stock transfer ${existing.transfer_number}`,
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
