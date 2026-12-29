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
const { default: NotFoundError } = await import('../../src/shared/errors/NotFoundError.js');
const { default: swaggerSpec } = await import('../../src/docs/swagger.js');
const { DEFAULT_MODULE_CATALOG } = await import(
  '../../src/modules/permissions/shared/permission.catalog.js'
);

const { REPORT_CATALOG } = await import('../../src/modules/reports/shared/reports.types.js');
const {
  baseReportQuerySchema,
  monthlyReportQuerySchema,
  purchaseReturnsReportQuerySchema,
  inventoryValuationQuerySchema,
  inventoryLowStockQuerySchema,
  inventoryVelocityQuerySchema,
  gstReportQuerySchema,
} = await import('../../src/modules/reports/shared/reports.validation.js');
const {
  roundMoney,
  roundQty,
  computePercentage,
  normalizeReportFilter,
  buildScopeSql,
} = await import('../../src/modules/reports/shared/reports.utils.js');

const salesService = await import(
  '../../src/modules/reports/salesReports/salesReport.service.js'
);
const purchaseService = await import(
  '../../src/modules/reports/purchaseReports/purchaseReport.service.js'
);
const inventoryService = await import(
  '../../src/modules/reports/inventoryReports/inventoryReport.service.js'
);
const customerService = await import(
  '../../src/modules/reports/customerReports/customerReport.service.js'
);
const supplierService = await import(
  '../../src/modules/reports/supplierReports/supplierReport.service.js'
);
const financeService = await import(
  '../../src/modules/reports/financeReports/financeReport.service.js'
);
const taxService = await import('../../src/modules/reports/taxReports/taxReport.service.js');

const salesController = await import(
  '../../src/modules/reports/salesReports/salesReport.controller.js'
);
const {
  default: reportsRoutes,
  salesReportRoutes,
  purchaseReportRoutes,
  inventoryReportRoutes,
  customerReportRoutes,
  supplierReportRoutes,
  financeReportRoutes,
  taxReportRoutes,
} = await import('../../src/modules/reports/reports.routes.js');

/**
 * Verifies every `$N` placeholder in SQL exists in `params` and every param index is referenced.
 */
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

const superAdminUser = { id: 1, userId: 1, companyId: 1, role: 'SUPERADMIN', roleCode: 'SUPERADMIN' };
const branchAdminUser = { id: 2, userId: 2, companyId: 1, branchId: 3, role: 'ADMIN', roleCode: 'ADMIN' };

describe('ERP Reports Module (All 7 Categories & 33 Report Endpoints)', () => {
  beforeEach(() => {
    activeMockPool = null;
    jest.clearAllMocks();
  });

  describe('Validation Schemas, Math Utilities & Tenant Isolation', () => {
    it('should validate all report query schemas and reject malformed inputs', () => {
      expect(
        baseReportQuerySchema.safeParse({ from_date: '2026-01-01', to_date: '2026-12-31' }).success
      ).toBe(true);
      expect(
        baseReportQuerySchema.safeParse({ from_date: '2026-12-31', to_date: '2026-01-01' }).success
      ).toBe(false);
      expect(baseReportQuerySchema.safeParse({ timezone: 'Invalid/Zone_XYZ' }).success).toBe(false);
      expect(baseReportQuerySchema.safeParse({ limit: '500' }).success).toBe(false);

      expect(monthlyReportQuerySchema.safeParse({ year: '2026' }).success).toBe(true);
      expect(monthlyReportQuerySchema.safeParse({ year: '1999' }).success).toBe(false);

      expect(
        purchaseReturnsReportQuerySchema.safeParse({
          status: 'posted',
          settlement_type: 'supplier_credit',
        }).success
      ).toBe(true);
      expect(
        purchaseReturnsReportQuerySchema.safeParse({ settlement_type: 'invalid' }).success
      ).toBe(false);

      expect(inventoryValuationQuerySchema.safeParse({ group_by: 'category' }).success).toBe(true);
      expect(inventoryValuationQuerySchema.safeParse({ group_by: 'rack' }).success).toBe(false);

      const lowParsed = inventoryLowStockQuerySchema.parse({});
      expect(lowParsed.threshold).toBe(10);
      expect(inventoryLowStockQuerySchema.safeParse({ threshold: -1 }).success).toBe(false);

      const velParsed = inventoryVelocityQuerySchema.parse({});
      expect(velParsed.days).toBe(30);
      expect(velParsed.dead_days).toBe(90);
      expect(velParsed.include_zero_sales).toBe(true);

      expect(gstReportQuerySchema.safeParse({ supply_type: 'B2B' }).success).toBe(true);
      expect(gstReportQuerySchema.safeParse({ supply_type: 'EXPORT' }).success).toBe(false);
    });

    it('should compute money/qty rounding, percentages, and tenant SQL scope accurately', () => {
      expect(roundMoney(123.456)).toBe(123.46);
      expect(roundQty(5.6789)).toBe(5.679);
      expect(computePercentage(25, 200)).toBe(12.5);
      expect(computePercentage(50, 0)).toBe(0);

      const superScoped = normalizeReportFilter(
        { company_id: 2, branch_id: 7, page: 2, limit: 25 },
        superAdminUser
      );
      expect(superScoped.company_id).toBe(2);
      expect(superScoped.branch_id).toBe(7);
      expect(superScoped.offset).toBe(25);

      const branchScoped = normalizeReportFilter({}, branchAdminUser);
      expect(branchScoped.company_id).toBe(1);
      expect(branchScoped.branch_id).toBe(3);

      expect(() => normalizeReportFilter({ company_id: 99 }, branchAdminUser)).toThrow(
        ForbiddenError
      );

      const sqlScope = buildScopeSql('s', { company_id: 1, branch_id: 3 }, 4);
      expect(sqlScope.scopeSql).toBe('s.company_id = $4 AND s.branch_id = $5');
      expect(sqlScope.values).toEqual([1, 3]);
      expect(sqlScope.nextIdx).toBe(6);
    });

    it('should reject unauthenticated requests (401) and cross-company overrides (403) in controller', async () => {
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

      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/reports/sales/daily' };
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
        originalUrl: '/api/reports/sales/daily?company_id=88',
        query: { company_id: '88' },
      };
      const crossRes = makeRes();
      await verifyToken(crossReq, crossRes, () => {});
      await salesController.getDailySales(crossReq, crossRes, (err) => {
        if (err) errorHandler(err, crossReq, crossRes, () => {});
      });
      expect(crossRes.statusCode).toBe(403);
    });
  });

  describe('1. Sales Reports (7 endpoints)', () => {
    it('should generate daily & monthly sales reports cleanly', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('COUNT(*)::INT AS total_days')) {
          return {
            rows: [
              {
                total_days: 2,
                total_invoices: 15,
                total_quantity: '25.000',
                total_subtotal: '50000.00',
                total_discount: '2000.00',
                total_taxable: '42857.14',
                total_tax: '5142.86',
                total_gross_sales: '48000.00',
                total_returns: 1,
                total_returns_amount: '3000.00',
                total_net_sales: '45000.00',
                total_paid_amount: '44000.00',
                total_due_amount: '4000.00',
              },
            ],
          };
        }
        if (sql.includes('ORDER BY report_date')) {
          return {
            rows: [
              {
                report_date: '2026-12-17',
                invoice_count: 10,
                pos_bill_count: 9,
                tax_invoice_count: 1,
                total_quantity: '15.000',
                subtotal: '30000.00',
                discount_amount: '1000.00',
                taxable_amount: '25892.86',
                tax_amount: '3107.14',
                gross_sales: '29000.00',
                return_count: 1,
                returns_amount: '3000.00',
                net_sales: '26000.00',
                paid_amount: '25000.00',
                due_amount: '4000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              year: 2026,
              month_number: 12,
              invoice_count: 45,
              total_quantity: '70.000',
              subtotal: '120000.00',
              discount_amount: '5000.00',
              taxable_amount: '102678.57',
              tax_amount: '12321.43',
              gross_sales: '115000.00',
              return_count: 2,
              returns_amount: '5000.00',
              net_sales: '110000.00',
              paid_amount: '108000.00',
              due_amount: '7000.00',
            },
          ],
        };
      });

      const daily = await salesService.getDailySalesReport({ company_id: 1 }, superAdminUser);
      expect(daily.summary.total_net_sales).toBe(45000);
      expect(daily.summary.average_daily_sales).toBe(22500);
      expect(daily.items[0].date).toBe('2026-12-17');

      const monthly = await salesService.getMonthlySalesReport(
        { company_id: 1, year: 2026 },
        superAdminUser
      );
      expect(monthly.items[0].month_key).toBe('2026-12');
      expect(monthly.items[0].month_label).toBe('Dec 2026');
      expect(monthly.summary.total_net_sales).toBe(110000);
    });

    it('should generate product, category, brand, employee, and payment method sales reports', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('COUNT(*)::INT AS total_products')) {
          return {
            rows: [
              {
                total_products: 1,
                total_quantity_sold: '10.000',
                total_returned_quantity: '1.000',
                total_taxable: '40000.00',
                total_tax: '4800.00',
                total_sales: '44800.00',
                total_cost: '25000.00',
                total_gross_profit: '15000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM agg') && sql.includes('ORDER BY total_sales DESC')) {
          return {
            rows: [
              {
                product_id: 1,
                product_code: 'PF-SAR-001',
                product_name: 'Kanchipuram Silk Saree',
                category_id: 1,
                category_name: 'Sarees',
                brand_id: 2,
                brand_name: 'Pothys',
                invoice_count: 8,
                quantity_sold: '10.000',
                returned_quantity: '1.000',
                net_quantity: '9.000',
                gross_amount: '45000.00',
                discount_amount: '200.00',
                taxable_amount: '40000.00',
                tax_amount: '4800.00',
                total_sales: '44800.00',
                returned_amount: '4480.00',
                cost_amount: '25000.00',
                gross_profit: '15000.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY c.id')) {
          return {
            rows: [
              {
                category_id: 1,
                category_code: 'SAREES',
                category_name: 'Sarees',
                product_count: 5,
                invoice_count: 12,
                quantity_sold: '20.000',
                discount_amount: '500.00',
                taxable_amount: '80000.00',
                tax_amount: '9600.00',
                total_sales: '89600.00',
                cost_amount: '50000.00',
                gross_profit: '30000.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY br.id')) {
          return {
            rows: [
              {
                brand_id: 2,
                brand_code: 'POTHYS',
                brand_name: 'Pothys',
                product_count: 3,
                invoice_count: 9,
                quantity_sold: '12.000',
                discount_amount: '0.00',
                taxable_amount: '60000.00',
                tax_amount: '7200.00',
                total_sales: '67200.00',
                cost_amount: '38000.00',
                gross_profit: '22000.00',
              },
            ],
          };
        }
        if (sql.includes('LEFT JOIN users u')) {
          return {
            rows: [
              {
                user_id: 2,
                employee_id: 1,
                employee_code: 'EMP-001',
                employee_name: 'Anitha Devi',
                username: 'cashier1',
                invoice_count: 10,
                total_quantity: '25.000',
                discount_amount: '1000.00',
                taxable_amount: '44642.86',
                tax_amount: '5357.14',
                total_sales: '50000.00',
                paid_amount: '50000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              payment_method_id: 1,
              method_code: 'UPI',
              method_name: 'UPI Payment',
              method_type: 'upi',
              transaction_count: 20,
              collected_amount: '60000.00',
              refund_count: 1,
              refunded_amount: '2000.00',
              net_amount: '58000.00',
            },
          ],
        };
      });

      const byProd = await salesService.getSalesByProductReport({ company_id: 1 }, superAdminUser);
      expect(byProd.items[0].share_percentage).toBe(100);
      expect(byProd.items[0].gross_profit).toBe(15000);

      const byCat = await salesService.getSalesByCategoryReport({ company_id: 1 }, superAdminUser);
      expect(byCat.items[0].category_name).toBe('Sarees');

      const byBrand = await salesService.getSalesByBrandReport({ company_id: 1 }, superAdminUser);
      expect(byBrand.items[0].brand_name).toBe('Pothys');

      const byEmp = await salesService.getSalesByEmployeeReport({ company_id: 1 }, superAdminUser);
      expect(byEmp.items[0].average_bill_value).toBe(5000);

      const byPay = await salesService.getSalesByPaymentMethodReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(byPay.summary.total_net_amount).toBe(58000);
    });
  });

  describe('2. Purchase Reports (4 endpoints)', () => {
    it('should generate summary, supplier, product, and returns purchase reports', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS total_po_count')) {
          return {
            rows: [
              {
                total_po_count: 4,
                total_po_amount: '150000.00',
                grn_count: 3,
                total_invoices: 3,
                subtotal: '100000.00',
                discount_amount: '2000.00',
                taxable_amount: '98000.00',
                tax_amount: '11760.00',
                freight_and_charges: '1000.00',
                gross_purchases: '110760.00',
                returns_amount: '5760.00',
                total_paid: '75000.00',
              },
            ],
          };
        }
        if (sql.includes('pi.invoice_date AS report_date')) {
          return {
            rows: [
              {
                report_date: '2026-12-10',
                invoice_count: 2,
                taxable_amount: '60000.00',
                tax_amount: '7200.00',
                gross_purchases: '67200.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_suppliers')) {
          return {
            rows: [
              {
                total_suppliers: 1,
                total_gross_purchases: '110760.00',
                total_returns_amount: '5760.00',
                total_net_purchases: '105000.00',
                total_paid_amount: '75000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM combined')) {
          return {
            rows: [
              {
                supplier_id: 1,
                supplier_code: 'SUP-0001',
                supplier_name: 'Sri Lakshmi Textile Traders',
                gstin: '33AAACS1234A1Z5',
                invoice_count: 3,
                subtotal: '100000.00',
                discount_amount: '2000.00',
                taxable_amount: '98000.00',
                tax_amount: '11760.00',
                gross_purchases: '110760.00',
                return_count: 1,
                returns_amount: '5760.00',
                net_purchases: '105000.00',
                paid_amount: '75000.00',
                last_purchase_date: '2026-12-10',
              },
            ],
          };
        }
        if (sql.includes('AS total_products')) {
          return {
            rows: [
              {
                total_products: 1,
                total_quantity: '40.000',
                total_taxable: '98000.00',
                total_tax: '11760.00',
                total_amount: '109760.00',
              },
            ],
          };
        }
        if (sql.includes('SELECT * FROM agg')) {
          return {
            rows: [
              {
                product_id: 1,
                product_code: 'PF-SAR-001',
                product_name: 'Kanchipuram Silk Saree',
                category_name: 'Sarees',
                brand_name: 'Pothys',
                unit_code: 'PCS',
                invoice_count: 2,
                quantity_purchased: '40.000',
                average_unit_cost: '2450.00',
                discount_amount: '2000.00',
                taxable_amount: '98000.00',
                tax_amount: '11760.00',
                total_amount: '109760.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_returns')) {
          return {
            rows: [
              {
                total_returns: 1,
                total_subtotal: '5000.00',
                total_tax_amount: '760.00',
                total_returns_amount: '5760.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              id: 1,
              return_number: 'PR-2026-0001',
              supplier_credit_note_number: 'CN-901',
              return_date: '2026-12-12',
              branch_name: 'Main Branch',
              supplier_id: 1,
              supplier_code: 'SUP-0001',
              supplier_name: 'Sri Lakshmi Textile Traders',
              purchase_invoice_id: 1,
              invoice_number: 'PINV-001',
              supplier_invoice_number: 'SL-882',
              settlement_type: 'supplier_credit',
              status: 'posted',
              reason: 'Weave defect',
              item_count: 1,
              returned_quantity: '2.000',
              subtotal: '5000.00',
              tax_amount: '760.00',
              grand_total: '5760.00',
            },
          ],
        };
      });

      const summary = await purchaseService.getPurchaseSummaryReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(summary.summary.net_purchases).toBe(105000);
      expect(summary.summary.outstanding_payable).toBe(30000);

      const bySup = await purchaseService.getPurchaseBySupplierReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(bySup.items[0].share_percentage).toBe(100);

      const byProd = await purchaseService.getPurchaseByProductReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(byProd.items[0].quantity_purchased).toBe(40);

      const ret = await purchaseService.getPurchaseReturnsReport(
        { company_id: 1, status: 'posted' },
        superAdminUser
      );
      expect(ret.summary.total_returns_amount).toBe(5760);
    });
  });

  describe('3. Inventory Reports (7 endpoints)', () => {
    it('should handle current, movement, valuation, low, dead, fast, and slow stock reports', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS total_records')) {
          return {
            rows: [
              {
                total_records: 1,
                total_on_hand: '50.000',
                total_reserved: '5.000',
                total_available: '45.000',
                total_stock_value: '25000.00',
              },
            ],
          };
        }
        if (sql.includes('sb.id AS stock_balance_id')) {
          return {
            rows: [
              {
                stock_balance_id: 1,
                stock_location_id: 1,
                location_code: 'SHOP-1',
                location_name: 'Main Shop Floor',
                location_type: 'shop_floor',
                branch_id: 1,
                branch_name: 'Main Branch',
                product_id: 3,
                product_code: 'PF-MEN-001',
                product_name: "Men's Cotton Formal Shirt",
                variant_id: 101,
                variant_code: 'PF-MEN-001-BLU',
                variant_name: 'Blue / Cotton',
                sku: 'PF-MEN-001-BLU-M',
                category_name: 'Men',
                brand_name: 'Raymond',
                quantity_on_hand: '50.000',
                quantity_reserved: '5.000',
                available_quantity: '45.000',
                average_cost: '500.00',
                stock_value: '25000.00',
                updated_at: new Date('2026-12-17T10:00:00Z'),
              },
            ],
          };
        }
        if (sql.includes('AS total_movements')) {
          return {
            rows: [
              {
                total_movements: 1,
                total_quantity_in: '20.000',
                total_quantity_out: '0.000',
                net_quantity_change: '20.000',
                total_in_value: '10000.00',
                total_out_value: '0.00',
              },
            ],
          };
        }
        if (sql.includes('GROUP BY sm.movement_type')) {
          return {
            rows: [
              {
                movement_type: 'purchase_receipt',
                count: 1,
                quantity_in: '20.000',
                quantity_out: '0.000',
              },
            ],
          };
        }
        if (sql.includes('ORDER BY sm.movement_date DESC')) {
          return {
            rows: [
              {
                id: 10,
                movement_number: 'MOV-0010',
                movement_date: new Date('2026-12-15T09:00:00Z'),
                movement_type: 'purchase_receipt',
                branch_name: 'Main Branch',
                location_name: 'Main Shop Floor',
                product_id: 3,
                product_code: 'PF-MEN-001',
                product_name: "Men's Cotton Formal Shirt",
                variant_id: 101,
                variant_name: 'Blue',
                quantity_in: '20.000',
                quantity_out: '0.000',
                unit_cost: '500.00',
                balance_after: '50.000',
                source_type: 'GRN',
                source_id: 1,
                remarks: 'Initial GRN',
              },
            ],
          };
        }
        if (sql.includes('AS total_groups')) {
          return {
            rows: [
              {
                total_groups: 1,
                total_on_hand: '50.000',
                total_reserved: '5.000',
                total_available: '45.000',
                total_cost_value: '25000.00',
                total_retail_value: '39950.00',
              },
            ],
          };
        }
        if (sql.includes('SELECT * FROM grouped')) {
          return {
            rows: [
              {
                group_id: 1,
                group_code: 'MEN',
                group_name: 'Men',
                variant_count: 3,
                quantity_on_hand: '50.000',
                quantity_reserved: '5.000',
                available_quantity: '45.000',
                cost_value: '25000.00',
                retail_value: '39950.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_low_stock_variants')) {
          return {
            rows: [{ total_low_stock_variants: 2, out_of_stock_count: 1, low_stock_count: 1 }],
          };
        }
        if (sql.includes('SELECT * FROM agg')) {
          return {
            rows: [
              {
                product_id: 4,
                product_code: 'PF-WOM-001',
                product_name: 'Anarkali Kurti',
                variant_id: 104,
                variant_code: 'RED-M',
                variant_name: 'Red / M',
                category_name: 'Women',
                brand_name: 'Aurelia',
                quantity_on_hand: '0.000',
                quantity_reserved: '0.000',
                available_quantity: '0.000',
                average_cost: '550.00',
              },
              {
                product_id: 5,
                product_code: 'PF-DUP-001',
                product_name: 'Chiffon Dupatta',
                variant_id: 107,
                variant_code: 'PNK',
                variant_name: 'Pink',
                category_name: 'Dupattas',
                brand_name: 'Aadhya',
                quantity_on_hand: '2.000',
                quantity_reserved: '0.000',
                available_quantity: '2.000',
                average_cost: '180.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_dead_variants')) {
          return {
            rows: [
              {
                total_dead_variants: 1,
                total_dead_quantity: '15.000',
                total_tied_up_capital: '4500.00',
              },
            ],
          };
        }
        if (sql.includes('SELECT * FROM dead_rows')) {
          return {
            rows: [
              {
                product_id: 6,
                product_code: 'PF-FOO-001',
                product_name: 'Casual Sandal',
                variant_id: 108,
                variant_code: 'TAN',
                variant_name: 'Tan',
                category_name: 'Footwear',
                brand_name: 'Metro',
                quantity_on_hand: '15.000',
                available_quantity: '15.000',
                average_cost: '300.00',
                tied_up_capital: '4500.00',
                last_sale_date: null,
              },
            ],
          };
        }
        if (sql.includes('AS total_stock_value')) {
          return {
            rows: [
              {
                total_products: 1,
                total_quantity_sold: '60.000',
                total_revenue: '48000.00',
                total_stock_value: '12000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              product_id: 3,
              product_code: 'PF-MEN-001',
              product_name: "Men's Shirt",
              category_name: 'Men',
              brand_name: 'Raymond',
              invoice_count: 25,
              quantity_sold: '60.000',
              total_revenue: '48000.00',
              current_on_hand: '30.000',
              current_available: '30.000',
              current_stock_value: '12000.00',
            },
          ],
        };
      });

      const current = await inventoryService.getCurrentStockReport({ company_id: 1 }, superAdminUser);
      expect(current.summary.total_stock_value).toBe(25000);

      const movement = await inventoryService.getStockMovementReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(movement.summary.net_quantity_change).toBe(20);

      const val = await inventoryService.getStockValuationReport(
        { company_id: 1, group_by: 'category' },
        superAdminUser
      );
      expect(val.summary.potential_margin).toBe(14950);

      const low = await inventoryService.getLowStockReport(
        { company_id: 1, threshold: 10 },
        superAdminUser
      );
      expect(low.items[0].stock_status).toBe('out_of_stock');
      expect(low.items[1].stock_status).toBe('critical');

      const dead = await inventoryService.getDeadStockReport(
        { company_id: 1, dead_days: 90 },
        superAdminUser
      );
      expect(dead.summary.total_tied_up_capital).toBe(4500);

      const fast = await inventoryService.getFastMovingReport(
        { company_id: 1, days: 30 },
        superAdminUser
      );
      expect(fast.items[0].velocity_per_day).toBe(2);
      expect(fast.items[0].estimated_days_of_stock).toBe(15);

      const slow = await inventoryService.getSlowMovingReport(
        { company_id: 1, days: 30, slow_threshold: 5 },
        superAdminUser
      );
      expect(slow.summary.mode).toBe('slow');
    });
  });

  describe('4 & 5. Customer & Supplier Reports (6 endpoints + 404 handling)', () => {
    it('should generate customer sales, due, statement, and 404 on unknown customer', async () => {
      activeMockPool = createMockPool((sql, params) => {
        if (sql.includes('FROM customers WHERE id = $1')) {
          if (params[0] === 999) return { rows: [] };
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                customer_code: 'CUST-001',
                display_name: 'Meenakshi Silk Emporium',
                phone: '9876543210',
                email: 'accounts@meenakshi.in',
                credit_limit: '50000.00',
                credit_days: 30,
              },
            ],
          };
        }
        if (sql.includes('AS opening_balance')) {
          return { rows: [{ opening_balance: '5000.00' }] };
        }
        if (sql.includes('running_balance')) {
          return {
            rows: [
              {
                id: 11,
                transaction_no: 'CT-001',
                transaction_date: new Date('2026-12-10T10:00:00Z'),
                transaction_type: 'invoice',
                reference_type: 'SALE',
                reference_id: 101,
                reference_no: 'INV-101',
                debit_amount: '15000.00',
                credit_amount: '0.00',
                running_balance: '20000.00',
                description: 'Wholesale saree bill',
              },
            ],
          };
        }
        if (sql.includes('AS total_receivable')) {
          return {
            rows: [
              {
                total_customers: 1,
                total_debits: '75000.00',
                total_credits: '15000.00',
                total_receivable: '60000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM balances')) {
          return {
            rows: [
              {
                customer_id: 1,
                customer_code: 'CUST-001',
                display_name: 'Meenakshi Silk Emporium',
                customer_type: 'business',
                phone: '9876543210',
                group_name: 'Wholesale',
                status: 'active',
                credit_limit: '50000.00',
                credit_days: 30,
                total_debits: '75000.00',
                total_credits: '15000.00',
                balance_due: '60000.00',
                last_transaction_date: new Date('2026-12-10T10:00:00Z'),
              },
            ],
          };
        }
        if (sql.includes('AS total_net_sales')) {
          return {
            rows: [
              {
                total_customers: 1,
                total_invoices: 5,
                total_gross_sales: '50000.00',
                total_returns_amount: '2000.00',
                total_net_sales: '48000.00',
                total_due_amount: '10000.00',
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
              invoice_count: 5,
              total_quantity: '25.000',
              gross_sales: '50000.00',
              return_count: 1,
              returns_amount: '2000.00',
              net_sales: '48000.00',
              paid_amount: '40000.00',
              due_amount: '10000.00',
              last_sale_date: '2026-12-15',
            },
          ],
        };
      });

      const custSales = await customerService.getCustomerSalesReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(custSales.items[0].average_bill_value).toBe(10000);

      const custDue = await customerService.getCustomerDueReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(custDue.items[0].over_credit_limit).toBe(true);

      const stmt = await customerService.getCustomerStatementsReport(
        { company_id: 1, customer_id: 1 },
        superAdminUser
      );
      expect(stmt.summary.opening_balance).toBe(5000);
      expect(stmt.summary.closing_balance).toBe(20000);

      await expect(
        customerService.getCustomerStatementsReport(
          { company_id: 1, customer_id: 999 },
          superAdminUser
        )
      ).rejects.toThrow(NotFoundError);
    });

    it('should generate supplier purchases, due, statement, and 404 on unknown supplier', async () => {
      activeMockPool = createMockPool((sql, params) => {
        if (sql.includes('FROM suppliers WHERE id = $1')) {
          if (params[0] === 999) return { rows: [] };
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                supplier_code: 'SUP-0001',
                supplier_name: 'Sri Lakshmi Textile Traders',
                gstin: '33AAACS1234A1Z5',
                phone: '9876543210',
                email: 'sales@lakshmi.in',
                credit_limit: '100000.00',
                credit_days: 30,
              },
            ],
          };
        }
        if (sql.includes('AS opening_balance')) {
          return { rows: [{ opening_balance: '10000.00' }] };
        }
        if (sql.includes('running_balance')) {
          return {
            rows: [
              {
                id: 21,
                transaction_no: 'ST-001',
                transaction_date: '2026-12-11',
                transaction_type: 'purchase_invoice',
                reference_type: 'PURCHASE_INVOICE',
                reference_id: 50,
                reference_no: 'PINV-050',
                debit_amount: '0.00',
                credit_amount: '40000.00',
                running_balance: '50000.00',
                description: 'Silk lot purchase',
              },
            ],
          };
        }
        if (sql.includes('AS total_payable')) {
          return {
            rows: [
              {
                total_suppliers: 1,
                total_billed: '90000.00',
                total_settled: '40000.00',
                total_payable: '50000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM balances')) {
          return {
            rows: [
              {
                supplier_id: 1,
                supplier_code: 'SUP-0001',
                supplier_name: 'Sri Lakshmi Textile Traders',
                supplier_type: 'business',
                phone: '9876543210',
                gstin: '33AAACS1234A1Z5',
                group_name: 'Textile Wholesalers',
                status: 'active',
                credit_limit: '100000.00',
                credit_days: 30,
                total_credits: '90000.00',
                total_debits: '40000.00',
                balance_payable: '50000.00',
                last_transaction_date: '2026-12-11',
              },
            ],
          };
        }
        if (sql.includes('AS total_net_purchases')) {
          return {
            rows: [
              {
                total_suppliers: 1,
                total_invoices: 3,
                total_gross_purchases: '95000.00',
                total_returns_amount: '5000.00',
                total_net_purchases: '90000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              supplier_id: 1,
              supplier_code: 'SUP-0001',
              supplier_name: 'Sri Lakshmi Textile Traders',
              group_name: 'Textile Wholesalers',
              gstin: '33AAACS1234A1Z5',
              phone: '9876543210',
              po_count: 3,
              invoice_count: 3,
              taxable_amount: '84821.43',
              tax_amount: '10178.57',
              gross_purchases: '95000.00',
              return_count: 1,
              returns_amount: '5000.00',
              net_purchases: '90000.00',
              last_purchase_date: '2026-12-11',
            },
          ],
        };
      });

      const supPur = await supplierService.getSupplierPurchasesReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(supPur.summary.total_net_purchases).toBe(90000);

      const supDue = await supplierService.getSupplierDueReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(supDue.items[0].balance_payable).toBe(50000);

      const supStmt = await supplierService.getSupplierStatementsReport(
        { company_id: 1, supplier_id: 1 },
        superAdminUser
      );
      expect(supStmt.summary.closing_balance).toBe(50000);

      await expect(
        supplierService.getSupplierStatementsReport(
          { company_id: 1, supplier_id: 999 },
          superAdminUser
        )
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('6 & 7. Finance & Tax Reports (9 endpoints)', () => {
    it('should generate income, expense, cash, bank, and P&L reports accurately', async () => {
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS gross_sales_billed')) {
          return {
            rows: [
              {
                gross_sales_billed: '100000.00',
                taxable_sales_revenue: '89285.71',
                sales_returns_amount: '5000.00',
                pos_payment_collections: '85000.00',
                customer_receipt_collections: '12000.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_cash_bank_inflow') || sql.includes('AS immediate_collections')) {
          return {
            rows: [
              {
                report_date: '2026-12-17',
                sales_billed: '50000.00',
                immediate_collections: '45000.00',
                credit_collections: '5000.00',
                returns_amount: '2000.00',
                total_cash_bank_inflow: '50000.00',
              },
            ],
          };
        }
        if (sql.includes('AS total_purchases_billed')) {
          return {
            rows: [
              {
                total_purchases_billed: '60000.00',
                purchase_freight_and_charges: '1500.00',
                purchase_returns_credit: '4000.00',
                supplier_payments_disbursed: '45000.00',
              },
            ],
          };
        }
        if (sql.includes('AS active_salaried_employees')) {
          return {
            rows: [
              {
                active_salaried_employees: 5,
                active_monthly_payroll_gross: '75000.00',
                active_monthly_payroll_net: '72000.00',
              },
            ],
          };
        }
        if (sql.includes('WITH expense_rows AS')) {
          return {
            rows: [
              {
                expense_date: '2026-12-15',
                category: 'SUPPLIER_PAYMENT',
                reference_no: 'PP-001',
                payment_method: 'bank_transfer',
                party_name: 'Sri Lakshmi Textile Traders',
                amount: '45000.00',
                description: 'Supplier bill settlement',
              },
            ],
          };
        }
        if (sql.includes('AS cash_sales_inflow')) {
          return {
            rows: [
              {
                cash_sales_inflow: '30000.00',
                cash_receipts_inflow: '5000.00',
                cash_refunds_outflow: '1000.00',
                cash_supplier_outflow: '2000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM pos_register_sessions prs')) {
          return {
            rows: [
              {
                id: 1,
                session_number: 'SES-2026-0001',
                register_code: 'POS-01',
                register_name: 'Main Counter',
                branch_name: 'Main Branch',
                cashier_username: 'cashier1',
                opened_at: new Date('2026-12-17T04:00:00Z'),
                closed_at: new Date('2026-12-17T14:00:00Z'),
                opening_cash: '5000.00',
                expected_cash: '35000.00',
                actual_cash: '35000.00',
                cash_difference: '0.00',
                status: 'closed',
              },
            ],
          };
        }
        if (sql.includes('WITH cash_txns AS')) {
          return {
            rows: [
              {
                txn_date: new Date('2026-12-17T09:00:00Z'),
                direction: 'INFLOW',
                source_type: 'POS_SALE',
                reference_no: 'PAY-001',
                amount: '30000.00',
                notes: 'Cash billing',
              },
            ],
          };
        }
        if (sql.includes('FROM company_banks cb')) {
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                account_name: 'Pooja Fashion Current A/C',
                account_number: '1234567890',
                account_type: 'current',
                branch_name: 'Tiruppur',
                ifsc_code: 'HDFC0001234',
                opening_balance: '100000.00',
                current_balance: '245000.00',
                is_primary: true,
                bank_name: 'HDFC Bank',
                bank_code: 'HDFC',
              },
            ],
          };
        }
        if (sql.includes('AS bank_sales_inflow')) {
          return {
            rows: [
              {
                bank_sales_inflow: '55000.00',
                bank_receipts_inflow: '7000.00',
                bank_refunds_outflow: '0.00',
                bank_supplier_outflow: '43000.00',
              },
            ],
          };
        }
        if (sql.includes('WITH bank_txns AS')) {
          return {
            rows: [
              {
                txn_date: new Date('2026-12-17T10:00:00Z'),
                direction: 'INFLOW',
                source_type: 'POS_SALE',
                payment_method: 'upi',
                reference_no: 'PAY-002',
                bank_reference: 'UTR12345',
                bank_account_name: null,
                amount: '55000.00',
              },
            ],
          };
        }
        if (sql.includes('AS sales_taxable')) {
          return {
            rows: [
              {
                gross_sales: '112000.00',
                sales_discounts: '2000.00',
                sales_tax: '12000.00',
                sales_taxable: '100000.00',
                returns_taxable: '5000.00',
                gross_cogs: '60000.00',
                returned_cogs: '3000.00',
                freight_and_other_charges: '2000.00',
                purchases_taxable: '70000.00',
                purchase_returns_taxable: '4000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              month_key: '2026-12',
              invoice_count: 35,
              net_sales_revenue: '95000.00',
              cogs_amount: '57000.00',
              gross_profit: '38000.00',
            },
          ],
        };
      });

      const income = await financeService.getIncomeReport({ company_id: 1 }, superAdminUser);
      expect(income.summary.total_collections).toBe(97000);
      expect(income.summary.net_cash_collected).toBe(92000);

      const expense = await financeService.getExpenseReport({ company_id: 1 }, superAdminUser);
      expect(expense.summary.net_purchases_cost).toBe(56000);
      expect(expense.summary.total_recorded_outflows).toBe(117000);

      const cash = await financeService.getCashReport({ company_id: 1 }, superAdminUser);
      expect(cash.summary.net_cash_flow).toBe(32000);
      expect(cash.register_sessions).toHaveLength(1);

      const bank = await financeService.getBankReport(
        { company_id: 1, bank_account_id: 1 },
        superAdminUser
      );
      expect(bank.summary.total_current_bank_balance).toBe(245000);
      expect(bank.summary.net_bank_flow).toBe(19000);

      const pl = await financeService.getProfitAndLossReport({ company_id: 1 }, superAdminUser);
      expect(pl.summary.net_sales_revenue).toBe(95000);
      expect(pl.summary.net_cogs).toBe(57000);
      expect(pl.summary.gross_profit).toBe(38000);
      expect(pl.summary.gross_margin_percentage).toBe(40);
      expect(pl.summary.net_profit).toBe(36000);
    });

    it('should generate tax summary (payable vs ITC carryforward), GST sales/purchases, and tax collection', async () => {
      let summaryMode = 'payable';
      activeMockPool = createMockPool((sql) => {
        if (sql.includes('AS output_cgst')) {
          if (summaryMode === 'carryforward') {
            return {
              rows: [
                {
                  sales_invoice_count: 5,
                  output_taxable_amount: '10000.00',
                  output_cgst: '600.00',
                  output_sgst: '600.00',
                  output_igst: '0.00',
                  output_cess: '0.00',
                  sales_return_tax: '0.00',
                  purchase_invoice_count: 4,
                  input_taxable_amount: '50000.00',
                  input_cgst: '3000.00',
                  input_sgst: '3000.00',
                  input_igst: '0.00',
                  input_cess: '0.00',
                  purchase_return_tax: '0.00',
                },
              ],
            };
          }
          return {
            rows: [
              {
                sales_invoice_count: 10,
                output_taxable_amount: '100000.00',
                output_cgst: '6000.00',
                output_sgst: '6000.00',
                output_igst: '0.00',
                output_cess: '0.00',
                sales_return_tax: '1000.00',
                purchase_invoice_count: 3,
                input_taxable_amount: '50000.00',
                input_cgst: '3000.00',
                input_sgst: '3000.00',
                input_igst: '0.00',
                input_cess: '0.00',
                purchase_return_tax: '500.00',
              },
            ],
          };
        }
        if (sql.includes('AS gst_rate')) {
          return {
            rows: [
              {
                gst_rate: 12,
                line_count: 20,
                taxable_amount: '100000.00',
                cgst_amount: '6000.00',
                sgst_amount: '6000.00',
                igst_amount: '0.00',
                total_tax: '12000.00',
              },
            ],
          };
        }
        if (sql.includes('AS b2b_count')) {
          return {
            rows: [
              {
                total_invoices: 1,
                b2b_count: 1,
                b2c_count: 0,
                total_taxable: '50000.00',
                total_cgst: '3000.00',
                total_sgst: '3000.00',
                total_igst: '0.00',
                total_cess: '0.00',
                total_tax: '6000.00',
                total_invoice_value: '56000.00',
              },
            ],
          };
        }
        if (sql.includes('FROM gst_sales')) {
          return {
            rows: [
              {
                id: 1,
                sale_number: 'SALE-001',
                invoice_number: 'INV-001',
                sale_type: 'invoice',
                sale_date: new Date('2026-12-17T08:00:00Z'),
                status: 'posted',
                branch_name: 'Main Branch',
                customer_id: 1,
                customer_name: 'Meenakshi Silk Emporium',
                customer_gstin: '33AAACM1234A1Z9',
                gst_registration_type: 'regular',
                supply_type: 'B2B',
                taxable_amount: '50000.00',
                cgst_amount: '3000.00',
                sgst_amount: '3000.00',
                igst_amount: '0.00',
                cess_amount: '0.00',
                total_tax: '6000.00',
                grand_total: '56000.00',
              },
            ],
          };
        }
        if (sql.includes('AS registered_supplier_count')) {
          return {
            rows: [
              {
                total_invoices: 1,
                registered_supplier_count: 1,
                total_taxable: '40000.00',
                total_cgst: '2400.00',
                total_sgst: '2400.00',
                total_igst: '0.00',
                total_cess: '0.00',
                total_input_tax: '4800.00',
                total_invoice_value: '44800.00',
              },
            ],
          };
        }
        if (sql.includes('FROM gst_pur')) {
          return {
            rows: [
              {
                id: 1,
                invoice_number: 'PINV-001',
                supplier_invoice_number: 'SL-882',
                invoice_date: '2026-12-10',
                status: 'posted',
                branch_name: 'Main Branch',
                supplier_id: 1,
                supplier_code: 'SUP-0001',
                supplier_name: 'Sri Lakshmi Textile Traders',
                supplier_gstin: '33AAACS1234A1Z5',
                gst_registration_type: 'regular',
                taxable_amount: '40000.00',
                cgst_amount: '2400.00',
                sgst_amount: '2400.00',
                igst_amount: '0.00',
                cess_amount: '0.00',
                total_tax: '4800.00',
                grand_total: '44800.00',
              },
            ],
          };
        }
        if (sql.includes('AS tax_collected')) {
          return {
            rows: [
              {
                tax_rate: '12.0000',
                cgst_rate: '6.0000',
                sgst_rate: '6.0000',
                igst_rate: '0.0000',
                invoice_count: 10,
                total_quantity: '25.000',
                taxable_amount: '100000.00',
                cgst_amount: '6000.00',
                sgst_amount: '6000.00',
                igst_amount: '0.00',
                tax_collected: '12000.00',
              },
            ],
          };
        }
        return {
          rows: [
            {
              report_date: '2026-12-17',
              taxable_sales: '100000.00',
              cgst_collected: '6000.00',
              sgst_collected: '6000.00',
              igst_collected: '0.00',
              cess_collected: '0.00',
              gross_tax_collected: '12000.00',
              tax_reversed: '1000.00',
              net_tax_collected: '11000.00',
            },
          ],
        };
      });

      const payableSummary = await taxService.getTaxSummaryReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(payableSummary.summary.net_output_tax).toBe(11000);
      expect(payableSummary.summary.net_input_credit).toBe(5500);
      expect(payableSummary.summary.net_gst_payable).toBe(5500);
      expect(payableSummary.summary.tax_position).toBe('PAYABLE');

      summaryMode = 'carryforward';
      const itcSummary = await taxService.getTaxSummaryReport({ company_id: 1 }, superAdminUser);
      expect(itcSummary.summary.net_gst_payable).toBe(-4800);
      expect(itcSummary.summary.tax_position).toBe('INPUT_CREDIT_CARRYFORWARD');

      const gstSales = await taxService.getGstSalesReport(
        { company_id: 1, supply_type: 'B2B' },
        superAdminUser
      );
      expect(gstSales.summary.b2b_count).toBe(1);

      const gstPurchases = await taxService.getGstPurchasesReport(
        { company_id: 1, supply_type: 'all' },
        superAdminUser
      );
      expect(gstPurchases.summary.total_input_tax).toBe(4800);

      const collection = await taxService.getTaxCollectionReport(
        { company_id: 1 },
        superAdminUser
      );
      expect(collection.summary.total_tax_collected).toBe(12000);
      expect(collection.daily_collection[0].net_tax_collected).toBe(11000);
    });
  });

  describe('Catalog, RBAC Permissions, API Detector & 1:1 Postman/Swagger Parity', () => {
    it('should match REPORT_CATALOG & DEFAULT_MODULE_CATALOG and detect all report API contexts', () => {
      const totalCatalogEndpoints = REPORT_CATALOG.reduce(
        (sum, group) => sum + (group.children?.length || 0),
        0
      );
      expect(REPORT_CATALOG).toHaveLength(7);
      expect(totalCatalogEndpoints).toBe(33);

      const repGroup = DEFAULT_MODULE_CATALOG.find((m) => m.code === 'REPORTS');
      expect(repGroup).toBeDefined();
      expect(repGroup.children).toHaveLength(7);

      expect(detectApiContext({ method: 'GET', originalUrl: '/api/reports/catalog' }).category).toBe(
        'REPORTS HUB'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/sales/daily' }).category
      ).toBe('SALES REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/v1/reports/purchases/summary' })
          .category
      ).toBe('PURCHASE REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/inventory/valuation' })
          .category
      ).toBe('INVENTORY REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/customers/due' }).category
      ).toBe('CUSTOMER REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/suppliers/statements' })
          .category
      ).toBe('SUPPLIER REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/finance/pl' }).category
      ).toBe('FINANCE REPORTS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/reports/tax/gst-sales' }).category
      ).toBe('TAX REPORTS');
    });

    it('should preserve exact 1:1 parity across Express routes, REPORT_CATALOG, Postman collection, and Swagger', () => {
      const mountedSubRouters = [
        { prefix: '/api/reports', router: reportsRoutes },
        { prefix: '/api/reports/sales', router: salesReportRoutes },
        { prefix: '/api/reports/purchases', router: purchaseReportRoutes },
        { prefix: '/api/reports/inventory', router: inventoryReportRoutes },
        { prefix: '/api/reports/customers', router: customerReportRoutes },
        { prefix: '/api/reports/suppliers', router: supplierReportRoutes },
        { prefix: '/api/reports/finance', router: financeReportRoutes },
        { prefix: '/api/reports/tax', router: taxReportRoutes },
      ];

      const expressRoutes = new Set();
      for (const { prefix, router } of mountedSubRouters) {
        for (const layer of router.stack) {
          if (!layer.route) continue;
          const cleanPath = `${prefix}${layer.route.path}`;
          for (const method of Object.keys(layer.route.methods)) {
            expressRoutes.add(`${method.toUpperCase()} ${cleanPath}`);
          }
        }
      }
      expect(expressRoutes.size).toBe(34);

      const postmanPath = path.resolve('src/modules/reports/postman/reports.postman_collection.json');
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));
      const postmanRoutes = new Set();
      const walkPostman = (items = []) => {
        for (const entry of items) {
          if (Array.isArray(entry.item)) {
            walkPostman(entry.item);
          } else if (entry.request) {
            const rawUrl = entry.request.url?.raw || '';
            const cleaned = rawUrl.replace('{{base_url}}', '').split('?')[0];
            if (cleaned.startsWith('/api/reports')) {
              postmanRoutes.add(`${entry.request.method.toUpperCase()} ${cleaned}`);
            }
          }
        }
      };
      walkPostman(collection.item);

      const missingFromPostman = [...expressRoutes].filter((r) => !postmanRoutes.has(r));
      const extraInPostman = [...postmanRoutes].filter((r) => !expressRoutes.has(r));
      expect(missingFromPostman).toEqual([]);
      expect(extraInPostman).toEqual([]);

      const swaggerRoutes = new Set(
        Object.keys(swaggerSpec.paths || {})
          .filter((p) => p.startsWith('/reports'))
          .map((p) => `GET /api${p}`)
      );
      const missingFromSwagger = [...expressRoutes].filter((r) => !swaggerRoutes.has(r));
      expect(missingFromSwagger).toEqual([]);

      const catalogRoutes = new Set(
        REPORT_CATALOG.flatMap((g) => g.children.map((c) => `GET /api${c.to}`))
      );
      const missingFromCatalog = [...expressRoutes].filter(
        (r) => r !== 'GET /api/reports/catalog' && !catalogRoutes.has(r)
      );
      expect(missingFromCatalog).toEqual([]);
    });
  });
});
