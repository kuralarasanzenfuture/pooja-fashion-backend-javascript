import * as discountRepo from './discount.repository.js';
import * as companyRepo from '../../companies/company.repository.js';
import { toDiscountDTO, toDiscountsDTO } from './discount.mapper.js';
import { STANDARD_DISCOUNT_TEMPLATES, DISCOUNT_TYPES, DISCOUNT_SORT_FIELDS } from './discount.types.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import {
  generateDiscountCode,
  toSlug,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
} from './utils/index.js';

export {
  generateDiscountCode,
  toSlug,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
};

export const DEFAULT_DISCOUNTS = STANDARD_DISCOUNT_TEMPLATES;

const resolveActorContext = (userOrId) => {
  if (!userOrId) return { user: null, userId: null };
  if (typeof userOrId === 'object') {
    return {
      user: userOrId,
      userId: userOrId.id || userOrId.userId || null,
    };
  }
  return { user: null, userId: Number(userOrId) };
};

const assertTenantAccess = (discount, user, actionLabel = 'view') => {
  if (!canUserSelectCompany(user) && user) {
    const userCompId = user.companyId || user.company_id;
    if (userCompId && Number(discount.company_id) !== Number(userCompId)) {
      throw new ForbiddenError(
        `You do not have permission to ${actionLabel} discounts for another company`
      );
    }
  }
};

const formatInapplicableResult = ({
  amount,
  quantity,
  discountType,
  discountValue,
  maximumDiscount,
  reason,
}) => ({
  original_amount: Number(amount.toFixed(2)),
  quantity,
  discount_type: discountType,
  discount_value: Number(discountValue),
  raw_discount: 0,
  applied_discount: 0,
  maximum_discount_cap:
    maximumDiscount !== null && maximumDiscount !== undefined ? Number(maximumDiscount) : null,
  final_amount: Number(amount.toFixed(2)),
  savings_percentage: 0,
  is_applicable: false,
  reason_inapplicable: reason,
});

/**
 * Evaluates a single discount configuration against an amount and quantity
 */
const evaluateSingleDiscount = ({
  amount,
  quantity = 1,
  discountType,
  discountValue,
  minimumQuantity = null,
  maximumDiscount = null,
  isActive = true,
  startAt = null,
  endAt = null,
  now = Date.now(),
}) => {
  if (!isActive) {
    return formatInapplicableResult({
      amount,
      quantity,
      discountType,
      discountValue,
      maximumDiscount,
      reason: 'Discount is inactive',
    });
  }

  if (startAt && new Date(startAt).getTime() > now) {
    return formatInapplicableResult({
      amount,
      quantity,
      discountType,
      discountValue,
      maximumDiscount,
      reason: 'Discount campaign has not started yet',
    });
  }

  if (endAt && new Date(endAt).getTime() < now) {
    return formatInapplicableResult({
      amount,
      quantity,
      discountType,
      discountValue,
      maximumDiscount,
      reason: 'Discount campaign has expired',
    });
  }

  if (minimumQuantity !== null && quantity < minimumQuantity) {
    return formatInapplicableResult({
      amount,
      quantity,
      discountType,
      discountValue,
      maximumDiscount,
      reason: `Minimum quantity of ${minimumQuantity} required (provided: ${quantity})`,
    });
  }

  let rawDiscount = 0;
  if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
    rawDiscount = Number(((amount * discountValue) / 100).toFixed(2));
  } else {
    rawDiscount = Number(Number(discountValue).toFixed(2));
  }

  let appliedDiscount = rawDiscount;
  if (
    discountType === DISCOUNT_TYPES.PERCENTAGE &&
    maximumDiscount !== null &&
    appliedDiscount > maximumDiscount
  ) {
    appliedDiscount = Number(maximumDiscount.toFixed(2));
  } else if (maximumDiscount !== null && appliedDiscount > maximumDiscount) {
    appliedDiscount = Number(maximumDiscount.toFixed(2));
  }

  appliedDiscount = Math.min(appliedDiscount, amount);

  const finalAmount = Number((amount - appliedDiscount).toFixed(2));
  const savingsPercentage = amount > 0 ? Number(((appliedDiscount / amount) * 100).toFixed(2)) : 0;

  return {
    original_amount: Number(amount.toFixed(2)),
    quantity,
    discount_type: discountType,
    discount_value: Number(discountValue),
    raw_discount: rawDiscount,
    applied_discount: appliedDiscount,
    maximum_discount_cap:
      maximumDiscount !== null && maximumDiscount !== undefined ? Number(maximumDiscount) : null,
    final_amount: finalAmount,
    savings_percentage: savingsPercentage,
    is_applicable: true,
  };
};

/**
 * Creates a new discount record
 */
export const createDiscount = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a discount');
  }

  const company = await companyRepo.findById(effectiveCompanyId);
  if (!company) {
    throw new NotFoundError(`Company with ID ${effectiveCompanyId} not found`);
  }

  const payload = { ...data, company_id: effectiveCompanyId };

  if (!payload.discount_code || !String(payload.discount_code).trim()) {
    const generated = generateDiscountCode(
      payload.discount_name,
      payload.discount_type,
      payload.discount_value
    );
    if (!generated) {
      throw new BadRequestError('Discount code is required and could not be generated');
    }
    payload.discount_code = generated;
  } else {
    payload.discount_code = String(payload.discount_code).trim().toUpperCase();
  }

  const existingCode = await discountRepo.findDiscountByCode(
    payload.company_id,
    payload.discount_code
  );
  if (existingCode) {
    throw new BadRequestError(
      `Discount with code '${payload.discount_code}' already exists for this company`
    );
  }

  const actorUserId = userId || payload.created_by || null;

  const created = await discountRepo.createDiscount({
    ...payload,
    created_by: actorUserId,
  });

  const dto = toDiscountDTO(created);

  await recordAuditLog({
    action: 'CREATE',
    module: 'discounts',
    entityType: 'Discount',
    entityId: created.id,
    entityName: created.discount_name,
    companyId: created.company_id,
    userId: actorUserId,
    description: `Discount "${created.discount_name}" (Code: ${created.discount_code}, Type: ${created.discount_type}, Value: ${created.discount_value}) created`,
    oldData: null,
    newData: created,
    requestContext,
  });

  return dto;
};

/**
 * Gets discounts with filters, pagination, and multi-tenant isolation
 */
export const getDiscounts = async (query = {}, user = null) => {
  const { page, limit, sortBy, sortOrder, search } = getPaginationParams(query);
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);

  const effectiveSortBy = query.sort_by || query.sortBy || sortBy || DISCOUNT_SORT_FIELDS.PRIORITY;
  const effectiveSortOrder = query.sort_order || query.sortOrder || sortOrder || 'desc';

  const filters = {
    ...query,
    page,
    limit,
    sort_by: effectiveSortBy,
    sort_order: effectiveSortOrder,
    search: search || query.search,
    company_id: companyId,
  };

  const result = await discountRepo.findDiscounts(filters);
  const meta = formatPaginationMeta(result.pagination.total, page, limit);

  return {
    discounts: toDiscountsDTO(result.discounts),
    pagination: result.pagination,
    meta,
  };
};

/**
 * Gets all discounts without pagination (for dropdowns / POS campaign selectors)
 */
export const getAllDiscounts = async (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const isActive = query.is_active !== undefined ? query.is_active : null;
  const discountType = query.discount_type ? String(query.discount_type).trim().toUpperCase() : null;
  const isStackable = query.is_stackable !== undefined ? query.is_stackable : null;
  const currentlyValid = query.currently_valid !== undefined ? query.currently_valid : null;
  const asOf = query.as_of || null;
  const search = query.search ? String(query.search).trim() : null;
  const sortBy = query.sort_by || query.sortBy || DISCOUNT_SORT_FIELDS.PRIORITY;
  const sortOrder = query.sort_order || query.sortOrder || 'desc';

  const rows = await discountRepo.findAllUnpaginated({
    companyId,
    isActive,
    discountType,
    isStackable,
    currentlyValid,
    asOf,
    search,
    sortBy,
    sortOrder,
  });

  return toDiscountsDTO(rows);
};

export const getAllUnpaginated = getAllDiscounts;

/**
 * Gets discount aggregate statistics for a company
 */
export const getDiscountStats = async (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return discountRepo.getDiscountStats(companyId);
};

/**
 * Gets a single discount by ID with tenant isolation check
 */
export const getDiscountById = async (id, user = null) => {
  const discount = await discountRepo.findDiscountById(id);
  if (!discount) {
    throw new NotFoundError('Discount not found');
  }

  assertTenantAccess(discount, user, 'view');
  return toDiscountDTO(discount);
};

/**
 * Gets a single discount by company ID and discount code
 */
export const getDiscountByCode = async (companyId, discountCode, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to fetch discount by code');
  }

  const discount = await discountRepo.findDiscountByCode(effectiveCompanyId, discountCode);
  if (!discount) {
    throw new NotFoundError(
      `Discount with code '${discountCode}' not found for company ${effectiveCompanyId}`
    );
  }

  return toDiscountDTO(discount);
};

/**
 * Gets all discounts for a specific company
 */
export const getDiscountsByCompanyId = async (companyId, options = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  const company = await companyRepo.findById(effectiveCompanyId);
  if (!company) {
    throw new NotFoundError(`Company with ID ${effectiveCompanyId} not found`);
  }

  const rows = await discountRepo.findByCompanyId(effectiveCompanyId, options);
  return toDiscountsDTO(rows);
};

/**
 * Checks whether a discount name already exists for a company
 */
export const checkDiscountNameExists = async ({
  name,
  discount_name = null,
  companyId = null,
  excludeId = null,
  user = null,
}) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check discount name');
  }

  const rawName = name || discount_name;
  const trimmedName = String(rawName || '').trim();
  if (!trimmedName) {
    throw new BadRequestError('Discount name is required');
  }

  const exists = await discountRepo.existsByName(effectiveCompanyId, trimmedName, excludeId);
  return {
    exists,
    message: exists
      ? `Discount name '${trimmedName}' is already taken`
      : `Discount name '${trimmedName}' is available`,
    name: trimmedName,
    companyId: effectiveCompanyId,
  };
};

/**
 * Checks whether a discount code already exists for a company
 */
export const checkDiscountCodeExists = async ({
  code,
  discount_code = null,
  companyId = null,
  excludeId = null,
  user = null,
}) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check discount code');
  }

  const rawCode = code || discount_code;
  const trimmedCode = String(rawCode || '').trim().toUpperCase();
  if (!trimmedCode) {
    throw new BadRequestError('Discount code is required');
  }

  const exists = await discountRepo.existsByCode(effectiveCompanyId, trimmedCode, excludeId);
  return {
    exists,
    message: exists
      ? `Discount code '${trimmedCode}' is already taken`
      : `Discount code '${trimmedCode}' is available`,
    code: trimmedCode,
    companyId: effectiveCompanyId,
  };
};

/**
 * Updates an existing discount record
 */
export const updateDiscount = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await discountRepo.findDiscountById(id);
  if (!existing) {
    throw new NotFoundError('Discount not found');
  }

  assertTenantAccess(existing, user, 'update');

  let targetCompanyId = Number(existing.company_id);
  if (data.company_id && Number(data.company_id) !== Number(existing.company_id)) {
    if (!canUserSelectCompany(user)) {
      throw new ForbiddenError('You cannot reassign discount to another company');
    }
    const targetCompany = await companyRepo.findById(data.company_id);
    if (!targetCompany) {
      throw new NotFoundError(`Company with ID ${data.company_id} not found`);
    }
    targetCompanyId = Number(data.company_id);
  }

  if (data.discount_code) {
    const duplicate = await discountRepo.findDiscountByCode(
      targetCompanyId,
      data.discount_code,
      id
    );
    if (duplicate) {
      throw new BadRequestError(
        `Discount with code '${data.discount_code}' already exists for this company`
      );
    }
  }

  const effectiveType = data.discount_type || existing.discount_type;
  const effectiveValue =
    data.discount_value !== undefined ? data.discount_value : Number(existing.discount_value);
  if (effectiveType === DISCOUNT_TYPES.PERCENTAGE && effectiveValue > 100) {
    throw new BadRequestError('Percentage discount cannot exceed 100%');
  }

  const effectiveStart = data.start_at !== undefined ? data.start_at : existing.start_at;
  const effectiveEnd = data.end_at !== undefined ? data.end_at : existing.end_at;
  if (
    effectiveStart &&
    effectiveEnd &&
    new Date(effectiveEnd).getTime() <= new Date(effectiveStart).getTime()
  ) {
    throw new BadRequestError('end_at must be after start_at');
  }

  const actorUserId = userId || data.updated_by || null;

  const updated = await discountRepo.updateDiscount(id, {
    ...data,
    company_id: targetCompanyId,
    updated_by: actorUserId,
  });

  const dto = toDiscountDTO(updated);

  await recordAuditLog({
    action: 'UPDATE',
    module: 'discounts',
    entityType: 'Discount',
    entityId: id,
    entityName: updated.discount_name,
    companyId: updated.company_id,
    userId: actorUserId,
    description: `Discount "${updated.discount_name}" (Code: ${updated.discount_code}) updated`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return dto;
};

/**
 * Toggles active status of a discount
 */
export const updateDiscountStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await discountRepo.findDiscountById(id);
  if (!existing) {
    throw new NotFoundError('Discount not found');
  }

  assertTenantAccess(existing, user, 'update');

  const updated = await discountRepo.updateDiscount(id, {
    is_active: isActive,
    updated_by: userId,
  });

  const dto = toDiscountDTO(updated);

  await recordAuditLog({
    action: 'STATUS_CHANGE',
    module: 'discounts',
    entityType: 'Discount',
    entityId: id,
    entityName: updated.discount_name,
    companyId: updated.company_id,
    userId,
    description: `Discount "${updated.discount_name}" status changed to ${isActive ? 'Active' : 'Inactive'}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return dto;
};

/**
 * Deletes a discount record if not in use
 */
export const deleteDiscount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await discountRepo.findDiscountById(id);
  if (!existing) {
    throw new NotFoundError('Discount not found');
  }

  assertTenantAccess(existing, user, 'delete');

  const inUse = await discountRepo.isDiscountInUse(id);
  if (inUse) {
    throw new BadRequestError(
      'Cannot delete discount as it is currently associated with products'
    );
  }

  await discountRepo.deleteDiscount(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'discounts',
    entityType: 'Discount',
    entityId: id,
    entityName: existing.discount_name,
    companyId: existing.company_id,
    userId,
    description: `Discount "${existing.discount_name}" (Code: ${existing.discount_code}) deleted`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

/**
 * Seeds standard retail promotional discounts for a company
 */
export const seedStandardDiscounts = async (companyId = null, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);

  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to seed discounts');
  }

  const company = await companyRepo.findById(effectiveCompanyId);
  if (!company) {
    throw new NotFoundError(`Company with ID ${effectiveCompanyId} not found`);
  }

  const seeded = [];
  for (const template of STANDARD_DISCOUNT_TEMPLATES) {
    const existing = await discountRepo.findDiscountByCode(
      effectiveCompanyId,
      template.discount_code
    );
    if (!existing) {
      const created = await discountRepo.createDiscount({
        ...template,
        company_id: effectiveCompanyId,
        created_by: userId,
      });
      seeded.push(toDiscountDTO(created));
    }
  }

  if (seeded.length > 0) {
    await recordAuditLog({
      action: 'SEED',
      module: 'discounts',
      entityType: 'Discount',
      entityId: effectiveCompanyId,
      entityName: `Standard Promotional Discounts for Company ${effectiveCompanyId}`,
      companyId: effectiveCompanyId,
      userId,
      description: `Seeded ${seeded.length} standard promotional discounts for company ${effectiveCompanyId}`,
      oldData: null,
      newData: seeded,
      requestContext,
    });
  }

  return {
    seeded_count: seeded.length,
    discounts: seeded,
  };
};

export const seedDefaultDiscounts = seedStandardDiscounts;

/**
 * Pure priority & stackability evaluation across pre-fetched discount records
 */
export const evaluateStackedDiscountList = ({
  amount,
  quantity = 1,
  records = [],
  now = Date.now(),
}) => {
  const sorted = [...records].sort(
    (a, b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(a.id) - Number(b.id)
  );

  let remainingAmount = Number(amount);
  let totalDiscount = 0;
  let hasAppliedNonStackable = false;
  const breakdown = [];

  for (const disc of sorted) {
    if (hasAppliedNonStackable) {
      breakdown.push({
        discount_id: String(disc.id),
        discount_code: disc.discount_code,
        discount_name: disc.discount_name,
        applied_discount: 0,
        is_applicable: false,
        reason_inapplicable: 'Skipped because a higher priority non-stackable discount is active',
      });
      continue;
    }

    const evalResult = evaluateSingleDiscount({
      amount: remainingAmount,
      quantity,
      discountType: disc.discount_type,
      discountValue: Number(disc.discount_value),
      minimumQuantity: disc.minimum_quantity !== null ? Number(disc.minimum_quantity) : null,
      maximumDiscount: disc.maximum_discount !== null ? Number(disc.maximum_discount) : null,
      isActive: disc.is_active,
      startAt: disc.start_at,
      endAt: disc.end_at,
      now,
    });

    if (evalResult.is_applicable && evalResult.applied_discount > 0) {
      if (!disc.is_stackable && totalDiscount > 0) {
        breakdown.push({
          discount_id: String(disc.id),
          discount_code: disc.discount_code,
          discount_name: disc.discount_name,
          applied_discount: 0,
          is_applicable: false,
          reason_inapplicable: 'Non-stackable discount cannot combine with previously applied discounts',
        });
        continue;
      }

      totalDiscount = Number((totalDiscount + evalResult.applied_discount).toFixed(2));
      remainingAmount = Number((remainingAmount - evalResult.applied_discount).toFixed(2));
      if (!disc.is_stackable) {
        hasAppliedNonStackable = true;
      }
    }

    breakdown.push({
      discount_id: String(disc.id),
      discount_code: disc.discount_code,
      discount_name: disc.discount_name,
      priority: parseInt(disc.priority || 0, 10),
      is_stackable: Boolean(disc.is_stackable),
      ...evalResult,
    });
  }

  const original = Number(amount.toFixed(2));
  const finalAmount = Number(Math.max(0, original - totalDiscount).toFixed(2));
  const savingsPercentage = original > 0 ? Number(((totalDiscount / original) * 100).toFixed(2)) : 0;

  return {
    original_amount: original,
    quantity,
    applied_discount: totalDiscount,
    final_amount: finalAmount,
    savings_percentage: savingsPercentage,
    is_applicable: totalDiscount > 0,
    discounts: breakdown,
  };
};

/**
 * Evaluates multiple discounts with priority & stacking rules
 */
export const calculateStackedDiscounts = async (params, user = null) => {
  const { amount, quantity = 1, discount_ids = [] } = params;
  const now = params.as_of ? new Date(params.as_of).getTime() : Date.now();

  const records = await discountRepo.findDiscountsByIds(discount_ids);
  if (records.length === 0) {
    throw new NotFoundError('No matching discounts found');
  }

  for (const record of records) {
    assertTenantAccess(record, user, 'apply');
  }

  return evaluateStackedDiscountList({ amount, quantity, records, now });
};

/**
 * Calculates discount deduction, capping, and savings percentage
 */
export const calculateDiscount = async (params, user = null) => {
  if (Array.isArray(params.discount_ids) && params.discount_ids.length > 0) {
    return calculateStackedDiscounts(params, user);
  }

  const { amount, quantity = 1 } = params;
  const now = params.as_of ? new Date(params.as_of).getTime() : Date.now();

  let discountType = params.discount_type;
  let discountValue = params.discount_value;
  let minimumQuantity =
    params.minimum_quantity !== undefined && params.minimum_quantity !== null
      ? Number(params.minimum_quantity)
      : null;
  let maximumDiscount =
    params.maximum_discount !== undefined && params.maximum_discount !== null
      ? Number(params.maximum_discount)
      : null;
  let isActive = true;
  let startAt = null;
  let endAt = null;

  if (params.discount_id) {
    const discount = await discountRepo.findDiscountById(params.discount_id);
    if (!discount) {
      throw new NotFoundError(`Discount with ID ${params.discount_id} not found`);
    }
    assertTenantAccess(discount, user, 'apply');

    discountType = discount.discount_type;
    discountValue = Number(discount.discount_value);
    minimumQuantity =
      discount.minimum_quantity !== null && discount.minimum_quantity !== undefined
        ? Number(discount.minimum_quantity)
        : null;
    maximumDiscount =
      discount.maximum_discount !== null && discount.maximum_discount !== undefined
        ? Number(discount.maximum_discount)
        : null;
    isActive = Boolean(discount.is_active);
    startAt = discount.start_at;
    endAt = discount.end_at;
  } else if (params.discount_code) {
    const effectiveCompanyId = resolveEffectiveCompanyId(
      user,
      params.company_id || params.companyId
    );
    if (!effectiveCompanyId) {
      throw new BadRequestError('Company ID is required when calculating by discount code');
    }

    const discount = await discountRepo.findDiscountByCode(
      effectiveCompanyId,
      params.discount_code
    );
    if (!discount) {
      throw new NotFoundError(
        `Discount with code '${params.discount_code}' not found for company ${effectiveCompanyId}`
      );
    }

    discountType = discount.discount_type;
    discountValue = Number(discount.discount_value);
    minimumQuantity =
      discount.minimum_quantity !== null && discount.minimum_quantity !== undefined
        ? Number(discount.minimum_quantity)
        : null;
    maximumDiscount =
      discount.maximum_discount !== null && discount.maximum_discount !== undefined
        ? Number(discount.maximum_discount)
        : null;
    isActive = Boolean(discount.is_active);
    startAt = discount.start_at;
    endAt = discount.end_at;
  }

  return evaluateSingleDiscount({
    amount,
    quantity,
    discountType,
    discountValue,
    minimumQuantity,
    maximumDiscount,
    isActive,
    startAt,
    endAt,
    now,
  });
};

export default {
  DEFAULT_DISCOUNTS,
  generateDiscountCode,
  toSlug,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  createDiscount,
  getDiscounts,
  getAllDiscounts,
  getAllUnpaginated,
  getDiscountStats,
  getDiscountById,
  getDiscountByCode,
  getDiscountsByCompanyId,
  checkDiscountNameExists,
  checkDiscountCodeExists,
  updateDiscount,
  updateDiscountStatus,
  deleteDiscount,
  seedStandardDiscounts,
  seedDefaultDiscounts,
  evaluateStackedDiscountList,
  calculateStackedDiscounts,
  calculateDiscount,
};
