import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';

let activeMockPool = null;

await jest.unstable_mockModule('../../src/database/connection.js', () => ({
  __esModule: true,
  ensureDatabaseExists: jest.fn(async () => {}),
  connectDatabase: jest.fn(async () => activeMockPool),
  getDatabasePool: () => activeMockPool,
  default: {
    ensureDatabaseExists: jest.fn(async () => {}),
    connectDatabase: jest.fn(async () => activeMockPool),
    getDatabasePool: () => activeMockPool,
  },
}));

const { default: env } = await import('../../src/config/env.js');
const { verifyToken } = await import('../../src/middlewares/auth.middleware.js');
const { errorHandler } = await import('../../src/middlewares/error.middleware.js');
const { detectApiContext } = await import('../../src/shared/utils/logger/apiDetector.js');
const { default: ForbiddenError } = await import('../../src/shared/errors/ForbiddenError.js');
const { default: swaggerSpec } = await import('../../src/docs/swagger.js');
const { DEFAULT_MODULE_CATALOG } = await import(
  '../../src/modules/permissions/shared/permission.catalog.js'
);

const { ANALYSIS_CATALOG } = await import('../../src/modules/analysis/shared/analysis.types.js');
const {
  baseAnalysisQuerySchema,
  salesAnalysisQuerySchema,
  productAnalysisQuerySchema,
  inventoryAnalysisQuerySchema,
  customerAnalysisQuerySchema,
  supplierAnalysisQuerySchema,
  profitAnalysisQuerySchema,
} = await import('../../src/modules/analysis/shared/analysis.validation.js');
const {
  computeGrowthPercentage,
  resolveAnalysisWindow,
  normalizeAnalysisFilter,
  classifyAbcTier,
  computeSupplierScore,
  buildScopeSql,
} = await import('../../src/modules/analysis/shared/analysis.utils.js');

const salesService = await import(
  '../../src/modules/analysis/salesAnalytics/salesAnalytics.service.js'
);
const productService = await import(
  '../../src/modules/analysis/productAnalytics/productAnalytics.service.js'
);
const inventoryService = await import(
  '../../src/modules/analysis/inventoryAnalytics/inventoryAnalytics.service.js'
);
const customerService = await import(
  '../../src/modules/analysis/customerAnalytics/customerAnalytics.service.js'
);
const supplierService = await import(
  '../../src/modules/analysis/supplierAnalytics/supplierAnalytics.service.js'
);
const profitService = await import(
  '../../src/modules/analysis/profitAnalytics/profitAnalytics.service.js'
);

const salesController = await import(
  '../../src/modules/analysis/salesAnalytics/salesAnalytics.controller.js'
);
const {
  default: analysisRoutes,
  salesAnalyticsRoutes,
  productAnalyticsRoutes,
  inventoryAnalyticsRoutes,
  customerAnalyticsRoutes,
  supplierAnalyticsRoutes,
  profitAnalyticsRoutes,
} = await import('../../src/modules/analysis/analysis.routes.js');

const assertValidBindParams = (sql, params = []) => {
  const matches = [...String(sql).matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
  const maxIdx = matches.length ? Math.max(...matches) : 0;
  if (maxIdx > params.length) {
    throw new Error(`SQL bind parameter $${maxIdx} exceeds params length (${params.length})`);
  }
  const used = new Set(matches);
  for (let i = 1; i <= params.length; i++) {
    if (!used.has(i)) {
      throw new Error(`Unused bind parameter $${i} in SQL query`);
    }
  }
};

const createMockPool = (resolver) => {
  const queryFn = jest.fn(async (sql, params = []) => {
    assertValidBindParams(sql, params);
    return resolver(String(sql), params);
  });
  return {
    query: queryFn,
    connect: jest.fn(async () => ({ query: queryFn, release: jest.fn() })),
  };
};

const superAdminUser = {
  id: 1,
  userId: 1,
  companyId: 1,
  role: 'SUPERADMIN',
  roleCode: 'SUPERADMIN',
};
const branchAdminUser = {
  id: 2,
  userId: 2,
  companyId: 1,
  branchId: 4,
  role: 'ADMIN',
  roleCode: 'ADMIN',
};

describe('Business Analytics Module (Sales, Product, Inventory, Customer, Supplier, Profit)', () => {
  beforeEach(() => {
    activeMockPool = null;
    jest.clearAllMocks();
  });

  describe('Validation Schemas, Math Helpers, Period Windows & Tenant Security', () => {
    it('should validate all analytics query schemas and reject invalid inputs', () => {
      expect(
        baseAnalysisQuerySchema.safeParse({ from_date: '2026-12-01', to_date: '2026-12-28' }).success
      ).toBe(true);
      expect(
        baseAnalysisQuerySchema.safeParse({ from_date: '2026-12-28', to_date: '2026-12-01' }).success
      ).toBe(false);
      expect(baseAnalysisQuerySchema.safeParse({ timezone: 'Bad/Timezone' }).success).toBe(false);

      expect(
        salesAnalysisQuerySchema.safeParse({ granularity: 'week', sale_type: 'pos' }).success
      ).toBe(true);
      expect(salesAnalysisQuerySchema.safeParse({ granularity: 'yearly' }).success).toBe(false);

      expect(productAnalysisQuerySchema.safeParse({ abc_class: 'A' }).success).toBe(true);
      expect(productAnalysisQuerySchema.safeParse({ abc_class: 'Z' }).success).toBe(false);

      expect(inventoryAnalysisQuerySchema.safeParse({ threshold: 5 }).success).toBe(true);
      expect(customerAnalysisQuerySchema.safeParse({ customer_type: 'business' }).success).toBe(true);
      expect(supplierAnalysisQuerySchema.safeParse({ supplier_id: '1' }).success).toBe(true);
      expect(profitAnalysisQuerySchema.safeParse({ granularity: 'day' }).success).toBe(true);
    });

    it('should compute period windows, growth percentages, ABC tiers, supplier scores & tenant scoping', () => {
      const win = resolveAnalysisWindow({ from_date: '2026-12-11', to_date: '2026-12-20' });
      expect(win).toEqual({
        from_date: '2026-12-11',
        to_date: '2026-12-20',
        prev_from_date: '2026-12-01',
        prev_to_date: '2026-12-10',
        window_days: 10,
      });

      expect(computeGrowthPercentage(15000, 10000)).toBe(50);
      expect(computeGrowthPercentage(7500, 10000)).toBe(-25);
      expect(computeGrowthPercentage(500, 0)).toBe(100);
      expect(computeGrowthPercentage(0, 0)).toBe(0);

      expect(classifyAbcTier(45, 5000)).toBe('A');
      expect(classifyAbcTier(88, 1200)).toBe('B');
      expect(classifyAbcTier(98, 200)).toBe('C');
      expect(classifyAbcTier(50, 0)).toBe('C');

      expect(
        computeSupplierScore({ acceptanceRatePct: 95, returnRatePct: 5, onTimeRatePct: 90 })
      ).toBe(93.25);

      const scoped = normalizeAnalysisFilter({}, branchAdminUser);
      expect(scoped.company_id).toBe(1);
      expect(scoped.branch_id).toBe(4);
      expect(() => normalizeAnalysisFilter({ company_id: 9 }, branchAdminUser)).toThrow(
        ForbiddenError
      );

      const sqlScope = buildScopeSql('s', { company_id: 1, branch_id: 4 }, 4);
      expect(sqlScope.scopeSql).toBe('s.company_id = $4 AND s.branch_id = $5');
    });

    it('should enforce 401 unauthenticated and 403 cross-company isolation at controller boundary', async () => {
      const makeRes = () => {
        const res = {
          statusCode: 200,
          body: null,
          status: jest.fn((c) => {
            res.statusCode = c;
            return res;
          }),
          json: jest.fn((b) => {
            res.body = b;
            return res;
          }),
        };
        return res;
      };

      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/analysis/sales' };
      const unauthRes = makeRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      const secret = env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET || 'local-dev-access-secret';
      const token = jwt.sign({ id: 2, userId: 2, company_id: 1, role: 'ADMIN' }, secret);
      const crossReq = {
        headers: { authorization: `Bearer ${token}` },
        cookies: {},
        method: 'GET',
        originalUrl: '/api/analysis/sales?company_id=99',
        query: { company_id: '99' },
      };
      const crossRes = makeRes();
      await verifyToken(crossReq, crossRes, () => {});
      await salesController.getSalesOverview(crossReq, crossRes, (err) => {
        if (err) errorHandler(err, crossReq, crossRes, () => {});
      });
      expect(crossRes.statusCode).toBe(403);
    });
  });

  describe('1. Sales Analytics', () => {
    it('should compute KPI period comparisons, trends, 24h/7d heatmaps & channel/branch share', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS curr_invoices')) {
          return {
            rows: [
              {
                curr_invoices: 50,
                curr_pos_invoices: 42,
                curr_tax_invoices: 8,
                curr_units: '125.000',
                curr_subtotal: '110000.00',
                curr_discount: '5000.00',
                curr_taxable: '93750.00',
                curr_tax: '11250.00',
                curr_gross_sales: '105000.00',
                curr_paid: '100000.00',
                curr_due: '5000.00',
                prev_invoices: 40,
                prev_units: '100.000',
                prev_discount: '4000.00',
                prev_gross_sales: '84000.00',
                curr_returns_amount: '5000.00',
                curr_return_count: 2,
                prev_returns_amount: '4000.00',
              },
            ],
          };
        }
        if (sql.includes('WITH sales_p AS')) {
          return {
            rows: [
              {
                period_start: '2026-12-20',
                invoice_count: 25,
                units_sold: '60.000',
                discount_amount: '2500.00',
                gross_sales: '55000.00',
                returns_amount: '2000.00',
                net_sales: '53000.00',
              },
            ],
          };
        }
        if (sql.includes('AS hour_of_day')) {
          return { rows: [{ hour_of_day: 18, invoice_count: 18, gross_sales: '42000.00' }] };
        }
        if (sql.includes('AS day_of_week')) {
          return { rows: [{ day_of_week: 6, invoice_count: 20, gross_sales: '48000.00' }] };
        }
        if (sql.includes('s.sale_type AS channel')) {
          return {
            rows: [
              { channel: 'pos', invoice_count: 42, units_sold: '100.000', gross_sales: '85000.00' },
              { channel: 'invoice', invoice_count: 8, units_sold: '25.000', gross_sales: '20000.00' },
            ],
          };
        }
        if (sql.includes('b.id AS branch_id')) {
          return {
            rows: [
              {
                branch_id: 1,
                branch_code: 'PFS-HO',
                branch_name: 'Main Branch',
                invoice_count: 50,
                units_sold: '125.000',
                gross_sales: '105000.00',
              },
            ],
          };
        }
        if (sql.includes('pr.id AS pos_register_id')) {
          return {
            rows: [
              { pos_register_id: 1, register_code: 'POS-01', register_name: 'Main Counter', invoice_count: 42, gross_sales: '85000.00' },
            ],
          };
        }
        return {
          rows: [
            { payment_method_id: 1, method_code: 'UPI', method_name: 'UPI Payment', method_type: 'upi', transaction_count: 30, collected_amount: '60000.00' },
          ],
        };
      });

      const overview = await salesService.getSalesAnalyticsOverview({ company_id: 1 }, superAdminUser);
      expect(overview.kpis.net_sales.current).toBe(100000);
      expect(overview.kpis.net_sales.previous).toBe(80000);
      expect(overview.kpis.net_sales.growth_percentage).toBe(25);
      expect(overview.kpis.items_per_bill).toBe(2.5);
      expect(overview.hourly).toHaveLength(24);
      expect(overview.weekdays).toHaveLength(7);
      expect(overview.peak_hour.hour_label).toBe('18:00');
      expect(overview.peak_weekday.day_label).toBe('Sat');

      const trends = await salesService.getSalesTrendsAnalytics(
        { company_id: 1, granularity: 'week' },
        superAdminUser
      );
      expect(trends.trends[0].average_bill_value).toBe(2200);

      const peak = await salesService.getSalesPeakHoursAnalytics({ company_id: 1 }, superAdminUser);
      expect(peak.peak_hour.hour_of_day).toBe(18);

      const channels = await salesService.getSalesChannelsAnalytics({ company_id: 1 }, superAdminUser);
      expect(channels.channels[0].share_percentage).toBe(80.95);
    });
  });

  describe('2. Product Analytics', () => {
    it('should compute Pareto ABC, apparel attributes mix, return hotspots & discount impact', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS active_products')) {
          return { rows: [{ active_products: 120, active_variants: 340, active_skus: 900 }] };
        }
        if (sql.includes('AS products_sold_count')) {
          return {
            rows: [
              {
                products_sold_count: 45,
                units_sold: '200.000',
                gross_amount: '100000.00',
                discount_amount: '5000.00',
                net_sales_revenue: '84821.43',
                total_sales_incl_tax: '95000.00',
                cogs_amount: '50000.00',
                returned_units: '10.000',
                returned_amount: '4500.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY abc_class')) {
          return {
            rows: [
              { abc_class: 'A', product_count: 10, net_revenue: '76000.00', gross_profit: '28000.00', units_sold: '140.000' },
              { abc_class: 'B', product_count: 15, net_revenue: '14000.00', gross_profit: '5000.00', units_sold: '40.000' },
            ],
          };
        }
        if (sql.includes('SELECT * FROM classified')) {
          return {
            rows: [
              {
                product_id: 1,
                product_code: 'PF-SAR-001',
                product_name: 'Kanchipuram Silk Saree',
                category_name: 'Sarees',
                brand_name: 'Pothys',
                invoice_count: 25,
                units_sold: '30.000',
                returned_qty: '1.000',
                gross_amount: '180000.00',
                discount_amount: '5000.00',
                taxable_revenue: '156250.00',
                sales_incl_tax: '175000.00',
                returned_amount: '5000.00',
                net_revenue: '170000.00',
                cogs_amount: '95000.00',
                gross_profit: '61250.00',
                total_positive_revenue: '250000.00',
                cumulative_revenue: '170000.00',
                abc_class: 'A',
              },
            ],
          };
        }
        if (sql.includes('c.category_code AS code')) {
          return {
            rows: [{ id: 1, code: 'SAREES', name: 'Sarees', product_count: 12, units_sold: '50.000', total_sales: '200000.00', gross_profit: '70000.00' }],
          };
        }
        if (sql.includes('br.brand_code')) {
          return {
            rows: [{ id: 1, code: 'POTHYS', name: 'Pothys', product_count: 8, units_sold: '35.000', total_sales: '175000.00', gross_profit: '61250.00' }],
          };
        }
        if (sql.includes('col.id AS color_id')) {
          return {
            rows: [{ color_id: 1, color_code: 'MAR', color_name: 'Maroon', hex_code: '#800000', units_sold: '20.000', total_sales: '90000.00' }],
          };
        }
        if (sql.includes('mat.id AS material_id')) {
          return {
            rows: [{ material_id: 1, material_code: 'SILK', material_name: 'Silk', units_sold: '30.000', total_sales: '150000.00' }],
          };
        }
        if (sql.includes('sr.return_reason')) {
          return {
            rows: [{ return_reason: 'wrong_size', stock_disposition: 'resalable', item_count: 5, returned_qty: '5.000', returned_amount: '4500.00' }],
          };
        }
        if (sql.includes('AS return_rate_pct')) {
          return {
            rows: [{ product_id: 3, product_code: 'PF-MEN-001', product_name: "Men's Shirt", units_sold: '40.000', returned_qty: '4.000', returned_amount: '3200.00', return_rate_pct: '10.00' }],
          };
        }
        return {
          rows: [{ discount_tier: 'NO_DISCOUNT', line_count: 80, units_sold: '150.000', gross_amount: '75000.00', discount_amount: '0.00', net_revenue: '66964.29', gross_profit: '25000.00' }],
        };
      });

      const overview = await productService.getProductAnalyticsOverview({ company_id: 1 }, superAdminUser);
      expect(overview.kpis.return_rate_pct).toBe(5);
      expect(overview.kpis.top_category).toBe('Sarees');
      expect(overview.top_performers[0].abc_class).toBe('A');
      expect(overview.top_performers[0].revenue_share_pct).toBe(68);

      const abc = await productService.getProductAbcAnalytics(
        { company_id: 1, abc_class: 'A' },
        superAdminUser
      );
      expect(abc.items[0].abc_class).toBe('A');

      const attrs = await productService.getProductAttributesAnalytics({ company_id: 1 }, superAdminUser);
      expect(attrs.colors[0].color_name).toBe('Maroon');
      expect(attrs.materials[0].material_name).toBe('Silk');

      const retDisc = await productService.getProductReturnsAndDiscountsAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      expect(retDisc.return_reasons[0].return_reason).toBe('wrong_size');
      expect(retDisc.discount_impact[0].discount_tier).toBe('NO_DISCOUNT');
    });
  });

  describe('3. Inventory Analytics', () => {
    it('should compute annualized turnover, DOH, stock health buckets, aging & location utilization', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS stocked_variants')) {
          return {
            rows: [
              {
                stock_balance_rows: 20,
                stocked_variants: 15,
                total_on_hand: '300.000',
                total_reserved: '10.000',
                total_available: '290.000',
                total_cost_value: '100000.00',
                total_retail_value: '160000.00',
              },
            ],
          };
        }
        if (sql.includes('AS health_bucket')) {
          return {
            rows: [
              { health_bucket: 'out_of_stock', variant_count: 2, quantity: '0.000', stock_value: '0.00' },
              { health_bucket: 'low_stock', variant_count: 3, quantity: '15.000', stock_value: '7500.00' },
              { health_bucket: 'healthy', variant_count: 10, quantity: '275.000', stock_value: '92500.00' },
            ],
          };
        }
        if (sql.includes('AS period_cogs')) {
          return { rows: [{ period_cogs: '50000.00', period_units_sold: '100.000' }] };
        }
        if (sql.includes('AS dead_variant_count')) {
          return { rows: [{ dead_variant_count: 4, dead_stock_value: '12000.00' }] };
        }
        if (sql.includes('GROUP BY c.id, c.category_code')) {
          return {
            rows: [
              { category_id: 1, category_code: 'SAREES', category_name: 'Sarees', variant_count: 6, quantity_on_hand: '120.000', available_quantity: '115.000', cost_value: '60000.00' },
            ],
          };
        }
        if (sql.includes('AS aging_bucket')) {
          return {
            rows: [
              { aging_bucket: '0_30_DAYS', balance_rows: 12, quantity_on_hand: '200.000', cost_value: '70000.00' },
              { aging_bucket: '90_PLUS_DAYS', balance_rows: 3, quantity_on_hand: '40.000', cost_value: '15000.00' },
            ],
          };
        }
        if (sql.includes('sl.id AS stock_location_id')) {
          return {
            rows: [
              {
                stock_location_id: 1,
                location_code: 'SHOP-1',
                location_name: 'Main Shop Floor',
                location_type: 'shop',
                branch_id: 1,
                branch_name: 'Main Branch',
                variant_count: 15,
                quantity_on_hand: '300.000',
                quantity_reserved: '10.000',
                available_quantity: '290.000',
                cost_value: '100000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              product_id: 1,
              product_code: 'PF-SAR-001',
              product_name: 'Kanchipuram Silk Saree',
              category_name: 'Sarees',
              brand_name: 'Pothys',
              units_sold: '30.000',
              cogs_amount: '45000.00',
              sales_revenue: '75000.00',
              on_hand_qty: '70.000',
              available_qty: '70.000',
              stock_cost_value: '90000.00',
            },
          ],
        };
      });

      const overview = await inventoryService.getInventoryAnalyticsOverview(
        { company_id: 1, days: 30 },
        superAdminUser
      );
      // (50000 * (365/30)) / 100000 = 6.08
      expect(overview.kpis.annualized_turnover_ratio).toBe(6.08);
      expect(overview.kpis.days_of_inventory_on_hand).toBe(60);
      expect(overview.stock_health).toHaveLength(5);
      expect(overview.stock_aging).toHaveLength(4);
      expect(overview.locations[0].share_percentage).toBe(100);

      const turnover = await inventoryService.getInventoryTurnoverAnalytics(
        { company_id: 1, days: 30 },
        superAdminUser
      );
      expect(turnover.items[0].sell_through_pct).toBe(30);
      expect(turnover.items[0].days_of_cover).toBe(70);

      const healthAging = await inventoryService.getInventoryHealthAndAgingAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      expect(healthAging.stock_aging[0].aging_bucket).toBe('0_30_DAYS');
    });
  });

  describe('4, 5 & 6. Customer, Supplier & Profit Analytics', () => {
    it('should compute customer RFM segments, repeat rate, and credit risk watchlist', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS total_customers')) {
          return {
            rows: [
              {
                total_customers: 50,
                active_customers: 48,
                individual_customers: 35,
                business_customers: 15,
                total_credit_limit: '500000.00',
              },
            ],
          };
        }
        if (sql.includes('AS buying_registered_customers')) {
          return {
            rows: [
              {
                buying_registered_customers: 20,
                repeat_customers: 12,
                one_time_customers: 8,
                registered_invoice_count: 45,
                registered_sales_amount: '160000.00',
                walkin_invoice_count: 30,
                walkin_sales_amount: '40000.00',
              },
            ],
          };
        }
        if (sql.includes('cg.id AS customer_group_id')) {
          return {
            rows: [
              {
                customer_group_id: 2,
                group_code: 'WHOLESALE',
                group_name: 'Wholesale',
                active_buyer_count: 10,
                invoice_count: 25,
                gross_sales: '120000.00',
              },
            ],
          };
        }
        if (sql.includes('WITH reg_m AS')) {
          return {
            rows: [
              {
                month_key: '2026-12',
                new_customers: 8,
                active_buyers: 20,
                registered_revenue: '160000.00',
                walkin_revenue: '40000.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_receivable')) {
          return { rows: [{ total_receivable: '125000.00' }] };
        }
        if (sql.includes('GROUP BY segment')) {
          return {
            rows: [
              {
                segment: 'CHAMPIONS',
                customer_count: 6,
                lifetime_orders: 42,
                lifetime_spend: '240000.00',
                period_spend: '90000.00',
                balance_due: '20000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              customer_id: 1,
              customer_code: 'CUST-001',
              display_name: 'Meenakshi Silk Emporium',
              customer_type: 'business',
              phone: '9876543210',
              group_name: 'Wholesale',
              segment: 'CHAMPIONS',
              lifetime_orders: 10,
              lifetime_spend: '100000.00',
              period_orders: 3,
              period_spend: '35000.00',
              credit_limit: '50000.00',
              balance_due: '60000.00',
              last_purchase_date: '2026-12-20',
              days_since_last_order: 8,
            },
          ],
        };
      });

      const overview = await customerService.getCustomerAnalyticsOverview(
        { company_id: 1 },
        superAdminUser
      );
      expect(overview.kpis.repeat_purchase_rate_pct).toBe(60);
      expect(overview.kpis.registered_share_pct).toBe(80);
      expect(overview.kpis.credit_utilization_pct).toBe(25);
      expect(overview.top_customers[0].over_credit_limit).toBe(true);

      const segs = await customerService.getCustomerSegmentsAnalytics({ company_id: 1 }, superAdminUser);
      expect(segs.segments[0].segment).toBe('CHAMPIONS');

      const risk = await customerService.getCustomerRetentionAndRiskAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      expect(risk.retention_summary.over_credit_limit_count).toBe(1);
    });

    it('should compute supplier scorecard, quality acceptance, lead time & AP payables aging', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS total_suppliers')) {
          return { rows: [{ total_suppliers: 25, active_suppliers: 22 }] };
        }
        if (sql.includes('AS active_buying_suppliers')) {
          return {
            rows: [
              {
                po_count: 10,
                po_amount: '250000.00',
                invoice_count: 8,
                active_buying_suppliers: 6,
                gross_purchases: '200000.00',
                returns_amount: '10000.00',
                return_count: 1,
              },
            ],
          };
        }
        if (sql.includes('AS avg_lead_time_days') && !sql.includes('LEFT JOIN st_bal')) {
          return {
            rows: [
              {
                grn_count: 8,
                received_quantity: '200.000',
                accepted_quantity: '190.000',
                rejected_quantity: '10.000',
                avg_lead_time_days: '4.50',
                on_time_deliveries: 7,
                trackable_deliveries: 8,
              },
            ],
          };
        }
        if (sql.includes('sg.id AS supplier_group_id')) {
          return {
            rows: [
              {
                supplier_group_id: 1,
                group_code: 'TEXTILE',
                group_name: 'Textile Wholesalers',
                supplier_count: 4,
                invoice_count: 5,
                gross_purchases: '150000.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_payable')) {
          return { rows: [{ total_payable: '85000.00' }] };
        }
        if (sql.includes('WITH po_agg AS')) {
          return {
            rows: [
              {
                supplier_id: 1,
                supplier_code: 'SUP-0001',
                supplier_name: 'Sri Lakshmi Textile Traders',
                group_name: 'Textile Wholesalers',
                credit_limit: '100000.00',
                credit_days: 30,
                po_count: 4,
                po_amount: '120000.00',
                invoice_count: 3,
                gross_purchases: '100000.00',
                return_count: 0,
                returns_amount: '0.00',
                net_purchases: '100000.00',
                grn_count: 3,
                received_qty: '100.000',
                accepted_qty: '95.000',
                rejected_qty: '5.000',
                avg_lead_time_days: '3.25',
                on_time_deliveries: 3,
                trackable_deliveries: 3,
                balance_payable: '40000.00',
                last_purchase_date: '2026-12-18',
              },
            ],
          };
        }
        if (sql.includes('WITH pi_m AS')) {
          return {
            rows: [
              {
                month_key: '2026-12',
                invoice_count: 8,
                gross_purchases: '200000.00',
                returns_amount: '10000.00',
                net_purchases: '190000.00',
                payments_disbursed: '115000.00',
              },
            ],
          };
        }
        return {
          rows: [
            { aging_bucket: 'CURRENT_NOT_DUE', invoice_count: 2, billed_value: '55000.00' },
            { aging_bucket: '1_30_DAYS', invoice_count: 1, billed_value: '30000.00' },
          ],
        };
      });

      const overview = await supplierService.getSupplierAnalyticsOverview(
        { company_id: 1 },
        superAdminUser
      );
      expect(overview.kpis.acceptance_rate_pct).toBe(95);
      expect(overview.kpis.on_time_delivery_rate_pct).toBe(87.5);
      expect(overview.payables_aging).toHaveLength(5);

      const perf = await supplierService.getSupplierPerformanceAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      // 95*0.45 + 100*0.35 + 100*0.20 = 42.75 + 35 + 20 = 97.75
      expect(perf.scorecard[0].vendor_score).toBe(97.75);

      const spend = await supplierService.getSupplierSpendAndPayablesAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      expect(spend.monthly_spend_trend[0].payments_disbursed).toBe(115000);
    });

    it('should compute profit growth, margins, markup %, discount erosion & category/branch profit', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS curr_sales_taxable')) {
          return {
            rows: [
              {
                curr_gross_sales_incl_tax: '112000.00',
                curr_discounts: '5000.00',
                curr_sales_taxable: '100000.00',
                prev_sales_taxable: '80000.00',
                curr_returns_taxable: '5000.00',
                prev_returns_taxable: '0.00',
              },
            ],
          };
        }
        if (sql.includes('AS curr_gross_cogs')) {
          return { rows: [{ curr_gross_cogs: '60000.00', prev_gross_cogs: '48000.00' }] };
        }
        if (sql.includes('AS curr_returned_cogs')) {
          return { rows: [{ curr_returned_cogs: '3000.00', prev_returned_cogs: '0.00' }] };
        }
        if (sql.includes('AS curr_direct_charges')) {
          return {
            rows: [
              {
                curr_direct_charges: '2000.00',
                prev_direct_charges: '2000.00',
                curr_purchases_taxable: '70000.00',
                tz_guard: 0,
              },
            ],
          };
        }
        if (sql.includes('WITH item_p AS')) {
          return {
            rows: [
              {
                period_start: '2026-12-01',
                invoice_count: 45,
                discount_amount: '5000.00',
                net_revenue: '95000.00',
                net_cogs: '57000.00',
                gross_profit: '38000.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY c.id, c.category_code')) {
          return {
            rows: [
              {
                category_id: 1,
                category_code: 'SAREES',
                category_name: 'Sarees',
                units_sold: '40.000',
                discount_amount: '2000.00',
                net_revenue: '60000.00',
                cogs_amount: '35000.00',
                gross_profit: '25000.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY br.id, br.brand_code')) {
          return {
            rows: [
              {
                brand_id: 1,
                brand_code: 'POTHYS',
                brand_name: 'Pothys',
                units_sold: '25.000',
                discount_amount: '1000.00',
                net_revenue: '50000.00',
                cogs_amount: '29000.00',
                gross_profit: '21000.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY b.id, b.branch_code')) {
          return {
            rows: [
              {
                branch_id: 1,
                branch_code: 'PFS-HO',
                branch_name: 'Main Branch',
                invoice_count: 45,
                net_revenue: '95000.00',
                cogs_amount: '57000.00',
                gross_profit: '38000.00',
              },
            ],
          };
        }
        if (sql.includes('ORDER BY gross_profit DESC')) {
          return {
            rows: [
              {
                product_id: 1,
                product_code: 'PF-SAR-001',
                product_name: 'Kanchipuram Silk Saree',
                category_name: 'Sarees',
                brand_name: 'Pothys',
                units_sold: '20.000',
                discount_amount: '1000.00',
                net_revenue: '50000.00',
                cogs_amount: '28000.00',
                gross_profit: '22000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              product_id: 6,
              product_code: 'PF-FOO-001',
              product_name: 'Casual Sandal',
              category_name: 'Footwear',
              units_sold: '5.000',
              discount_amount: '500.00',
              net_revenue: '2500.00',
              cogs_amount: '2250.00',
              gross_profit: '250.00',
            },
          ],
        };
      });

      const overview = await profitService.getProfitAnalyticsOverview(
        { company_id: 1 },
        superAdminUser
      );
      expect(overview.kpis.gross_profit.current).toBe(38000);
      expect(overview.kpis.gross_profit.previous).toBe(32000);
      expect(overview.kpis.gross_profit.growth_percentage).toBe(18.75);
      expect(overview.kpis.gross_margin_pct).toBe(40);
      expect(overview.kpis.net_profit.current).toBe(36000);
      expect(overview.category_profitability[0].margin_pct).toBe(41.67);

      const margins = await profitService.getProfitMarginsAnalytics({ company_id: 1 }, superAdminUser);
      expect(margins.top_profit_products[0].gross_profit).toBe(22000);

      const trendBranches = await profitService.getProfitTrendsAndBranchesAnalytics(
        { company_id: 1 },
        superAdminUser
      );
      expect(trendBranches.branch_profitability[0].gross_profit).toBe(38000);
    });
  });

  describe('Catalog, RBAC Permissions, API Detector & 1:1 Postman/Swagger Parity', () => {
    it('should align ANALYSIS_CATALOG, DEFAULT_MODULE_CATALOG, and detectApiContext', () => {
      expect(ANALYSIS_CATALOG).toHaveLength(6);

      const analyticsGroup = DEFAULT_MODULE_CATALOG.find((m) => m.code === 'ANALYTICS');
      expect(analyticsGroup).toBeDefined();
      expect(analyticsGroup.children).toHaveLength(6);

      expect(detectApiContext({ method: 'GET', originalUrl: '/api/analysis/catalog' }).category).toBe(
        'ANALYTICS HUB'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/analytics/sales' }).category).toBe(
        'SALES ANALYTICS'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/v1/analysis/products/abc' }).category
      ).toBe('PRODUCT ANALYTICS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/analysis/inventory/turnover' }).category
      ).toBe('INVENTORY ANALYTICS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/analysis/customers/segments' }).category
      ).toBe('CUSTOMER ANALYTICS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/analytics/suppliers/performance' })
          .category
      ).toBe('SUPPLIER ANALYTICS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/analysis/profit/margins' }).category
      ).toBe('PROFIT ANALYTICS');
    });

    it('should maintain 1:1 parity across Express routes, ANALYSIS_CATALOG, Postman, and Swagger', () => {
      const mountedSubRouters = [
        { prefix: '/api/analysis', router: analysisRoutes },
        { prefix: '/api/analysis/sales', router: salesAnalyticsRoutes },
        { prefix: '/api/analysis/products', router: productAnalyticsRoutes },
        { prefix: '/api/analysis/inventory', router: inventoryAnalyticsRoutes },
        { prefix: '/api/analysis/customers', router: customerAnalyticsRoutes },
        { prefix: '/api/analysis/suppliers', router: supplierAnalyticsRoutes },
        { prefix: '/api/analysis/profit', router: profitAnalyticsRoutes },
      ];

      const expressRoutes = new Set();
      for (const { prefix, router } of mountedSubRouters) {
        for (const layer of router.stack) {
          if (!layer.route) continue;
          const suffix = layer.route.path === '/' ? '' : layer.route.path;
          const cleanPath = `${prefix}${suffix}`;
          for (const method of Object.keys(layer.route.methods)) {
            expressRoutes.add(`${method.toUpperCase()} ${cleanPath}`);
          }
        }
      }
      expect(expressRoutes.size).toBe(22);

      const postmanPath = path.resolve(
        'src/modules/analysis/postman/analysis.postman_collection.json'
      );
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));
      const postmanRoutes = new Set();
      const walk = (items = []) => {
        for (const entry of items) {
          if (Array.isArray(entry.item)) {
            walk(entry.item);
          } else if (entry.request) {
            const rawUrl = entry.request.url?.raw || '';
            const cleaned = rawUrl.replace('{{base_url}}', '').split('?')[0];
            if (cleaned.startsWith('/api/analysis')) {
              postmanRoutes.add(`${entry.request.method.toUpperCase()} ${cleaned}`);
            }
          }
        }
      };
      walk(collection.item);

      expect([...expressRoutes].filter((r) => !postmanRoutes.has(r))).toEqual([]);
      expect([...postmanRoutes].filter((r) => !expressRoutes.has(r))).toEqual([]);

      const swaggerRoutes = new Set(
        Object.keys(swaggerSpec.paths || {})
          .filter((p) => p.startsWith('/analysis'))
          .map((p) => `GET /api${p}`)
      );
      expect([...expressRoutes].filter((r) => !swaggerRoutes.has(r))).toEqual([]);

      const catalogRoutes = new Set(
        ANALYSIS_CATALOG.flatMap((g) => g.endpoints.map((e) => `GET /api${e.to}`))
      );
      const hubRoutes = new Set(['GET /api/analysis/catalog', 'GET /api/analysis/overview']);
      expect(
        [...expressRoutes].filter((r) => !hubRoutes.has(r) && !catalogRoutes.has(r))
      ).toEqual([]);
    });
  });
});
