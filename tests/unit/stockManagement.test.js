import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

import stockManagementRoutes from '../../src/modules/Stock Management/stockManagement.routes.js';
import stockLocationRoutes from '../../src/modules/Stock Management/stockLocations/stockLocation.routes.js';
import stockBalanceRoutes from '../../src/modules/Stock Management/stockBalances/stockBalance.routes.js';
import stockMovementRoutes from '../../src/modules/Stock Management/stockMovements/stockMovement.routes.js';
import stockTransferRoutes from '../../src/modules/Stock Management/stockTransfers/stockTransfer.routes.js';
import stockAdjustmentRoutes from '../../src/modules/Stock Management/stockAdjustments/stockAdjustment.routes.js';
import stockCountRoutes from '../../src/modules/Stock Management/stockCounts/stockCount.routes.js';
import stockReservationRoutes from '../../src/modules/Stock Management/stockReservations/stockReservation.routes.js';

import * as stockLocationController from '../../src/modules/Stock Management/stockLocations/stockLocation.controller.js';
import * as stockBalanceController from '../../src/modules/Stock Management/stockBalances/stockBalance.controller.js';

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
} from '../../src/modules/Stock Management/shared/stockManagement.utils.js';
import {
  postStockMovementInTransaction,
  reserveStockBalanceInTransaction,
} from '../../src/modules/Stock Management/shared/stockPosting.engine.js';
import { seedStock } from '../../src/database/seeders/stock.seeder.js';

import { toStockLocationDTO } from '../../src/modules/Stock Management/stockLocations/stockLocation.mapper.js';
import { toStockBalanceDTO } from '../../src/modules/Stock Management/stockBalances/stockBalance.mapper.js';
import { toStockMovementDTO } from '../../src/modules/Stock Management/stockMovements/stockMovement.mapper.js';
import { toStockTransferDTO } from '../../src/modules/Stock Management/stockTransfers/stockTransfer.mapper.js';
import { toStockAdjustmentDTO } from '../../src/modules/Stock Management/stockAdjustments/stockAdjustment.mapper.js';
import { toStockCountDTO } from '../../src/modules/Stock Management/stockCounts/stockCount.mapper.js';
import { toStockReservationDTO } from '../../src/modules/Stock Management/stockReservations/stockReservation.mapper.js';

import { createStockLocationSchema } from '../../src/modules/Stock Management/stockLocations/stockLocation.validation.js';
import { createStockMovementSchema } from '../../src/modules/Stock Management/stockMovements/stockMovement.validation.js';
import { createStockTransferSchema } from '../../src/modules/Stock Management/stockTransfers/stockTransfer.validation.js';
import { createStockAdjustmentSchema } from '../../src/modules/Stock Management/stockAdjustments/stockAdjustment.validation.js';
import { createStockCountSchema } from '../../src/modules/Stock Management/stockCounts/stockCount.validation.js';
import { createStockReservationSchema } from '../../src/modules/Stock Management/stockReservations/stockReservation.validation.js';

describe('Stock Management Module - Unit, Engine, Seeder & Parity Tests', () => {
  describe('Shared Multi-Tenancy, DTO Mappers & Zod Schemas', () => {
    it('should enforce tenant isolation and precision helpers', () => {
      expect(resolveEffectiveCompanyId({ id: 2, role: 'MANAGER', company_id: 1 }, null)).toBe(1);
      expect(() =>
        resolveEffectiveCompanyId({ id: 2, role: 'MANAGER', company_id: 1 }, 99)
      ).toThrow(ForbiddenError);
      expect(() => assertTenantAccess({ id: 2, role: 'CASHIER', company_id: 1 }, 99)).toThrow(
        ForbiddenError
      );

      expect(roundQty('12.3456')).toBe(12.346);
      expect(roundMoney('450.556')).toBe(450.56);
    });

    it('should map all 7 Stock Management DTOs accurately', () => {
      expect(
        toStockLocationDTO({
          id: 1,
          company_id: 1,
          branch_id: 1,
          location_code: 'MAIN-SHOP',
          location_name: 'Main Showroom',
          location_type: 'shop',
          is_default: true,
          is_active: true,
        })
      ).toMatchObject({ id: '1', location_code: 'MAIN-SHOP', is_default: true });

      expect(
        toStockBalanceDTO({
          id: 10,
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          product_id: 3,
          variant_id: 101,
          quantity_on_hand: '20.000',
          quantity_reserved: '3.000',
          available_quantity: '17.000',
          average_cost: '450.00',
        })
      ).toMatchObject({
        quantity_on_hand: 20,
        quantity_reserved: 3,
        available_quantity: 17,
        average_cost: 450,
        stock_value: 9000,
      });

      expect(
        toStockMovementDTO({
          id: 5,
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          product_id: 3,
          variant_id: 101,
          movement_number: 'STK-00001',
          movement_type: 'opening_stock',
          quantity_in: '20',
          quantity_out: '0',
          unit_cost: '450',
          balance_after: '20',
        })
      ).toMatchObject({ movement_number: 'STK-00001', quantity_in: 20, balance_after: 20 });

      expect(
        toStockTransferDTO({
          id: 2,
          company_id: 1,
          branch_id: 1,
          transfer_number: 'TRF-00001',
          from_location_id: 1,
          to_location_id: 2,
          status: 'draft',
          items: [
            {
              id: 1,
              company_id: 1,
              stock_transfer_id: 2,
              product_id: 3,
              variant_id: 101,
              transfer_quantity: '5',
              received_quantity: '2',
            },
          ],
        }).items[0].pending_quantity
      ).toBe(3);

      expect(
        toStockAdjustmentDTO({
          id: 3,
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          adjustment_number: 'ADJ-00001',
          adjustment_reason: 'damaged',
          status: 'posted',
        })
      ).toMatchObject({ adjustment_reason: 'damaged', status: 'posted' });

      expect(
        toStockCountDTO({
          id: 4,
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          count_number: 'CNT-00001',
          status: 'completed',
          items: [
            {
              id: 1,
              company_id: 1,
              stock_count_id: 4,
              product_id: 3,
              variant_id: 101,
              system_quantity: '20',
              counted_quantity: '18',
              variance_quantity: '-2',
            },
          ],
        }).items[0].variance_quantity
      ).toBe(-2);

      expect(
        toStockReservationDTO({
          id: 8,
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          product_id: 3,
          variant_id: 101,
          reservation_number: 'RES-00001',
          reserved_quantity: '2',
          status: 'active',
        })
      ).toMatchObject({ reservation_number: 'RES-00001', reserved_quantity: 2, status: 'active' });
    });

    it('should validate Zod schemas and enforce XOR & transfer invariants', () => {
      expect(
        createStockLocationSchema.safeParse({
          location_name: 'Warehouse A',
          location_type: 'warehouse',
        }).success
      ).toBe(true);

      expect(
        createStockMovementSchema.safeParse({
          stock_location_id: '1',
          product_id: '3',
          variant_id: '101',
          movement_type: 'opening_stock',
          quantity_in: 10,
          quantity_out: 2,
        }).success
      ).toBe(false);

      expect(
        createStockTransferSchema.safeParse({
          from_location_id: '1',
          to_location_id: '1',
          items: [{ product_id: '3', variant_id: '101', transfer_quantity: 5 }],
        }).success
      ).toBe(false);

      expect(
        createStockAdjustmentSchema.safeParse({
          stock_location_id: '1',
          adjustment_reason: 'damaged',
          items: [{ product_id: '3', variant_id: '101', adjustment_type: 'decrease', quantity: 2 }],
        }).success
      ).toBe(true);

      expect(
        createStockCountSchema.safeParse({
          stock_location_id: '1',
          populate_from_location: true,
        }).success
      ).toBe(true);

      expect(
        createStockReservationSchema.safeParse({
          stock_location_id: '1',
          product_id: '3',
          variant_id: '101',
          reserved_quantity: 2,
        }).success
      ).toBe(true);
    });
  });

  describe('Atomic Stock Posting & Reservation Engine', () => {
    const createEngineClient = ({ onHand = 10, reserved = 2, avgCost = 400, allowNegative = false } = {}) => {
      let updatedBalanceArgs = null;
      const client = {
        getUpdatedBalanceArgs: () => updatedBalanceArgs,
        query: jest.fn(async (sql, params) => {
          const s = String(sql).trim();
          if (s.includes('FROM branches')) return { rows: [{ id: 1 }], rowCount: 1 };
          if (s.includes('FROM stock_locations')) {
            return {
              rows: [{ id: 1, company_id: 1, branch_id: 1, location_name: 'Main Shop' }],
              rowCount: 1,
            };
          }
          if (s.includes('FROM product_variants')) {
            return {
              rows: [
                {
                  variant_id: 101,
                  company_id: 1,
                  product_id: 3,
                  allow_negative_stock: allowNegative,
                },
              ],
              rowCount: 1,
            };
          }
          if (s.includes('FROM stock_balances') && s.includes('FOR UPDATE')) {
            return {
              rows: [
                {
                  id: 55,
                  company_id: 1,
                  stock_location_id: 1,
                  product_id: 3,
                  variant_id: 101,
                  quantity_on_hand: onHand,
                  quantity_reserved: reserved,
                  average_cost: avgCost,
                },
              ],
              rowCount: 1,
            };
          }
          if (s.startsWith('UPDATE stock_balances')) {
            updatedBalanceArgs = params;
            return { rows: [{ id: 55, quantity_on_hand: params[0], average_cost: params[1] }], rowCount: 1 };
          }
          if (s.includes('MAX(') && s.includes('FROM stock_movements')) {
            return { rows: [{ max_seq: 4 }], rowCount: 1 };
          }
          if (s.startsWith('INSERT INTO stock_movements')) {
            return { rows: [{ id: 99, movement_number: params[5] }], rowCount: 1 };
          }
          return { rows: [], rowCount: 1 };
        }),
      };
      return client;
    };

    it('should compute moving weighted average cost on stock receipt', async () => {
      const client = createEngineClient({ onHand: 10, reserved: 0, avgCost: 400 });
      const { movement, balance } = await postStockMovementInTransaction(client, {
        company_id: 1,
        branch_id: 1,
        stock_location_id: 1,
        product_id: 3,
        variant_id: 101,
        movement_type: 'purchase_receipt',
        quantity_in: 10,
        quantity_out: 0,
        unit_cost: 500,
      });

      expect(balance.quantity_on_hand).toBe(20);
      expect(balance.average_cost).toBe(450);
      expect(movement.movement_number).toBe('STK-00005');
    });

    it('should block outward stock deduction exceeding available_quantity unless allow_negative_stock is true', async () => {
      const blockedClient = createEngineClient({ onHand: 10, reserved: 4, allowNegative: false });
      await expect(
        postStockMovementInTransaction(blockedClient, {
          company_id: 1,
          branch_id: 1,
          stock_location_id: 1,
          product_id: 3,
          variant_id: 101,
          movement_type: 'adjustment_out',
          quantity_in: 0,
          quantity_out: 8,
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        reserveStockBalanceInTransaction(blockedClient, {
          companyId: 1,
          stockLocationId: 1,
          productId: 3,
          variantId: 101,
          reservedQuantity: 7,
        })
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

    it('should register static and scoped routes before /:id on all 7 Stock Management routers', () => {
      expect(getRouteIndex(stockLocationRoutes, '/all', 'GET')).toBeLessThan(
        getRouteIndex(stockLocationRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(stockLocationRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(stockLocationRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(stockLocationRoutes, '/branch/:branchId', 'GET')).toBeLessThan(
        getRouteIndex(stockLocationRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(stockBalanceRoutes, '/summary', 'GET')).toBeLessThan(
        getRouteIndex(stockBalanceRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(stockBalanceRoutes, '/low-stock', 'GET')).toBeLessThan(
        getRouteIndex(stockBalanceRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(stockBalanceRoutes, '/variant/:variantId', 'GET')).toBeLessThan(
        getRouteIndex(stockBalanceRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(stockMovementRoutes, '/variant/:variantId', 'GET')).toBeLessThan(
        getRouteIndex(stockMovementRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(stockTransferRoutes, '/:id/ship', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(stockTransferRoutes, '/:id/receive', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(stockAdjustmentRoutes, '/:id/post', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(stockCountRoutes, '/:id/complete', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(stockCountRoutes, '/:id/post', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(stockReservationRoutes, '/:id/convert', 'POST')).toBeGreaterThan(-1);

      expect(stockManagementRoutes.stack).toHaveLength(14);
    });

    it('should detect all 7 Stock Management prefixes in apiDetector', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/stock-locations' }).module).toBe('STOCK_LOCATION');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/stock-balances' }).module).toBe('STOCK_BALANCE');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/stock-movements' }).module).toBe('STOCK_MOVEMENT');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/stock-transfers' }).module).toBe('STOCK_TRANSFER');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/stock-adjustments' }).module).toBe('STOCK_ADJUSTMENT');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/stock-counts' }).module).toBe('STOCK_COUNT');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/stock-reservations' }).module).toBe('STOCK_RESERVATION');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/stock-management/stock-balances' }).module).toBe('STOCK_MANAGEMENT');
    });

    it('should return 401 on unauthenticated request, 403 on cross-company query & 400 on invalid movement XOR payload', async () => {
      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/stock-balances' };
      const unauthRes = createMockRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      for (const handler of [stockLocationController.getStats, stockBalanceController.getSummary]) {
        const req = {
          headers: { authorization: `Bearer ${tenantToken}` },
          method: 'GET',
          originalUrl: '/api/stock-balances/summary?company_id=99',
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
        originalUrl: '/api/stock-movements',
        body: {
          stock_location_id: '1',
          product_id: '3',
          variant_id: '101',
          movement_type: 'opening_stock',
          quantity_in: 10,
          quantity_out: 5,
        },
      };
      const badRes = createMockRes();
      await verifyToken(badReq, badRes, () => {});
      await validate(createStockMovementSchema, 'body')(badReq, badRes, (err) => {
        if (err) errorHandler(err, badReq, badRes, () => {});
      });
      expect(badRes.statusCode).toBe(400);
    });

    it('should maintain 1:1 route parity between Stock routers and Postman collection', () => {
      const postmanPath = path.resolve(
        'src/modules/Stock Management/postman/stock-management.postman_collection.json'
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
        ['/api/stock-locations', stockLocationRoutes],
        ['/api/stock-balances', stockBalanceRoutes],
        ['/api/stock-movements', stockMovementRoutes],
        ['/api/stock-transfers', stockTransferRoutes],
        ['/api/stock-adjustments', stockAdjustmentRoutes],
        ['/api/stock-counts', stockCountRoutes],
        ['/api/stock-reservations', stockReservationRoutes],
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

    it('should execute stock.seeder transaction cleanly and rollback on failure', async () => {
      let nextId = 1;
      const queryMock = jest.fn(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('FROM branches')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('INSERT INTO stock_locations')) {
          nextId += 1;
          return { rows: [{ id: nextId }], rowCount: 1 };
        }
        if (s.includes('FROM product_variants')) {
          return {
            rows: [{ variant_id: 101, product_id: 3, variant_name: 'Blue / M', product_name: 'Shirt' }],
            rowCount: 1,
          };
        }
        if (s.startsWith('SELECT id FROM stock_')) return { rows: [], rowCount: 0 };
        if (s.startsWith('INSERT INTO stock_transfers') || s.startsWith('INSERT INTO stock_adjustments') || s.startsWith('INSERT INTO stock_counts')) {
          nextId += 1;
          return { rows: [{ id: nextId }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      });
      const releaseMock = jest.fn();
      const stats = await seedStock({
        companyId: 1,
        pool: { connect: async () => ({ query: queryMock, release: releaseMock }) },
      });

      expect(stats.totalLocationsSeeded).toBe(3);
      expect(stats.totalMovementsSeeded).toBe(1);
      expect(stats.totalTransfersSeeded).toBe(1);
      expect(stats.totalAdjustmentsSeeded).toBe(1);
      expect(stats.totalCountsSeeded).toBe(1);
      expect(stats.totalReservationsSeeded).toBe(1);
      expect(releaseMock).toHaveBeenCalledTimes(1);

      const failQuery = jest.fn(async (sql) => {
        if (String(sql).trim() === 'BEGIN' || String(sql).trim() === 'ROLLBACK') return { rows: [] };
        throw new Error('Stock Seed Failure');
      });
      await expect(
        seedStock({
          companyId: 1,
          pool: { connect: async () => ({ query: failQuery, release: jest.fn() }) },
        })
      ).rejects.toThrow('Stock Seed Failure');
      expect(failQuery).toHaveBeenCalledWith('ROLLBACK');
    });
  });
});
