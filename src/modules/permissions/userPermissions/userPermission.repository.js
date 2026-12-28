import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getEffectiveUserPermissions = async (
  { roleId = null, userId, companyId = null, isAdminBypass = false, includeInactive = false },
  db = null
) => {
  const client = db || getPool();
  const activeFilter = includeInactive ? '' : 'WHERE m.is_active = TRUE';
  const actionJoinFilter = includeInactive
    ? 'ON ma.module_id = m.id'
    : 'ON ma.module_id = m.id AND ma.is_active = TRUE';

  const res = await client.query(
    `
      SELECT
        m.id AS module_id,
        m.name AS module_name,
        m.code AS module_code,
        m.description AS module_description,
        m.parent_id,
        m.sort_order,
        m.is_active AS module_is_active,
        ma.id AS action_id,
        ma.action_code,
        ma.action_name,
        ma.description AS action_description,
        ma.is_active AS action_is_active,
        rp.is_allowed AS role_allowed_raw,
        up.is_allowed AS user_override_raw,
        CASE
          WHEN $4::boolean = TRUE AND ma.id IS NOT NULL THEN TRUE
          ELSE COALESCE(up.is_allowed, rp.is_allowed, FALSE)
        END AS is_allowed,
        CASE
          WHEN ma.id IS NULL THEN NULL
          WHEN $4::boolean = TRUE THEN 'admin_bypass'
          WHEN up.id IS NOT NULL THEN 'user_override'
          WHEN rp.id IS NOT NULL THEN 'role'
          ELSE 'default'
        END AS source,
        up.updated_at
      FROM modules m
      LEFT JOIN module_actions ma ${actionJoinFilter}
      LEFT JOIN role_permissions rp
        ON rp.action_id = ma.id
       AND rp.role_id = $1
      LEFT JOIN user_permissions up
        ON up.action_id = ma.id
       AND up.user_id = $2
       AND ($3::bigint IS NULL OR up.company_id = $3)
      ${activeFilter}
      ORDER BY m.sort_order ASC, m.id ASC, ma.id ASC
    `,
    [roleId, userId, companyId, Boolean(isAdminBypass)]
  );

  return res.rows;
};

export const bulkUpsertUserPermissions = async (
  companyId,
  userId,
  permissions = [],
  actorUserId = null,
  client
) => {
  const upserts = permissions.filter((p) => p.is_allowed !== null && p.is_allowed !== undefined);
  const deletes = permissions.filter((p) => p.is_allowed === null);

  let deletedCount = 0;
  if (deletes.length > 0) {
    const deleteIds = deletes.map((p) => Number(p.action_id));
    const delRes = await client.query(
      `
        DELETE FROM user_permissions
        WHERE company_id = $1
          AND user_id = $2
          AND action_id = ANY($3::bigint[])
      `,
      [companyId, userId, deleteIds]
    );
    deletedCount = delRes.rowCount;
  }

  let upsertedRows = [];
  if (upserts.length > 0) {
    const actionIds = upserts.map((p) => Number(p.action_id));
    const allowedFlags = upserts.map((p) => Boolean(p.is_allowed));

    const res = await client.query(
      `
        INSERT INTO user_permissions (company_id, user_id, action_id, is_allowed, created_by, updated_by)
        SELECT $1, $2, u.action_id, u.is_allowed, $5, $5
        FROM UNNEST($3::bigint[], $4::boolean[]) AS u(action_id, is_allowed)
        ON CONFLICT (company_id, user_id, action_id)
        DO UPDATE SET
          is_allowed = EXCLUDED.is_allowed,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
        RETURNING *
      `,
      [companyId, userId, actionIds, allowedFlags, actorUserId]
    );
    upsertedRows = res.rows;
  }

  return { upsertedCount: upsertedRows.length, deletedCount };
};

export const upsertSingleUserPermission = async (
  companyId,
  userId,
  actionId,
  isAllowed,
  actorUserId = null,
  client
) => {
  if (isAllowed === null || isAllowed === undefined) {
    const delRes = await client.query(
      `DELETE FROM user_permissions WHERE company_id = $1 AND user_id = $2 AND action_id = $3 RETURNING id`,
      [companyId, userId, actionId]
    );
    return { cleared: delRes.rowCount > 0, row: null };
  }

  const res = await client.query(
    `
      INSERT INTO user_permissions (company_id, user_id, action_id, is_allowed, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $5, $5)
      ON CONFLICT (company_id, user_id, action_id)
      DO UPDATE SET
        is_allowed = EXCLUDED.is_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *
    `,
    [companyId, userId, actionId, Boolean(isAllowed), actorUserId]
  );
  return { cleared: false, row: res.rows[0] };
};

export const deleteAllUserOverrides = async (companyId, userId, client) => {
  const res = await client.query(
    `DELETE FROM user_permissions WHERE company_id = $1 AND user_id = $2 RETURNING id`,
    [companyId, userId]
  );
  return res.rowCount;
};

export const getUserPermissionStats = async (companyId = null) => {
  const pool = getPool();
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_overrides,
        COUNT(*) FILTER (WHERE is_allowed = TRUE)::INT AS explicit_grants,
        COUNT(*) FILTER (WHERE is_allowed = FALSE)::INT AS explicit_denials,
        COUNT(DISTINCT user_id)::INT AS users_with_overrides
      FROM user_permissions
      WHERE ($1::bigint IS NULL OR company_id = $1)
    `,
    [companyId ?? null]
  );
  return res.rows[0];
};
