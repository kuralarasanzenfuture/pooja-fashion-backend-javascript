import { getDatabasePool } from '../../../database/connection.js';
import * as adjRepo from './stockAdjustment.repository.js';
import {
  STOCK_ADJUSTMENT_STATUSES,
  STOCK_ADJUSTMENT_ITEM_TYPES,
} from './stockAdjustment.types.js';
import { toStockAdjustmentDTO, toStockAdjustmentsDTO } from './stockAdjustment.mapper.js';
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
} from '../shared/stockManagement.utils.js';
import { postStockMovementInTransaction } from '../shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const postAdjustmentItemsInTransaction = async (client, lockedAdj, items, user, userId) => {
  for (const item of items) {
    const isIncrease = item.adjustment_type === STOCK_ADJUSTMENT_ITEM_TYPES.INCREASE;
    await postStockMovementInTransaction(
      client,
      {
        company_id: lockedAdj.company_id,
        branch_id: lockedAdj.branch_id,
        stock_location_id: lockedAdj.stock_location_id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        movement_type: isIncrease ? 'adjustment_in' : 'adjustment_out',
        source_type: 'stock_adjustment',
        source_id: lockedAdj.id,
        source_item_id: item.id,
        quantity_in: isIncrease ? Number(item.quantity) : 0,
        quantity_out: isIncrease ? 0 : Number(item.quantity),
        unit_cost: Number(item.unit_cost || 0),
        remarks:
          item.remarks ||
          `${lockedAdj.adjustment_reason} adjustment via ${lockedAdj.adjustment_number}`,
      },
      user,
      userId
    );
  }

  await client.query(
    `
      UPDATE stock_adjustments
      SET status = 'posted',
          posted_by = $1,
          posted_at = NOW()
      WHERE id = $2
    `,
    [userId, lockedAdj.id]
  );
};

export const getStockAdjustments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await adjRepo.findStockAdjustments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    adjustments: toStockAdjustmentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getStockAdjustmentById = async (id, user = null) => {
  const row = await adjRepo.findStockAdjustmentById(id);
  if (!row) {
    throw new NotFoundError(`Stock adjustment with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockAdjustmentDTO(row);
};

export const createStockAdjustment = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create stock adjustment');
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

    for (const item of data.items) {
      await verifyProductVariantInCompany(client, item.product_id, item.variant_id, companyId);
    }

    let adjustmentNumber;
    if (data.adjustment_number) {
      adjustmentNumber = normalizeUpperCode(data.adjustment_number);
      const duplicate = await adjRepo.existsByAdjustmentNumber(
        companyId,
        branchId,
        adjustmentNumber,
        client
      );
      if (duplicate) {
        throw new ConflictError(
          `Adjustment number '${adjustmentNumber}' already exists in branch #${branchId}`
        );
      }
    } else {
      adjustmentNumber = await generateNextPrefixedCode(
        client,
        'stock_adjustments',
        'adjustment_number',
        companyId,
        'ADJ-',
        5
      );
    }

    const adjId = await adjRepo.createStockAdjustment(
      {
        company_id: companyId,
        branch_id: branchId,
        stock_location_id: location.id,
        adjustment_number: adjustmentNumber,
        adjustment_date: data.adjustment_date,
        adjustment_reason: data.adjustment_reason,
        remarks: data.remarks,
        created_by: userId,
      },
      client
    );

    await adjRepo.insertAdjustmentItems(companyId, adjId, data.items, client);

    if (data.post_immediately) {
      const locked = await adjRepo.lockStockAdjustmentById(adjId, client);
      const items = await adjRepo.findStockAdjustmentItems(companyId, adjId, client);
      await postAdjustmentItemsInTransaction(client, locked, items, user, userId);
    }

    const created = await adjRepo.findStockAdjustmentById(adjId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_adjustments',
      entityType: 'StockAdjustment',
      entityId: created.id,
      entityName: `${created.adjustment_number} (${created.adjustment_reason})`,
      companyId: created.company_id,
      userId,
      description: `Created ${created.status} stock adjustment ${created.adjustment_number}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toStockAdjustmentDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateStockAdjustment = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await adjRepo.lockStockAdjustmentById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock adjustment with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_ADJUSTMENT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft adjustments can be edited (status: '${locked.status}')`);
    }

    if (data.stock_location_id) {
      await verifyStockLocationBelongsToCompany(client, data.stock_location_id, locked.company_id);
    }

    const oldSnapshot = await adjRepo.findStockAdjustmentById(id, client);
    await adjRepo.updateStockAdjustmentHeader(id, data, client);

    if (Array.isArray(data.items)) {
      for (const item of data.items) {
        await verifyProductVariantInCompany(
          client,
          item.product_id,
          item.variant_id,
          locked.company_id
        );
      }
      await adjRepo.deleteAdjustmentItems(locked.company_id, id, client);
      await adjRepo.insertAdjustmentItems(locked.company_id, id, data.items, client);
    }

    const updated = await adjRepo.findStockAdjustmentById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_adjustments',
      entityType: 'StockAdjustment',
      entityId: id,
      entityName: updated.adjustment_number,
      companyId: locked.company_id,
      userId,
      description: `Updated draft stock adjustment ${updated.adjustment_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toStockAdjustmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postStockAdjustment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await adjRepo.lockStockAdjustmentById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock adjustment with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_ADJUSTMENT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft adjustments can be posted (status: '${locked.status}')`);
    }

    const items = await adjRepo.findStockAdjustmentItems(locked.company_id, locked.id, client);
    if (items.length === 0) {
      throw new BadRequestError('Cannot post a stock adjustment with zero items');
    }

    await postAdjustmentItemsInTransaction(client, locked, items, user, userId);

    const updated = await adjRepo.findStockAdjustmentById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'stock_adjustments',
      entityType: 'StockAdjustment',
      entityId: updated.id,
      entityName: updated.adjustment_number,
      companyId: updated.company_id,
      userId,
      description: `Posted stock adjustment ${updated.adjustment_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockAdjustmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelStockAdjustment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await adjRepo.lockStockAdjustmentById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock adjustment with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_ADJUSTMENT_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Only draft adjustments can be cancelled cleanly (status: '${locked.status}')`
      );
    }

    await client.query(`UPDATE stock_adjustments SET status = 'cancelled' WHERE id = $1`, [id]);
    const updated = await adjRepo.findStockAdjustmentById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'stock_adjustments',
      entityType: 'StockAdjustment',
      entityId: id,
      entityName: updated.adjustment_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled draft stock adjustment ${updated.adjustment_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockAdjustmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteStockAdjustment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await adjRepo.findStockAdjustmentById(id, client);
    if (!existing) {
      throw new NotFoundError(`Stock adjustment with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== STOCK_ADJUSTMENT_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft stock adjustments can be deleted');
    }

    await adjRepo.deleteDraftAdjustment(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'stock_adjustments',
      entityType: 'StockAdjustment',
      entityId: id,
      entityName: existing.adjustment_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft stock adjustment ${existing.adjustment_number}`,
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
