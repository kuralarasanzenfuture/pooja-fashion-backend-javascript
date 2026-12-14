import { getDatabasePool } from '../../../database/connection.js';
import * as methodRepo from './paymentMethod.repository.js';
import { DEFAULT_PAYMENT_METHODS } from './paymentMethod.types.js';
import { toPaymentMethodDTO, toPaymentMethodsDTO } from './paymentMethod.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPaymentMethods = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await methodRepo.findPaymentMethods({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    payment_methods: toPaymentMethodsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllPaymentMethods = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await methodRepo.findAllPaymentMethods({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toPaymentMethodsDTO(rows);
};

export const getPaymentMethodById = async (id, user = null) => {
  const row = await methodRepo.findPaymentMethodById(id);
  if (!row) throw new NotFoundError(`Payment method with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toPaymentMethodDTO(row);
};

export const createPaymentMethod = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const methodCode = data.method_code
      ? normalizeUpperCode(data.method_code)
      : await generateNextPrefixedCode(client, 'payment_methods', 'method_code', companyId, 'PM-', 3);

    const dup = await methodRepo.existsByMethodCode(companyId, methodCode, null, client);
    if (dup) {
      throw new ConflictError(`Payment method code '${methodCode}' already exists in this company`);
    }

    const created = await methodRepo.createPaymentMethod(
      {
        company_id: companyId,
        method_code: methodCode,
        method_name: data.method_name.trim(),
        method_type: data.method_type,
        requires_reference: data.requires_reference ?? false,
        is_active: data.is_active ?? true,
        display_order: data.display_order ?? 0,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'payment_methods',
      entityType: 'PaymentMethod',
      entityId: created.id,
      entityName: `${created.method_code} - ${created.method_name}`,
      companyId: created.company_id,
      userId,
      description: `Created payment method ${created.method_code}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPaymentMethodDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const seedDefaultPaymentMethods = async (data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const created = [];
    for (const def of DEFAULT_PAYMENT_METHODS) {
      const exists = await methodRepo.existsByMethodCode(companyId, def.method_code, null, client);
      if (!exists) {
        const row = await methodRepo.createPaymentMethod(
          {
            company_id: companyId,
            ...def,
            is_active: true,
          },
          client
        );
        created.push(row);
      }
    }

    await client.query('COMMIT');

    if (created.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'payment_methods',
        entityType: 'PaymentMethod',
        entityId: created[0].id,
        entityName: 'Default Payment Methods',
        companyId,
        userId,
        description: `Seeded ${created.length} default payment methods (CASH, UPI, CARD, BANK, CREDIT)`,
        oldData: null,
        newData: created,
        requestContext,
      });
    }

    const allRows = await methodRepo.findAllPaymentMethods({ company_id: companyId });
    return toPaymentMethodsDTO(allRows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePaymentMethod = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await methodRepo.findPaymentMethodById(id, client);
    if (!existing) throw new NotFoundError(`Payment method with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const payload = {};
    if (data.method_code !== undefined) {
      const normalized = normalizeUpperCode(data.method_code);
      const dup = await methodRepo.existsByMethodCode(existing.company_id, normalized, id, client);
      if (dup) throw new ConflictError(`Payment method code '${normalized}' already exists in this company`);
      payload.method_code = normalized;
    }
    if (data.method_name !== undefined) payload.method_name = data.method_name.trim();
    if (data.method_type !== undefined) payload.method_type = data.method_type;
    if (data.requires_reference !== undefined) payload.requires_reference = data.requires_reference;
    if (data.is_active !== undefined) payload.is_active = data.is_active;
    if (data.display_order !== undefined) payload.display_order = data.display_order;

    const updated = await methodRepo.updatePaymentMethod(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'payment_methods',
      entityType: 'PaymentMethod',
      entityId: updated.id,
      entityName: `${updated.method_code} - ${updated.method_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated payment method ${updated.method_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toPaymentMethodDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePaymentMethodStatus = async (id, isActive, userOrId = null, requestContext = null) =>
  updatePaymentMethod(id, { is_active: isActive }, userOrId, requestContext);

export const deletePaymentMethod = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await methodRepo.findPaymentMethodById(id, client);
    if (!existing) throw new NotFoundError(`Payment method with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await methodRepo.isPaymentMethodReferenced(existing.company_id, id, client);
    if (referenced) {
      throw new ConflictError(
        `Payment method ${existing.method_code} is referenced in posted sales/refunds and cannot be deleted`
      );
    }

    await methodRepo.deletePaymentMethod(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'payment_methods',
      entityType: 'PaymentMethod',
      entityId: existing.id,
      entityName: `${existing.method_code} - ${existing.method_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted payment method ${existing.method_code}`,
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
