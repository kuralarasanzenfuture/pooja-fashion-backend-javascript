import { getDatabasePool } from '../../../database/connection.js';
import * as resRepo from './stockReservation.repository.js';
import { STOCK_RESERVATION_STATUSES } from './stockReservation.types.js';
import { toStockReservationDTO, toStockReservationsDTO } from './stockReservation.mapper.js';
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
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/stockManagement.utils.js';
import {
  reserveStockBalanceInTransaction,
  releaseReservedBalanceInTransaction,
  postStockMovementInTransaction,
} from '../shared/stockPosting.engine.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getStockReservations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await resRepo.findStockReservations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    reservations: toStockReservationsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getStockReservationById = async (id, user = null) => {
  const row = await resRepo.findStockReservationById(id);
  if (!row) {
    throw new NotFoundError(`Stock reservation with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockReservationDTO(row);
};

export const createStockReservation = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create stock reservation');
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

    await reserveStockBalanceInTransaction(client, {
      companyId,
      stockLocationId: location.id,
      productId: data.product_id,
      variantId: data.variant_id,
      reservedQuantity: data.reserved_quantity,
    });

    let reservationNumber;
    if (data.reservation_number) {
      reservationNumber = normalizeUpperCode(data.reservation_number);
      const duplicate = await resRepo.existsByReservationNumber(
        companyId,
        reservationNumber,
        client
      );
      if (duplicate) {
        throw new ConflictError(
          `Reservation number '${reservationNumber}' already exists in this company`
        );
      }
    } else {
      reservationNumber = await generateNextPrefixedCode(
        client,
        'stock_reservations',
        'reservation_number',
        companyId,
        'RES-',
        5
      );
    }

    const resId = await resRepo.createStockReservation(
      {
        company_id: companyId,
        branch_id: branchId,
        stock_location_id: location.id,
        product_id: data.product_id,
        variant_id: data.variant_id,
        reservation_number: reservationNumber,
        reference_type: data.reference_type,
        reference_id: data.reference_id,
        reserved_quantity: data.reserved_quantity,
        expires_at: data.expires_at,
        remarks: data.remarks,
        created_by: userId,
      },
      client
    );

    const created = await resRepo.findStockReservationById(resId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_reservations',
      entityType: 'StockReservation',
      entityId: created.id,
      entityName: created.reservation_number,
      companyId: created.company_id,
      userId,
      description: `Reserved ${created.reserved_quantity} units of variant #${created.variant_id} via ${created.reservation_number}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toStockReservationDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const transitionReservationRelease = async (id, targetStatus, userOrId, requestContext) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await resRepo.lockStockReservationById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock reservation with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_RESERVATION_STATUSES.ACTIVE) {
      throw new BadRequestError(
        `Only active reservations can be transitioned to '${targetStatus}' (current: '${locked.status}')`
      );
    }

    await releaseReservedBalanceInTransaction(client, {
      companyId: locked.company_id,
      stockLocationId: locked.stock_location_id,
      productId: locked.product_id,
      variantId: locked.variant_id,
      quantityToRelease: locked.reserved_quantity,
    });

    await client.query(
      `UPDATE stock_reservations SET status = $1, released_at = NOW() WHERE id = $2`,
      [targetStatus, locked.id]
    );

    const updated = await resRepo.findStockReservationById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: targetStatus.toUpperCase(),
      module: 'stock_reservations',
      entityType: 'StockReservation',
      entityId: updated.id,
      entityName: updated.reservation_number,
      companyId: updated.company_id,
      userId,
      description: `Transitioned reservation ${updated.reservation_number} to ${targetStatus}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockReservationDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const releaseStockReservation = (id, userOrId = null, requestContext = null) =>
  transitionReservationRelease(id, STOCK_RESERVATION_STATUSES.RELEASED, userOrId, requestContext);

export const expireStockReservation = (id, userOrId = null, requestContext = null) =>
  transitionReservationRelease(id, STOCK_RESERVATION_STATUSES.EXPIRED, userOrId, requestContext);

export const cancelStockReservation = (id, userOrId = null, requestContext = null) =>
  transitionReservationRelease(id, STOCK_RESERVATION_STATUSES.CANCELLED, userOrId, requestContext);

export const convertStockReservation = async (
  id,
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await resRepo.lockStockReservationById(id, client);
    if (!locked) {
      throw new NotFoundError(`Stock reservation with ID ${id} not found`);
    }
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== STOCK_RESERVATION_STATUSES.ACTIVE) {
      throw new BadRequestError(
        `Only active reservations can be converted (current status: '${locked.status}')`
      );
    }

    await releaseReservedBalanceInTransaction(client, {
      companyId: locked.company_id,
      stockLocationId: locked.stock_location_id,
      productId: locked.product_id,
      variantId: locked.variant_id,
      quantityToRelease: locked.reserved_quantity,
    });

    if (data.deduct_stock !== false) {
      await postStockMovementInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          stock_location_id: locked.stock_location_id,
          product_id: locked.product_id,
          variant_id: locked.variant_id,
          movement_type: 'sale',
          source_type: locked.reference_type || 'stock_reservation',
          source_id: locked.reference_id || locked.id,
          source_item_id: locked.id,
          quantity_in: 0,
          quantity_out: Number(locked.reserved_quantity),
          unit_cost: Number(data.unit_cost || 0),
          remarks:
            data.remarks || `Converted stock reservation ${locked.reservation_number}`,
          bypassReservedCheck: true,
        },
        user,
        userId
      );
    }

    await client.query(
      `UPDATE stock_reservations SET status = 'converted', released_at = NOW() WHERE id = $1`,
      [locked.id]
    );

    const updated = await resRepo.findStockReservationById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CONVERT',
      module: 'stock_reservations',
      entityType: 'StockReservation',
      entityId: updated.id,
      entityName: updated.reservation_number,
      companyId: updated.company_id,
      userId,
      description: `Converted stock reservation ${updated.reservation_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toStockReservationDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
