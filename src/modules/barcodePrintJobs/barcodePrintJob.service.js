import { getDatabasePool } from '../../database/connection.js';
import * as repo from './barcodePrintJob.repository.js';
import { toBarcodePrintJobDTO, toBarcodePrintJobsDTO } from './barcodePrintJob.mapper.js';
import { formatPaginationMeta } from '../../shared/utils/pagination.js';
import BadRequestError from '../../shared/errors/BadRequestError.js';
import NotFoundError from '../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  generateNextPrefixedCode,
  buildYearPrefix,
} from '../POS/shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPrintJobs = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAll({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    jobs: toBarcodePrintJobsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getPrintJobStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getStats(effectiveCompanyId);
};

export const getPrintJobById = async (id, user = null) => {
  const row = await repo.findById(id);
  if (!row) throw new NotFoundError(`Print job #${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toBarcodePrintJobDTO(row);
};

export const createPrintJob = async (data, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const items = Array.isArray(data.items) ? data.items : [];
  const totalLabels = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
  if (totalLabels <= 0) throw new BadRequestError('Total labels printed must be at least 1');

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const jobNumber = await generateNextPrefixedCode(
      client,
      'barcode_print_jobs',
      'job_number',
      companyId,
      buildYearPrefix('PRT-'),
      4
    );

    const actorName =
      user?.fullName ||
      user?.full_name ||
      user?.username ||
      user?.email ||
      'Store Operator';

    const created = await repo.create(
      {
        ...data,
        company_id: companyId,
        job_number: jobNumber,
        total_labels: totalLabels,
        printed_by: userId,
        printed_by_name: actorName,
      },
      items,
      client
    );
    await client.query('COMMIT');
    return toBarcodePrintJobDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const reprintPrintJob = async (id, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Print job #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await repo.incrementReprintCount(id, client);

    const jobNumber = await generateNextPrefixedCode(
      client,
      'barcode_print_jobs',
      'job_number',
      existing.company_id,
      buildYearPrefix('PRT-'),
      4
    );

    const actorName =
      user?.fullName ||
      user?.full_name ||
      user?.username ||
      user?.email ||
      'Store Operator';

    const items = Array.isArray(existing.items) ? existing.items : [];
    const totalLabels = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || existing.total_labels;

    const cloned = await repo.create(
      {
        company_id: existing.company_id,
        branch_id: existing.branch_id,
        job_number: jobNumber,
        label_template_id: existing.label_template_id,
        preset_id: existing.preset_id,
        template_name: existing.template_name,
        print_target: existing.print_target,
        paper_size_label: existing.paper_size_label,
        total_labels: totalLabels,
        total_sheets: existing.total_sheets,
        reprint_count: 0,
        price_group: existing.price_group,
        business_name_snapshot: existing.business_name_snapshot,
        config_snapshot: existing.config_snapshot || {},
        status: 'reprinted',
        notes: `Reprinted from ${existing.job_number}`,
        printed_by: userId,
        printed_by_name: actorName,
      },
      items,
      client
    );
    await client.query('COMMIT');
    return toBarcodePrintJobDTO(cloned);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePrintJobStatus = async (id, statusPayload, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Print job #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  const updated = await repo.updateStatus(id, statusPayload);
  return toBarcodePrintJobDTO(updated);
};

export const deletePrintJob = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Print job #${id} not found`);
  assertTenantAccess(user, existing.company_id);
  await repo.remove(id);
  return toBarcodePrintJobDTO(existing);
};
