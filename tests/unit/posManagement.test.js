import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import env from '../../src/config/env.js';

import posRoutes, {
  posRegisterRoutes,
  posSessionRoutes,
  paymentMethodRoutes,
  saleRoutes,
  salesReturnRoutes,
  salesExchangeRoutes,
} from '../../src/modules/POS/pos.routes.js';

import * as posRegisterController from '../../src/modules/POS/posRegisters/posRegister.controller.js';
import * as saleController from '../../src/modules/POS/sales/sale.controller.js';

import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import BadRequestError from '../../src/shared/errors/BadRequestError.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';

import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  roundQty,
  roundMoney,
  roundRate,
  computeSaleLineAndTotals,
} from '../../src/modules/POS/shared/pos.utils.js';
import { buildSessionSummaryData } from '../../src/modules/POS/posSessions/posSession.service.js';
import { postLockedSaleInTransaction } from '../../src/modules/POS/sales/sale.service.js';
import { postLockedSalesReturnInTransaction } from '../../src/modules/POS/salesReturns/salesReturn.service.js';
import { postLockedExchangeInTransaction } from '../../src/modules/POS/salesExchanges/salesExchange.service.js';
import { seedPOS } from '../../src/database/seeders/pos.seeder.js';

import { toPosRegisterDTO } from '../../src/modules/POS/posRegisters/posRegister.mapper.js';
import { toPosSessionDTO } from '../../src/modules/POS/posSessions/posSession.mapper.js';
import { toPaymentMethodDTO } from '../../src/modules/POS/paymentMethods/paymentMethod.mapper.js';
import { toSaleDTO } from '../../src/modules/POS/sales/sale.mapper.js';
import { toSalesReturnDTO } from '../../src/modules/POS/salesReturns/salesReturn.mapper.js';
import { toSalesExchangeDTO } from '../../src/modules/POS/salesExchanges/salesExchange.mapper.js';

import { createPosRegisterSchema } from '../../src/modules/POS/posRegisters/posRegister.validation.js';
import { openPosSessionSchema, closePosSessionSchema } from '../../src/modules/POS/posSessions/posSession.validation.js';
import { createPaymentMethodSchema } from '../../src/modules/POS/paymentMethods/paymentMethod.validation.js';
import { createSaleSchema } from '../../src/modules/POS/sales/sale.validation.js';
import { createSalesReturnSchema } from '../../src/modules/POS/salesReturns/salesReturn.validation.js';
import { createSalesExchangeSchema } from '../../src/modules/POS/salesExchanges/salesExchange.validation.js';

describe('POS, Billing, Returns & Exchanges Module - Unit, Transactional, Seeder & Parity Tests', () => {
  describe('Shared Multi-Tenancy, Precision & Billing Tax Calculator', () => {
    it('should isolate company access and apply epsilon-safe decimal rounding', () => {
      expect(resolveEffectiveCompanyId({ id: 2, role: 'ADMIN', company_id: 1 }, null)).toBe(1);
      expect(() =>
        resolveEffectiveCompanyId({ id: 2, role: 'ADMIN', company_id: 1 }, 99)
      ).toThrow(ForbiddenError);
      expect(() => assertTenantAccess({ id: 2, role: 'ADMIN', company_id: 1 }, 99)).toThrow(
        ForbiddenError
      );

      expect(roundQty('2.3455')).toBe(2.346);
      expect(roundMoney('142.855')).toBe(142.86);
      expect(roundRate('2.50055')).toBe(2.5006);
    });

    it('should compute accurate GST line & header totals for shirt & saree billing examples', () => {
      const shirtResult = computeSaleLineAndTotals([
        {
          variant_id: 1,
          quantity: 2,
          unit_price: 1000,
          discount_amount: 0,
          cgst_rate: 2.5,
          sgst_rate: 2.5,
        },
      ]);
      expect(shirtResult.items[0].taxable_amount).toBe(2000);
      expect(shirtResult.items[0].cgst_amount).toBe(50);
      expect(shirtResult.items[0].sgst_amount).toBe(50);
      expect(shirtResult.totals.grand_total).toBe(2100);

      const sareeResult = computeSaleLineAndTotals([
        {
          variant_id: 2,
          quantity: 1,
          unit_price: 2857.14,
          discount_amount: 0,
          cgst_rate: 2.5,
          sgst_rate: 2.5,
        },
      ]);
      expect(sareeResult.totals.taxable_amount).toBe(2857.14);
      expect(sareeResult.totals.cgst_amount).toBe(71.43);
      expect(sareeResult.totals.sgst_amount).toBe(71.43);
      expect(sareeResult.totals.grand_total).toBe(3000);

      expect(() =>
        computeSaleLineAndTotals([{ variant_id: 1, quantity: 1, unit_price: 100, discount_amount: 150 }])
      ).toThrow(BadRequestError);
    });

    it('should map all 6 POS module DTOs accurately', () => {
      expect(
        toPosRegisterDTO({
          id: 1,
          company_id: 1,
          branch_id: 1,
          register_code: 'POS-01',
          register_name: 'Main Billing Counter',
          stock_location_id: 1,
          is_active: true,
          is_default: true,
        }).register_code
      ).toBe('POS-01');

      expect(
        toPosSessionDTO({
          id: 2,
          company_id: 1,
          branch_id: 1,
          pos_register_id: 1,
          session_number: 'SES-2026-0001',
          cashier_user_id: 2,
          opening_cash: '5000.00',
          expected_cash: '8000.00',
          actual_cash: '8000.00',
          cash_difference: '0.00',
          status: 'closed',
        }).cash_difference
      ).toBe(0);

      expect(
        toPaymentMethodDTO({
          id: 2,
          company_id: 1,
          method_code: 'UPI',
          method_name: 'UPI Payment',
          method_type: 'upi',
          requires_reference: true,
          is_active: true,
          display_order: 2,
        }).requires_reference
      ).toBe(true);

      const saleDto = toSaleDTO({
        id: 1,
        company_id: 1,
        branch_id: 1,
        stock_location_id: 1,
        sale_number: 'SALE-2026-0001',
        invoice_number: 'INV-2026-0001',
        sale_type: 'pos',
        status: 'posted',
        grand_total: '2100.00',
        paid_amount: '2100.00',
        due_amount: '0.00',
      });
      expect(saleDto.grand_total).toBe(2100);
      expect(saleDto.customer_name_snapshot).toBe('Walk-in Customer');

      expect(
        toSalesReturnDTO({
          id: 1,
          company_id: 1,
          branch_id: 1,
          original_sale_id: 1,
          stock_location_id: 1,
          return_number: 'SRET-2026-0001',
          return_reason: 'wrong_size',
          settlement_type: 'refund',
          status: 'posted',
          grand_total: '1050.00',
        }).grand_total
      ).toBe(1050);

      const exUp = toSalesExchangeDTO({
        id: 1,
        company_id: 1,
        branch_id: 1,
        exchange_number: 'EXC-2026-0001',
        sales_return_id: 2,
        replacement_sale_id: 4,
        returned_amount: '3000.00',
        replacement_amount: '3500.00',
        customer_difference: '500.00',
        status: 'posted',
      });
      expect(exUp.difference_direction).toBe('customer_pays');

      const exDown = toSalesExchangeDTO({
        id: 2,
        company_id: 1,
        branch_id: 1,
        exchange_number: 'EXC-2026-0002',
        sales_return_id: 3,
        replacement_sale_id: 5,
        returned_amount: '3000.00',
        replacement_amount: '2500.00',
        status: 'posted',
      });
      expect(exDown.customer_difference).toBe(-500);
      expect(exDown.difference_direction).toBe('customer_receives');
    });

    it('should validate Zod schemas across all 6 POS sub-modules', () => {
      expect(createPosRegisterSchema.safeParse({ register_name: 'Counter 1' }).success).toBe(true);
      expect(createPosRegisterSchema.safeParse({ register_name: '' }).success).toBe(false);

      expect(openPosSessionSchema.safeParse({ pos_register_id: 1, opening_cash: 5000 }).success).toBe(true);
      expect(closePosSessionSchema.safeParse({ actual_cash: -10 }).success).toBe(false);

      expect(
        createPaymentMethodSchema.safeParse({
          method_name: 'UPI Payment',
          method_type: 'upi',
          requires_reference: true,
        }).success
      ).toBe(true);

      expect(
        createSaleSchema.safeParse({
          items: [{ variant_id: 101, quantity: 2, unit_price: 1000 }],
        }).success
      ).toBe(true);
      expect(createSaleSchema.safeParse({ items: [{ quantity: 2 }] }).success).toBe(false);

      expect(
        createSalesReturnSchema.safeParse({
          original_sale_id: 1,
          return_reason: 'wrong_size',
          settlement_type: 'refund',
          items: [{ original_sale_item_id: 1, return_quantity: 1 }],
        }).success
      ).toBe(true);

      expect(
        createSalesExchangeSchema.safeParse({
          original_sale_id: 2,
          return_items: [{ original_sale_item_id: 2, return_quantity: 1 }],
          replacement_items: [{ variant_id: 102, quantity: 1, unit_price: 3500 }],
        }).success
      ).toBe(true);
      expect(createSalesExchangeSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('Cashier Session Summary Reconciliation', () => {
    it('should compute expected drawer cash = opening_cash + cash_sales - cash_refunds', async () => {
      const mockDb = {
        query: jest.fn(async (sql) => {
          const s = String(sql).trim();
          if (s.includes('FROM sales_payments sp')) {
            return {
              rows: [
                { payment_method_id: 1, method_code: 'CASH', method_name: 'Cash', method_type: 'cash', total_amount: '4500.00', payment_count: 3 },
                { payment_method_id: 2, method_code: 'UPI', method_name: 'UPI Payment', method_type: 'upi', total_amount: '3100.00', payment_count: 2 },
              ],
              rowCount: 2,
            };
          }
          if (s.includes('FROM sales_return_refunds srr')) {
            return { rows: [{ cash_refunds: '1500.00' }], rowCount: 1 };
          }
          if (s.includes('FROM sales')) {
            return {
              rows: [{ posted_sales_count: 5, held_sales_count: 1, total_sales_amount: '7600.00' }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        }),
      };

      const summary = await buildSessionSummaryData(
        { id: 2, company_id: 1, branch_id: 1, opening_cash: '5000.00', opened_at: new Date().toISOString() },
        mockDb
      );

      expect(summary.opening_cash).toBe(5000);
      expect(summary.cash_sales).toBe(4500);
      expect(summary.cash_refunds).toBe(1500);
      expect(summary.expected_cash).toBe(8000);
      expect(summary.payment_breakdown).toHaveLength(2);
    });
  });

  describe('Billing, Stock & Customer Ledger Transactional Engines', () => {
    it('should post sale with split Cash + UPI payments, deduct stock & record customer ledger entries', async () => {
      const queries = [];
      let paymentSeq = 0;
      let txSeq = 0;

      const client = {
        query: jest.fn(async (sql, params) => {
          const s = String(sql).trim();
          queries.push({ s, params });

          if (s.includes('FROM pos_register_sessions WHERE id = $1')) {
            return { rows: [{ id: 2, company_id: 1, branch_id: 1, session_number: 'SES-2026-0002', status: 'open' }], rowCount: 1 };
          }
          if (s.includes('FROM sales_items si')) {
            return {
              rows: [{ id: 10, company_id: 1, sale_id: 1, product_id: 3, variant_id: 101, unit_id: 1, quantity: '2.000', unit_cost: '500.00' }],
              rowCount: 1,
            };
          }
          if (s.includes('FROM payment_methods WHERE id = $1')) {
            const pmId = Number(params[0]);
            return {
              rows: [
                pmId === 1
                  ? { id: 1, company_id: 1, method_code: 'CASH', method_name: 'Cash', method_type: 'cash', requires_reference: false, is_active: true }
                  : { id: 2, company_id: 1, method_code: 'UPI', method_name: 'UPI Payment', method_type: 'upi', requires_reference: true, is_active: true },
              ],
              rowCount: 1,
            };
          }
          if (s.includes('FROM sales WHERE company_id = $1') && s.includes('MAX(')) {
            return { rows: [{ max_seq: 0 }], rowCount: 1 };
          }
          if (s.includes('FROM sales_payments WHERE company_id = $1') && s.includes('MAX(')) {
            paymentSeq += 1;
            return { rows: [{ max_seq: paymentSeq - 1 }], rowCount: 1 };
          }
          if (s.includes('FROM stock_movements WHERE company_id = $1') && s.includes('MAX(')) {
            return { rows: [{ max_seq: 0 }], rowCount: 1 };
          }
          if (s.includes('FROM customer_transactions') && s.includes('MAX(')) {
            txSeq += 1;
            return { rows: [{ max_seq: txSeq - 1 }], rowCount: 1 };
          }
          if (s.includes('FROM product_variants pv')) {
            return {
              rows: [{ variant_id: 101, company_id: 1, product_id: 3, track_stock: true, allow_negative_stock: false }],
              rowCount: 1,
            };
          }
          if (s.includes('FROM branches')) return { rows: [{ id: 1, company_id: 1 }], rowCount: 1 };
          if (s.includes('FROM stock_locations')) return { rows: [{ id: 1, company_id: 1, branch_id: 1, location_name: 'Main Shop Floor', is_active: true }], rowCount: 1 };
          if (s.includes('FROM stock_balances')) {
            return { rows: [{ id: 1, company_id: 1, stock_location_id: 1, variant_id: 101, quantity_on_hand: '20.000', quantity_reserved: '0.000', average_cost: '500.00' }], rowCount: 1 };
          }
          if (s.startsWith('UPDATE stock_balances') || s.startsWith('INSERT INTO stock_movements') || s.startsWith('INSERT INTO sales_payments') || s.startsWith('INSERT INTO customer_transactions')) {
            return { rows: [{ id: 1 }], rowCount: 1 };
          }
          if (s.includes('FROM sales s') && s.includes('WHERE s.id = $1')) {
            return {
              rows: [{ id: 1, company_id: 1, branch_id: 1, sale_number: 'SALE-2026-0001', invoice_number: 'INV-2026-0001', status: 'posted', grand_total: '2100.00', paid_amount: '2100.00', due_amount: '0.00' }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        }),
      };

      const posted = await postLockedSaleInTransaction(
        client,
        {
          id: 1,
          company_id: 1,
          branch_id: 1,
          pos_session_id: 2,
          stock_location_id: 1,
          customer_id: 101,
          sale_number: 'SALE-2026-0001',
          invoice_number: null,
          status: 'draft',
          grand_total: '2100.00',
        },
        {
          payments: [
            { payment_method_id: 1, amount: 1000 },
            { payment_method_id: 2, amount: 1100, reference_number: 'UPI-REF-1001' },
          ],
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );

      expect(posted.status).toBe('posted');
      const stockUpdate = queries.find((q) => q.s.startsWith('UPDATE stock_balances'));
      expect(stockUpdate.params[0]).toBe(18);
      const ledgerInserts = queries.filter((q) => q.s.startsWith('INSERT INTO customer_transactions'));
      expect(ledgerInserts).toHaveLength(2);
    });

    it('should reject walk-in customer bills with unpaid due amount', async () => {
      const client = {
        query: jest.fn(async (sql) => {
          const s = String(sql).trim();
          if (s.includes('FROM sales_items si')) {
            return { rows: [{ id: 10, product_id: 3, variant_id: 101, quantity: '1.000', unit_cost: '500.00' }], rowCount: 1 };
          }
          if (s.includes('FROM payment_methods WHERE id = $1')) {
            return { rows: [{ id: 1, company_id: 1, method_name: 'Cash', method_type: 'cash', requires_reference: false, is_active: true }], rowCount: 1 };
          }
          if (s.includes('FROM sales WHERE company_id = $1') && s.includes('MAX(')) {
            return { rows: [{ max_seq: 0 }], rowCount: 1 };
          }
          if (s.includes('FROM sales_payments WHERE company_id = $1') && s.includes('MAX(')) {
            return { rows: [{ max_seq: 0 }], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        }),
      };

      await expect(
        postLockedSaleInTransaction(
          client,
          {
            id: 2,
            company_id: 1,
            branch_id: 1,
            stock_location_id: 1,
            customer_id: null,
            sale_number: 'SALE-2026-0002',
            invoice_number: null,
            status: 'draft',
            grand_total: '1500.00',
          },
          { payments: [{ payment_method_id: 1, amount: 1000 }] },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe('Sales Returns & Exchanges Settlement Engine', () => {
    it('should post sales return, restock resalable items, record refund, and update original sale status to partially_returned', async () => {
      const queries = [];
      const client = {
        query: jest.fn(async (sql, params) => {
          const s = String(sql).trim();
          queries.push({ s, params });

          if (s.includes('FROM sales WHERE id = $1 FOR UPDATE')) {
            return {
              rows: [{ id: 1, company_id: 1, branch_id: 1, customer_id: 101, sale_number: 'SALE-2026-0001', invoice_number: 'INV-2026-0001', status: 'posted' }],
              rowCount: 1,
            };
          }
          if (s.includes('FROM sales_return_items WHERE company_id = $1')) {
            return {
              rows: [{ id: 1, sales_return_id: 1, original_sale_item_id: 10, product_id: 3, variant_id: 101, product_name_snapshot: 'Shirt', return_quantity: '1.000', stock_disposition: 'resalable' }],
              rowCount: 1,
            };
          }
          if (s.includes('FROM sales_items si')) {
            return { rows: [{ id: 10, product_id: 3, variant_id: 101, quantity: '2.000', unit_cost: '500.00' }], rowCount: 1 };
          }
          if (s.includes('AS returned_qty')) return { rows: [{ returned_qty: '0.000' }], rowCount: 1 };
          if (s.includes('AS total_sold')) return { rows: [{ total_sold: '2.000' }], rowCount: 1 };
          if (s.includes('AS total_returned')) return { rows: [{ total_returned: '1.000' }], rowCount: 1 };
          if (s.includes('FROM product_variants pv')) return { rows: [{ variant_id: 101, company_id: 1, product_id: 3, track_stock: true, allow_negative_stock: false }], rowCount: 1 };
          if (s.includes('FROM branches')) return { rows: [{ id: 1, company_id: 1 }], rowCount: 1 };
          if (s.includes('FROM stock_locations')) return { rows: [{ id: 1, company_id: 1, branch_id: 1, location_name: 'Main Shop', is_active: true }], rowCount: 1 };
          if (s.includes('FROM stock_balances')) return { rows: [{ id: 1, quantity_on_hand: '18.000', quantity_reserved: '0.000', average_cost: '500.00' }], rowCount: 1 };
          if (s.includes('AS total_refunded')) return { rows: [{ total_refunded: '0.00' }], rowCount: 1 };
          if (s.includes('FROM payment_methods WHERE id = $1')) {
            return { rows: [{ id: 2, company_id: 1, method_code: 'UPI', method_name: 'UPI Payment', method_type: 'upi', requires_reference: true, is_active: true }], rowCount: 1 };
          }
          if (s.includes('MAX(')) return { rows: [{ max_seq: 0 }], rowCount: 1 };
          if (s.startsWith('SELECT id FROM sales_return_refunds')) return { rows: [], rowCount: 0 };
          if (s.includes('FROM sales_returns sr')) {
            return { rows: [{ id: 1, company_id: 1, branch_id: 1, return_number: 'SRET-2026-0001', status: 'posted', grand_total: '1050.00' }], rowCount: 1 };
          }
          return { rows: [{ id: 1 }], rowCount: 1 };
        }),
      };

      const postedRet = await postLockedSalesReturnInTransaction(
        client,
        {
          id: 1,
          company_id: 1,
          branch_id: 1,
          original_sale_id: 1,
          customer_id: 101,
          stock_location_id: 1,
          return_number: 'SRET-2026-0001',
          settlement_type: 'refund',
          status: 'draft',
          grand_total: '1050.00',
        },
        { refunds: [{ payment_method_id: 2, refund_amount: 1050, reference_number: 'REFUND-UPI-001' }] },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );

      expect(postedRet.status).toBe('posted');
      const saleStatusUpdate = queries.find((q) => q.s.startsWith('UPDATE sales SET status = $1'));
      expect(saleStatusUpdate.params[0]).toBe('partially_returned');
      const stockUpdate = queries.find((q) => q.s.startsWith('UPDATE stock_balances'));
      expect(stockUpdate.params[0]).toBe(19);
    });

    it('should prevent silently discarding negative difference on walk-in cheaper exchange unless refund is supplied', async () => {
      const client = {
        query: jest.fn(async (sql) => {
          const s = String(sql).trim();
          if (s.includes('FROM sales_returns WHERE id = $1 FOR UPDATE')) {
            return { rows: [{ id: 2, company_id: 1, branch_id: 1, customer_id: null, return_number: 'SRET-2026-0002', status: 'posted', grand_total: '3000.00' }], rowCount: 1 };
          }
          if (s.includes('FROM sales WHERE id = $1 FOR UPDATE')) {
            return { rows: [{ id: 4, company_id: 1, branch_id: 1, customer_id: null, status: 'posted', grand_total: '2500.00' }], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        }),
      };

      await expect(
        postLockedExchangeInTransaction(
          client,
          {
            id: 1,
            company_id: 1,
            branch_id: 1,
            exchange_number: 'EXC-2026-0001',
            sales_return_id: 2,
            replacement_sale_id: 4,
            returned_amount: '3000.00',
            replacement_amount: '2500.00',
            status: 'draft',
          },
          { difference_settlement: 'auto', refunds: [] },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe('Auth, API Logger, Router Wiring, Postman 1:1 Parity & Seeder', () => {
    it('should authenticate JWT, enforce Zod middleware, and map API logger contexts accurately', async () => {
      const secret = env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET || 'local-dev-access-secret';
      const token = jwt.sign({ id: 2, userId: 2, company_id: 1, role: 'ADMIN' }, secret);
      const req = { headers: { authorization: `Bearer ${token}` }, cookies: {}, query: {}, params: {}, body: { register_name: 'Counter 1' } };
      const res = { status: jest.fn(() => res), json: jest.fn() };
      const next = jest.fn();

      await verifyToken(req, res, next);
      expect(next).toHaveBeenCalledWith();
      expect(req.user.companyId).toBe(1);

      expect(detectApiContext({ method: 'POST', originalUrl: '/api/sales/1/post' }).module).toBe('SALES');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/sales-returns' }).module).toBe('SALES_RETURN');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/sales-exchanges' }).module).toBe('SALES_EXCHANGE');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/pos-sessions/open' }).module).toBe('POS_SESSION');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/pos-registers' }).module).toBe('POS_REGISTER');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/payment-methods' }).module).toBe('PAYMENT_METHOD');

      expect(typeof posRegisterController.getAll).toBe('function');
      expect(typeof saleController.create).toBe('function');
      expect(typeof errorHandler).toBe('function');
      expect(typeof validate).toBe('function');
      expect(posRoutes).toBeDefined();
    });

    it('should maintain 1:1 route parity between all 6 POS Express routers and pos.postman_collection.json', () => {
      const postmanPath = path.resolve('src/modules/POS/postman/pos.postman_collection.json');
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));

      const postmanRequests = new Set();
      const walk = (items = []) => {
        for (const entry of items) {
          if (Array.isArray(entry.item)) {
            walk(entry.item);
          } else if (entry.request) {
            const rawUrl = entry.request.url?.raw || '';
            const cleaned = rawUrl
              .replace('{{base_url}}', '')
              .split('?')[0]
              .replace(/\{\{[^}]+\}\}/g, ':param')
              .replace(/\/INV-2026-0001$/, '/:param');
            postmanRequests.add(`${entry.request.method.toUpperCase()} ${cleaned}`);
          }
        }
      };
      walk(collection.item);

      const routerMounts = [
        ['/api/pos-registers', posRegisterRoutes],
        ['/api/pos-sessions', posSessionRoutes],
        ['/api/payment-methods', paymentMethodRoutes],
        ['/api/sales', saleRoutes],
        ['/api/sales-returns', salesReturnRoutes],
        ['/api/sales-exchanges', salesExchangeRoutes],
      ];

      const missing = [];
      for (const [mountPrefix, router] of routerMounts) {
        for (const layer of router.stack) {
          if (!layer.route) continue;
          const normalizedRoute = `${mountPrefix}${layer.route.path === '/' ? '' : layer.route.path}`
            .replace(/\/:[A-Za-z0-9_]+/g, '/:param');
          for (const method of Object.keys(layer.route.methods)) {
            const key = `${method.toUpperCase()} ${normalizedRoute}`;
            if (!postmanRequests.has(key)) missing.push(key);
          }
        }
      }

      expect(missing).toEqual([]);
    });

    it('should execute pos.seeder transaction cleanly and rollback on failure', async () => {
      let nextId = 100;
      const queryMock = jest.fn(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('FROM branches')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM stock_locations')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM users')) return { rows: [{ id: 2 }], rowCount: 1 };
        if (s.includes('FROM product_variants')) {
          return {
            rows: [
              { variant_id: 101, product_id: 3, variant_name: 'Blue / M', default_unit_id: 1, product_name: 'Shirt', sku: 'SHIRT-BLU-M' },
              { variant_id: 106, product_id: 1, variant_name: 'Red Silk', default_unit_id: 1, product_name: 'Silk Saree', sku: 'SAREE-RED' },
            ],
            rowCount: 2,
          };
        }
        if (s.includes('FROM customers')) return { rows: [{ id: 101, display_name: 'Ravi Kumar', phone: '9876543210' }], rowCount: 1 };
        if (s.startsWith('SELECT id FROM pos_register_sessions')) return { rows: [{ id: 202 }], rowCount: 1 };
        if (s.startsWith('SELECT id FROM sales')) return { rows: [], rowCount: 0 };
        if (s.startsWith('INSERT INTO ')) {
          nextId += 1;
          return { rows: [{ id: nextId }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      });

      const releaseMock = jest.fn();
      const stats = await seedPOS({
        companyId: 1,
        pool: { connect: async () => ({ query: queryMock, release: releaseMock }) },
      });

      expect(stats.totalRegistersSeeded).toBe(2);
      expect(stats.totalPaymentMethodsSeeded).toBe(5);
      expect(stats.totalSessionsSeeded).toBe(2);
      expect(stats.totalSalesSeeded).toBe(4);
      expect(stats.totalReturnsSeeded).toBe(2);
      expect(stats.totalExchangesSeeded).toBe(1);
      expect(releaseMock).toHaveBeenCalledTimes(1);

      const failQuery = jest.fn(async (sql) => {
        if (String(sql).trim() === 'BEGIN' || String(sql).trim() === 'ROLLBACK') return { rows: [] };
        throw new Error('POS Seed Failure');
      });
      await expect(
        seedPOS({
          companyId: 1,
          pool: { connect: async () => ({ query: failQuery, release: jest.fn() }) },
        })
      ).rejects.toThrow('POS Seed Failure');
      expect(failQuery).toHaveBeenCalledWith('ROLLBACK');
    });
  });
});
