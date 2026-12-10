import { getDatabasePool } from '../../../database/connection.js';
import * as countRepo from './stockCount.repository.js';
import { STOCK_COUNT_STATUSES } from './stockCount.types.js';
import { toStockCountDTO, toStockCountsDTO } from './stockCount.mapper.js';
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
  roundMoney,
} from '../shared/stockManagement.utils.js';
import { postStockMovementInTransaction } from '../shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const enrichCountItems = async (client, companyId, locationId, items = []) => {
  const seenVariants = new Set();
  const enriched = [];

  for (const item of items) {
    const varKey = String(item.variant_id);
    if (seenVariants.has(varKey)) {
      throw new BadRequestError(`Duplicate variant_id ${item.variant_id} in stock count items`);
    }
    seenVariants.add(varKey);

    await verifyProductVariantInCompany(client, item.product_id, item.variant_id, companyId);

    const balRes = await client.query(
      `
        SELECT quantity_on_hand, average_cost
        FROM stock_balances
        WHERE company_id = $1 AND stock_location_id = $2 AND variant_id = $3
      `,
      [companyId, locationId, item.variant_id]
    );
    const currentBal = balRes.rows[0] || { quantity_on_hand: 0, average_cost: 0 };

    enriched.push({
      product_id: item.product_id,
      variant_id: item.variant_id,
      system_quantity:
        item.system_quantity !== undefined && item.system_quantity !== null
          ? roundQty(item.system_quantity)
          : roundQty(currentBal.quantity_on_hand),
      counted_quantity: roundQty(item.counted_quantity || 0),
      unit_cost:
        item.unit_cost !== undefined && item.unit_cost !== null
          ? roundMoney(item.unit_cost)
          : roundMoney(currentBal.average_cost),
      remarks: item.remarks ?? null,
    });
  }

  return enriched;
};

export const getStockCounts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await countRepo.findStockCounts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    counts: toStockCountsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getStockCountById = async (id, user = null) => {
  const row = await countRepo.findStockCountById(id);
  if (!row) {
    throw new NotFoundError(`Stock count with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockCountDTO(row);
};

export const createStockCount = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create stock count');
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

    let itemsToInsert = [];
    if (Array.isArray(data.items) && data.items.length > 0) {
      itemsToInsert = await enrichCountItems(client, companyId, location.id, data.items);
    } else if (data.populate_from_location) {
      const balRes = await client.query(
        `
          SELECT product_id, variant_id, quantity_on_hand, average_cost
          FROM stock_balances
          WHERE company_id = $1 AND stock_location_id = $2
          ORDER BY id ASC
        `,
        [companyId, location.id]
      );
      itemsToInsert = balRes.rows.map((r) => ({
        product_id: r.product_id,
        variant_id: r.variant_id,
        system_quantity: roundQty(r.quantity_on_hand),
        counted_quantity: roundQty(r.quantity_on_hand),
        unit_cost: roundMoney(r.average_cost),
        remarks: null,
      }));
    }

    if (itemsToInsert.length === 0) {
      throw new BadRequestError(
        'Provide stock count items or ensure the location has existing stock balances when using populate_from_location=true'
      );
    }

    let countNumber;
    if (data.count_number) {
      countNumber = normalizeUpperCode(data.count_number);
      const duplicate = await countRepo.existsByCountNumber(
        companyId,
        branchId,
        countNumber,
        client
      );
      if (duplicate) {
        throw new ConflictError(`Count number '${countNumber}' already exists in branch #${branchId}`);
      }
    } else {
      countNumber = await generateNextPrefixedCode(
        client,
        'stock_counts',
        'count_number',
        companyId,
        'CNT-',
        5
      );
    }

    const countId = await countRepo.createStockCount(
      {
        company_id: companyId,
        branch_id: branchId,
        stock_location_id: location.id,
        count_number: countNumber,
        count_date: data.count_date,
        notes: data.notes,
        created_by: userId,
      },
      client
    );

    await countRepo.insertCountItems(companyId, countId, itemsToInsert, client);

    const created = await countRepo.findStockCountById(countId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: created.id,
      entityName: created.count_number,
      companyId: created.company_id,
      userId,
      description: `Created draft stock count ${created.count_number} (${itemsToInsert.length} items)`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toStockCountDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateStockCount = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await countRepo.lockStockCountById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (
      locked.status !== STOCK_COUNT_STATUSES.DRAFT &&
      locked.status !== STOCK_COUNT_STATUSES.IN_PROGRESS
    ) {
      throw new BadRequestError(`Only draft or in_progress stock counts can be updated (status: '${locked.status}')`);
    }

    const oldSnapshot = await countRepo.findStockCountById(id, client);
    await countRepo.updateStockCountHeader(id, data, client);

    if (Array.isArray(data.items)) {
      const enriched = await enrichCountItems(
        client,
        locked.company_id,
        locked.stock_location_id,
        data.items
      );
      await countRepo.deleteCountItems(locked.company_id, id, client);
      await countRepo.insertCountItems(locked.company_id, id, enriched, client);
    }

    const updated = await countRepo.findStockCountById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: id,
      entityName: updated.count_number,
      companyId: locked.company_id,
      userId,
      description: `Updated stock count ${updated.count_number}`,
      oldData: oldSnapshot,
      newData: updated,
      requestContext,
    });

    return toStockCountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const startStockCount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await countRepo.lockStockCountById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_COUNT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft stock counts can be started (status: '${locked.status}')`);
    }

    await client.query(`UPDATE stock_counts SET status = 'in_progress' WHERE id = $1`, [id]);
    const updated = await countRepo.findStockCountById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: id,
      entityName: updated.count_number,
      companyId: locked.company_id,
      userId,
      description: `Started physical stock count ${updated.count_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockCountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const completeStockCount = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await countRepo.lockStockCountById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (
      locked.status !== STOCK_COUNT_STATUSES.DRAFT &&
      locked.status !== STOCK_COUNT_STATUSES.IN_PROGRESS
    ) {
      throw new BadRequestError(
        `Only draft or in_progress stock counts can be completed (status: '${locked.status}')`
      );
    }

    if (Array.isArray(data.items) && data.items.length > 0) {
      for (const entry of data.items) {
        const res = entry.item_id
          ? await client.query(
              `
                UPDATE stock_count_items
                SET counted_quantity = $1,
                    remarks = COALESCE($2, remarks)
                WHERE company_id = $3 AND stock_count_id = $4 AND id = $5
              `,
              [
                roundQty(entry.counted_quantity),
                entry.remarks ?? null,
                locked.company_id,
                locked.id,
                entry.item_id,
              ]
            )
          : await client.query(
              `
                UPDATE stock_count_items
                SET counted_quantity = $1,
                    remarks = COALESCE($2, remarks)
                WHERE company_id = $3 AND stock_count_id = $4 AND variant_id = $5
              `,
              [
                roundQty(entry.counted_quantity),
                entry.remarks ?? null,
                locked.company_id,
                locked.id,
                entry.variant_id,
              ]
            );
        if (res.rowCount === 0) {
          throw new NotFoundError('Referenced stock count item not found in this count sheet');
        }
      }
    }

    await client.query(
      `
        UPDATE stock_counts
        SET status = 'completed',
            completed_by = $1
        WHERE id = $2
      `,
      [userId, locked.id]
    );

    const updated = await countRepo.findStockCountById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'COMPLETE',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: updated.id,
      entityName: updated.count_number,
      companyId: updated.company_id,
      userId,
      description: `Completed physical stock count ${updated.count_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockCountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postStockCount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await countRepo.lockStockCountById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_COUNT_STATUSES.COMPLETED) {
      throw new BadRequestError(
        `Stock count must be 'completed' before posting variances (status: '${locked.status}')`
      );
    }

    const items = await countRepo.findStockCountItems(locked.company_id, locked.id, client);
    for (const item of items) {
      const variance = roundQty(item.variance_quantity);
      if (variance === 0) continue;

      const isIncrease = variance > 0;
      await postStockMovementInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          stock_location_id: locked.stock_location_id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          movement_type: isIncrease ? 'adjustment_in' : 'adjustment_out',
          source_type: 'stock_count',
          source_id: locked.id,
          source_item_id: item.id,
          quantity_in: isIncrease ? variance : 0,
          quantity_out: isIncrease ? 0 : Math.abs(variance),
          unit_cost: Number(item.unit_cost || 0),
          remarks: `Cycle count variance adjustment via ${locked.count_number}`,
        },
        user,
        userId
      );
    }

    await client.query(
      `
        UPDATE stock_counts
        SET status = 'posted',
            posted_by = $1,
            posted_at = NOW()
        WHERE id = $2
      `,
      [userId, locked.id]
    );

    const updated = await countRepo.findStockCountById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: updated.id,
      entityName: updated.count_number,
      companyId: updated.company_id,
      userId,
      description: `Posted stock count ${updated.count_number} variances to inventory`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockCountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelStockCount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await countRepo.lockStockCountById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (
      locked.status === STOCK_COUNT_STATUSES.POSTED ||
      locked.status === STOCK_COUNT_STATUSES.CANCELLED
    ) {
      throw new BadRequestError(`Stock count with status '${locked.status}' cannot be cancelled`);
    }

    await client.query(`UPDATE stock_counts SET status = 'cancelled' WHERE id = $1`, [id]);
    const updated = await countRepo.findStockCountById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: id,
      entityName: updated.count_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled stock count ${updated.count_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockCountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteStockCount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await countRepo.findStockCountById(id, client);
    if (!existing) {
      throw new NotFoundError(`Stock count with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== STOCK_COUNT_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft stock counts can be deleted');
    }

    await countRepo.deleteDraftCount(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'stock_counts',
      entityType: 'StockCount',
      entityId: id,
      entityName: existing.count_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft stock count ${existing.count_number}`,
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
