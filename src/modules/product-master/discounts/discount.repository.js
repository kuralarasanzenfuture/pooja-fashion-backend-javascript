import { getDatabasePool } from '../../../database/connection.js';
import { CAMPAIGN_STATUSES, DISCOUNT_SORT_FIELDS } from './discount.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const SELECT_DISCOUNT_BASE = `
  SELECT
    d.id,
    d.company_id,
    c.company_name,
    c.company_code,
    d.discount_code,
    d.discount_name,
    d.discount_type,
    d.discount_value,
    d.minimum_quantity,
    d.maximum_discount,
    d.start_at,
    d.end_at,
    d.priority,
    d.is_stackable,
    d.is_active,
    d.created_by,
    u_creator.username AS created_by_name,
    d.updated_by,
    u_updater.username AS updated_by_name,
    d.created_at,
    d.updated_at
  FROM discounts d
  JOIN companies c ON d.company_id = c.id
  LEFT JOIN users u_creator ON d.created_by = u_creator.id
  LEFT JOIN users u_updater ON d.updated_by = u_updater.id
`;

const SORT_COLUMN_MAP = {
  [DISCOUNT_SORT_FIELDS.ID]: 'd.id',
  [DISCOUNT_SORT_FIELDS.DISCOUNT_CODE]: 'd.discount_code',
  [DISCOUNT_SORT_FIELDS.DISCOUNT_NAME]: 'd.discount_name',
  [DISCOUNT_SORT_FIELDS.DISCOUNT_TYPE]: 'd.discount_type',
  [DISCOUNT_SORT_FIELDS.DISCOUNT_VALUE]: 'd.discount_value',
  [DISCOUNT_SORT_FIELDS.PRIORITY]: 'd.priority',
  [DISCOUNT_SORT_FIELDS.START_AT]: 'd.start_at',
  [DISCOUNT_SORT_FIELDS.END_AT]: 'd.end_at',
  [DISCOUNT_SORT_FIELDS.IS_ACTIVE]: 'd.is_active',
  [DISCOUNT_SORT_FIELDS.IS_STACKABLE]: 'd.is_stackable',
  [DISCOUNT_SORT_FIELDS.CREATED_AT]: 'd.created_at',
};

const buildDiscountFilterConditions = ({
  company_id,
  discount_type,
  is_active,
  is_stackable,
  as_of,
  currently_valid,
  campaign_status,
  search,
} = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`d.company_id = $${paramIndex++}`);
    values.push(company_id);
  }

  if (discount_type) {
    conditions.push(`d.discount_type = $${paramIndex++}`);
    values.push(discount_type);
  }

  if (is_active !== undefined && is_active !== null) {
    conditions.push(`d.is_active = $${paramIndex++}`);
    values.push(is_active);
  }

  if (is_stackable !== undefined && is_stackable !== null) {
    conditions.push(`d.is_stackable = $${paramIndex++}`);
    values.push(is_stackable);
  }

  if (as_of) {
    conditions.push(
      `(d.start_at IS NULL OR d.start_at <= $${paramIndex}) AND (d.end_at IS NULL OR d.end_at >= $${paramIndex})`
    );
    values.push(as_of);
    paramIndex++;
  }

  if (currently_valid === true) {
    conditions.push(
      `d.is_active = TRUE AND (d.start_at IS NULL OR d.start_at <= CURRENT_TIMESTAMP) AND (d.end_at IS NULL OR d.end_at >= CURRENT_TIMESTAMP)`
    );
  }

  if (campaign_status) {
    if (campaign_status === CAMPAIGN_STATUSES.INACTIVE) {
      conditions.push(`d.is_active = FALSE`);
    } else if (campaign_status === CAMPAIGN_STATUSES.UPCOMING) {
      conditions.push(`d.is_active = TRUE AND d.start_at IS NOT NULL AND d.start_at > CURRENT_TIMESTAMP`);
    } else if (campaign_status === CAMPAIGN_STATUSES.EXPIRED) {
      conditions.push(`d.is_active = TRUE AND d.end_at IS NOT NULL AND d.end_at < CURRENT_TIMESTAMP`);
    } else if (campaign_status === CAMPAIGN_STATUSES.ACTIVE) {
      conditions.push(
        `d.is_active = TRUE AND (d.start_at IS NULL OR d.start_at <= CURRENT_TIMESTAMP) AND (d.end_at IS NULL OR d.end_at >= CURRENT_TIMESTAMP)`
      );
    }
  }

  if (search) {
    conditions.push(
      `(d.discount_code ILIKE $${paramIndex} OR d.discount_name ILIKE $${paramIndex} OR d.discount_type ILIKE $${paramIndex})`
    );
    values.push(`%${search}%`);
    paramIndex++;
  }

  return { conditions, values, nextParamIndex: paramIndex };
};

/**
 * Creates a new discount record
 */
export const createDiscount = async (data, client = null) => {
  const db = client || getPool();
  const {
    company_id,
    discount_code,
    discount_name,
    discount_type,
    discount_value,
    minimum_quantity = null,
    maximum_discount = null,
    start_at = null,
    end_at = null,
    priority = 0,
    is_stackable = false,
    is_active = true,
    created_by = null,
  } = data;

  const query = `
    INSERT INTO discounts (
      company_id,
      discount_code,
      discount_name,
      discount_type,
      discount_value,
      minimum_quantity,
      maximum_discount,
      start_at,
      end_at,
      priority,
      is_stackable,
      is_active,
      created_by,
      updated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
    RETURNING id
  `;

  const values = [
    company_id,
    discount_code,
    discount_name,
    discount_type,
    discount_value,
    minimum_quantity,
    maximum_discount,
    start_at,
    end_at,
    priority,
    is_stackable,
    is_active,
    created_by,
  ];

  const result = await db.query(query, values);
  return findDiscountById(result.rows[0].id, db);
};

export const create = createDiscount;

/**
 * Finds a single discount by ID
 */
export const findDiscountById = async (id, client = null) => {
  const db = client || getPool();
  const query = `${SELECT_DISCOUNT_BASE} WHERE d.id = $1`;
  const result = await db.query(query, [id]);
  return result.rows[0] || null;
};

export const findById = findDiscountById;

/**
 * Finds multiple discounts by array of IDs (preserving lookup for POS checkout)
 */
export const findDiscountsByIds = async (ids = [], client = null) => {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const db = client || getPool();
  const numericIds = ids.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0);
  if (numericIds.length === 0) return [];

  const query = `
    ${SELECT_DISCOUNT_BASE}
    WHERE d.id = ANY($1::BIGINT[])
    ORDER BY d.priority DESC, d.id ASC
  `;
  const result = await db.query(query, [numericIds]);
  return result.rows;
};

/**
 * Finds a discount by unique code within company
 */
export const findDiscountByCode = async (
  companyId,
  discountCode,
  excludeId = null,
  client = null
) => {
  const db = client || getPool();
  const query = `
    ${SELECT_DISCOUNT_BASE}
    WHERE d.company_id = $1
      AND LOWER(d.discount_code) = LOWER($2)
      AND ($3::BIGINT IS NULL OR d.id <> $3)
  `;
  const result = await db.query(query, [companyId, discountCode, excludeId]);
  return result.rows[0] || null;
};

export const findByCode = findDiscountByCode;

/**
 * Finds a discount by name within company
 */
export const findDiscountByName = async (
  companyId,
  discountName,
  excludeId = null,
  client = null
) => {
  const db = client || getPool();
  const query = `
    ${SELECT_DISCOUNT_BASE}
    WHERE d.company_id = $1
      AND LOWER(d.discount_name) = LOWER($2)
      AND ($3::BIGINT IS NULL OR d.id <> $3)
  `;
  const result = await db.query(query, [companyId, discountName, excludeId]);
  return result.rows[0] || null;
};

export const findByName = findDiscountByName;

/**
 * Checks if discount code already exists for company
 */
export const existsByCode = async (companyId, discountCode, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = `
    SELECT 1 FROM discounts
    WHERE company_id = $1 AND LOWER(discount_code) = LOWER($2)
  `;
  const values = [companyId, discountCode];

  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }

  const result = await db.query(query, values);
  return result.rowCount > 0;
};

/**
 * Checks if discount name already exists for company
 */
export const existsByName = async (companyId, discountName, excludeId = null, client = null) => {
  const db = client || getPool();
  let query = `
    SELECT 1 FROM discounts
    WHERE company_id = $1 AND LOWER(discount_name) = LOWER($2)
  `;
  const values = [companyId, discountName];

  if (excludeId) {
    query += ' AND id <> $3';
    values.push(excludeId);
  }

  const result = await db.query(query, values);
  return result.rowCount > 0;
};

/**
 * Checks if discount is currently linked to product_discounts
 */
export const isDiscountInUse = async (id, client = null) => {
  const db = client || getPool();
  try {
    const query = `SELECT COUNT(*) AS count FROM product_discounts WHERE discount_id = $1`;
    const result = await db.query(query, [id]);
    return parseInt(result.rows[0]?.count || 0, 10) > 0;
  } catch (error) {
    if (error.code === '42P01') {
      return false;
    }
    throw error;
  }
};

/**
 * Finds discounts with filters, search, and pagination
 */
export const findDiscounts = async (filters = {}) => {
  const pool = getPool();
  const {
    page = 1,
    limit = 20,
    sort_by = DISCOUNT_SORT_FIELDS.PRIORITY,
    sort_order = 'desc',
    search,
    company_id,
    discount_type,
    is_active,
    is_stackable,
    as_of,
    currently_valid,
    campaign_status,
  } = filters;

  const { conditions, values, nextParamIndex } = buildDiscountFilterConditions({
    company_id,
    discount_type,
    is_active,
    is_stackable,
    as_of,
    currently_valid,
    campaign_status,
    search,
  });

  let paramIndex = nextParamIndex;
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `
    SELECT COUNT(*) AS total
    FROM discounts d
    JOIN companies c ON d.company_id = c.id
    ${whereClause}
  `;
  const countResult = await pool.query(countQuery, values);
  const total = parseInt(countResult.rows[0]?.total || 0, 10);

  const sortColumn = SORT_COLUMN_MAP[sort_by] || 'd.priority';
  const order = String(sort_order || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const offset = (page - 1) * limit;

  const limitParam = `$${paramIndex++}`;
  const offsetParam = `$${paramIndex++}`;

  const query = `
    ${SELECT_DISCOUNT_BASE}
    ${whereClause}
    ORDER BY ${sortColumn} ${order}, d.id DESC
    LIMIT ${limitParam} OFFSET ${offsetParam}
  `;

  const result = await pool.query(query, [...values, limit, offset]);

  return {
    discounts: result.rows,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit) || 1,
    },
  };
};

/**
 * Finds all discounts without pagination (for dropdowns / POS campaign selectors)
 */
export const findAllUnpaginated = async ({
  companyId = null,
  isActive = null,
  discountType = null,
  isStackable = null,
  currentlyValid = null,
  asOf = null,
  search = null,
  sortBy = DISCOUNT_SORT_FIELDS.PRIORITY,
  sortOrder = 'DESC',
} = {}) => {
  const pool = getPool();
  const { conditions, values } = buildDiscountFilterConditions({
    company_id: companyId,
    is_active: isActive,
    discount_type: discountType,
    is_stackable: isStackable,
    currently_valid: currentlyValid,
    as_of: asOf,
    search,
  });

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sortColumn = SORT_COLUMN_MAP[sortBy] || 'd.priority';
  const order = String(sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const query = `
    ${SELECT_DISCOUNT_BASE}
    ${whereClause}
    ORDER BY ${sortColumn} ${order}, d.discount_name ASC
  `;

  const result = await pool.query(query, values);
  return result.rows;
};

export const findAllByCompany = async (companyId, options = {}) => {
  return findAllUnpaginated({
    companyId,
    isActive: options.isActive,
    discountType: options.discountType,
    isStackable: options.isStackable,
    currentlyValid: options.currentlyValid,
    asOf: options.asOf,
    search: options.search,
    sortBy: options.sortBy,
    sortOrder: options.sortOrder,
  });
};

export const findByCompanyId = async (companyId, options = {}) => {
  return findAllByCompany(companyId, options);
};

/**
 * Gets aggregate statistics for discounts for a company
 */
export const getDiscountStats = async (companyId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${paramIndex++}`);
    values.push(companyId);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const query = `
    SELECT
      COUNT(*) AS total_discounts,
      COUNT(*) FILTER (WHERE is_active = TRUE) AS active_discounts,
      COUNT(*) FILTER (WHERE is_active = FALSE) AS inactive_discounts,
      COUNT(*) FILTER (WHERE discount_type = 'PERCENTAGE') AS percentage_discounts,
      COUNT(*) FILTER (WHERE discount_type = 'FIXED_AMOUNT') AS fixed_amount_discounts,
      COUNT(*) FILTER (WHERE is_stackable = TRUE) AS stackable_discounts,
      COUNT(*) FILTER (
        WHERE is_active = TRUE
          AND (start_at IS NULL OR start_at <= CURRENT_TIMESTAMP)
          AND (end_at IS NULL OR end_at >= CURRENT_TIMESTAMP)
      ) AS live_campaigns,
      COUNT(*) FILTER (
        WHERE is_active = TRUE AND start_at IS NOT NULL AND start_at > CURRENT_TIMESTAMP
      ) AS upcoming_campaigns,
      COUNT(*) FILTER (
        WHERE is_active = TRUE AND end_at IS NOT NULL AND end_at < CURRENT_TIMESTAMP
      ) AS expired_campaigns
    FROM discounts
    ${whereClause}
  `;

  const res = await pool.query(query, values);
  const row = res.rows[0] || {};

  return {
    totalDiscounts: parseInt(row.total_discounts || 0, 10),
    activeDiscounts: parseInt(row.active_discounts || 0, 10),
    inactiveDiscounts: parseInt(row.inactive_discounts || 0, 10),
    percentageDiscounts: parseInt(row.percentage_discounts || 0, 10),
    fixedAmountDiscounts: parseInt(row.fixed_amount_discounts || 0, 10),
    stackableDiscounts: parseInt(row.stackable_discounts || 0, 10),
    liveCampaigns: parseInt(row.live_campaigns || 0, 10),
    upcomingCampaigns: parseInt(row.upcoming_campaigns || 0, 10),
    expiredCampaigns: parseInt(row.expired_campaigns || 0, 10),
  };
};

/**
 * Updates an existing discount record
 */
export const updateDiscount = async (id, updateData, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'company_id',
    'discount_code',
    'discount_name',
    'discount_type',
    'discount_value',
    'minimum_quantity',
    'maximum_discount',
    'start_at',
    'end_at',
    'priority',
    'is_stackable',
    'is_active',
    'updated_by',
  ];

  const setClauses = [];
  const values = [];
  let paramIndex = 1;

  for (const field of allowedFields) {
    if (updateData[field] !== undefined) {
      setClauses.push(`${field} = $${paramIndex++}`);
      values.push(updateData[field]);
    }
  }

  if (setClauses.length === 0) {
    return findDiscountById(id, db);
  }

  setClauses.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id);

  const query = `
    UPDATE discounts
    SET ${setClauses.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id
  `;

  const result = await db.query(query, values);
  if (result.rowCount === 0) return null;

  return findDiscountById(id, db);
};

export const update = updateDiscount;

/**
 * Deletes a discount record
 */
export const deleteDiscount = async (id, client = null) => {
  const db = client || getPool();
  const query = `DELETE FROM discounts WHERE id = $1 RETURNING id`;
  const result = await db.query(query, [id]);
  return result.rowCount > 0;
};

export const deleteById = deleteDiscount;

export default {
  createDiscount,
  create,
  findDiscountById,
  findById,
  findDiscountsByIds,
  findDiscountByCode,
  findByCode,
  findDiscountByName,
  findByName,
  existsByCode,
  existsByName,
  isDiscountInUse,
  findDiscounts,
  findAllUnpaginated,
  findAllByCompany,
  findByCompanyId,
  getDiscountStats,
  updateDiscount,
  update,
  deleteDiscount,
  deleteById,
};
