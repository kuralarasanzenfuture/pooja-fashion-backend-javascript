import { z } from 'zod';
import { STOCK_BALANCE_SORT_FIELDS } from './stockBalance.types.js';
import {
  positiveIdSchema,
  toOptionalBool,
} from '../shared/stockManagement.validation.js';

export const stockBalanceIdParamSchema = z.object({
  id: positiveIdSchema,
});

const sortFieldEnum = z.enum(Object.values(STOCK_BALANCE_SORT_FIELDS));

export const getStockBalancesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  product_id: positiveIdSchema.optional(),
  variant_id: positiveIdSchema.optional(),
  only_in_stock: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  max_available: z.coerce.number().optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_BALANCE_SORT_FIELDS.UPDATED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getStockBalanceSummaryQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
});

export const getLowStockQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  threshold: z.coerce.number().min(0).default(5),
});
