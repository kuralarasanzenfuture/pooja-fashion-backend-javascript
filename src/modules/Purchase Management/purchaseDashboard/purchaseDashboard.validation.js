import { z } from 'zod';
import { positiveIdSchema } from '../shared/purchaseManagement.validation.js';
import { DEFAULT_PURCHASE_DASHBOARD_TIMEZONE } from './purchaseDashboard.types.js';

const stripEmptyQueryValues = (obj = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== '' && v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out;
};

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
  .default(DEFAULT_PURCHASE_DASHBOARD_TIMEZONE);

const basePurchaseDashboardQuery = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  branchId: positiveIdSchema.optional(),
  from_date: optionalDateStr,
  to_date: optionalDateStr,
  as_of_date: optionalDateStr,
  timezone: timezoneSchema,
});

export const purchaseDashboardOverviewQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePurchaseDashboardQuery.extend({
    days: z.coerce.number().int().min(1).max(366).optional().default(30),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  })
);

export const purchaseDashboardSummaryQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePurchaseDashboardQuery
);

export const purchaseDashboardListQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePurchaseDashboardQuery.extend({
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  })
);
