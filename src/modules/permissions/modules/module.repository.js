import { getDatabasePool } from '../../../database/connection.js';
import { MODULE_SORT_FIELDS } from './module.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    m.*,
    pm.name AS parent_name,
    pm.code AS parent_code,
    (
      SELECT COUNT(*)::INT
      FROM module_actions ma
      WHERE ma.module_id = m.id
    ) AS actions_count,
    (
      SELECT COUNT(*)::INT
      FROM modules cm
      WHERE cm.parent_id = m.id
    ) AS children_count
  FROM modules m
  LEFT JOIN modules pm ON pm.id = m.parent_id
`;

const VALID_SORT_COLUMNS = {
  [MODULE_SORT_FIELDS.ID]: 'm.id',
  [MODULE_SORT_FIELDS.NAME]: 'm.name',
  [MODULE_SORT_FIELDS.CODE]: 'm.code',
  [MODULE_SORT_FIELDS.PARENT_ID]: 'm.parent_id',
  [MODULE_SORT_FIELDS.SORT_ORDER]: 'm.sort_order',
  [MODULE_SORT_FIELDS.IS_ACTIVE]: 'm.is_active',
  [MODULE_SORT_FIELDS.CREATED_AT]: 'm.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.parent_id !== undefined && filters.parent_id !== null) {
    conditions.push(`m.parent_id = $${idx++}`);
    values.push(filters.parent_id);
  }
  if (filters.root_only === 'true' || filters.root_only === true) {
    conditions.push(`m.parent_id IS NULL`);
  }
  if (filters.is_active !== undefined && filters.is_active !== null && filters.is_active !== '') {
    const activeBool =
      filters.is_active === true || filters.is_active === 'true' || filters.is_active === '1';
    conditions.push(`m.is_active = $${idx++}`);
    values.push(activeBool);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      m.name ILIKE $${idx}
      OR m.code ILIKE $${idx}
      OR COALESCE(m.description, '') ILIKE $${idx}
      OR COALESCE(pm.name, '') ILIKE $${idx}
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

export const findModules = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM modules m
      LEFT JOIN modules pm ON pm.id = m.parent_id
      ${whereClause}
    `,
    values
  );

  const total = Number(countRes.rows[0]?.total || 0);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'm.sort_order';
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const dataRes = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${sortDir}, m.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: dataRes.rows, total, page, limit };
};

export const findAllModules = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await client.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY m.sort_order ASC, m.id ASC
    `,
    values
  );
  return res.rows;
};

export const findModuleById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE m.id = $1 LIMIT 1`, [id]);
  return res.rows[0] || null;
};

export const findModuleByCode = async (code, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_BASE}
      WHERE UPPER(m.code) = UPPER($1)
      ${excludeId ? 'AND m.id <> $2' : ''}
      LIMIT 1
    `,
    excludeId ? [code, excludeId] : [code]
  );
  return res.rows[0] || null;
};

export const findActionsByModuleIds = async (moduleIds = [], { onlyActive = false } = {}, db = null) => {
  if (!Array.isArray(moduleIds) || moduleIds.length === 0) return [];
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT *
      FROM module_actions
      WHERE module_id = ANY($1::bigint[])
      ${onlyActive ? 'AND is_active = TRUE' : ''}
      ORDER BY module_id ASC, id ASC
    `,
    [moduleIds]
  );
  return res.rows;
};

export const findChildModules = async (parentId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE m.parent_id = $1 ORDER BY m.sort_order ASC, m.id ASC`,
    [parentId]
  );
  return res.rows;
};

export const createModule = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO modules (name, code, description, parent_id, sort_order, is_active)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `,
    [
      data.name,
      data.code,
      data.description ?? null,
      data.parent_id ?? null,
      data.sort_order ?? 0,
      data.is_active ?? true,
    ]
  );
  return res.rows[0];
};

export const updateModule = async (id, updates, client) => {
  const fields = [];
  const values = [];
  let idx = 1;

  for (const key of ['name', 'code', 'description', 'parent_id', 'sort_order', 'is_active']) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = $${idx++}`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return findModuleById(id, client);

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const res = await client.query(
    `UPDATE modules SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return res.rows[0] || null;
};

export const hasModuleReferences = async (id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM modules WHERE parent_id = $1)
        OR EXISTS (SELECT 1 FROM module_actions WHERE module_id = $1)
      ) AS referenced
    `,
    [id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteModule = async (id, client) => {
  const res = await client.query(`DELETE FROM modules WHERE id = $1 RETURNING id`, [id]);
  return res.rowCount > 0;
};

export const getModuleStats = async () => {
  const pool = getPool();
  const res = await pool.query(`
    SELECT
      (SELECT COUNT(*)::INT FROM modules) AS total_modules,
      (SELECT COUNT(*)::INT FROM modules WHERE is_active = TRUE) AS active_modules,
      (SELECT COUNT(*)::INT FROM modules WHERE is_active = FALSE) AS inactive_modules,
      (SELECT COUNT(*)::INT FROM modules m WHERE EXISTS (SELECT 1 FROM modules c WHERE c.parent_id = m.id)) AS parent_groups,
      (SELECT COUNT(*)::INT FROM module_actions) AS total_actions,
      (SELECT COUNT(*)::INT FROM module_actions WHERE is_active = TRUE) AS active_actions
  `);
  return res.rows[0];
};
