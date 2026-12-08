import { getDatabasePool } from '../../../database/connection.js';
import * as productDiscountRepo from './productDiscount.repository.js';
import * as discountService from '../discounts/discount.service.js';
import {
  toProductDiscountDTO,
  toProductDiscountsDTO,
  toResolvedDiscountDTO,
} from './productDiscount.mapper.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
} from './utils/index.js';

export { canUserSelectCompany, resolveEffectiveCompanyId, assertTenantAccess };

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

/**
 * Helper to resolve optional (filters, user) signature cleanly
 */
const resolveFilterAndUserArgs = (filtersOrUser = {}, maybeUser = null) => {
  if (maybeUser) {
    return { filters: filtersOrUser || {}, user: maybeUser };
  }

  if (
    filtersOrUser &&
    typeof filtersOrUser === 'object' &&
    ('role' in filtersOrUser ||
      'roleCode' in filtersOrUser ||
      'username' in filtersOrUser ||
      'email' in filtersOrUser ||
      'userId' in filtersOrUser)
  ) {
    return { filters: {}, user: filtersOrUser };
  }

  return { filters: filtersOrUser || {}, user: null };
};

/**
 * Creates a new product discount mapping with atomic primary handling
 */
export const createProductDiscount = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a product discount mapping');
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Verify relational hierarchy: company -> product -> (optional variant) -> discount
    const { valid, code, error } = await productDiscountRepo.verifyHierarchy(
      effectiveCompanyId,
      data.product_id,
      data.variant_id,
      data.discount_id,
      client
    );
    if (!valid) {
      if (code === 'COMPANY_NOT_FOUND') {
        throw new NotFoundError(error);
      }
      throw new BadRequestError(error);
    }

    // 2. Prevent duplicate mapping
    const existingMapping = await productDiscountRepo.findExistingMapping(
      effectiveCompanyId,
      data.product_id,
      data.variant_id,
      data.discount_id,
      null,
      client
    );
    if (existingMapping) {
      throw new BadRequestError('This discount is already assigned to this product or variant');
    }

    // 3. If is_primary = true, clear previous primary discount
    if (data.is_primary) {
      if (data.variant_id) {
        await productDiscountRepo.clearPrimaryForVariant(data.variant_id, client);
      } else {
        await productDiscountRepo.clearPrimaryForProduct(data.product_id, client);
      }
    }

    // 4. Create mapping
    const created = await productDiscountRepo.createProductDiscount(
      {
        ...data,
        company_id: effectiveCompanyId,
        created_by: userId || data.created_by || null,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'product_discounts',
      entityType: 'ProductDiscount',
      entityId: created.id,
      entityName: `${created.product_name || `Product#${created.product_id}`} - ${
        created.discount_code || `Discount#${created.discount_id}`
      }`,
      companyId: created.company_id,
      userId,
      description: `Discount "${created.discount_code || created.discount_id}" assigned to product "${
        created.product_name || created.product_id
      }"${created.variant_id ? ` (Variant ${created.variant_id})` : ''}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toProductDiscountDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Gets product discounts with filters, search, multi-tenancy, and pagination
 */
export const getProductDiscounts = async (filters = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, filters.company_id || filters.companyId);

  const queryFilters = {
    ...filters,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  };

  const result = await productDiscountRepo.findProductDiscounts(queryFilters);
  const page = result.pagination?.page || Number(filters.page) || 1;
  const limit = result.pagination?.limit || Number(filters.limit) || 20;
  const total = result.total ?? result.pagination?.total ?? 0;
  const meta = formatPaginationMeta(total, page, limit);

  return {
    product_discounts: toProductDiscountsDTO(result.product_discounts),
    pagination: result.pagination,
    meta,
  };
};

/**
 * Gets all product discount mappings without pagination (for dropdowns / exports)
 */
export const getAllProductDiscounts = async (filters = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, filters.company_id || filters.companyId);

  const queryFilters = {
    ...filters,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  };

  const rows = await productDiscountRepo.findAllProductDiscounts(queryFilters);
  return toProductDiscountsDTO(rows);
};

/**
 * Gets aggregate statistics for product discount mappings
 */
export const getProductDiscountStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return productDiscountRepo.getProductDiscountStats(effectiveCompanyId);
};

/**
 * Gets a single product discount by ID with tenant isolation check
 */
export const getProductDiscountById = async (id, user = null) => {
  const productDiscount = await productDiscountRepo.findProductDiscountById(id);
  if (!productDiscount) {
    throw new NotFoundError('Product discount not found');
  }

  assertTenantAccess(user, productDiscount.company_id);
  return toProductDiscountDTO(productDiscount);
};

/**
 * Gets all discounts assigned to a product and its variants
 */
export const getProductDiscountsByProductId = async (productId, filtersOrUser = {}, maybeUser = null) => {
  const { filters, user } = resolveFilterAndUserArgs(filtersOrUser, maybeUser);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, filters.company_id || filters.companyId);

  const rows = await productDiscountRepo.findProductDiscountsByProductId(productId, {
    ...filters,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toProductDiscountsDTO(rows);
};

/**
 * Gets all discounts assigned specifically to a product variant
 */
export const getProductDiscountsByVariantId = async (variantId, filters = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, filters.company_id || filters.companyId);

  const rows = await productDiscountRepo.findProductDiscountsByVariantId(variantId, {
    ...filters,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toProductDiscountsDTO(rows);
};

/**
 * Gets all product mappings for a specific discount campaign
 */
export const getProductDiscountsByDiscountId = async (discountId, filters = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, filters.company_id || filters.companyId);

  const rows = await productDiscountRepo.findProductDiscountsByDiscountId(discountId, {
    ...filters,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toProductDiscountsDTO(rows);
};

/**
 * Gets all product discount mappings belonging to a specific company
 */
export const getProductDiscountsByCompanyId = async (companyId, filters = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required');
  }

  const company = await productDiscountRepo.verifyCompanyExists(effectiveCompanyId);
  if (!company) {
    throw new NotFoundError(`Company with ID ${effectiveCompanyId} not found`);
  }

  const rows = await productDiscountRepo.findProductDiscountsByCompanyId(effectiveCompanyId, filters);
  return toProductDiscountsDTO(rows);
};

/**
 * Resolves effective discount for POS checkout with optional real-time calculation
 */
export const resolveEffectiveDiscount = async (params, user = null) => {
  const { company_id, companyId, product_id, variant_id = null, amount, quantity = 1, as_of } = params;
  const effectiveCompanyId = resolveEffectiveCompanyId(user, company_id || companyId);

  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to resolve effective discount');
  }

  const asOfDate = as_of || new Date().toISOString();

  const resolved = await productDiscountRepo.resolveEffectiveDiscount(
    effectiveCompanyId,
    product_id,
    variant_id,
    asOfDate
  );

  if (!resolved) {
    return null;
  }

  let calc = null;
  if (amount !== undefined && amount !== null) {
    calc = await discountService.calculateDiscount({
      amount: Number(amount),
      quantity: Number(quantity || 1),
      discount_type: resolved.discount_type,
      discount_value: Number(resolved.discount_value),
      minimum_quantity: resolved.minimum_quantity ? Number(resolved.minimum_quantity) : null,
      maximum_discount: resolved.maximum_discount ? Number(resolved.maximum_discount) : null,
      as_of: asOfDate,
    });
  }

  return toResolvedDiscountDTO(resolved, calc);
};

/**
 * Updates an existing product discount mapping
 */
export const updateProductDiscount = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await productDiscountRepo.findProductDiscountById(id, client);
    if (!existing) {
      throw new NotFoundError('Product discount not found');
    }

    assertTenantAccess(user, existing.company_id);

    if (data.discount_id) {
      const { valid, error } = await productDiscountRepo.verifyHierarchy(
        existing.company_id,
        existing.product_id,
        existing.variant_id,
        data.discount_id,
        client
      );
      if (!valid) {
        throw new BadRequestError(error);
      }

      const duplicate = await productDiscountRepo.findExistingMapping(
        existing.company_id,
        existing.product_id,
        existing.variant_id,
        data.discount_id,
        id,
        client
      );
      if (duplicate) {
        throw new BadRequestError('This discount is already assigned to this product or variant');
      }
    }

    if (data.is_primary) {
      if (existing.variant_id) {
        await productDiscountRepo.clearPrimaryForVariant(existing.variant_id, client);
      } else {
        await productDiscountRepo.clearPrimaryForProduct(existing.product_id, client);
      }
    }

    const updated = await productDiscountRepo.updateProductDiscount(
      id,
      {
        ...data,
        updated_by: userId || data.updated_by || null,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'product_discounts',
      entityType: 'ProductDiscount',
      entityId: updated.id,
      entityName: `${updated.product_name || `Product#${updated.product_id}`} - ${
        updated.discount_code || `Discount#${updated.discount_id}`
      }`,
      companyId: updated.company_id,
      userId,
      description: `Product discount mapping #${updated.id} updated`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toProductDiscountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Toggles active status of a product discount mapping
 */
export const updateProductDiscountStatus = async (
  id,
  isActive,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await productDiscountRepo.findProductDiscountById(id);
  if (!existing) {
    throw new NotFoundError('Product discount not found');
  }

  assertTenantAccess(user, existing.company_id);

  const updated = await productDiscountRepo.updateProductDiscountStatus(id, isActive, userId);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'product_discounts',
    entityType: 'ProductDiscount',
    entityId: updated.id,
    entityName: `${updated.product_name || `Product#${updated.product_id}`} - ${
      updated.discount_code || `Discount#${updated.discount_id}`
    }`,
    companyId: updated.company_id,
    userId,
    description: `Product discount mapping #${updated.id} ${isActive ? 'activated' : 'deactivated'}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toProductDiscountDTO(updated);
};

/**
 * Sets a discount mapping as primary for its variant or product
 */
export const setPrimaryProductDiscount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await productDiscountRepo.findProductDiscountById(id, client);
    if (!existing) {
      throw new NotFoundError('Product discount not found');
    }

    assertTenantAccess(user, existing.company_id);

    if (existing.variant_id) {
      await productDiscountRepo.clearPrimaryForVariant(existing.variant_id, client);
    } else {
      await productDiscountRepo.clearPrimaryForProduct(existing.product_id, client);
    }

    const updated = await productDiscountRepo.updateProductDiscount(
      id,
      {
        is_primary: true,
        updated_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'product_discounts',
      entityType: 'ProductDiscount',
      entityId: updated.id,
      entityName: `${updated.product_name || `Product#${updated.product_id}`} - ${
        updated.discount_code || `Discount#${updated.discount_id}`
      }`,
      companyId: updated.company_id,
      userId,
      description: `Product discount mapping #${updated.id} set as primary`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toProductDiscountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Deletes a product discount record
 */
export const deleteProductDiscount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await productDiscountRepo.findProductDiscountById(id);
  if (!existing) {
    throw new NotFoundError('Product discount not found');
  }

  assertTenantAccess(user, existing.company_id);

  await productDiscountRepo.deleteProductDiscount(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'product_discounts',
    entityType: 'ProductDiscount',
    entityId: existing.id,
    entityName: `${existing.product_name || `Product#${existing.product_id}`} - ${
      existing.discount_code || `Discount#${existing.discount_id}`
    }`,
    companyId: existing.company_id,
    userId,
    description: `Product discount mapping #${existing.id} deleted`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

/**
 * Bulk assigns a discount campaign across multiple products
 */
export const bulkAssignDiscount = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const { company_id, companyId, discount_id, product_ids, is_primary = false, is_active = true } = data;
  const effectiveCompanyId = resolveEffectiveCompanyId(user, company_id || companyId);

  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required for bulk assignment');
  }

  const company = await productDiscountRepo.verifyCompanyExists(effectiveCompanyId);
  if (!company) {
    throw new NotFoundError(`Company with ID ${effectiveCompanyId} not found`);
  }

  const discount = await productDiscountRepo.verifyDiscountBelongsToCompany(
    discount_id,
    effectiveCompanyId
  );
  if (!discount) {
    throw new BadRequestError('Discount does not belong to company');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const assigned = [];
    const skipped = [];
    const seenProducts = new Set();

    for (const rawProductId of product_ids) {
      const productId = String(rawProductId);
      if (seenProducts.has(productId)) {
        skipped.push({ product_id: productId, reason: 'Duplicate product ID in request' });
        continue;
      }
      seenProducts.add(productId);

      const { valid, error } = await productDiscountRepo.verifyHierarchy(
        effectiveCompanyId,
        productId,
        null,
        discount_id,
        client
      );

      if (!valid) {
        skipped.push({ product_id: productId, reason: error });
        continue;
      }

      const existing = await productDiscountRepo.findExistingMapping(
        effectiveCompanyId,
        productId,
        null,
        discount_id,
        null,
        client
      );

      if (existing) {
        skipped.push({ product_id: productId, reason: 'Discount already assigned to product' });
        continue;
      }

      if (is_primary) {
        await productDiscountRepo.clearPrimaryForProduct(productId, client);
      }

      const created = await productDiscountRepo.createProductDiscount(
        {
          company_id: effectiveCompanyId,
          product_id: productId,
          variant_id: null,
          discount_id,
          is_primary,
          is_active,
          created_by: userId,
        },
        client
      );

      assigned.push(toProductDiscountDTO(created));
    }

    await client.query('COMMIT');

    if (assigned.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'product_discounts',
        entityType: 'ProductDiscount',
        entityId: Number(discount_id),
        entityName: `${discount.discount_code} (${assigned.length} products)`,
        companyId: effectiveCompanyId,
        userId,
        description: `Bulk assigned discount "${discount.discount_code}" to ${assigned.length} product(s)`,
        oldData: null,
        newData: {
          discount_id,
          assigned_count: assigned.length,
          skipped_count: skipped.length,
          product_ids: assigned.map((item) => item.product_id),
        },
        requestContext,
      });
    }

    return {
      assigned_count: assigned.length,
      skipped_count: skipped.length,
      skipped,
      product_discounts: assigned,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
