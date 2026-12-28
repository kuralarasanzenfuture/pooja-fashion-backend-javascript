import { getDatabasePool } from '../../../database/connection.js';
import { MODULE_ACTION_SORT_FIELDS } from './moduleAction.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    ma.*,
    m.name AS module_name,
    m.code AS module_code,
    m.parent_id
  FROM module_actions ma
  JOIN modules m ON m.id = ma.module_id
`;

const VALID_SORT_COLUMNS = {
  [MODULE_ACTION_SORT_FIELDS.ID]: 'ma.id',
  [MODULE_ACTION_SORT_FIELDS.MODULE_ID]: 'ma.module_id',
  [MODULE_ACTION_SORT_FIELDS.ACTION_CODE]: 'ma.action_code',
  [MODULE_ACTION_SORT_FIELDS.ACTION_NAME]: 'ma.action_name',
  [MODULE_ACTION_SORT_FIELDS.IS_ACTIVE]: 'ma.is_active',
  [MODULE_ACTION_SORT_FIELDS.CREATED_AT]: 'ma.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.module_id) {
    conditions.push(`ma.module_id = $${idx++}`);
    values.push(filters.module_id);
  }
  if (filters.module_code) {
    conditions.push(`UPPER(m.code) = UPPER($${idx++})`);
    values.push(filters.module_code);
  }
  if (filters.action_code) {
    conditions.push(`UPPER(ma.action_code) = UPPER($${idx++})`);
    values.push(filters.action_code);
  }
  if (filters.is_active !== undefined && filters.is_active !== null && filters.is_active !== '') {
    const activeBool =
      filters.is_active === true || filters.is_active === 'true' || filters.is_active === '1';
    conditions.push(`ma.is_active = $${idx++}`);
    values.push(activeBool);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      ma.action_code ILIKE $${idx}
      OR ma.action_name ILIKE $${idx}
      OR COALESCE(ma.description, '') ILIKE $${idx}
      OR m.name ILIKE $${idx}
      OR m.code ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findModuleActions = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM module_actions ma
      JOIN modules m ON m.id = ma.module_id
      ${whereClause}
    `,
    values
  );

  const total = Number(countRes.rows[0]?.total || 0);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ma.module_id';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const dataRes = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, ma.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findAllModuleActions = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await client.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY m.sort_order ASC, ma.module_id ASC, ma.id ASC
    `,
    values
  );
  return res.rows;
};

export const findModuleActionById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE ma.id = $1 LIMIT 1`, [id]);
  return res.rows[0] || null;
};

export const findModuleActionsByModuleId = async (moduleId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE ma.module_id = $1 ORDER BY ma.id ASC`,
    [moduleId]
  );
  return res.rows;
};

export const findActionByModuleAndCode = async (moduleId, actionCode, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT *
      FROM module_actions
      WHERE module_id = $1
        AND UPPER(action_code) = UPPER($2)
        ${excludeId ? 'AND id <> $3' : ''}
      LIMIT 1
    `,
    excludeId ? [moduleId, actionCode, excludeId] : [moduleId, actionCode]
  );
  return res.rows[0] || null;
};

export const hasChildModules = async (moduleId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `SELECT EXISTS (SELECT 1 FROM modules WHERE parent_id = $1) AS has_children`,
    [moduleId]
  );
  return Boolean(res.rows[0]?.has_children);
};

export const getActiveModulesAndActions = async ({ onlyActive = true } = {}, db = null) => {
  const client = db || getPool();
  const modWhere = onlyActive ? 'WHERE is_active = TRUE' : '';
  const actWhere = onlyActive ? 'WHERE ma.is_active = TRUE AND m.is_active = TRUE' : '';

  const [modRes, actRes] = await Promise.all([
    client.query(
      `
        SELECT id, name, code, description, parent_id, sort_order, is_active
        FROM modules
        ${modWhere}
        ORDER BY sort_order ASC, id ASC
      `
    ),
    client.query(
      `
        SELECT ma.id, ma.module_id, ma.action_code, ma.action_name, ma.description, ma.is_active
        FROM module_actions ma
        JOIN modules m ON m.id = ma.module_id
        ${actWhere}
        ORDER BY ma.module_id ASC, ma.id ASC
      `
    ),
  ]);

  return { modules: modRes.rows, actions: actRes.rows };
};

export const createModuleAction = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO module_actions (module_id, action_code, action_name, description, is_active)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `,
    [
      data.module_id,
      data.action_code,
      data.action_name,
      data.description ?? null,
      data.is_active ?? true,
    ]
  );
  return res.rows[0];
};

export const upsertModuleAction = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO module_actions (module_id, action_code, action_name, description, is_active)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (module_id, action_code)
      DO UPDATE SET
        action_name = EXCLUDED.action_name,
        description = COALESCE(EXCLUDED.description, module_actions.description),
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
      RETURNING *
    `,
    [
      data.module_id,
      data.action_code,
      data.action_name,
      data.description ?? null,
      data.is_active ?? true,
    ]
  );
  return res.rows[0];
};

export const updateModuleAction = async (id, updates, client) => {
  const fields = [];
  const values = [];
  let idx = 1;

  for (const key of ['module_id', 'action_code', 'action_name', 'description', 'is_active']) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = $${idx++}`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return findModuleActionById(id, client);

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const res = await client.query(
    `UPDATE module_actions SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return res.rows[0] || null;
};

export const isActionReferenced = async (id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM role_permissions WHERE action_id = $1)
        OR EXISTS (SELECT 1 FROM user_permissions WHERE action_id = $1)
      ) AS referenced
    `,
    [id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteModuleAction = async (id, client) => {
  const res = await client.query(`DELETE FROM module_actions WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};

export const getModuleActionStats = async () => {
  const pool = getPool();
  const res = await pool.query(`
    SELECT
      COUNT(*)::INT AS total_actions,
      COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active_actions,
      COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive_actions,
      COUNT(DISTINCT module_id)::INT AS modules_with_actions
    FROM module_actions
  `);
  return res.rows[0];
};
