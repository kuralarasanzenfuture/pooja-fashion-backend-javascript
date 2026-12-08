import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import productDiscountRoutes from '../../src/modules/product-master/productDiscounts/productDiscount.routes.js';
import * as productDiscountController from '../../src/modules/product-master/productDiscounts/productDiscount.controller.js';
import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';
import {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
} from '../../src/modules/product-master/productDiscounts/utils/productDiscount.utils.js';
import {
  toProductDiscountDTO,
  toProductDiscountsDTO,
  toResolvedDiscountDTO,
} from '../../src/modules/product-master/productDiscounts/productDiscount.mapper.js';
import {
  productDiscountIdParamSchema,
  productIdParamSchema,
  variantIdParamSchema,
  discountIdParamSchema,
  companyIdParamSchema,
  createProductDiscountSchema,
  updateProductDiscountSchema,
  updateProductDiscountStatusSchema,
  bulkAssignDiscountSchema,
  resolveDiscountQuerySchema,
  getProductDiscountsQuerySchema,
  getAllProductDiscountsQuerySchema,
  getProductDiscountStatsQuerySchema,
  scopedProductDiscountFilterQuerySchema,
} from '../../src/modules/product-master/productDiscounts/productDiscount.validation.js';
import {
  PRODUCT_DISCOUNT_SORT_FIELDS,
} from '../../src/modules/product-master/productDiscounts/productDiscount.types.js';

describe('Product Master: Product Discounts Unit Tests', () => {
  describe('Product Discount Mapper', () => {
    const mockDbRow = {
      id: 12,
      company_id: 1,
      company_name: 'Pooja Fashion Pvt Ltd',
      company_code: 'PF-001',
      product_id: 25,
      product_name: 'Cotton Kurta',
      product_code: 'KURTA-001',
      variant_id: 50,
      variant_code: 'RED-M',
      variant_sku: 'KURTA-001-RED-M',
      variant_name: 'Red / Medium',
      discount_id: 3,
      discount_code: 'SEASON20',
      discount_name: 'Seasonal Sale 20%',
      discount_type: 'PERCENTAGE',
      discount_value: '20.0000',
      minimum_quantity: '2.000',
      maximum_discount: '1000.00',
      discount_start_at: '2026-09-01T00:00:00.000Z',
      discount_end_at: '2026-12-31T23:59:59.000Z',
      discount_is_active: true,
      priority: 3,
      is_stackable: false,
      is_primary: true,
      is_active: true,
      created_by: 2,
      created_by_name: 'Admin User',
      updated_by: 2,
      updated_by_name: 'Admin User',
      created_at: '2026-09-01T00:00:00.000Z',
      updated_at: '2026-09-01T00:00:00.000Z',
    };

    it('should map database row to ProductDiscountDTO with parsed numbers and variant metadata', () => {
      const dto = toProductDiscountDTO(mockDbRow);

      expect(dto).toBeDefined();
      expect(dto.id).toBe('12');
      expect(dto.company_id).toBe('1');
      expect(dto.product_id).toBe('25');
      expect(dto.variant_id).toBe('50');
      expect(dto.variant_code).toBe('RED-M');
      expect(dto.variant_sku).toBe('KURTA-001-RED-M');
      expect(dto.discount_id).toBe('3');
      expect(dto.discount_code).toBe('SEASON20');
      expect(dto.discount_value).toBe(20.0);
      expect(dto.minimum_quantity).toBe(2.0);
      expect(dto.maximum_discount).toBe(1000.0);
      expect(dto.discount_start_at).toBe('2026-09-01T00:00:00.000Z');
      expect(dto.discount_end_at).toBe('2026-12-31T23:59:59.000Z');
      expect(dto.discount_is_active).toBe(true);
      expect(dto.priority).toBe(3);
      expect(dto.is_primary).toBe(true);
      expect(dto.is_active).toBe(true);
    });

    it('should return null when input row is null or undefined', () => {
      expect(toProductDiscountDTO(null)).toBeNull();
      expect(toProductDiscountDTO(undefined)).toBeNull();
    });

    it('should map array of product discount rows', () => {
      const dtos = toProductDiscountsDTO([mockDbRow]);
      expect(dtos).toHaveLength(1);
      expect(dtos[0].id).toBe('12');
      expect(toProductDiscountsDTO(null)).toEqual([]);
    });

    it('should map resolved row with calculation output to ResolvedDiscountDTO', () => {
      const calc = {
        original_amount: 2000,
        quantity: 2,
        raw_discount: 400,
        applied_discount: 400,
        final_amount: 1600,
        savings_percentage: 20.0,
        is_applicable: true,
        reason_inapplicable: null,
      };

      const dto = toResolvedDiscountDTO(mockDbRow, calc);
      expect(dto).toBeDefined();
      expect(dto.mapping_id).toBe('12');
      expect(dto.product_id).toBe('25');
      expect(dto.variant_id).toBe('50');
      expect(dto.variant_code).toBe('RED-M');
      expect(dto.discount_code).toBe('SEASON20');
      expect(dto.original_amount).toBe(2000);
      expect(dto.applied_discount).toBe(400);
      expect(dto.final_amount).toBe(1600);
      expect(dto.savings_percentage).toBe(20.0);
      expect(dto.is_applicable).toBe(true);
    });
  });

  describe('Tenant & Utility Helpers', () => {
    it('should allow company selection only for SUPERADMIN and unattached ADMIN', () => {
      expect(canUserSelectCompany({ id: 1, role: 'SUPERADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 2, roleCode: 'ADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 3, role: 'ADMIN', company_id: 1 })).toBe(false);
      expect(canUserSelectCompany({ id: 4, role: 'MANAGER', companyId: 2 })).toBe(false);
      expect(canUserSelectCompany(null)).toBe(false);
    });

    it('should resolve effective company ID cleanly and enforce cross-tenant isolation', () => {
      expect(resolveEffectiveCompanyId({ id: 1, role: 'SUPERADMIN' }, 5)).toBe(5);
      expect(resolveEffectiveCompanyId({ id: 1, role: 'SUPERADMIN' }, null)).toBeNull();
      expect(resolveEffectiveCompanyId({ id: 3, role: 'MANAGER', company_id: 2 }, null)).toBe(2);
      expect(resolveEffectiveCompanyId({ id: 3, role: 'MANAGER', company_id: 2 }, 2)).toBe(2);

      expect(() =>
        resolveEffectiveCompanyId({ id: 3, role: 'MANAGER', company_id: 2 }, 9)
      ).toThrow(ForbiddenError);
    });

    it('should enforce assertTenantAccess for tenant-bound users', () => {
      expect(() =>
        assertTenantAccess({ id: 1, role: 'SUPERADMIN' }, 99)
      ).not.toThrow();
      expect(() =>
        assertTenantAccess({ id: 2, role: 'CASHIER', company_id: 4 }, 4)
      ).not.toThrow();
      expect(() =>
        assertTenantAccess({ id: 2, role: 'CASHIER', company_id: 4 }, 5)
      ).toThrow(ForbiddenError);
    });

    it('should extract user and scalar userId cleanly via resolveActorContext', () => {
      const userObj = { id: 14, role: 'ADMIN', company_id: 1 };
      expect(resolveActorContext(userObj)).toEqual({ user: userObj, userId: 14 });
      expect(resolveActorContext(22)).toEqual({ user: null, userId: 22 });
      expect(resolveActorContext(null)).toEqual({ user: null, userId: null });
    });
  });

  describe('Validation Schemas', () => {
    describe('Parameter Schemas', () => {
      it('should validate positive numeric ID route params', () => {
        expect(productDiscountIdParamSchema.safeParse({ id: '12' }).success).toBe(true);
        expect(productIdParamSchema.safeParse({ productId: 25 }).success).toBe(true);
        expect(variantIdParamSchema.safeParse({ variantId: '50' }).success).toBe(true);
        expect(discountIdParamSchema.safeParse({ discountId: '3' }).success).toBe(true);
        expect(companyIdParamSchema.safeParse({ companyId: '1' }).success).toBe(true);

        expect(variantIdParamSchema.safeParse({ variantId: 'abc' }).success).toBe(false);
        expect(discountIdParamSchema.safeParse({ discountId: '0' }).success).toBe(false);
      });
    });

    describe('createProductDiscountSchema', () => {
      it('should validate valid variant-level mapping payload', () => {
        const payload = {
          company_id: '1',
          product_id: '25',
          variant_id: '50',
          discount_id: '3',
          is_primary: true,
        };

        const result = createProductDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.is_primary).toBe(true);
        expect(result.data.is_active).toBe(true);
      });

      it('should validate valid product-wide mapping without variant_id or company_id', () => {
        const payload = {
          product_id: '25',
          discount_id: '3',
        };

        const result = createProductDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.variant_id).toBeNull();
        expect(result.data.is_primary).toBe(false);
      });

      it('should reject missing required identifiers', () => {
        expect(createProductDiscountSchema.safeParse({ company_id: '1' }).success).toBe(false);
        expect(
          createProductDiscountSchema.safeParse({ company_id: '1', product_id: '25' }).success
        ).toBe(false);
      });
    });

    describe('updateProductDiscountSchema', () => {
      it('should validate partial update payload', () => {
        const result = updateProductDiscountSchema.safeParse({
          discount_id: '5',
          is_primary: true,
        });
        expect(result.success).toBe(true);
      });

      it('should reject empty update payload', () => {
        const result = updateProductDiscountSchema.safeParse({});
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('At least one field must be provided');
      });
    });

    describe('updateProductDiscountStatusSchema', () => {
      it('should validate boolean and coerced active status', () => {
        expect(updateProductDiscountStatusSchema.safeParse({ is_active: false }).success).toBe(true);
        expect(updateProductDiscountStatusSchema.safeParse({ is_active: 'true' }).data.is_active).toBe(
          true
        );
        expect(updateProductDiscountStatusSchema.safeParse({ is_active: 'invalid' }).success).toBe(
          false
        );
      });
    });

    describe('bulkAssignDiscountSchema', () => {
      it('should validate bulk assign payload with optional company_id', () => {
        const payload = {
          discount_id: '3',
          product_ids: ['25', '26', '27'],
          is_primary: true,
        };

        const result = bulkAssignDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.product_ids).toHaveLength(3);
      });

      it('should reject empty product_ids array', () => {
        const payload = {
          company_id: '1',
          discount_id: '3',
          product_ids: [],
        };

        const result = bulkAssignDiscountSchema.safeParse(payload);
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('At least one product ID must be provided');
      });
    });

    describe('resolveDiscountQuerySchema', () => {
      it('should validate resolution query parameters with or without company_id', () => {
        const query = {
          company_id: '1',
          product_id: '25',
          variant_id: '50',
          amount: '2000.50',
          quantity: '2',
          as_of: '2026-09-23T12:00:00Z',
        };

        const result = resolveDiscountQuerySchema.safeParse(query);
        expect(result.success).toBe(true);
        expect(result.data.amount).toBe(2000.5);
        expect(result.data.quantity).toBe(2);

        const tenantScopedQuery = { product_id: '25' };
        expect(resolveDiscountQuerySchema.safeParse(tenantScopedQuery).success).toBe(true);
      });

      it('should reject invalid amount', () => {
        const query = {
          company_id: '1',
          product_id: '25',
          amount: '-500',
        };

        expect(resolveDiscountQuerySchema.safeParse(query).success).toBe(false);
      });
    });

    describe('Query Filter Schemas', () => {
      it('should validate and parse paginated query filters with search and camelCase aliases', () => {
        const query = {
          page: '2',
          limit: '50',
          company_id: '1',
          is_primary: 'TRUE',
          is_active: 'false',
          search: 'SUMMER10',
          sortBy: 'discount_code',
          sortOrder: 'ASC',
        };

        const result = getProductDiscountsQuerySchema.safeParse(query);
        expect(result.success).toBe(true);
        expect(result.data.page).toBe(2);
        expect(result.data.limit).toBe(50);
        expect(result.data.is_primary).toBe(true);
        expect(result.data.is_active).toBe(false);
        expect(result.data.search).toBe('SUMMER10');
        expect(result.data.sortBy).toBe('discount_code');
      });

      it('should validate unpaginated, stats, and scoped filter query schemas', () => {
        expect(getAllProductDiscountsQuerySchema.safeParse({ search: 'kurta', is_active: 'true' }).success).toBe(true);
        expect(getProductDiscountStatsQuerySchema.safeParse({ companyId: '1' }).success).toBe(true);
        expect(scopedProductDiscountFilterQuerySchema.safeParse({ is_primary: 'false' }).success).toBe(true);
      });
    });
  });

  describe('Sort Constants', () => {
    it('should define valid sort fields', () => {
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.ID).toBe('id');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.PRODUCT_ID).toBe('product_id');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.VARIANT_ID).toBe('variant_id');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.DISCOUNT_ID).toBe('discount_id');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.PRIORITY).toBe('priority');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.IS_PRIMARY).toBe('is_primary');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.IS_ACTIVE).toBe('is_active');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.DISCOUNT_CODE).toBe('discount_code');
      expect(PRODUCT_DISCOUNT_SORT_FIELDS.PRODUCT_NAME).toBe('product_name');
    });
  });

  describe('Express Route, Security & Logger Pipeline', () => {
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

    it('should register all expected routes before parameterized /:id route', () => {
      const registeredRoutes = productDiscountRoutes.stack
        .filter((layer) => layer.route)
        .map((layer) => ({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods).map((m) => m.toUpperCase()),
        }));

      const findIndex = (path, method) =>
        registeredRoutes.findIndex((r) => r.path === path && r.methods.includes(method));

      const idGetIdx = findIndex('/:id', 'GET');
      expect(idGetIdx).toBeGreaterThan(-1);
      expect(findIndex('/', 'GET')).toBeGreaterThan(-1);
      expect(findIndex('/all', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/stats', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/resolve', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/company/:companyId', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/product/:productId', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/variant/:variantId', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/discount/:discountId', 'GET')).toBeLessThan(idGetIdx);

      expect(findIndex('/bulk-assign', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/:id', 'PUT')).toBeGreaterThan(-1);
      expect(findIndex('/:id/status', 'PATCH')).toBeGreaterThan(-1);
      expect(findIndex('/:id/set-primary', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/:id', 'DELETE')).toBeGreaterThan(-1);
    });

    it('should detect /api/product-discounts in centralized API detector', () => {
      const context = detectApiContext({
        method: 'GET',
        originalUrl: '/api/product-discounts/stats',
      });
      expect(context.module).toBe('PRODUCT_DISCOUNT');
      expect(context.category).toBe('PRICING & DISCOUNTS');
    });

    it('should reject unauthenticated request with 401 via verifyToken middleware', async () => {
      const req = {
        headers: {},
        cookies: {},
        method: 'GET',
        originalUrl: '/api/product-discounts',
      };
      const res = createMockRes();
      const next = jest.fn((err) => {
        if (err) errorHandler(err, req, res, () => {});
      });

      await verifyToken(req, res, next);
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 Validation Error when create body is invalid', async () => {
      const req = {
        headers: { authorization: `Bearer ${tenantToken}` },
        method: 'POST',
        originalUrl: '/api/product-discounts',
        body: {
          product_id: '25',
        },
      };
      const res = createMockRes();

      await verifyToken(req, res, () => {});
      const validator = validate(createProductDiscountSchema, 'body');
      await validator(req, res, (err) => {
        if (err) errorHandler(err, req, res, () => {});
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation Error');
    });

    it('should enforce tenant company isolation with 403 Forbidden in controller pipeline', async () => {
      const req = {
        headers: { authorization: `Bearer ${tenantToken}` },
        method: 'GET',
        originalUrl: '/api/product-discounts/stats?company_id=999',
        query: { company_id: '999' },
      };
      const res = createMockRes();

      await verifyToken(req, res, () => {});
      const validator = validate(getProductDiscountStatsQuerySchema, 'query');
      await validator(req, res, () => {});

      await productDiscountController.getStats(req, res, (err) => {
        if (err) errorHandler(err, req, res, () => {});
      });

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });
});
