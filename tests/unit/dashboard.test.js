import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import env from '../../src/config/env.js';

import dashboardRoutes from '../../src/modules/dashboard/dashboard.routes.js';
import * as dashboardController from '../../src/modules/dashboard/dashboard.controller.js';
import * as dashboardService from '../../src/modules/dashboard/dashboard.service.js';
import {
  computeGrowthPercentage,
  toDashboardSummaryDTO,
  toDailySalesTrendDTO,
  toMonthlyComparisonDTO,
  toSalesByPaymentMethodDTO,
  toSalesByCategoryDTO,
} from '../../src/modules/dashboard/dashboard.mapper.js';
import {
  dashboardOverviewQuerySchema,
  dailySalesTrendQuerySchema,
  monthlyComparisonQuerySchema,
  categorySalesQuerySchema,
} from '../../src/modules/dashboard/dashboard.validation.js';
import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import BadRequestError from '../../src/shared/errors/BadRequestError.js';

describe('Dashboard Analytics Module - KPIs, Charts, Multi-Tenancy & Parity Tests', () => {
  describe('KPI Summary & Growth Calculations', () => {
    it('should compute accurate growth percentages across positive, negative, and zero baselines', () => {
      expect(computeGrowthPercentage(15000, 10000)).toBe(50);
      expect(computeGrowthPercentage(8000, 10000)).toBe(-20);
      expect(computeGrowthPercentage(5000, 0)).toBe(100);
      expect(computeGrowthPercentage(0, 0)).toBe(0);
    });

    it('should map all 10 requested KPI cards and net figures accurately', () => {
      const dto = toDashboardSummaryDTO(
        {
          today_sales: '25000.00',
          yesterday_sales: '20000.00',
          this_week_sales: '95000.00',
          this_month_sales: '420000.00',
          last_month_sales: '350000.00',
          this_year_sales: '2850000.00',
          total_invoices: 100,
          total_sales_amount: '250000.00',
          pending_sales_invoices: 6,
          pending_sales_amount: '18500.00',
        },
        {
          sales_return_amount: '12500.00',
          today_return_amount: '1050.00',
          this_month_return_amount: '4500.00',
        },
        { held_bills_count: 3 }
      );

      expect(dto.today_sales).toBe(25000);
      expect(dto.yesterday_sales).toBe(20000);
      expect(dto.this_week_sales).toBe(95000);
      expect(dto.this_month_sales).toBe(420000);
      expect(dto.this_year_sales).toBe(2850000);
      expect(dto.sales_growth_percentage).toBe(25);
      expect(dto.monthly_growth_percentage).toBe(20);
      expect(dto.sales_return_amount).toBe(12500);
      expect(dto.net_sales_amount).toBe(237500);
      expect(dto.average_bill_value).toBe(2500);
      expect(dto.total_invoices).toBe(100);
      expect(dto.pending_sales_invoices).toBe(6);
      expect(dto.pending_sales_amount).toBe(18500);
      expect(dto.held_bills_count).toBe(3);

      const zeroDto = toDashboardSummaryDTO({ total_invoices: 0, total_sales_amount: 0 }, {}, {});
      expect(zeroDto.average_bill_value).toBe(0);
    });
  });

  describe('Chart Mappers (Daily, Monthly, Payment Method, Category)', () => {
    it('should map daily sales trend rows including net sales calculation', () => {
      const trend = toDailySalesTrendDTO([
        { sale_day: new Date('2026-12-10T00:00:00Z'), invoice_count: 14, gross_sales: '32000.00', returns_amount: '2000.00' },
        { sale_day: '2026-12-11', invoice_count: 18, gross_sales: '45000.00', returns_amount: '0.00' },
      ]);

      expect(trend).toHaveLength(2);
      expect(trend[0]).toEqual({
        date: '2026-12-10',
        invoice_count: 14,
        gross_sales: 32000,
        returns_amount: 2000,
        net_sales: 30000,
      });
      expect(trend[1].net_sales).toBe(45000);
    });

    it('should fill all 12 calendar months for monthly sales comparison chart', () => {
      const comp = toMonthlyComparisonDTO(
        [
          { month_num: 1, current_year_sales: '120000.00', previous_year_sales: '100000.00', current_invoice_count: 45 },
          { month_num: 12, current_year_sales: '250000.00', previous_year_sales: '200000.00', current_invoice_count: 90 },
        ],
        2026
      );

      expect(comp.year).toBe(2026);
      expect(comp.previous_year).toBe(2025);
      expect(comp.series).toHaveLength(12);
      expect(comp.series[0]).toMatchObject({ month: 1, month_label: 'Jan', growth_percentage: 20 });
      expect(comp.series[5]).toMatchObject({ month: 6, month_label: 'Jun', current_year_sales: 0 });
      expect(comp.total_current_year).toBe(370000);
      expect(comp.total_previous_year).toBe(300000);
    });

    it('should map sales by payment method with accurate percentage share', () => {
      const pm = toSalesByPaymentMethodDTO([
        { payment_method_id: 1, method_code: 'CASH', method_name: 'Cash', method_type: 'cash', transaction_count: 12, total_amount: '40000.00' },
        { payment_method_id: 2, method_code: 'UPI', method_name: 'UPI Payment', method_type: 'upi', transaction_count: 18, total_amount: '60000.00' },
      ]);

      expect(pm.total_collected).toBe(100000);
      expect(pm.breakdown[0].percentage_share).toBe(40);
      expect(pm.breakdown[1].percentage_share).toBe(60);
    });

    it('should map category-wise sales breakdown matching Pooja Fashion categories', () => {
      const cat = toSalesByCategoryDTO([
        { category_id: 2, category_code: 'WOMENS-WEAR', category_name: "Women's Wear", quantity_sold: '150.000', invoice_count: 110, total_sales: '245000.00' },
        { category_id: 3, category_code: 'SAREES', category_name: 'Sarees', quantity_sold: '40.000', invoice_count: 35, total_sales: '185000.00' },
        { category_id: 1, category_code: 'MENS-WEAR', category_name: "Men's Wear", quantity_sold: '90.000', invoice_count: 68, total_sales: '125000.00' },
        { category_id: 4, category_code: 'KIDS-WEAR', category_name: "Kids' Wear", quantity_sold: '85.000', invoice_count: 52, total_sales: '85000.00' },
        { category_id: 5, category_code: 'FOOTWEAR', category_name: 'Footwear', quantity_sold: '50.000', invoice_count: 42, total_sales: '55000.00' },
        { category_id: 6, category_code: 'ACCESSORIES', category_name: 'Accessories', quantity_sold: '120.000', invoice_count: 60, total_sales: '35000.00' },
      ]);

      expect(cat.total_category_sales).toBe(730000);
      expect(cat.categories).toHaveLength(6);
      expect(cat.categories[0]).toMatchObject({
        category_name: "Women's Wear",
        total_sales: 245000,
        percentage_share: 33.56,
      });
    });
  });

  describe('Validation, Security, API Detector & 1:1 Postman Parity', () => {
    it('should validate query parameters and reject invalid dates, timezones, or reversed ranges', async () => {
      expect(dashboardOverviewQuerySchema.safeParse({ days: '30', timezone: 'Asia/Kolkata' }).success).toBe(true);
      expect(dailySalesTrendQuerySchema.safeParse({ days: '400' }).success).toBe(false);
      expect(monthlyComparisonQuerySchema.safeParse({ timezone: 'Asia/Kolkata; DROP TABLE sales' }).success).toBe(false);
      expect(categorySalesQuerySchema.safeParse({ from_date: '2026/12/01' }).success).toBe(false);

      await expect(
        dashboardService.getDashboardSummary(
          { company_id: 1, from_date: '2026-12-15', to_date: '2026-12-01' },
          { id: 1, role: 'SUPERADMIN' }
        )
      ).rejects.toThrow(BadRequestError);
    });

    it('should enforce 401 unauthenticated and 403 cross-company tenant isolation', async () => {
      const createMockRes = () => {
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

      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/dashboard' };
      const unauthRes = createMockRes();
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
        originalUrl: '/api/dashboard/summary?company_id=99',
        query: { company_id: '99' },
      };
      const crossRes = createMockRes();
      await verifyToken(crossReq, crossRes, () => {});
      await dashboardController.getSummary(crossReq, crossRes, (err) => {
        if (err) errorHandler(err, crossReq, crossRes, () => {});
      });
      expect(crossRes.statusCode).toBe(403);
    });

    it('should detect DASHBOARD context in apiDetector and maintain 1:1 Postman route parity', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/dashboard' }).module).toBe('DASHBOARD');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/dashboard/summary' }).module).toBe('DASHBOARD');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/dashboard/charts/sales-by-category' }).module
      ).toBe('DASHBOARD');

      const postmanPath = path.resolve('src/modules/dashboard/postman/dashboard.postman_collection.json');
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));

      const postmanRequests = new Set();
      const walk = (items = []) => {
        for (const entry of items) {
          if (Array.isArray(entry.item)) {
            walk(entry.item);
          } else if (entry.request) {
            const rawUrl = entry.request.url?.raw || '';
            const cleaned = rawUrl.replace('{{base_url}}', '').split('?')[0];
            postmanRequests.add(`${entry.request.method.toUpperCase()} ${cleaned}`);
          }
        }
      };
      walk(collection.item);

      const missing = [];
      for (const layer of dashboardRoutes.stack) {
        if (!layer.route) continue;
        const normalizedRoute = `/api/dashboard${layer.route.path === '/' ? '' : layer.route.path}`;
        for (const method of Object.keys(layer.route.methods)) {
          const key = `${method.toUpperCase()} ${normalizedRoute}`;
          if (!postmanRequests.has(key)) missing.push(key);
        }
      }

      expect(missing).toEqual([]);
    });
  });
});
