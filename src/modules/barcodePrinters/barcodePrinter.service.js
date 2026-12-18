import { getDatabasePool } from '../../database/connection.js';
import * as repo from './barcodePrinter.repository.js';
import { toBarcodePrinterDTO, toBarcodePrintersDTO } from './barcodePrinter.mapper.js';
import { formatPaginationMeta } from '../../shared/utils/pagination.js';
import BadRequestError from '../../shared/errors/BadRequestError.js';
import NotFoundError from '../../shared/errors/NotFoundError.js';
import ConflictError from '../../shared/errors/ConflictError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  generateNextPrefixedCode,
} from '../POS/shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPrinters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAll({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    printers: toBarcodePrintersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getPrinterById = async (id, user = null) => {
  const row = await repo.findById(id);
  if (!row) throw new NotFoundError(`Printer #${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toBarcodePrinterDTO(row);
};

export const createPrinter = async (data, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    let printerCode = data.printer_code?.trim();
    if (printerCode) {
      const dup = await repo.findByCode(companyId, printerCode, null, client);
      if (dup) throw new ConflictError(`Printer code '${printerCode}' already exists`);
    } else {
      printerCode = await generateNextPrefixedCode(
        client,
        'barcode_printers',
        'printer_code',
        companyId,
        'PRT-DEV-',
        3
      );
    }

    if (data.is_default) {
      await repo.clearDefaultForCompany(companyId, client);
    }

    const created = await repo.create(
      {
        ...data,
        company_id: companyId,
        printer_code: printerCode,
        created_by: userId,
      },
      client
    );
    await client.query('COMMIT');
    return toBarcodePrinterDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePrinter = async (id, data, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Printer #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (data.printer_code && data.printer_code !== existing.printer_code) {
      const dup = await repo.findByCode(existing.company_id, data.printer_code, id, client);
      if (dup) throw new ConflictError(`Printer code '${data.printer_code}' already exists`);
    }
    if (data.is_default) {
      await repo.clearDefaultForCompany(existing.company_id, client);
    }
    const updated = await repo.update(id, data, client);
    await client.query('COMMIT');
    return toBarcodePrinterDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const syncDiscoveredPrinters = async (payload = {}, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, payload.company_id || payload.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const discovered = Array.isArray(payload.printers) ? payload.printers : [];
  const pool = getPool();
  const client = await pool.connect();
  const synced = [];

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    for (const p of discovered) {
      const lookupName = p.os_printer_name || p.printer_name;
      const existing = await repo.findByOsOrPrinterName(companyId, lookupName, client);
      if (existing) {
        const updated = await repo.update(
          existing.id,
          {
            driver_name: p.driver_name ?? existing.driver_name,
            port_name: p.port_name ?? existing.port_name,
            manufacturer: p.manufacturer ?? existing.manufacturer,
            model_name: p.model_name ?? existing.model_name,
            connection_type:
              existing.connection_type === 'UNKNOWN' && p.connection_type
                ? p.connection_type
                : p.connection_type || existing.connection_type,
            supports_paper_status:
              p.supports_paper_status !== undefined
                ? Boolean(p.supports_paper_status)
                : existing.supports_paper_status,
            capabilities_json: p.capabilities_json || existing.capabilities_json,
            last_status: p.last_status || existing.last_status,
            last_error_message: p.last_error_message ?? null,
            last_seen_at: new Date(),
          },
          client
        );
        synced.push(toBarcodePrinterDTO(updated));
      } else {
        const printerCode = await generateNextPrefixedCode(
          client,
          'barcode_printers',
          'printer_code',
          companyId,
          'PRT-DEV-',
          3
        );
        const created = await repo.create(
          {
            company_id: companyId,
            printer_code: printerCode,
            printer_name: p.printer_name,
            os_printer_name: p.os_printer_name || p.printer_name,
            manufacturer: p.manufacturer || null,
            model_name: p.model_name || null,
            driver_name: p.driver_name || null,
            port_name: p.port_name || null,
            connection_type: p.connection_type || 'UNKNOWN',
            ip_address: p.ip_address || null,
            port: p.port || 9100,
            command_language: p.command_language || 'AUTO',
            paper_mode: p.paper_mode || 'roll',
            dpi: p.dpi || 203,
            supports_paper_status: Boolean(p.supports_paper_status),
            capabilities_json: p.capabilities_json || {},
            last_status: p.last_status || 'Connected',
            last_error_message: p.last_error_message || null,
            last_seen_at: new Date(),
            created_by: userId,
          },
          client
        );
        synced.push(toBarcodePrinterDTO(created));
      }
    }

    await client.query('COMMIT');
    return synced;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultPrinter = async (id, userOrId = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Printer #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await repo.clearDefaultForCompany(existing.company_id, client);
    const updated = await repo.update(id, { is_default: true }, client);
    await client.query(
      `UPDATE barcode_settings
       SET default_printer_id = $1, updated_by = $2, updated_at = NOW()
       WHERE company_id = $3`,
      [id, userId || null, existing.company_id]
    );
    await client.query('COMMIT');
    return toBarcodePrinterDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePrinterStatus = async (id, payload = {}, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Printer #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const updated = await repo.updateStatus(
    id,
    payload.last_status,
    payload.last_error_message ?? null
  );
  return toBarcodePrinterDTO(updated);
};

export const deletePrinter = async (id, userOrId = null) => {
  const { user } = resolveActorContext(userOrId);
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError(`Printer #${id} not found`);
  assertTenantAccess(user, existing.company_id);

  await repo.remove(id);
  return toBarcodePrinterDTO(existing);
};
