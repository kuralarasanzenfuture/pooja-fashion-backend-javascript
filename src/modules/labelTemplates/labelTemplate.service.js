import { getDatabasePool } from '../../database/connection.js';
import * as repo from './labelTemplate.repository.js';
import { DEFAULT_LABEL_TEMPLATES } from './labelTemplate.types.js';
import { toLabelTemplateDTO, toLabelTemplatesDTO } from './labelTemplate.mapper.js';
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

export const getLabelTemplates = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAll({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    templates: toLabelTemplatesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getLabelTemplateById = async (id, user = null) => {
  const row = await repo.findById(id);
  if (!row) throw new NotFoundError(`Label template #${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toLabelTemplateDTO(row);
};

export const createLabelTemplate = async (data, userOrId = null) => {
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
      : await generateNextPrefixedCode(client, 'label_templates', 'template_code', companyId, `LBL-${companyId}-`, 3);

    const dup = await repo.findByCode(companyId, templateCode, null, client);
    if (dup) throw new ConflictError(`Label template code '${templateCode}' already exists`);

    if (data.is_default) {
      await repo.clearDefaultForCompany(companyId, client);
    }

    const created = await repo.create(
      { ...data, company_id: companyId, template_code: templateCode, created_by: userId },
      client
    );
    await client.query('COMMIT');
    return toLabelTemplateDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateLabelTemplate = async (id, data, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Label template #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const nextCode = data.template_code ? normalizeUpperCode(data.template_code) : undefined;
    if (nextCode) {
      const dup = await repo.findByCode(existing.company_id, nextCode, id, client);
      if (dup) throw new ConflictError(`Label template code '${nextCode}' already exists`);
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
    return toLabelTemplateDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultLabelTemplate = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Label template #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await repo.clearDefaultForCompany(existing.company_id, client);
    const updated = await repo.update(id, { is_default: true, is_active: true }, client);
    await client.query('COMMIT');
    return toLabelTemplateDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateLabelTemplateStatus = async (id, isActive, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Label template #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  const updated = await repo.update(id, { is_active: Boolean(isActive) });
  return toLabelTemplateDTO(updated);
};

export const deleteLabelTemplate = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Label template #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  await repo.remove(id);
  return toLabelTemplateDTO(existing);
};

export const seedDefaultLabelTemplates = async (data = {}, userOrId = null) => {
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
    for (const tpl of DEFAULT_LABEL_TEMPLATES) {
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
    return toLabelTemplatesDTO(seeded);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
