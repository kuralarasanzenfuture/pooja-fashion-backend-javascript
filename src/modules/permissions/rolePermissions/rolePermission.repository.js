import { getDatabasePool } from '../../../database/connection.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getRoleFlatPermissions = async (
  roleId,
  { isSystemAdminRole = false, includeInactive = false } = {},
  db = null
) => {
  const client = db || getPool();
  const activeFilter = includeInactive
    ? ''
    : 'WHERE m.is_active = TRUE';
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
        rp.id AS permission_id,
        CASE
          WHEN $2::boolean = TRUE AND ma.id IS NOT NULL THEN TRUE
          ELSE COALESCE(rp.is_allowed, FALSE)
        END AS is_allowed,
        rp.updated_at
      FROM modules m
      LEFT JOIN module_actions ma ${actionJoinFilter}
      LEFT JOIN role_permissions rp
        ON rp.action_id = ma.id
       AND rp.role_id = $1
      ${activeFilter}
      ORDER BY m.sort_order ASC, m.id ASC, ma.id ASC
    `,
    [roleId, Boolean(isSystemAdminRole)]
  );
  return res.rows;
};

export const bulkUpsertRolePermissions = async (roleId, permissions = [], actorUserId = null, client) => {
  if (!permissions.length) return [];

  const actionIds = permissions.map((p) => Number(p.action_id));
  const allowedFlags = permissions.map((p) => Boolean(p.is_allowed));

  const res = await client.query(
    `
      INSERT INTO role_permissions (role_id, action_id, is_allowed, created_by, updated_by)
      SELECT $1, u.action_id, u.is_allowed, $4, $4
      FROM UNNEST($2::bigint[], $3::boolean[]) AS u(action_id, is_allowed)
      ON CONFLICT (role_id, action_id)
      DO UPDATE SET
        is_allowed = EXCLUDED.is_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *
    `,
    [roleId, actionIds, allowedFlags, actorUserId]
  );

  return res.rows;
};

export const upsertSingleRolePermission = async (
  roleId,
  actionId,
  isAllowed,
  actorUserId = null,
  client
) => {
  const res = await client.query(
    `
      INSERT INTO role_permissions (role_id, action_id, is_allowed, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $4)
      ON CONFLICT (role_id, action_id)
      DO UPDATE SET
        is_allowed = EXCLUDED.is_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *
    `,
    [roleId, actionId, Boolean(isAllowed), actorUserId]
  );
  return res.rows[0];
};

export const copyRolePermissionsFromSource = async (
  sourceRoleId,
  targetRoleId,
  overwrite = true,
  actorUserId = null,
  client
) => {
  if (overwrite) {
    await client.query(`DELETE FROM role_permissions WHERE role_id = $1`, [targetRoleId]);
  }

  const res = await client.query(
    `
      INSERT INTO role_permissions (role_id, action_id, is_allowed, created_by, updated_by)
      SELECT $2, rp.action_id, rp.is_allowed, $3, $3
      FROM role_permissions rp
      JOIN module_actions ma ON ma.id = rp.action_id AND ma.is_active = TRUE
      WHERE rp.role_id = $1
      ON CONFLICT (role_id, action_id)
      DO UPDATE SET
        is_allowed = EXCLUDED.is_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING id
    `,
    [sourceRoleId, targetRoleId, actorUserId]
  );
  return res.rowCount;
};

export const deleteSingleRolePermission = async (roleId, actionId, client) => {
  const res = await client.query(
    `DELETE FROM role_permissions WHERE role_id = $1 AND action_id = $2 RETURNING id`,
    [roleId, actionId]
  );
  return res.rowCount > 0;
};

export const getRolePermissionStats = async (companyId = null) => {
  const pool = getPool();
  const res = await pool.query(
    `
      SELECT
        COUNT(rp.id)::INT AS total_entries,
        COUNT(rp.id) FILTER (WHERE rp.is_allowed = TRUE)::INT AS allowed_entries,
        COUNT(rp.id) FILTER (WHERE rp.is_allowed = FALSE)::INT AS denied_entries,
        COUNT(DISTINCT rp.role_id)::INT AS configured_roles
      FROM role_permissions rp
      JOIN roles r ON r.id = rp.role_id
      WHERE ($1::bigint IS NULL OR r.company_id = $1 OR r.company_id IS NULL)
    `,
    [companyId ?? null]
  );
  return res.rows[0];
};
