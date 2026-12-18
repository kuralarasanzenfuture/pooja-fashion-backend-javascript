import { getDatabasePool } from '../../database/connection.js';
import { PRINT_JOB_SORT_FIELDS } from './barcodePrintJob.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const VALID_SORT = new Set(PRINT_JOB_SORT_FIELDS);

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`bpj.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.print_target) {
    conditions.push(`bpj.print_target = $${idx++}`);
    values.push(filters.print_target);
  }
  if (filters.status) {
    conditions.push(`bpj.status = $${idx++}`);
    values.push(filters.status);
  }
  if (filters.from_date) {
    conditions.push(`bpj.printed_at::date >= $${idx++}::date`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`bpj.printed_at::date <= $${idx++}::date`);
    values.push(filters.to_date);
  }
  if (filters.search) {
    conditions.push(
      `(bpj.job_number ILIKE $${idx}
        OR bpj.template_name ILIKE $${idx}
        OR bpj.printed_by_name ILIKE $${idx}
        OR EXISTS (
          SELECT 1 FROM barcode_print_job_items bji
          WHERE bji.print_job_id = bpj.id
            AND (bji.product_name_snapshot ILIKE $${idx} OR bji.sku_snapshot ILIKE $${idx} OR bji.barcode_snapshot ILIKE $${idx})
        ))`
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
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;
  const sortBy = VALID_SORT.has(filters.sortBy) ? `bpj.${filters.sortBy}` : 'bpj.printed_at';
  const dir = String(filters.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM barcode_print_jobs bpj ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const dataRes = await pool.query(
    `SELECT bpj.*,
       c.company_name,
       c.company_code,
       COALESCE(
         (SELECT json_agg(bji ORDER BY bji.id ASC)
          FROM barcode_print_job_items bji
          WHERE bji.print_job_id = bpj.id),
         '[]'::json
       ) AS items
     FROM barcode_print_jobs bpj
     JOIN companies c ON c.id = bpj.company_id
     ${whereClause}
     ORDER BY ${sortBy} ${dir}, bpj.id DESC
     LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findById = async (id, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT bpj.*,
       c.company_name,
       c.company_code,
       COALESCE(
         (SELECT json_agg(bji ORDER BY bji.id ASC)
          FROM barcode_print_job_items bji
          WHERE bji.print_job_id = bpj.id),
         '[]'::json
       ) AS items
     FROM barcode_print_jobs bpj
     JOIN companies c ON c.id = bpj.company_id
     WHERE bpj.id = $1`,
    [id]
  );
  return res.rows[0] || null;
};

export const getStats = async (companyId = null) => {
  const pool = getPool();
  const vals = [];
  const where = companyId ? `WHERE company_id = $1` : '';
  if (companyId) vals.push(companyId);

  const res = await pool.query(
    `SELECT
       COUNT(*)::INT AS total_jobs,
       COALESCE(SUM(total_labels), 0)::INT AS total_labels_printed,
       COALESCE(SUM(total_sheets), 0)::INT AS total_sheets_printed,
       COUNT(*) FILTER (WHERE status = 'completed')::INT AS completed_jobs,
       COUNT(*) FILTER (WHERE status = 'reprinted' OR reprint_count > 0)::INT AS reprint_jobs,
       COUNT(*) FILTER (WHERE print_target = 'roll')::INT AS roll_jobs,
       COUNT(*) FILTER (WHERE print_target = 'sheet')::INT AS sheet_jobs,
       COALESCE(SUM(total_labels) FILTER (WHERE printed_at::date = CURRENT_DATE), 0)::INT AS today_labels
     FROM barcode_print_jobs
     ${where}`,
    vals
  );
  return res.rows[0] || {};
};

export const create = async (jobData, items = [], client = null) => {
  const runner = client || getPool();
  const jobRes = await runner.query(
    `INSERT INTO barcode_print_jobs (
      company_id, branch_id, job_number, label_template_id, preset_id, template_name,
      print_target, paper_size_label, total_products, total_labels, total_sheets,
      reprint_count, price_group, business_name_snapshot, config_snapshot,
      status, notes, printed_by, printed_by_name, printed_at,
      external_job_id, printer_id, printer_name, printer_connection_type, command_language,
      print_channel, label_width_mm, label_height_mm,
      submitted_labels, completed_labels, failed_labels, started_at, completed_at, error_message, spooler_meta
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,COALESCE($20, NOW()),
      $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35
    ) RETURNING id`,
    [
      jobData.company_id,
      jobData.branch_id || null,
      jobData.job_number,
      jobData.label_template_id || null,
      jobData.preset_id || 'roll_50x25',
      jobData.template_name || '50 × 25 mm — Barcode + price',
      jobData.print_target || 'sheet',
      jobData.paper_size_label || '50 × 25 mm',
      items.length,
      jobData.total_labels,
      jobData.total_sheets || 1,
      jobData.reprint_count || 0,
      jobData.price_group || 'RETAIL',
      jobData.business_name_snapshot || null,
      JSON.stringify(jobData.config_snapshot || {}),
      jobData.status || 'completed',
      jobData.notes || null,
      jobData.printed_by || null,
      jobData.printed_by_name || null,
      jobData.printed_at || null,
      jobData.external_job_id || null,
      jobData.printer_id || null,
      jobData.printer_name || null,
      jobData.printer_connection_type || null,
      jobData.command_language || null,
      jobData.print_channel || 'browser',
      jobData.label_width_mm ?? null,
      jobData.label_height_mm ?? null,
      Number(jobData.submitted_labels ?? 0),
      jobData.completed_labels !== undefined ? jobData.completed_labels : null,
      Number(jobData.failed_labels ?? 0),
      jobData.started_at || new Date(),
      jobData.completed_at || null,
      jobData.error_message || null,
      JSON.stringify(jobData.spooler_meta || {}),
    ]
  );

  const jobId = jobRes.rows[0].id;
  for (const item of items) {
    await runner.query(
      `INSERT INTO barcode_print_job_items (
        print_job_id, product_id, variant_id, product_name_snapshot, variant_name_snapshot,
        sku_snapshot, barcode_snapshot, barcode_type_snapshot, quantity, price_group,
        unit_price_snapshot, mrp_snapshot, wholesale_price_snapshot, min_selling_price_snapshot,
        packing_date, image_url_snapshot
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16
      )`,
      [
        jobId,
        item.product_id || null,
        item.variant_id || null,
        item.product_name_snapshot,
        item.variant_name_snapshot || null,
        item.sku_snapshot || null,
        item.barcode_snapshot || null,
        item.barcode_type_snapshot || 'INTERNAL',
        Number(item.quantity) || 1,
        item.price_group || 'RETAIL',
        item.unit_price_snapshot ?? null,
        item.mrp_snapshot ?? null,
        item.wholesale_price_snapshot ?? null,
        item.min_selling_price_snapshot ?? null,
        item.packing_date || null,
        item.image_url_snapshot || null,
      ]
    );
  }

  return findById(jobId, runner);
};

export const incrementReprintCount = async (id, client = null) => {
  const runner = client || getPool();
  await runner.query(
    `UPDATE barcode_print_jobs
     SET reprint_count = reprint_count + 1, last_reprinted_at = NOW()
     WHERE id = $1`,
    [id]
  );
};

export const updateStatus = async (id, statusOrPayload) => {
  const pool = getPool();
  const payload =
    typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload || {};

  const existingRes = await pool.query(`SELECT * FROM barcode_print_jobs WHERE id = $1`, [id]);
  if (existingRes.rowCount === 0) return null;
  const ex = existingRes.rows[0];

  await pool.query(
    `UPDATE barcode_print_jobs
     SET status = $1,
         submitted_labels = $2,
         completed_labels = $3,
         failed_labels = $4,
         completed_at = $5,
         error_message = $6,
         spooler_meta = $7
     WHERE id = $8`,
    [
      payload.status || ex.status,
      payload.submitted_labels !== undefined
        ? Number(payload.submitted_labels)
        : ex.submitted_labels,
      payload.completed_labels !== undefined
        ? payload.completed_labels
        : ex.completed_labels,
      payload.failed_labels !== undefined ? Number(payload.failed_labels) : ex.failed_labels,
      payload.completed_at !== undefined ? payload.completed_at : ex.completed_at,
      payload.error_message !== undefined ? payload.error_message : ex.error_message,
      payload.spooler_meta !== undefined
        ? JSON.stringify(payload.spooler_meta)
        : JSON.stringify(ex.spooler_meta || {}),
      id,
    ]
  );
  return findById(id);
};

export const remove = async (id) => {
  const pool = getPool();
  const res = await pool.query(`DELETE FROM barcode_print_jobs WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};
