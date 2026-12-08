import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import discountRoutes from '../../src/modules/product-master/discounts/discount.routes.js';
import * as discountController from '../../src/modules/product-master/discounts/discount.controller.js';
import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import {
  toDiscountDTO,
  toDiscountsDTO,
} from '../../src/modules/product-master/discounts/discount.mapper.js';
import {
  createDiscountSchema,
  updateDiscountSchema,
  updateDiscountStatusSchema,
  calculateDiscountSchema,
  discountIdParamSchema,
  companyIdParamSchema,
  discountCodeParamSchema,
  getDiscountsQuerySchema,
  getAllDiscountsQuerySchema,
  getDiscountStatsQuerySchema,
  checkDiscountNameQuerySchema,
  checkDiscountCodeQuerySchema,
  seedDefaultDiscountsSchema,
} from '../../src/modules/product-master/discounts/discount.validation.js';
import {
  calculateDiscount,
  evaluateStackedDiscountList,
  generateDiscountCode,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  DEFAULT_DISCOUNTS,
} from '../../src/modules/product-master/discounts/discount.service.js';
import {
  computeCampaignStatus,
} from '../../src/modules/product-master/discounts/utils/discount.utils.js';
import {
  DISCOUNT_TYPES,
  CAMPAIGN_STATUSES,
  DISCOUNT_SORT_FIELDS,
  STANDARD_DISCOUNT_TEMPLATES,
} from '../../src/modules/product-master/discounts/discount.types.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';

describe('Product Master: Discounts Unit Tests', () => {
  describe('Discount Mapper', () => {
    const mockDbDiscountRow = {
      id: 8,
      company_id: 1,
      company_name: 'Pooja Fashion Pvt Ltd',
      company_code: 'PF-001',
      discount_code: 'SEASON20',
      discount_name: 'Seasonal Sale 20%',
      discount_type: 'PERCENTAGE',
      discount_value: '20.0000',
      minimum_quantity: '2.000',
      maximum_discount: '1000.00',
      start_at: '2026-09-01T00:00:00.000Z',
      end_at: '2027-12-31T23:59:59.000Z',
      priority: 3,
      is_stackable: false,
      is_active: true,
      created_by: 2,
      created_by_name: 'Admin User',
      updated_by: 2,
      updated_by_name: 'Admin User',
      created_at: '2026-09-01T00:00:00.000Z',
      updated_at: '2026-09-01T00:00:00.000Z',
    };

    it('should map database entity to client DiscountDTO with parsed numbers and campaign status', () => {
      const dto = toDiscountDTO(mockDbDiscountRow);

      expect(dto).toBeDefined();
      expect(dto.id).toBe('8');
      expect(dto.company_id).toBe('1');
      expect(dto.discount_code).toBe('SEASON20');
      expect(dto.discount_name).toBe('Seasonal Sale 20%');
      expect(dto.discount_type).toBe('PERCENTAGE');
      expect(dto.discount_value).toBe(20.0);
      expect(dto.minimum_quantity).toBe(2.0);
      expect(dto.maximum_discount).toBe(1000.0);
      expect(dto.priority).toBe(3);
      expect(dto.is_stackable).toBe(false);
      expect(dto.is_active).toBe(true);
      expect(dto.campaign_status).toBe(CAMPAIGN_STATUSES.ACTIVE);
      expect(dto.is_currently_valid).toBe(true);
    });

    it('should mark inactive, upcoming, and expired campaigns accurately in DTO', () => {
      const inactive = toDiscountDTO({ ...mockDbDiscountRow, is_active: false });
      expect(inactive.campaign_status).toBe(CAMPAIGN_STATUSES.INACTIVE);
      expect(inactive.is_currently_valid).toBe(false);

      const future = new Date(Date.now() + 86400000).toISOString();
      const upcoming = toDiscountDTO({ ...mockDbDiscountRow, start_at: future, end_at: null });
      expect(upcoming.campaign_status).toBe(CAMPAIGN_STATUSES.UPCOMING);
      expect(upcoming.is_currently_valid).toBe(false);

      const past = new Date(Date.now() - 86400000).toISOString();
      const expired = toDiscountDTO({ ...mockDbDiscountRow, start_at: null, end_at: past });
      expect(expired.campaign_status).toBe(CAMPAIGN_STATUSES.EXPIRED);
      expect(expired.is_currently_valid).toBe(false);
    });

    it('should return null when input row is null or undefined', () => {
      expect(toDiscountDTO(null)).toBeNull();
      expect(toDiscountDTO(undefined)).toBeNull();
    });

    it('should map array of discount rows', () => {
      const dtos = toDiscountsDTO([mockDbDiscountRow]);
      expect(dtos).toHaveLength(1);
      expect(dtos[0].id).toBe('8');
      expect(toDiscountsDTO(null)).toEqual([]);
    });
  });

  describe('Validation Schemas (034_discounts.sql constraints)', () => {
    describe('createDiscountSchema', () => {
      it('should validate valid percentage discount payload', () => {
        const payload = {
          company_id: '1',
          discount_code: 'welcome10',
          discount_name: 'Welcome 10%',
          discount_type: 'PERCENTAGE',
          discount_value: 10,
          minimum_quantity: 1,
          maximum_discount: 500,
        };

        const result = createDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.discount_code).toBe('WELCOME10');
        expect(result.data.priority).toBe(0);
        expect(result.data.is_stackable).toBe(false);
        expect(result.data.is_active).toBe(true);
      });

      it('should validate valid fixed amount discount payload without optional discount_code or company_id', () => {
        const payload = {
          discount_name: 'Flat 500 Off',
          discount_type: 'fixed_amount',
          discount_value: 500,
          is_stackable: 'true',
          is_active: 1,
        };

        const result = createDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.discount_type).toBe('FIXED_AMOUNT');
        expect(result.data.discount_code).toBeUndefined();
        expect(result.data.is_stackable).toBe(true);
        expect(result.data.is_active).toBe(true);
      });

      it('should allow discount_value = 0 matching chk_discounts_value (>= 0)', () => {
        const payload = {
          company_id: '1',
          discount_code: 'ZERO_DISC',
          discount_name: 'Zero Promo',
          discount_type: 'FIXED_AMOUNT',
          discount_value: 0,
        };
        const result = createDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.discount_value).toBe(0);
      });

      it('should reject empty or missing discount_value instead of coercing null/empty string to 0', () => {
        expect(
          createDiscountSchema.safeParse({
            discount_name: 'Test',
            discount_type: 'FIXED_AMOUNT',
            discount_value: '',
          }).success
        ).toBe(false);

        expect(
          createDiscountSchema.safeParse({
            discount_name: 'Test',
            discount_type: 'FIXED_AMOUNT',
            discount_value: null,
          }).success
        ).toBe(false);
      });

      it('should reject missing required identifiers', () => {
        expect(createDiscountSchema.safeParse({ discount_name: 'Sale' }).success).toBe(false);
      });

      it('should reject whitespace-only discount_code or discount_name (chk_discounts_code/name)', () => {
        expect(
          createDiscountSchema.safeParse({
            discount_code: '   ',
            discount_name: 'Sale',
            discount_type: 'PERCENTAGE',
            discount_value: 10,
          }).success
        ).toBe(false);

        expect(
          createDiscountSchema.safeParse({
            discount_code: 'SALE10',
            discount_name: '   ',
            discount_type: 'PERCENTAGE',
            discount_value: 10,
          }).success
        ).toBe(false);
      });

      it('should reject percentage discount exceeding 100% (chk_discounts_percentage)', () => {
        const payload = {
          company_id: '1',
          discount_code: 'MEGA150',
          discount_name: 'Mega 150%',
          discount_type: 'PERCENTAGE',
          discount_value: 150,
        };

        const result = createDiscountSchema.safeParse(payload);
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('Percentage discount cannot exceed 100%');
      });

      it('should reject negative discount value, non-positive minimum_quantity, and negative maximum_discount', () => {
        expect(
          createDiscountSchema.safeParse({
            company_id: '1',
            discount_code: 'NEG',
            discount_name: 'Negative',
            discount_type: 'PERCENTAGE',
            discount_value: -10,
          }).success
        ).toBe(false);

        expect(
          createDiscountSchema.safeParse({
            discount_name: 'Bad Qty',
            discount_type: 'PERCENTAGE',
            discount_value: 10,
            minimum_quantity: 0,
          }).success
        ).toBe(false);

        expect(
          createDiscountSchema.safeParse({
            discount_name: 'Bad Cap',
            discount_type: 'PERCENTAGE',
            discount_value: 10,
            maximum_discount: -1,
          }).success
        ).toBe(false);
      });

      it('should reject invalid numeric strings for optional numeric fields', () => {
        expect(
          createDiscountSchema.safeParse({
            discount_name: 'Bad Str Qty',
            discount_type: 'PERCENTAGE',
            discount_value: 10,
            minimum_quantity: 'not-a-number',
          }).success
        ).toBe(false);
      });

      it('should reject when end_at is before or equal to start_at (chk_discounts_dates)', () => {
        const payload = {
          company_id: '1',
          discount_code: 'ERR_DATE',
          discount_name: 'Date Error',
          discount_type: 'PERCENTAGE',
          discount_value: 10,
          start_at: '2026-10-01T00:00:00.000Z',
          end_at: '2026-09-01T00:00:00.000Z',
        };

        const result = createDiscountSchema.safeParse(payload);
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('end_at must be after start_at');
      });
    });

    describe('updateDiscountSchema', () => {
      it('should validate partial update payload', () => {
        const result = updateDiscountSchema.safeParse({
          discount_name: 'Revised Seasonal Sale',
          maximum_discount: 1200,
        });
        expect(result.success).toBe(true);
      });

      it('should keep omitted fields undefined to avoid database overwrites', () => {
        const result = updateDiscountSchema.safeParse({
          discount_name: 'Only Name Update',
        });
        expect(result.success).toBe(true);
        expect(result.data.minimum_quantity).toBeUndefined();
        expect(result.data.maximum_discount).toBeUndefined();
        expect(result.data.start_at).toBeUndefined();
        expect(result.data.end_at).toBeUndefined();
      });

      it('should reject percentage discount exceeding 100% on update', () => {
        const result = updateDiscountSchema.safeParse({
          discount_type: 'PERCENTAGE',
          discount_value: 120,
        });
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('Percentage discount cannot exceed 100%');
      });
    });

    describe('updateDiscountStatusSchema', () => {
      it('should validate boolean and string active status', () => {
        expect(updateDiscountStatusSchema.safeParse({ is_active: false }).data.is_active).toBe(false);
        expect(updateDiscountStatusSchema.safeParse({ is_active: 'true' }).data.is_active).toBe(true);
      });
    });

    describe('calculateDiscountSchema', () => {
      it('should validate calculation payload with direct type and value', () => {
        const payload = {
          amount: 2000,
          quantity: 2,
          discount_type: 'PERCENTAGE',
          discount_value: 20,
          maximum_discount: 500,
          as_of: '2026-09-23T12:00:00Z',
        };

        const result = calculateDiscountSchema.safeParse(payload);
        expect(result.success).toBe(true);
        expect(result.data.quantity).toBe(2);
        expect(result.data.as_of).toBe('2026-09-23T12:00:00Z');
      });

      it('should validate calculation payload with discount_code or discount_ids', () => {
        expect(
          calculateDiscountSchema.safeParse({ amount: 1500, discount_code: 'welcome10' }).success
        ).toBe(true);
        expect(
          calculateDiscountSchema.safeParse({ amount: 1500, discount_ids: [1, '2'] }).success
        ).toBe(true);
      });

      it('should reject calculation if both discount_id and discount_type/value are missing', () => {
        const result = calculateDiscountSchema.safeParse({ amount: 1000 });
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('Either discount_id or both');
      });

      it('should reject percentage calculation exceeding 100%', () => {
        const result = calculateDiscountSchema.safeParse({
          amount: 1000,
          discount_type: 'PERCENTAGE',
          discount_value: 105,
        });
        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain('Percentage discount cannot exceed 100%');
      });
    });

    describe('Param & Query Schemas', () => {
      it('should validate param schemas', () => {
        expect(discountIdParamSchema.safeParse({ id: '5' }).success).toBe(true);
        expect(companyIdParamSchema.safeParse({ companyId: '1' }).success).toBe(true);
        expect(discountCodeParamSchema.safeParse({ companyId: '1', discountCode: 'WELCOME10' }).success).toBe(true);
        expect(discountCodeParamSchema.safeParse({ discountCode: 'WELCOME10' }).success).toBe(true);
      });

      it('should validate getDiscountsQuerySchema with campaign_status and currently_valid filters', () => {
        const result = getDiscountsQuerySchema.safeParse({
          page: '2',
          limit: '10',
          discount_type: 'percentage',
          campaign_status: 'active',
          currently_valid: 'true',
          is_stackable: 'false',
        });
        expect(result.success).toBe(true);
        expect(result.data.discount_type).toBe('PERCENTAGE');
        expect(result.data.campaign_status).toBe('ACTIVE');
        expect(result.data.currently_valid).toBe(true);
        expect(result.data.is_stackable).toBe(false);
        expect(result.data.sort_by).toBe(DISCOUNT_SORT_FIELDS.PRIORITY);
      });

      it('should validate getAllDiscountsQuerySchema, stats, check-name, check-code, seed schemas', () => {
        expect(getAllDiscountsQuerySchema.safeParse({ is_active: 'true', search: 'SALE' }).success).toBe(true);
        expect(getDiscountStatsQuerySchema.safeParse({ company_id: '1' }).success).toBe(true);
        expect(checkDiscountNameQuerySchema.safeParse({ name: 'Welcome' }).success).toBe(true);
        expect(checkDiscountCodeQuerySchema.safeParse({ code: 'WELCOME10' }).success).toBe(true);
        expect(seedDefaultDiscountsSchema.safeParse({}).success).toBe(true);
      });
    });
  });

  describe('Discount Utilities & Multi-Tenant Isolation', () => {
    it('should auto-generate clean uppercase codes from campaign names or values', () => {
      expect(generateDiscountCode('Festive Special 25%')).toBe('FESTIVE_SPECIAL_25');
      expect(generateDiscountCode('New Customer Welcome 10%')).toBe('NEW_CUSTOMER_WELCOME_10');
      expect(generateDiscountCode('', 'FIXED_AMOUNT', 500)).toBe('FLAT_500');
      expect(generateDiscountCode(null, 'PERCENTAGE', 15)).toBe('DISC_15');
    });

    it('should compute accurate campaign statuses for given reference timestamps', () => {
      const ref = new Date('2026-12-06T12:00:00Z').getTime();
      expect(computeCampaignStatus({ is_active: false }, ref)).toBe('INACTIVE');
      expect(
        computeCampaignStatus({ is_active: true, start_at: '2026-12-10T00:00:00Z' }, ref)
      ).toBe('UPCOMING');
      expect(
        computeCampaignStatus({ is_active: true, end_at: '2026-12-01T00:00:00Z' }, ref)
      ).toBe('EXPIRED');
      expect(
        computeCampaignStatus(
          { is_active: true, start_at: '2026-12-01T00:00:00Z', end_at: '2026-12-20T00:00:00Z' },
          ref
        )
      ).toBe('ACTIVE');
    });

    it('should enforce strict company isolation in resolveEffectiveCompanyId', () => {
      const superadmin = { id: 1, role: 'SUPERADMIN' };
      const tenantUser = { id: 5, role: 'STAFF', companyId: 2 };

      expect(canUserSelectCompany(superadmin)).toBe(true);
      expect(canUserSelectCompany(tenantUser)).toBe(false);
      expect(resolveEffectiveCompanyId(superadmin, 3)).toBe(3);
      expect(resolveEffectiveCompanyId(tenantUser, null)).toBe(2);
      expect(() => resolveEffectiveCompanyId(tenantUser, 99)).toThrow(ForbiddenError);
    });
  });

  describe('Discount Calculation Engine', () => {
    it('should calculate uncapped percentage discount', async () => {
      const calc = await calculateDiscount({
        amount: 2000,
        quantity: 1,
        discount_type: 'PERCENTAGE',
        discount_value: 20,
      });

      expect(calc.is_applicable).toBe(true);
      expect(calc.raw_discount).toBe(400);
      expect(calc.applied_discount).toBe(400);
      expect(calc.final_amount).toBe(1600);
      expect(calc.savings_percentage).toBe(20.0);
    });

    it('should cap percentage discount when exceeding maximum_discount', async () => {
      const calc = await calculateDiscount({
        amount: 10000,
        quantity: 1,
        discount_type: 'PERCENTAGE',
        discount_value: 20,
        maximum_discount: 1000,
      });

      expect(calc.is_applicable).toBe(true);
      expect(calc.raw_discount).toBe(2000);
      expect(calc.applied_discount).toBe(1000);
      expect(calc.maximum_discount_cap).toBe(1000);
      expect(calc.final_amount).toBe(9000);
      expect(calc.savings_percentage).toBe(10.0);
    });

    it('should calculate fixed amount discount', async () => {
      const calc = await calculateDiscount({
        amount: 2500,
        quantity: 1,
        discount_type: 'FIXED_AMOUNT',
        discount_value: 500,
      });

      expect(calc.is_applicable).toBe(true);
      expect(calc.applied_discount).toBe(500);
      expect(calc.final_amount).toBe(2000);
      expect(calc.savings_percentage).toBe(20.0);
    });

    it('should reject discount when quantity is less than minimum_quantity', async () => {
      const calc = await calculateDiscount({
        amount: 3000,
        quantity: 2,
        minimum_quantity: 5,
        discount_type: 'PERCENTAGE',
        discount_value: 15,
      });

      expect(calc.is_applicable).toBe(false);
      expect(calc.applied_discount).toBe(0);
      expect(calc.final_amount).toBe(3000);
      expect(calc.reason_inapplicable).toContain('Minimum quantity of 5 required');
    });

    it('should not allow discount to exceed original amount', async () => {
      const calc = await calculateDiscount({
        amount: 600,
        quantity: 1,
        discount_type: 'FIXED_AMOUNT',
        discount_value: 1000,
      });

      expect(calc.is_applicable).toBe(true);
      expect(calc.applied_discount).toBe(600);
      expect(calc.final_amount).toBe(0);
      expect(calc.savings_percentage).toBe(100.0);
    });

    it('should evaluate stacked vs non-stackable priority rules accurately', () => {
      const records = [
        {
          id: 5,
          company_id: 1,
          discount_code: 'BULK15',
          discount_name: 'Bulk 15%',
          discount_type: 'PERCENTAGE',
          discount_value: '15.0000',
          minimum_quantity: '5.000',
          maximum_discount: '2500.00',
          priority: 5,
          is_stackable: true,
          is_active: true,
          start_at: null,
          end_at: null,
        },
        {
          id: 6,
          company_id: 1,
          discount_code: 'VIP5',
          discount_name: 'VIP Stackable 10%',
          discount_type: 'PERCENTAGE',
          discount_value: '10.0000',
          minimum_quantity: '1.000',
          maximum_discount: null,
          priority: 4,
          is_stackable: true,
          is_active: true,
          start_at: null,
          end_at: null,
        },
        {
          id: 2,
          company_id: 1,
          discount_code: 'FLAT500',
          discount_name: 'Flat 500 Off',
          discount_type: 'FIXED_AMOUNT',
          discount_value: '500.0000',
          minimum_quantity: '1.000',
          maximum_discount: null,
          priority: 2,
          is_stackable: false,
          is_active: true,
          start_at: null,
          end_at: null,
        },
      ];

      const stacked = evaluateStackedDiscountList({
        amount: 4000,
        quantity: 5,
        records,
      });

      // BULK15 (stackable, priority 5) -> 15% of 4000 = 600 (remaining 3400)
      // VIP5   (stackable, priority 4) -> 10% of 3400 = 340 (remaining 3060)
      // FLAT500 (is_stackable: false, priority 2) -> skipped since totalDiscount > 0
      expect(stacked.is_applicable).toBe(true);
      expect(stacked.applied_discount).toBe(940);
      expect(stacked.final_amount).toBe(3060);
      expect(stacked.discounts[0].is_applicable).toBe(true);
      expect(stacked.discounts[1].is_applicable).toBe(true);
      expect(stacked.discounts[2].is_applicable).toBe(false);
    });

    it('should verify standard discount promotional templates exist and match DEFAULT_DISCOUNTS', () => {
      expect(Object.values(DISCOUNT_TYPES)).toEqual(['PERCENTAGE', 'FIXED_AMOUNT']);
      expect(STANDARD_DISCOUNT_TEMPLATES).toHaveLength(8);
      expect(DEFAULT_DISCOUNTS).toEqual(STANDARD_DISCOUNT_TEMPLATES);
      const codes = STANDARD_DISCOUNT_TEMPLATES.map((t) => t.discount_code);
      expect(codes).toEqual([
        'SUMMER10',
        'FESTIVE15',
        'SHIRT100',
        'BUY2GET10',
        'CLEARANCE20',
        'FLAT200',
        'KIDS5',
        'FABRIC50',
      ]);
    });
  });

  describe('Express Route & Controller Middleware Pipeline', () => {
    const validToken = jwt.sign(
      { id: 1, role: 'SUPERADMIN', role_code: 'SUPERADMIN' },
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

    it('should register all expected discount endpoints cleanly before parameterized /:id route', () => {
      const registeredRoutes = discountRoutes.stack
        .filter((layer) => layer.route)
        .map((layer) => ({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods).map((m) => m.toUpperCase()),
        }));

      const findIndex = (path, method) =>
        registeredRoutes.findIndex((r) => r.path === path && r.methods.includes(method));

      const idGetIdx = findIndex('/:id', 'GET');
      expect(idGetIdx).toBeGreaterThan(-1);
      expect(findIndex('/all', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/stats', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/check-name', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/check-code', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/company/:companyId', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/code/:companyId/:discountCode', 'GET')).toBeLessThan(idGetIdx);
      expect(findIndex('/code/:discountCode', 'GET')).toBeLessThan(idGetIdx);

      expect(findIndex('/seed-defaults', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/seed/:companyId', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/calculate', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/', 'POST')).toBeGreaterThan(-1);
      expect(findIndex('/:id', 'PUT')).toBeGreaterThan(-1);
      expect(findIndex('/:id/status', 'PATCH')).toBeGreaterThan(-1);
      expect(findIndex('/:id', 'DELETE')).toBeGreaterThan(-1);
    });

    it('should require JWT authentication (401) across protected discount routes', async () => {
      const req = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/discounts' };
      const res = createMockRes();
      const next = jest.fn((err) => {
        if (err) errorHandler(err, req, res, () => {});
      });

      await verifyToken(req, res, next);
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should execute authenticated controller calculateDiscount returning 200 response', async () => {
      const req = {
        headers: { authorization: `Bearer ${validToken}` },
        method: 'POST',
        originalUrl: '/api/discounts/calculate',
        body: {
          amount: 2000,
          quantity: 1,
          discount_type: 'PERCENTAGE',
          discount_value: 20,
          maximum_discount: 300,
        },
      };
      const res = createMockRes();

      await verifyToken(req, res, () => {});
      expect(req.user).toBeDefined();

      const validator = validate(calculateDiscountSchema, 'body');
      await validator(req, res, () => {});

      await discountController.calculateDiscount(req, res, (err) => {
        throw err;
      });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.applied_discount).toBe(300);
      expect(res.body.data.final_amount).toBe(1700);
    });

    it('should return 400 Validation Error when creating discount with invalid percentage (>100)', async () => {
      const req = {
        headers: {},
        method: 'POST',
        originalUrl: '/api/discounts',
        body: {
          company_id: 1,
          discount_name: 'Too High',
          discount_type: 'PERCENTAGE',
          discount_value: 120,
        },
      };
      const res = createMockRes();

      const validator = validate(createDiscountSchema, 'body');
      await validator(req, res, (err) => {
        if (err) errorHandler(err, req, res, () => {});
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation Error');
    });
  });
});
