import { getDatabasePool } from '../../database/connection.js';
import { PRINTER_SORT_FIELDS } from './barcodePrinter.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const VALID_SORT = new Set(PRINTER_SORT_FIELDS);

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`bp.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.connection_type) {
    conditions.push(`bp.connection_type = $${idx++}`);
    values.push(filters.connection_type);
  }
  if (filters.command_language) {
    conditions.push(`bp.command_language = $${idx++}`);
    values.push(filters.command_language);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`bp.is_active = $${idx++}`);
    values.push(Boolean(filters.is_active));
  }
  if (filters.search) {
    conditions.push(
      `(bp.printer_code ILIKE $${idx} OR bp.printer_name ILIKE $${idx} OR bp.os_printer_name ILIKE $${idx} OR bp.driver_name ILIKE $${idx} OR bp.ip_address ILIKE $${idx})`
    );
    values.push(`%${filters.search}%`);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findAll = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 50));
  const offset = (page - 1) * limit;
  const sortBy = VALID_SORT.has(filters.sortBy) ? `bp.${filters.sortBy}` : 'bp.is_default';
  const dir = String(filters.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM barcode_printers bp ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await pool.query(
    `SELECT bp.*, c.company_name, c.company_code
     FROM barcode_printers bp
     JOIN companies c ON c.id = bp.company_id
     ${whereClause}
     ORDER BY bp.is_default DESC, ${sortBy} ${dir}, bp.id ASC
     LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findById = async (id, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT bp.*, c.company_name, c.company_code
     FROM barcode_printers bp
     JOIN companies c ON c.id = bp.company_id
     WHERE bp.id = $1`,
    [id]
  );
  return res.rows[0] || null;
};

export const findByCode = async (companyId, printerCode, excludeId = null, client = null) => {
  const runner = client || getPool();
  const vals = [companyId, printerCode];
  let q = `SELECT id FROM barcode_printers WHERE company_id = $1 AND printer_code = $2`;
  if (excludeId) {
    q += ` AND id <> $3`;
    vals.push(excludeId);
  }
  const res = await runner.query(q, vals);
  return res.rows[0] || null;
};

export const findByOsOrPrinterName = async (companyId, name, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT * FROM barcode_printers
     WHERE company_id = $1 AND (LOWER(os_printer_name) = LOWER($2) OR LOWER(printer_name) = LOWER($2))
     LIMIT 1`,
    [companyId, name]
  );
  return res.rows[0] || null;
};

export const clearDefaultForCompany = async (companyId, client = null) => {
  const runner = client || getPool();
  await runner.query(
    `UPDATE barcode_printers SET is_default = FALSE, updated_at = NOW() WHERE company_id = $1 AND is_default = TRUE`,
    [companyId]
  );
};

export const create = async (data, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `INSERT INTO barcode_printers (
      company_id, printer_code, printer_name, os_printer_name, manufacturer, model_name,
      driver_name, port_name, connection_type, ip_address, port, command_language, paper_mode,
      dpi, default_width_mm, default_height_mm, default_gap_mm, print_density, print_speed,
      orientation, is_default, is_active, supports_paper_status, capabilities_json,
      last_status, last_error_message, last_seen_at, created_by
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
    ) RETURNING id`,
    [
      data.company_id,
      data.printer_code,
      data.printer_name,
      data.os_printer_name || data.printer_name,
      data.manufacturer || null,
      data.model_name || null,
      data.driver_name || null,
      data.port_name || null,
      data.connection_type || 'USB',
      data.ip_address || null,
      data.port || 9100,
      data.command_language || 'AUTO',
      data.paper_mode || 'roll',
      Number(data.dpi || 203),
      data.default_width_mm ?? 50,
      data.default_height_mm ?? 30,
      data.default_gap_mm ?? 2,
      Number(data.print_density || 8),
      Number(data.print_speed || 4),
      data.orientation || 'portrait',
      Boolean(data.is_default),
      data.is_active !== false,
      Boolean(data.supports_paper_status),
      JSON.stringify(data.capabilities_json || {}),
      data.last_status || 'Connected',
      data.last_error_message || null,
      data.last_seen_at || new Date(),
      data.created_by || null,
    ]
  );
  return findById(res.rows[0].id, runner);
};

export const update = async (id, data, client = null) => {
  const runner = client || getPool();
  const existing = await findById(id, runner);
  if (!existing) return null;

  await runner.query(
    `UPDATE barcode_printers SET
      printer_code = $1,
      printer_name = $2,
      os_printer_name = $3,
      manufacturer = $4,
      model_name = $5,
      driver_name = $6,
      port_name = $7,
      connection_type = $8,
      ip_address = $9,
      port = $10,
      command_language = $11,
      paper_mode = $12,
      dpi = $13,
      default_width_mm = $14,
      default_height_mm = $15,
      default_gap_mm = $16,
      print_density = $17,
      print_speed = $18,
      orientation = $19,
      is_default = $20,
      is_active = $21,
      supports_paper_status = $22,
      capabilities_json = $23,
      last_status = $24,
      last_error_message = $25,
      last_seen_at = $26,
      updated_at = NOW()
     WHERE id = $27`,
    [
      data.printer_code ?? existing.printer_code,
      data.printer_name ?? existing.printer_name,
      data.os_printer_name ?? existing.os_printer_name,
      data.manufacturer ?? existing.manufacturer,
      data.model_name ?? existing.model_name,
      data.driver_name ?? existing.driver_name,
      data.port_name ?? existing.port_name,
      data.connection_type ?? existing.connection_type,
      data.ip_address !== undefined ? data.ip_address : existing.ip_address,
      data.port !== undefined ? data.port : existing.port,
      data.command_language ?? existing.command_language,
      data.paper_mode ?? existing.paper_mode,
      data.dpi !== undefined ? Number(data.dpi) : existing.dpi,
      data.default_width_mm !== undefined ? data.default_width_mm : existing.default_width_mm,
      data.default_height_mm !== undefined ? data.default_height_mm : existing.default_height_mm,
      data.default_gap_mm !== undefined ? data.default_gap_mm : existing.default_gap_mm,
      data.print_density !== undefined ? Number(data.print_density) : existing.print_density,
      data.print_speed !== undefined ? Number(data.print_speed) : existing.print_speed,
      data.orientation ?? existing.orientation,
      data.is_default !== undefined ? Boolean(data.is_default) : existing.is_default,
      data.is_active !== undefined ? Boolean(data.is_active) : existing.is_active,
      data.supports_paper_status !== undefined
        ? Boolean(data.supports_paper_status)
        : existing.supports_paper_status,
      JSON.stringify(data.capabilities_json ?? existing.capabilities_json ?? {}),
      data.last_status ?? existing.last_status,
      data.last_error_message !== undefined ? data.last_error_message : existing.last_error_message,
      data.last_seen_at !== undefined ? data.last_seen_at : existing.last_seen_at,
      id,
    ]
  );

  return findById(id, runner);
};

export const updateStatus = async (id, lastStatus, lastErrorMessage = null) => {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE barcode_printers
     SET last_status = $1, last_error_message = $2, last_seen_at = NOW(), updated_at = NOW()
     WHERE id = $3
     RETURNING id`,
    [lastStatus, lastErrorMessage, id]
  );
  if (res.rowCount === 0) return null;
  return findById(id);
};

export const remove = async (id) => {
  const pool = getPool();
  const res = await pool.query(`DELETE FROM barcode_printers WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};
