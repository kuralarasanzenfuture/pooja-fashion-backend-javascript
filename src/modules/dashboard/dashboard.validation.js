import { z } from 'zod';
import { positiveIdSchema, stripEmptyQueryValues } from '../POS/shared/pos.validation.js';
import { DEFAULT_DASHBOARD_TIMEZONE } from './dashboard.types.js';

const optionalDateStr = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD')
  .optional();

const timezoneSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/, 'Invalid IANA timezone format')
  .optional()
  .default(DEFAULT_DASHBOARD_TIMEZONE);

const baseDashboardQuery = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  branchId: positiveIdSchema.optional(),
  from_date: optionalDateStr,
  to_date: optionalDateStr,
  as_of_date: optionalDateStr,
  timezone: timezoneSchema,
});

export const dashboardOverviewQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseDashboardQuery.extend({
    days: z.coerce.number().int().min(1).max(366).optional().default(30),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    include_empty_categories: z.enum(['true', 'false']).optional().default('false'),
  })
);

export const dashboardSummaryQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseDashboardQuery
);

export const dailySalesTrendQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseDashboardQuery.extend({
    days: z.coerce.number().int().min(1).max(366).optional().default(30),
  })
);

export const monthlyComparisonQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    branchId: positiveIdSchema.optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    timezone: timezoneSchema,
  })
);

export const categorySalesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseDashboardQuery.extend({
    include_empty: z.enum(['true', 'false']).optional().default('false'),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
);
