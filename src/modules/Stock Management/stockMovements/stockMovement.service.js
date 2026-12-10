import { getDatabasePool } from '../../../database/connection.js';
import * as movementRepo from './stockMovement.repository.js';
import { toStockMovementDTO, toStockMovementsDTO } from './stockMovement.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  toNumber,
  roundQty,
} from '../shared/stockManagement.utils.js';
import { postStockMovementInTransaction } from '../shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getStockMovements = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await movementRepo.findStockMovements({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    movements: toStockMovementsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getVariantStockCard = async (variantId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);

  const vRes = await pool.query(
    `
      SELECT pv.id, pv.company_id, pv.variant_code, pv.variant_name,
             p.id AS product_id, p.product_code, p.product_name
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = $1
    `,
    [variantId]
  );
  if (vRes.rowCount === 0) {
    throw new NotFoundError(`Product variant with ID ${variantId} not found`);
  }
  const variant = vRes.rows[0];
  assertTenantAccess(user, variant.company_id);

  if (effectiveCompanyId !== null && Number(variant.company_id) !== effectiveCompanyId) {
    throw new NotFoundError(`Variant #${variantId} not found in company ${effectiveCompanyId}`);
  }

  const rows = await movementRepo.findVariantStockCard(variant.company_id, variant.id, query);
  const entries = toStockMovementsDTO(rows);

  const totalIn = entries.reduce((sum, e) => sum + toNumber(e.quantity_in, 0), 0);
  const totalOut = entries.reduce((sum, e) => sum + toNumber(e.quantity_out, 0), 0);

  return {
    variant: {
      product_id: String(variant.product_id),
      product_code: variant.product_code,
      product_name: variant.product_name,
      variant_id: String(variant.id),
      variant_code: variant.variant_code || null,
      variant_name: variant.variant_name || null,
    },
    total_in: roundQty(totalIn),
    total_out: roundQty(totalOut),
    net_change: roundQty(totalIn - totalOut),
    movements: entries,
  };
};

export const getStockMovementById = async (id, user = null) => {
  const row = await movementRepo.findStockMovementById(id);
  if (!row) {
    throw new NotFoundError(`Stock movement with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockMovementDTO(row);
};

export const createStockMovement = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to post stock movement');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const { movement } = await postStockMovementInTransaction(
      client,
      {
        ...data,
        company_id: companyId,
      },
      user,
      userId
    );

    const fullRow = await movementRepo.findStockMovementById(movement.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_movements',
      entityType: 'StockMovement',
      entityId: fullRow.id,
      entityName: `${fullRow.movement_number} (${fullRow.movement_type})`,
      companyId: fullRow.company_id,
      userId,
      description: `Posted ${fullRow.movement_type} movement ${fullRow.movement_number} (+${fullRow.quantity_in}/-${fullRow.quantity_out})`,
      oldData: null,
      newData: fullRow,
      requestContext,
    });

    return toStockMovementDTO(fullRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
