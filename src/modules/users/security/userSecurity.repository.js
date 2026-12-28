import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

/**
 * List all user sessions across the tenant with device, user, and summary stats.
 */
export const findSessions = async ({
  limit = 20,
  offset = 0,
  companyId = null,
  userId = null,
  status = 'all',
  deviceType = null,
  search = null,
  sortBy = 'last_activity_at',
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const baseConditions = [];
  const baseValues = [];
  let idx = 1;

  if (companyId !== null && companyId !== undefined) {
    baseConditions.push(`u.company_id = $${idx++}`);
    baseValues.push(Number(companyId));
  }

  if (userId !== null && userId !== undefined) {
    baseConditions.push(`s.user_id = $${idx++}`);
    baseValues.push(Number(userId));
  }

  const listConditions = [...baseConditions];
  const listValues = [...baseValues];
  let listIdx = idx;

  if (status === 'active') {
    listConditions.push(`s.is_active = TRUE AND s.expires_at > CURRENT_TIMESTAMP`);
  } else if (status === 'expired') {
    listConditions.push(`s.is_active = TRUE AND s.expires_at <= CURRENT_TIMESTAMP`);
  } else if (status === 'revoked') {
    listConditions.push(`s.is_active = FALSE`);
  }

  if (deviceType) {
    listConditions.push(`LOWER(COALESCE(s.device_type, '')) = LOWER($${listIdx++})`);
    listValues.push(deviceType);
  }

  if (search) {
    listConditions.push(`(
      u.username ILIKE $${listIdx}
      OR COALESCE(u.email, '') ILIKE $${listIdx}
      OR COALESCE(HOST(s.ip_address), '') ILIKE $${listIdx}
      OR COALESCE(s.browser, '') ILIKE $${listIdx}
      OR COALESCE(s.operating_system, '') ILIKE $${listIdx}
      OR COALESCE(s.device_name, '') ILIKE $${listIdx}
      OR COALESCE(e.employee_code, '') ILIKE $${listIdx}
      OR COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), '') ILIKE $${listIdx}
    )`);
    listValues.push(`%${search}%`);
    listIdx++;
  }

  const baseWhere = baseConditions.length ? `WHERE ${baseConditions.join(' AND ')}` : '';
  const listWhere = listConditions.length ? `WHERE ${listConditions.join(' AND ')}` : '';

  const sortColumns = {
    last_activity_at: 'COALESCE(s.last_activity_at, s.created_at)',
    created_at: 's.created_at',
    expires_at: 's.expires_at',
    username: 'u.username',
  };
  const orderCol = sortColumns[sortBy] || sortColumns.last_activity_at;
  const dir = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const summaryQuery = `
    SELECT
      COUNT(*)::int AS total_sessions,
      COUNT(*) FILTER (WHERE s.is_active = TRUE AND s.expires_at > CURRENT_TIMESTAMP)::int AS active_sessions,
      COUNT(*) FILTER (WHERE s.is_active = TRUE AND s.expires_at <= CURRENT_TIMESTAMP)::int AS expired_sessions,
      COUNT(*) FILTER (WHERE s.is_active = FALSE)::int AS revoked_sessions,
      COUNT(DISTINCT s.user_id) FILTER (WHERE s.is_active = TRUE AND s.expires_at > CURRENT_TIMESTAMP)::int AS active_users_count
    FROM user_sessions s
    INNER JOIN users u ON u.id = s.user_id
    ${baseWhere}
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM user_sessions s
    INNER JOIN users u ON u.id = s.user_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
  `;

  const dataQuery = `
    SELECT
      s.id,
      s.user_id,
      s.device_name,
      s.device_type,
      s.browser,
      s.browser_version,
      s.operating_system,
      s.os_version,
      s.user_agent,
      COALESCE(HOST(s.ip_address), s.ip_address::text) AS ip_address,
      s.is_active,
      (s.is_active = TRUE AND s.expires_at <= CURRENT_TIMESTAMP) AS is_expired,
      CASE
        WHEN s.is_active = FALSE THEN 'revoked'
        WHEN s.expires_at <= CURRENT_TIMESTAMP THEN 'expired'
        ELSE 'active'
      END AS effective_status,
      s.created_at,
      s.last_activity_at,
      s.expires_at,
      s.revoked_at,
      s.revoked_reason,
      u.username,
      u.email,
      u.status AS user_status,
      u.company_id,
      c.company_name,
      c.company_code,
      b.branch_name,
      r.role_code,
      r.role_name,
      e.employee_code,
      NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS display_name
    FROM user_sessions s
    INNER JOIN users u ON u.id = s.user_id
    LEFT JOIN companies c ON c.id = u.company_id
    LEFT JOIN branches b ON b.id = u.branch_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
    ORDER BY ${orderCol} ${dir}, s.created_at DESC
    LIMIT $${listIdx++} OFFSET $${listIdx++}
  `;

  const [summaryRes, countRes, dataRes] = await Promise.all([
    pool.query(summaryQuery, baseValues),
    pool.query(countQuery, listValues),
    pool.query(dataQuery, [...listValues, limit, offset]),
  ]);

  return {
    rows: dataRes.rows,
    total: countRes.rows[0]?.total || 0,
    summary: summaryRes.rows[0] || {
      total_sessions: 0,
      active_sessions: 0,
      expired_sessions: 0,
      revoked_sessions: 0,
      active_users_count: 0,
    },
  };
};

/**
 * Find session with user company context for authorization validation.
 */
export const findSessionByIdWithUser = async (sessionId) => {
  const pool = getPool();
  const query = `
    SELECT
      s.*,
      u.company_id,
      u.username,
      r.role_code
    FROM user_sessions s
    INNER JOIN users u ON u.id = s.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    WHERE s.id = $1
    LIMIT 1
  `;
  const result = await pool.query(query, [sessionId]);
  return result.rows[0] || null;
};

/**
 * Revoke a specific session and all linked refresh tokens.
 */
export const revokeSessionById = async (sessionId, reason = 'Terminated by administrator') => {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const res = await client.query(
      `UPDATE user_sessions
       SET is_active = FALSE,
           revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP),
           revoked_reason = COALESCE(revoked_reason, $1)
       WHERE id = $2
       RETURNING id`,
      [reason, sessionId]
    );

    await client.query(
      `UPDATE user_refresh_tokens
       SET is_active = FALSE,
           revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP),
           revoked_reason = COALESCE(revoked_reason, $1)
       WHERE session_id = $2 AND is_active = TRUE`,
      [reason, sessionId]
    );

    await client.query('COMMIT');
    return Boolean(res.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Revoke every active session & token for a user and bump token_version.
 */
export const revokeAllSessionsByUser = async (
  userId,
  reason = 'All sessions terminated by administrator'
) => {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const sessRes = await client.query(
      `UPDATE user_sessions
       SET is_active = FALSE,
           revoked_at = CURRENT_TIMESTAMP,
           revoked_reason = $1
       WHERE user_id = $2 AND is_active = TRUE`,
      [reason, Number(userId)]
    );

    await client.query(
      `UPDATE user_refresh_tokens
       SET is_active = FALSE,
           revoked_at = CURRENT_TIMESTAMP,
           revoked_reason = $1
       WHERE user_id = $2 AND is_active = TRUE`,
      [reason, Number(userId)]
    );

    await client.query(`UPDATE users SET token_version = token_version + 1 WHERE id = $1`, [
      Number(userId),
    ]);

    await client.query('COMMIT');
    return { revokedCount: sessRes.rowCount || 0 };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * List login audit history across the company / platform.
 */
export const findLoginHistory = async ({
  limit = 20,
  offset = 0,
  companyId = null,
  userId = null,
  status = null,
  startDate = null,
  endDate = null,
  search = null,
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const baseConditions = [];
  const baseValues = [];
  let idx = 1;

  if (companyId !== null && companyId !== undefined) {
    baseConditions.push(`u.company_id = $${idx++}`);
    baseValues.push(Number(companyId));
  }

  if (userId !== null && userId !== undefined) {
    baseConditions.push(`lh.user_id = $${idx++}`);
    baseValues.push(Number(userId));
  }

  if (startDate) {
    baseConditions.push(`lh.login_at >= $${idx++}::date`);
    baseValues.push(startDate);
  }

  if (endDate) {
    baseConditions.push(`lh.login_at < ($${idx++}::date + INTERVAL '1 day')`);
    baseValues.push(endDate);
  }

  const listConditions = [...baseConditions];
  const listValues = [...baseValues];
  let listIdx = idx;

  if (status) {
    listConditions.push(`lh.status = $${listIdx++}`);
    listValues.push(status);
  }

  if (search) {
    listConditions.push(`(
      COALESCE(lh.username, u.username, '') ILIKE $${listIdx}
      OR COALESCE(lh.email, u.email, '') ILIKE $${listIdx}
      OR COALESCE(HOST(lh.ip_address), '') ILIKE $${listIdx}
      OR COALESCE(lh.reason, '') ILIKE $${listIdx}
      OR COALESCE(lh.browser, '') ILIKE $${listIdx}
      OR COALESCE(lh.operating_system, '') ILIKE $${listIdx}
      OR COALESCE(e.employee_code, '') ILIKE $${listIdx}
      OR COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), '') ILIKE $${listIdx}
    )`);
    listValues.push(`%${search}%`);
    listIdx++;
  }

  const baseWhere = baseConditions.length ? `WHERE ${baseConditions.join(' AND ')}` : '';
  const listWhere = listConditions.length ? `WHERE ${listConditions.join(' AND ')}` : '';
  const dir = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const summaryQuery = `
    SELECT
      COUNT(*)::int AS total_events,
      COUNT(*) FILTER (WHERE lh.status = 'success')::int AS success_count,
      COUNT(*) FILTER (WHERE lh.status = 'failed')::int AS failed_count,
      COUNT(*) FILTER (WHERE lh.status = 'blocked')::int AS blocked_count,
      COUNT(*) FILTER (WHERE lh.status = 'locked')::int AS locked_count,
      COUNT(*) FILTER (WHERE lh.status = 'logout')::int AS logout_count,
      COUNT(DISTINCT lh.user_id) FILTER (WHERE lh.user_id IS NOT NULL)::int AS unique_users_count
    FROM login_history lh
    LEFT JOIN users u ON u.id = lh.user_id
    ${baseWhere}
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM login_history lh
    LEFT JOIN users u ON u.id = lh.user_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
  `;

  const dataQuery = `
    SELECT
      lh.id,
      lh.user_id,
      COALESCE(lh.username, u.username) AS username,
      COALESCE(lh.email, u.email) AS email,
      lh.status,
      lh.reason,
      COALESCE(HOST(lh.ip_address), lh.ip_address::text) AS ip_address,
      lh.user_agent,
      lh.device_name,
      lh.device_type,
      lh.browser,
      lh.browser_version,
      lh.operating_system,
      lh.os_version,
      lh.country_code,
      lh.country_name,
      lh.region,
      lh.city,
      lh.login_at,
      lh.session_id,
      u.company_id,
      u.status AS user_status,
      c.company_name,
      c.company_code,
      b.branch_name,
      r.role_code,
      r.role_name,
      e.employee_code,
      NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS display_name
    FROM login_history lh
    LEFT JOIN users u ON u.id = lh.user_id
    LEFT JOIN companies c ON c.id = u.company_id
    LEFT JOIN branches b ON b.id = u.branch_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
    ORDER BY lh.login_at ${dir}, lh.id ${dir}
    LIMIT $${listIdx++} OFFSET $${listIdx++}
  `;

  const [summaryRes, countRes, dataRes] = await Promise.all([
    pool.query(summaryQuery, baseValues),
    pool.query(countQuery, listValues),
    pool.query(dataQuery, [...listValues, limit, offset]),
  ]);

  return {
    rows: dataRes.rows,
    total: countRes.rows[0]?.total || 0,
    summary: summaryRes.rows[0] || {
      total_events: 0,
      success_count: 0,
      failed_count: 0,
      blocked_count: 0,
      locked_count: 0,
      logout_count: 0,
      unique_users_count: 0,
    },
  };
};

/**
 * List password rotation history without ever returning password hashes.
 */
export const findPasswordHistory = async ({
  limit = 20,
  offset = 0,
  companyId = null,
  userId = null,
  mustChangePassword = undefined,
  startDate = null,
  endDate = null,
  search = null,
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const baseConditions = [];
  const baseValues = [];
  let idx = 1;

  if (companyId !== null && companyId !== undefined) {
    baseConditions.push(`u.company_id = $${idx++}`);
    baseValues.push(Number(companyId));
  }

  if (userId !== null && userId !== undefined) {
    baseConditions.push(`rh.user_id = $${idx++}`);
    baseValues.push(Number(userId));
  }

  const listConditions = [...baseConditions];
  const listValues = [...baseValues];
  let listIdx = idx;

  if (mustChangePassword !== undefined) {
    listConditions.push(`u.must_change_password = $${listIdx++}`);
    listValues.push(Boolean(mustChangePassword));
  }

  if (startDate) {
    listConditions.push(`rh.changed_at >= $${listIdx++}::date`);
    listValues.push(startDate);
  }

  if (endDate) {
    listConditions.push(`rh.changed_at < ($${listIdx++}::date + INTERVAL '1 day')`);
    listValues.push(endDate);
  }

  if (search) {
    listConditions.push(`(
      u.username ILIKE $${listIdx}
      OR COALESCE(u.email, '') ILIKE $${listIdx}
      OR COALESCE(e.employee_code, '') ILIKE $${listIdx}
      OR COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''), '') ILIKE $${listIdx}
    )`);
    listValues.push(`%${search}%`);
    listIdx++;
  }

  const baseWhere = baseConditions.length ? `WHERE ${baseConditions.join(' AND ')}` : '';
  const listWhere = listConditions.length ? `WHERE ${listConditions.join(' AND ')}` : '';
  const dir = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  // User stats conditions without rh alias
  const userSummaryConds = [];
  const userSummaryVals = [];
  let uIdx = 1;
  if (companyId !== null && companyId !== undefined) {
    userSummaryConds.push(`u.company_id = $${uIdx++}`);
    userSummaryVals.push(Number(companyId));
  }
  if (userId !== null && userId !== undefined) {
    userSummaryConds.push(`u.id = $${uIdx++}`);
    userSummaryVals.push(Number(userId));
  }
  const userSummaryWhere = userSummaryConds.length ? `WHERE ${userSummaryConds.join(' AND ')}` : '';

  const historySummaryQuery = `
    WITH ranked_history AS (
      SELECT ph.id, ph.user_id, ph.created_at AS changed_at
      FROM password_history ph
    )
    SELECT
      COUNT(*)::int AS total_entries,
      COUNT(DISTINCT rh.user_id)::int AS users_with_history,
      COUNT(*) FILTER (WHERE rh.changed_at >= CURRENT_TIMESTAMP - INTERVAL '30 days')::int AS changes_last_30_days
    FROM ranked_history rh
    INNER JOIN users u ON u.id = rh.user_id
    ${baseWhere}
  `;

  const userSummaryQuery = `
    SELECT
      COUNT(*)::int AS total_users_count,
      COUNT(*) FILTER (WHERE u.must_change_password = TRUE)::int AS must_change_count
    FROM users u
    ${userSummaryWhere}
  `;

  const countQuery = `
    WITH ranked_history AS (
      SELECT ph.id, ph.user_id, ph.created_at AS changed_at
      FROM password_history ph
    )
    SELECT COUNT(*)::int AS total
    FROM ranked_history rh
    INNER JOIN users u ON u.id = rh.user_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
  `;

  const dataQuery = `
    WITH ranked_history AS (
      SELECT
        ph.id,
        ph.user_id,
        ph.created_at AS changed_at,
        ROW_NUMBER() OVER (PARTITION BY ph.user_id ORDER BY ph.created_at ASC, ph.id ASC)::int AS version_number,
        ROW_NUMBER() OVER (PARTITION BY ph.user_id ORDER BY ph.created_at DESC, ph.id DESC)::int AS recency_rank,
        COUNT(*) OVER (PARTITION BY ph.user_id)::int AS user_total_changes
      FROM password_history ph
    )
    SELECT
      rh.id,
      rh.user_id,
      rh.changed_at,
      rh.version_number,
      rh.recency_rank,
      rh.user_total_changes,
      (rh.recency_rank = 1) AS is_current_hash,
      (rh.recency_rank <= 5) AS is_within_reuse_window,
      u.username,
      u.email,
      u.status AS user_status,
      u.company_id,
      u.password_changed_at,
      u.must_change_password,
      u.token_version,
      c.company_name,
      c.company_code,
      b.branch_name,
      r.role_code,
      r.role_name,
      e.employee_code,
      NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS display_name
    FROM ranked_history rh
    INNER JOIN users u ON u.id = rh.user_id
    LEFT JOIN companies c ON c.id = u.company_id
    LEFT JOIN branches b ON b.id = u.branch_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.id = u.employee_id
    ${listWhere}
    ORDER BY rh.changed_at ${dir}, rh.id ${dir}
    LIMIT $${listIdx++} OFFSET $${listIdx++}
  `;

  const [histSummaryRes, userSummaryRes, countRes, dataRes] = await Promise.all([
    pool.query(historySummaryQuery, baseValues),
    pool.query(userSummaryQuery, userSummaryVals),
    pool.query(countQuery, listValues),
    pool.query(dataQuery, [...listValues, limit, offset]),
  ]);

  return {
    rows: dataRes.rows,
    total: countRes.rows[0]?.total || 0,
    summary: {
      total_entries: histSummaryRes.rows[0]?.total_entries || 0,
      users_with_history: histSummaryRes.rows[0]?.users_with_history || 0,
      changes_last_30_days: histSummaryRes.rows[0]?.changes_last_30_days || 0,
      total_users_count: userSummaryRes.rows[0]?.total_users_count || 0,
      must_change_count: userSummaryRes.rows[0]?.must_change_count || 0,
    },
  };
};

/**
 * Update a user's must_change_password policy flag.
 */
export const updateMustChangePasswordFlag = async (userId, mustChangePassword, updatedBy = null) => {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE users
     SET must_change_password = $1,
         updated_by = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $3
     RETURNING id, username, must_change_password, password_changed_at`,
    [Boolean(mustChangePassword), updatedBy, Number(userId)]
  );
  return res.rows[0] || null;
};

export default {
  findSessions,
  findSessionByIdWithUser,
  revokeSessionById,
  revokeAllSessionsByUser,
  findLoginHistory,
  findPasswordHistory,
  updateMustChangePasswordFlag,
};
