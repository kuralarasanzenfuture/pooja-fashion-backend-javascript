import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

import purchaseManagementRoutes from '../../src/modules/Purchase Management/purchaseManagement.routes.js';
import purchaseOrderRoutes from '../../src/modules/Purchase Management/purchaseOrders/purchaseOrder.routes.js';
import goodsReceiptRoutes from '../../src/modules/Purchase Management/goodsReceipts/goodsReceipt.routes.js';
import purchaseInvoiceRoutes from '../../src/modules/Purchase Management/purchaseInvoices/purchaseInvoice.routes.js';
import purchasePaymentRoutes from '../../src/modules/Purchase Management/purchasePayments/purchasePayment.routes.js';
import purchasePaymentAllocationRoutes from '../../src/modules/Purchase Management/purchasePaymentAllocations/purchasePaymentAllocation.routes.js';
import purchaseReturnRoutes from '../../src/modules/Purchase Management/purchaseReturns/purchaseReturn.routes.js';

import * as purchaseOrderController from '../../src/modules/Purchase Management/purchaseOrders/purchaseOrder.controller.js';
import * as purchasePaymentController from '../../src/modules/Purchase Management/purchasePayments/purchasePayment.controller.js';

import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import BadRequestError from '../../src/shared/errors/BadRequestError.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';

import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  roundUnitCost,
} from '../../src/modules/Purchase Management/shared/purchaseManagement.utils.js';
import { allocateInvoicesToLockedPaymentInTransaction } from '../../src/modules/Purchase Management/purchasePaymentAllocations/purchasePaymentAllocation.service.js';
import { seedPurchases } from '../../src/database/seeders/purchase.seeder.js';

import { toPurchaseOrderDTO } from '../../src/modules/Purchase Management/purchaseOrders/purchaseOrder.mapper.js';
import { toGoodsReceiptDTO } from '../../src/modules/Purchase Management/goodsReceipts/goodsReceipt.mapper.js';
import { toPurchaseInvoiceDTO } from '../../src/modules/Purchase Management/purchaseInvoices/purchaseInvoice.mapper.js';
import { toPurchasePaymentDTO } from '../../src/modules/Purchase Management/purchasePayments/purchasePayment.mapper.js';
import { toPurchasePaymentAllocationDTO } from '../../src/modules/Purchase Management/purchasePaymentAllocations/purchasePaymentAllocation.mapper.js';
import { toPurchaseReturnDTO } from '../../src/modules/Purchase Management/purchaseReturns/purchaseReturn.mapper.js';

import { createPurchaseOrderSchema } from '../../src/modules/Purchase Management/purchaseOrders/purchaseOrder.validation.js';
import { createGoodsReceiptSchema } from '../../src/modules/Purchase Management/goodsReceipts/goodsReceipt.validation.js';
import { createPurchaseInvoiceSchema } from '../../src/modules/Purchase Management/purchaseInvoices/purchaseInvoice.validation.js';
import { createPurchasePaymentSchema } from '../../src/modules/Purchase Management/purchasePayments/purchasePayment.validation.js';
import {
  createPurchasePaymentAllocationSchema,
  bulkAllocatePurchasePaymentSchema,
} from '../../src/modules/Purchase Management/purchasePaymentAllocations/purchasePaymentAllocation.validation.js';
import { createPurchaseReturnSchema } from '../../src/modules/Purchase Management/purchaseReturns/purchaseReturn.validation.js';

describe('Purchase Management Module - Unit, Allocation Engine, Seeder & Parity Tests', () => {
  describe('Shared Multi-Tenancy, DTO Mappers & Zod Schemas', () => {
    it('should isolate company access and round 4-decimal unit costs', () => {
      expect(resolveEffectiveCompanyId({ id: 2, role: 'ADMIN', company_id: 1 }, null)).toBe(1);
      expect(() =>
        resolveEffectiveCompanyId({ id: 2, role: 'ADMIN', company_id: 1 }, 99)
      ).toThrow(ForbiddenError);
      expect(() => assertTenantAccess({ id: 2, role: 'ADMIN', company_id: 1 }, 99)).toThrow(
        ForbiddenError
      );
      expect(roundUnitCost('450.12345')).toBe(450.1235);
    });

    it('should map all 6 Purchase Management module DTOs accurately', () => {
      expect(
        toPurchaseOrderDTO({
          id: 1,
          company_id: 1,
          branch_id: 1,
          supplier_id: 101,
          order_no: 'PO-00001',
          order_status: 'approved',
          grand_total: '9450.00',
          items: [
            {
              id: 1,
              company_id: 1,
              purchase_order_id: 1,
              product_id: 3,
              variant_id: 101,
              unit_id: 1,
              sku: 'SHIRT-BLU-M',
              product_name: 'Cotton Shirt',
              ordered_quantity: '20',
              received_quantity: '5',
              unit_cost: '450.0000',
              line_total: '9450.00',
            },
          ],
        }).items[0].pending_quantity
      ).toBe(15);

      expect(
        toGoodsReceiptDTO({
          id: 2,
          company_id: 1,
          branch_id: 1,
          supplier_id: 101,
          stock_location_id: 1,
          grn_number: 'GRN-00001',
          status: 'posted',
        })
      ).toMatchObject({ grn_number: 'GRN-00001', status: 'posted' });

      expect(
        toPurchaseInvoiceDTO({
          id: 3,
          company_id: 1,
          branch_id: 1,
          supplier_id: 101,
          invoice_number: 'PINV-00001',
          supplier_invoice_number: 'SUP-001',
          invoice_date: '2026-12-10',
          status: 'partially_paid',
          grand_total: '9450.00',
          paid_amount: '5000.00',
          returned_amount: '450.00',
        })
      ).toMatchObject({
        invoice_number: 'PINV-00001',
        grand_total: 9450,
        paid_amount: 5000,
        returned_amount: 450,
        balance_due: 4000,
      });

      expect(
        toPurchasePaymentDTO({
          id: 4,
          company_id: 1,
          branch_id: 1,
          supplier_id: 101,
          payment_number: 'PP-00001',
          payment_method: 'bank_transfer',
          amount: '5000.00',
          allocated_amount: '3000.00',
          status: 'posted',
        })
      ).toMatchObject({ amount: 5000, allocated_amount: 3000, unallocated_amount: 2000 });

      expect(
        toPurchasePaymentAllocationDTO({
          id: 5,
          company_id: 1,
          purchase_payment_id: 4,
          purchase_invoice_id: 3,
          allocated_amount: '3000.00',
        }).allocated_amount
      ).toBe(3000);

      expect(
        toPurchaseReturnDTO({
          id: 6,
          company_id: 1,
          branch_id: 1,
          supplier_id: 101,
          purchase_invoice_id: 3,
          return_number: 'PRET-00001',
          settlement_type: 'supplier_credit',
          status: 'posted',
          grand_total: '472.50',
        })
      ).toMatchObject({ return_number: 'PRET-00001', grand_total: 472.5 });
    });

    it('should validate Zod schemas across Purchase Orders, GRNs, Invoices, Payments, Allocations & Returns', () => {
      expect(
        createPurchaseOrderSchema.safeParse({
          supplier_id: '1',
          items: [{ product_id: '3', variant_id: '101', ordered_quantity: 10, unit_cost: 450 }],
        }).success
      ).toBe(true);

      // Accepted + rejected > received must fail
      expect(
        createGoodsReceiptSchema.safeParse({
          supplier_id: '1',
          stock_location_id: '1',
          items: [
            {
              product_id: '3',
              variant_id: '101',
              received_quantity: 10,
              accepted_quantity: 8,
              rejected_quantity: 3,
            },
          ],
        }).success
      ).toBe(false);

      expect(
        createPurchaseInvoiceSchema.safeParse({
          supplier_id: '1',
          supplier_invoice_number: 'INV-88',
          invoice_date: '2026-12-10',
          items: [{ product_id: '3', variant_id: '101', quantity: 5, unit_cost: 450 }],
        }).success
      ).toBe(true);

      // Payment inline allocations exceeding payment amount must fail
      expect(
        createPurchasePaymentSchema.safeParse({
          supplier_id: '1',
          payment_method: 'upi',
          amount: 1000,
          allocations: [{ purchase_invoice_id: '3', allocated_amount: 1200 }],
        }).success
      ).toBe(false);

      expect(
        createPurchasePaymentAllocationSchema.safeParse({
          purchase_payment_id: '4',
          purchase_invoice_id: '3',
          allocated_amount: 1000,
        }).success
      ).toBe(true);

      expect(
        bulkAllocatePurchasePaymentSchema.safeParse({
          purchase_payment_id: '4',
          allocations: [],
        }).success
      ).toBe(false);

      expect(
        createPurchaseReturnSchema.safeParse({
          purchase_invoice_id: '3',
          items: [{ purchase_invoice_item_id: '10', quantity: 2 }],
        }).success
      ).toBe(true);
    });
  });

  describe('Row-Locked Purchase Payment Allocation Engine', () => {
    it('should allocate payment to invoice and sync invoice status to paid', async () => {
      const queries = [];
      const client = {
        query: jest.fn(async (sql, params) => {
          const s = String(sql).trim();
          queries.push({ s, params });
          if (s.includes('FROM purchase_payment_allocations') && s.includes('AS total_allocated')) {
            return { rows: [{ total_allocated: '0.00' }], rowCount: 1 };
          }
          if (s.includes('FROM purchase_payment_allocations') && s.includes('purchase_invoice_id = $3')) {
            return { rows: [], rowCount: 0 };
          }
          if (s.includes('FROM purchase_invoices WHERE id = $1 FOR UPDATE')) {
            return {
              rows: [
                {
                  id: 3,
                  company_id: 1,
                  supplier_id: 101,
                  invoice_number: 'PINV-00001',
                  status: 'posted',
                  grand_total: '5000.00',
                },
              ],
              rowCount: 1,
            };
          }
          if (s.includes('AS paid_amount')) {
            // 0 before insert, 5000 after insert
            const inserted = queries.some((q) => q.s.startsWith('INSERT INTO purchase_payment_allocations'));
            return { rows: [{ paid_amount: inserted ? '5000.00' : '0.00' }], rowCount: 1 };
          }
          if (s.includes('AS returned_amount')) {
            return { rows: [{ returned_amount: '0.00' }], rowCount: 1 };
          }
          if (s.startsWith('INSERT INTO purchase_payment_allocations')) {
            return { rows: [{ id: 12 }], rowCount: 1 };
          }
          if (s.includes('FROM purchase_payment_allocations ppa')) {
            return {
              rows: [
                {
                  id: 12,
                  company_id: 1,
                  purchase_payment_id: 4,
                  purchase_invoice_id: 3,
                  allocated_amount: '5000.00',
                },
              ],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 1 };
        }),
      };

      const created = await allocateInvoicesToLockedPaymentInTransaction(
        client,
        { id: 4, company_id: 1, supplier_id: 101, payment_number: 'PP-00001', amount: '5000.00', status: 'posted' },
        [{ purchase_invoice_id: 3, allocated_amount: 5000 }]
      );

      expect(created).toHaveLength(1);
      const statusUpdate = queries.find((q) => q.s.startsWith('UPDATE purchase_invoices SET status'));
      expect(statusUpdate.params[0]).toBe('paid');
    });

    it('should reject over-allocation exceeding payment amount or invoice supplier mismatch', async () => {
      const client = {
        query: jest.fn(async (sql) => {
          const s = String(sql).trim();
          if (s.includes('SUM(allocated_amount)')) return { rows: [{ total_allocated: '4000.00' }], rowCount: 1 };
          return { rows: [], rowCount: 0 };
        }),
      };

      await expect(
        allocateInvoicesToLockedPaymentInTransaction(
          client,
          { id: 4, company_id: 1, supplier_id: 101, amount: '5000.00', status: 'posted' },
          [{ purchase_invoice_id: 3, allocated_amount: 1500 }]
        )
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe('Express Router Mounting, Ordering, Auth, Tenant Guards, Seeder & Postman Parity', () => {
    const tenantToken = jwt.sign(
      { id: 10, role: 'ADMIN', role_code: 'ADMIN', company_id: 1, companyId: 1 },
      process.env.JWT_ACCESS_SECRET || 'local-dev-access-secret',
      { expiresIn: '1h' }
    );

    const createMockRes = () => {
      const res = {
        statusCode: 200,
        body: null,
        headers: {},
        setHeader: jest.fn((k, v) => {
          res.headers[k] = v;
        }),
        getHeader: jest.fn((k) => res.headers[k]),
        status: jest.fn((code) => {
          res.statusCode = code;
          return res;
        }),
        json: jest.fn((data) => {
          res.body = data;
          return res;
        }),
      };
      return res;
    };

    const getRouteIndex = (router, routePath, method) => {
      const routes = router.stack
        .filter((l) => l.route)
        .map((l) => ({
          path: l.route.path,
          methods: Object.keys(l.route.methods).map((m) => m.toUpperCase()),
        }));
      return routes.findIndex((r) => r.path === routePath && r.methods.includes(method));
    };

    it('should register static and scoped routes before /:id on all 6 Purchase Management routers', () => {
      expect(getRouteIndex(purchaseOrderRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(purchaseOrderRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchaseOrderRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(purchaseOrderRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(goodsReceiptRoutes, '/po/:purchaseOrderId', 'GET')).toBeLessThan(
        getRouteIndex(goodsReceiptRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchaseInvoiceRoutes, '/unpaid', 'GET')).toBeLessThan(
        getRouteIndex(purchaseInvoiceRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchaseInvoiceRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(purchaseInvoiceRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchasePaymentRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(purchasePaymentRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchasePaymentRoutes, '/:id/allocations', 'GET')).toBeLessThan(
        getRouteIndex(purchasePaymentRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchasePaymentAllocationRoutes, '/payment/:paymentId', 'GET')).toBeLessThan(
        getRouteIndex(purchasePaymentAllocationRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchasePaymentAllocationRoutes, '/invoice/:invoiceId', 'GET')).toBeLessThan(
        getRouteIndex(purchasePaymentAllocationRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(purchaseReturnRoutes, '/invoice/:invoiceId', 'GET')).toBeLessThan(
        getRouteIndex(purchaseReturnRoutes, '/:id', 'GET')
      );

      expect(purchaseManagementRoutes.stack).toHaveLength(12);
    });

    it('should detect all 6 Purchase Management prefixes in apiDetector', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/purchase-orders' }).module).toBe('PURCHASE_ORDER');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/goods-receipts' }).module).toBe('GOODS_RECEIPT');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/purchase-invoices' }).module).toBe('PURCHASE_INVOICE');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/purchase-payments' }).module).toBe('PURCHASE_PAYMENT');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/purchase-payment-allocations' }).module).toBe('PURCHASE_PAYMENT_ALLOCATION');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/purchase-returns' }).module).toBe('PURCHASE_RETURN');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/purchase-management/purchase-orders' }).module).toBe('PURCHASE_MANAGEMENT');
    });

    it('should return 401 unauth, 403 cross-company, and 400 on invalid GRN payload', async () => {
      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/purchase-orders' };
      const unauthRes = createMockRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      for (const handler of [purchaseOrderController.getStats, purchasePaymentController.getStats]) {
        const req = {
          headers: { authorization: `Bearer ${tenantToken}` },
          method: 'GET',
          originalUrl: '/api/purchase-orders/stats?company_id=99',
          query: { company_id: '99' },
        };
        const res = createMockRes();
        await verifyToken(req, res, () => {});
        await handler(req, res, (err) => {
          if (err) errorHandler(err, req, res, () => {});
        });
        expect(res.statusCode).toBe(403);
      }

      const badReq = {
        headers: { authorization: `Bearer ${tenantToken}` },
        method: 'POST',
        originalUrl: '/api/goods-receipts',
        body: {
          supplier_id: '1',
          stock_location_id: '1',
          items: [
            {
              product_id: '3',
              variant_id: '101',
              received_quantity: 10,
              accepted_quantity: 9,
              rejected_quantity: 2,
            },
          ],
        },
      };
      const badRes = createMockRes();
      await verifyToken(badReq, badRes, () => {});
      await validate(createGoodsReceiptSchema, 'body')(badReq, badRes, (err) => {
        if (err) errorHandler(err, badReq, badRes, () => {});
      });
      expect(badRes.statusCode).toBe(400);
    });

    it('should maintain 1:1 route parity between Purchase routers and Postman collection', () => {
      const postmanPath = path.resolve(
        'src/modules/Purchase Management/postman/purchase-management.postman_collection.json'
      );
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));

      const postmanRequests = new Set();
      const collectRequests = (items = []) => {
        for (const item of items) {
          if (item.request?.url?.path) {
            const rawPath = `/${item.request.url.path.join('/')}`
              .replace(/\/\{\{[^}]+\}\}/g, '/:param');
            postmanRequests.add(`${item.request.method.toUpperCase()} ${rawPath}`);
          }
          if (Array.isArray(item.item)) collectRequests(item.item);
        }
      };
      collectRequests(collection.item);

      const routerMounts = [
        ['/api/purchase-orders', purchaseOrderRoutes],
        ['/api/goods-receipts', goodsReceiptRoutes],
        ['/api/purchase-invoices', purchaseInvoiceRoutes],
        ['/api/purchase-payments', purchasePaymentRoutes],
        ['/api/purchase-payment-allocations', purchasePaymentAllocationRoutes],
        ['/api/purchase-returns', purchaseReturnRoutes],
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

    it('should execute purchase.seeder transaction cleanly and rollback on failure', async () => {
      let nextId = 10;
      const queryMock = jest.fn(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('FROM branches')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM suppliers')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM stock_locations')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM product_variants')) {
          return {
            rows: [{ variant_id: 101, product_id: 3, variant_name: 'Blue / M', sku: 'SKU-1', product_name: 'Shirt', unit_id: 1 }],
            rowCount: 1,
          };
        }
        if (s.startsWith('SELECT id FROM purchase_') || s.startsWith('SELECT id FROM goods_')) {
          return { rows: [], rowCount: 0 };
        }
        if (s.startsWith('INSERT INTO ')) {
          nextId += 1;
          return { rows: [{ id: nextId }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      });

      const releaseMock = jest.fn();
      const stats = await seedPurchases({
        companyId: 1,
        pool: { connect: async () => ({ query: queryMock, release: releaseMock }) },
      });

      expect(stats.totalOrdersSeeded).toBe(1);
      expect(stats.totalReceiptsSeeded).toBe(1);
      expect(stats.totalInvoicesSeeded).toBe(1);
      expect(stats.totalPaymentsSeeded).toBe(1);
      expect(stats.totalAllocationsSeeded).toBe(1);
      expect(stats.totalReturnsSeeded).toBe(1);
      expect(releaseMock).toHaveBeenCalledTimes(1);

      const failQuery = jest.fn(async (sql) => {
        if (String(sql).trim() === 'BEGIN' || String(sql).trim() === 'ROLLBACK') return { rows: [] };
        throw new Error('Purchase Seed Failure');
      });
      await expect(
        seedPurchases({
          companyId: 1,
          pool: { connect: async () => ({ query: failQuery, release: jest.fn() }) },
        })
      ).rejects.toThrow('Purchase Seed Failure');
      expect(failQuery).toHaveBeenCalledWith('ROLLBACK');
    });
  });
});
