import { getDatabasePool } from '../../database/connection.js';
import * as repo from './barcodeSetting.repository.js';
import { DEFAULT_BARCODE_SETTINGS } from './barcodeSetting.types.js';
import { toBarcodeSettingsDTO } from './barcodeSetting.mapper.js';
import BadRequestError from '../../shared/errors/BadRequestError.js';
import {
  resolveEffectiveCompanyId,
  resolveActorContext,
  verifyCompanyExists,
} from '../POS/shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const resolveDefaultCompanyFallback = async () => {
  const pool = getPool();
  const res = await pool.query(`SELECT id FROM companies ORDER BY id ASC LIMIT 1`);
  return res.rows[0]?.id ? Number(res.rows[0].id) : null;
};

export const getBarcodeSettings = async (query = {}, user = null) => {
  const pool = getPool();
  let companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!companyId) companyId = await resolveDefaultCompanyFallback();
  if (!companyId) throw new BadRequestError('company_id is required');

  await verifyCompanyExists(pool, companyId);
  let row = await repo.findByCompanyId(companyId);
  if (!row) {
    row = await repo.upsert(companyId, DEFAULT_BARCODE_SETTINGS);
  }
  return toBarcodeSettingsDTO(row);
};

export const saveBarcodeSettings = async (data = {}, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  let companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) companyId = await resolveDefaultCompanyFallback();
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);
    const updated = await repo.upsert(companyId, data, userId, client);
    await client.query('COMMIT');
    return toBarcodeSettingsDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const resetBarcodeSettings = async (data = {}, userOrId = null) => {
  const pool = getPool();
  const { user, userId } = resolveActorContext(userOrId);
  let companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) companyId = await resolveDefaultCompanyFallback();
  if (!companyId) throw new BadRequestError('company_id is required');

  await verifyCompanyExists(pool, companyId);
  const reset = await repo.upsert(companyId, DEFAULT_BARCODE_SETTINGS, userId);
  return toBarcodeSettingsDTO(reset);
};
