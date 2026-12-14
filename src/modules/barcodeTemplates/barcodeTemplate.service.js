import { getDatabasePool } from '../../database/connection.js';
import * as repo from './barcodeTemplate.repository.js';
import { DEFAULT_BARCODE_TEMPLATES } from './barcodeTemplate.types.js';
import { toBarcodeTemplateDTO, toBarcodeTemplatesDTO } from './barcodeTemplate.mapper.js';
import { formatPaginationMeta } from '../../shared/utils/pagination.js';
import BadRequestError from '../../shared/errors/BadRequestError.js';
import ConflictError from '../../shared/errors/ConflictError.js';
import NotFoundError from '../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../POS/shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getBarcodeTemplates = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAll({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    templates: toBarcodeTemplatesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getBarcodeTemplateById = async (id, user = null) => {
  const row = await repo.findById(id);
  if (!row) throw new NotFoundError(`Barcode template #${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toBarcodeTemplateDTO(row);
};

export const createBarcodeTemplate = async (data, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const templateCode = data.template_code
      ? normalizeUpperCode(data.template_code)
      : await generateNextPrefixedCode(client, 'barcode_templates', 'template_code', companyId, `BT-${companyId}-`, 3);

    const dup = await repo.findByCode(companyId, templateCode, null, client);
    if (dup) throw new ConflictError(`Barcode template code '${templateCode}' already exists`);

    if (data.is_default) {
      await repo.clearDefaultForCompany(companyId, client);
    }

    const created = await repo.create(
      { ...data, company_id: companyId, template_code: templateCode, created_by: userId },
      client
    );
    await client.query('COMMIT');
    return toBarcodeTemplateDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateBarcodeTemplate = async (id, data, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Barcode template #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const nextCode = data.template_code ? normalizeUpperCode(data.template_code) : undefined;
    if (nextCode) {
      const dup = await repo.findByCode(existing.company_id, nextCode, id, client);
      if (dup) throw new ConflictError(`Barcode template code '${nextCode}' already exists`);
    }
    if (data.is_default) {
      await repo.clearDefaultForCompany(existing.company_id, client);
    }
    const updated = await repo.update(
      id,
      { ...data, ...(nextCode ? { template_code: nextCode } : {}) },
      client
    );
    await client.query('COMMIT');
    return toBarcodeTemplateDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultBarcodeTemplate = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Barcode template #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await repo.clearDefaultForCompany(existing.company_id, client);
    const updated = await repo.update(id, { is_default: true, is_active: true }, client);
    await client.query('COMMIT');
    return toBarcodeTemplateDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateBarcodeTemplateStatus = async (id, isActive, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Barcode template #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  const updated = await repo.update(id, { is_active: Boolean(isActive) });
  return toBarcodeTemplateDTO(updated);
};

export const deleteBarcodeTemplate = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Barcode template #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  await repo.remove(id);
  return toBarcodeTemplateDTO(existing);
};

export const seedDefaultBarcodeTemplates = async (data = {}, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const existingRows = await repo.findAll({ company_id: companyId, limit: 100 });
    const hasDefault = existingRows.rows.some((r) => r.is_default);
    const seeded = [];
    for (const tpl of DEFAULT_BARCODE_TEMPLATES) {
      const existing = await repo.findByCode(companyId, tpl.template_code, null, client);
      if (existing) {
        seeded.push(await repo.findById(existing.id, client));
      } else {
        const created = await repo.create(
          {
            ...tpl,
            company_id: companyId,
            is_default: tpl.is_default && !hasDefault,
            created_by: userId,
          },
          client
        );
        seeded.push(created);
      }
    }
    await client.query('COMMIT');
    return toBarcodeTemplatesDTO(seeded);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
