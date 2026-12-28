import { getDatabasePool } from '../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

/**
 * Insert a primary audit log entry into `audit_logs`
 *
 * @param {Object} logData
 * @returns {Promise<Object|null>}
 */
export const insertAuditLog = async (logData) => {
  const pool = getPool();
  const query = `
    INSERT INTO audit_logs (
      company_id,
      branch_id,
      user_id,
      employee_id,
      session_id,
      action,
      module,
      entity_type,
      entity_id,
      entity_name,
      description,
      old_data,
      new_data,
      change_data,
      request_id,
      request_method,
      request_url,
      ip_address,
      user_agent,
      device_type,
      device_name,
      operating_system,
      browser,
      browser_version,
      status,
      error_message
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9, $10,
      $11, $12, $13, $14, $15,
      $16, $17, $18, $19, $20,
      $21, $22, $23, $24, $25,
      $26
    )
    RETURNING *
  `;

  const values = [
    logData.company_id || null,
    logData.branch_id || null,
    logData.user_id || null,
    logData.employee_id || null,
    logData.session_id || null,
    logData.action,
    logData.module,
    logData.entity_type,
    logData.entity_id || null,
    logData.entity_name || null,
    logData.description || null,
    logData.old_data ? JSON.stringify(logData.old_data) : null,
    logData.new_data ? JSON.stringify(logData.new_data) : null,
    logData.change_data ? JSON.stringify(logData.change_data) : null,
    logData.request_id || null,
    logData.request_method || null,
    logData.request_url || null,
    logData.ip_address || null,
    logData.user_agent || null,
    logData.device_type || null,
    logData.device_name || null,
    logData.operating_system || null,
    logData.browser || null,
    logData.browser_version || null,
    logData.status || 'success',
    logData.error_message || null,
  ];

  const result = await pool.query(query, values);
  return result.rows[0] || null;
};

/**
 * Bulk insert field changes into `audit_log_changes`
 *
 * @param {Array<{audit_log_id: number|string, field_name: string, field_label?: string, data_type?: string, old_value?: string, new_value?: string}>} changes
 * @returns {Promise<Array<Object>>}
 */
export const insertAuditLogChanges = async (changes = []) => {
  if (!Array.isArray(changes) || changes.length === 0) {
    return [];
  }

  const pool = getPool();
  const valueRows = [];
  const flatValues = [];
  let paramIndex = 1;

  for (const item of changes) {
    valueRows.push(
      `($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`
    );
    flatValues.push(
      item.audit_log_id,
      item.field_name,
      item.field_label || null,
      item.data_type || null,
      item.old_value !== undefined && item.old_value !== null ? String(item.old_value) : null,
      item.new_value !== undefined && item.new_value !== null ? String(item.new_value) : null
    );
  }

  const query = `
    INSERT INTO audit_log_changes (
      audit_log_id,
      field_name,
      field_label,
      data_type,
      old_value,
      new_value
    ) VALUES ${valueRows.join(', ')}
    RETURNING *
  `;

  const result = await pool.query(query, flatValues);
  return result.rows;
};

/**
 * Find paginated list of audit logs with multi-tenancy and filters
 */
export const findAll = async ({
  limit = 10,
  offset = 0,
  companyId = null,
  branchId = null,
  userId = null,
  action = null,
  category = 'all',
  module = null,
  entityType = null,
  entityId = null,
  status = null,
  startDate = null,
  endDate = null,
  search = null,
  sortBy = 'created_at',
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const baseConditions = [];
  const baseValues = [];
  let paramIndex = 1;

  if (companyId !== null && companyId !== undefined) {
    baseConditions.push(`al.company_id = $${paramIndex++}`);
    baseValues.push(companyId);
  }

  if (branchId !== null && branchId !== undefined) {
    baseConditions.push(`al.branch_id = $${paramIndex++}`);
    baseValues.push(branchId);
  }

  if (userId !== null && userId !== undefined) {
    baseConditions.push(`al.user_id = $${paramIndex++}`);
    baseValues.push(userId);
  }

  if (startDate) {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(startDate));
    baseConditions.push(
      isDateOnly ? `al.created_at >= $${paramIndex++}::date` : `al.created_at >= $${paramIndex++}`
    );
    baseValues.push(startDate);
  }

  if (endDate) {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(endDate));
    baseConditions.push(
      isDateOnly
        ? `al.created_at < ($${paramIndex++}::date + INTERVAL '1 day')`
        : `al.created_at <= $${paramIndex++}`
    );
    baseValues.push(endDate);
  }

  const listConditions = [...baseConditions];
  const listValues = [...baseValues];
  let listIdx = paramIndex;

  if (action) {
    listConditions.push(`al.action = $${listIdx++}`);
    listValues.push(String(action).toUpperCase());
  } else if (category === 'security') {
    listConditions.push(
      `al.action IN ('LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'ACTIVATE', 'DEACTIVATE')`
    );
  } else if (category === 'mutations') {
    listConditions.push(
      `al.action IN ('CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'APPROVE', 'REJECT', 'SUBMIT', 'CANCEL')`
    );
  }

  if (module) {
    listConditions.push(`LOWER(al.module) = LOWER($${listIdx++})`);
    listValues.push(module);
  }

  if (entityType) {
    listConditions.push(`LOWER(al.entity_type) = LOWER($${listIdx++})`);
    listValues.push(entityType);
  }

  if (entityId !== null && entityId !== undefined) {
    listConditions.push(`al.entity_id = $${listIdx++}`);
    listValues.push(entityId);
  }

  if (status) {
    listConditions.push(`al.status = $${listIdx++}`);
    listValues.push(String(status).toLowerCase());
  }

  if (search) {
    listConditions.push(`(
      COALESCE(al.entity_name, '') ILIKE $${listIdx}
      OR COALESCE(al.description, '') ILIKE $${listIdx}
      OR COALESCE(al.module, '') ILIKE $${listIdx}
      OR COALESCE(al.entity_type, '') ILIKE $${listIdx}
      OR COALESCE(al.request_url, '') ILIKE $${listIdx}
      OR COALESCE(al.request_id, '') ILIKE $${listIdx}
      OR COALESCE(u.username, '') ILIKE $${listIdx}
      OR COALESCE(u.email, '') ILIKE $${listIdx}
      OR COALESCE(HOST(al.ip_address), '') ILIKE $${listIdx}
      OR COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), '') ILIKE $${listIdx}
    )`);
    listValues.push(`%${search}%`);
    listIdx++;
  }

  const baseWhere = baseConditions.length > 0 ? `WHERE ${baseConditions.join(' AND ')}` : '';
  const listWhere = listConditions.length > 0 ? `WHERE ${listConditions.join(' AND ')}` : '';

  const allowedSortColumns = {
    id: 'al.id',
    created_at: 'al.created_at',
    action: 'al.action',
    module: 'al.module',
    entity_type: 'al.entity_type',
    status: 'al.status',
    company_id: 'al.company_id',
  };

  const orderColumn = allowedSortColumns[sortBy] || 'al.created_at';
  const direction = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const summaryQuery = `
    SELECT
      COUNT(*)::int AS total_logs,
      COUNT(*) FILTER (WHERE al.status = 'success')::int AS success_count,
      COUNT(*) FILTER (WHERE al.status = 'failed')::int AS failed_count,
      COUNT(*) FILTER (WHERE al.action = 'CREATE')::int AS create_count,
      COUNT(*) FILTER (WHERE al.action = 'UPDATE')::int AS update_count,
      COUNT(*) FILTER (WHERE al.action = 'DELETE')::int AS delete_count,
      COUNT(*) FILTER (WHERE al.action IN ('LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'ACTIVATE', 'DEACTIVATE'))::int AS security_count,
      COUNT(DISTINCT al.user_id) FILTER (WHERE al.user_id IS NOT NULL)::int AS unique_users_count,
      COUNT(DISTINCT al.module)::int AS modules_count
    FROM audit_logs al
    ${baseWhere}
  `;

  const facetsQuery = `
    SELECT
      ARRAY(SELECT DISTINCT al.module FROM audit_logs al ${baseWhere} ORDER BY al.module ASC) AS modules,
      ARRAY(SELECT DISTINCT al.entity_type FROM audit_logs al ${baseWhere} ORDER BY al.entity_type ASC) AS entity_types,
      ARRAY(SELECT DISTINCT al.action FROM audit_logs al ${baseWhere} ORDER BY al.action ASC) AS actions
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM audit_logs al
    LEFT JOIN users u ON u.id = al.user_id
    LEFT JOIN employees e ON e.id = COALESCE(al.employee_id, u.employee_id)
    ${listWhere}
  `;

  const dataQuery = `
    SELECT 
      al.*,
      COALESCE(HOST(al.ip_address), al.ip_address::text) AS ip_address,
      c.company_name,
      c.company_code,
      b.branch_name,
      b.branch_code,
      u.username,
      u.email AS user_email,
      r.role_code,
      r.role_name,
      COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), u.username) AS actor_name,
      (SELECT COUNT(*)::int FROM audit_log_changes alc WHERE alc.audit_log_id = al.id) AS changes_count
    FROM audit_logs al
    LEFT JOIN companies c ON c.id = al.company_id
    LEFT JOIN branches b ON b.id = al.branch_id
    LEFT JOIN users u ON u.id = al.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = COALESCE(al.employee_id, u.employee_id)
    ${listWhere}
    ORDER BY ${orderColumn} ${direction}, al.id ${direction}
    LIMIT $${listIdx++} OFFSET $${listIdx++}
  `;

  const [summaryRes, facetsRes, countResult, dataResult] = await Promise.all([
    pool.query(summaryQuery, baseValues),
    pool.query(facetsQuery, baseValues),
    pool.query(countQuery, listValues),
    pool.query(dataQuery, [...listValues, limit, offset]),
  ]);

  const total = parseInt(countResult.rows[0]?.total || 0, 10);
  const summary = summaryRes.rows[0] || {
    total_logs: 0,
    success_count: 0,
    failed_count: 0,
    create_count: 0,
    update_count: 0,
    delete_count: 0,
    security_count: 0,
    unique_users_count: 0,
    modules_count: 0,
  };
  const facets = facetsRes.rows[0] || {
    modules: [],
    entity_types: [],
    actions: [],
  };

  return { rows: dataResult.rows, total, summary, facets };
};

/**
 * Find single audit log by primary ID
 */
export const findById = async (id) => {
  const pool = getPool();
  const query = `
    SELECT 
      al.*,
      COALESCE(HOST(al.ip_address), al.ip_address::text) AS ip_address,
      c.company_name,
      c.company_code,
      b.branch_name,
      b.branch_code,
      u.username,
      u.email AS user_email,
      r.role_code,
      r.role_name,
      COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), u.username) AS actor_name
    FROM audit_logs al
    LEFT JOIN companies c ON c.id = al.company_id
    LEFT JOIN branches b ON b.id = al.branch_id
    LEFT JOIN users u ON u.id = al.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = COALESCE(al.employee_id, u.employee_id)
    WHERE al.id = $1
    LIMIT 1
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] || null;
};

/**
 * Find all detailed field changes associated with an audit log ID
 */
export const findChangesByAuditLogId = async (auditLogId) => {
  const pool = getPool();
  const query = `
    SELECT *
    FROM audit_log_changes
    WHERE audit_log_id = $1
    ORDER BY id ASC
  `;
  const result = await pool.query(query, [auditLogId]);
  return result.rows;
};

/**
 * Find audit log history for a specific entity
 */
export const findByEntity = async (entityType, entityId, { limit = 50, offset = 0 } = {}) => {
  const pool = getPool();
  const query = `
    SELECT 
      al.*,
      COALESCE(HOST(al.ip_address), al.ip_address::text) AS ip_address,
      c.company_name,
      c.company_code,
      u.username,
      u.email AS user_email,
      r.role_code,
      r.role_name,
      COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), u.username) AS actor_name,
      (SELECT COUNT(*)::int FROM audit_log_changes alc WHERE alc.audit_log_id = al.id) AS changes_count
    FROM audit_logs al
    LEFT JOIN companies c ON c.id = al.company_id
    LEFT JOIN users u ON u.id = al.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = COALESCE(al.employee_id, u.employee_id)
    WHERE LOWER(al.entity_type) = LOWER($1) AND al.entity_id = $2
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT $3 OFFSET $4
  `;
  const countQuery = `
    SELECT COUNT(*) AS total
    FROM audit_logs
    WHERE LOWER(entity_type) = LOWER($1) AND entity_id = $2
  `;

  const [countResult, dataResult] = await Promise.all([
    pool.query(countQuery, [entityType, entityId]),
    pool.query(query, [entityType, entityId, limit, offset]),
  ]);

  const total = parseInt(countResult.rows[0]?.total || 0, 10);
  return { rows: dataResult.rows, total };
};

export default {
  insertAuditLog,
  insertAuditLogChanges,
  findAll,
  findById,
  findChangesByAuditLogId,
  findByEntity,
};

