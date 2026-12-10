import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

import supplierManagementRoutes from '../../src/modules/Supplier Management/supplierManagement.routes.js';
import supplierGroupRoutes from '../../src/modules/Supplier Management/supplierGroups/supplierGroup.routes.js';
import supplierRoutes from '../../src/modules/Supplier Management/suppliers/supplier.routes.js';
import supplierAddressRoutes from '../../src/modules/Supplier Management/supplierAddresses/supplierAddress.routes.js';
import supplierContactRoutes from '../../src/modules/Supplier Management/supplierContacts/supplierContact.routes.js';
import supplierBankAccountRoutes from '../../src/modules/Supplier Management/supplierBankAccounts/supplierBankAccount.routes.js';
import supplierDocumentRoutes from '../../src/modules/Supplier Management/supplierDocuments/supplierDocument.routes.js';
import supplierTransactionRoutes from '../../src/modules/Supplier Management/supplierTransactions/supplierTransaction.routes.js';

import * as supplierGroupController from '../../src/modules/Supplier Management/supplierGroups/supplierGroup.controller.js';
import * as supplierController from '../../src/modules/Supplier Management/suppliers/supplier.controller.js';
import * as supplierTransactionController from '../../src/modules/Supplier Management/supplierTransactions/supplierTransaction.controller.js';

import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';

import {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveCompanyScopedActorId,
  deriveSupplierDisplayName,
  IFSC_REGEX,
  GSTIN_REGEX,
  PAN_REGEX,
  formatSequenceCode,
  normalizeUpperCode,
} from '../../src/modules/Supplier Management/shared/supplierManagement.utils.js';

import { toSupplierGroupDTO } from '../../src/modules/Supplier Management/supplierGroups/supplierGroup.mapper.js';
import { toSupplierDTO } from '../../src/modules/Supplier Management/suppliers/supplier.mapper.js';
import { toSupplierAddressDTO } from '../../src/modules/Supplier Management/supplierAddresses/supplierAddress.mapper.js';
import { toSupplierContactDTO } from '../../src/modules/Supplier Management/supplierContacts/supplierContact.mapper.js';
import { toSupplierBankAccountDTO } from '../../src/modules/Supplier Management/supplierBankAccounts/supplierBankAccount.mapper.js';
import { toSupplierDocumentDTO } from '../../src/modules/Supplier Management/supplierDocuments/supplierDocument.mapper.js';
import {
  toSupplierTransactionDTO,
  toSupplierOutstandingDTO,
} from '../../src/modules/Supplier Management/supplierTransactions/supplierTransaction.mapper.js';

import {
  createSupplierGroupSchema,
  updateSupplierGroupSchema,
} from '../../src/modules/Supplier Management/supplierGroups/supplierGroup.validation.js';
import {
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
} from '../../src/modules/Supplier Management/suppliers/supplier.validation.js';
import { createSupplierAddressSchema } from '../../src/modules/Supplier Management/supplierAddresses/supplierAddress.validation.js';
import { createSupplierContactSchema } from '../../src/modules/Supplier Management/supplierContacts/supplierContact.validation.js';
import { createSupplierBankAccountSchema } from '../../src/modules/Supplier Management/supplierBankAccounts/supplierBankAccount.validation.js';
import { createSupplierDocumentSchema } from '../../src/modules/Supplier Management/supplierDocuments/supplierDocument.validation.js';
import {
  createSupplierTransactionSchema,
  recordSupplierPaymentSchema,
  reverseSupplierTransactionSchema,
} from '../../src/modules/Supplier Management/supplierTransactions/supplierTransaction.validation.js';

describe('Supplier Management Module - Unit & Pipeline Tests', () => {
  describe('Shared Multi-Tenancy, Composite-FK & Helper Utilities', () => {
    it('should isolate company selection to SUPERADMIN and unattached ADMIN', () => {
      expect(canUserSelectCompany({ id: 1, role: 'SUPERADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 2, roleCode: 'ADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 3, role: 'ADMIN', company_id: 1 })).toBe(false);
      expect(canUserSelectCompany({ id: 4, role: 'MANAGER', companyId: 2 })).toBe(false);

      expect(resolveEffectiveCompanyId({ id: 3, role: 'ADMIN', company_id: 1 }, null)).toBe(1);
      expect(() =>
        resolveEffectiveCompanyId({ id: 3, role: 'ADMIN', company_id: 1 }, 2)
      ).toThrow(ForbiddenError);
      expect(() => assertTenantAccess({ id: 3, role: 'MANAGER', company_id: 1 }, 2)).toThrow(
        ForbiddenError
      );
    });

    it('should resolve company-scoped actor IDs safely for composite FKs on users(company_id, id)', async () => {
      const mockDb = {
        query: jest.fn(async () => ({ rows: [], rowCount: 0 })),
      };

      expect(
        await resolveCompanyScopedActorId(mockDb, { id: 10, company_id: 1 }, 10, 1)
      ).toBe(10);
      expect(
        await resolveCompanyScopedActorId(mockDb, { id: 10, company_id: 2 }, 10, 1)
      ).toBeNull();
      // Platform SUPERADMIN without matching users row for company 1 yields null safely
      expect(
        await resolveCompanyScopedActorId(mockDb, { id: 1, role: 'SUPERADMIN' }, 1, 1)
      ).toBeNull();
      expect(mockDb.query).toHaveBeenCalledTimes(1);
    });

    it('should derive supplier display names and validate GSTIN/PAN/IFSC formats', () => {
      expect(
        deriveSupplierDisplayName({
          supplier_name: 'Kanchi Kamakshi Silks Pvt Ltd',
          display_name: null,
        })
      ).toBe('Kanchi Kamakshi Silks Pvt Ltd');
      expect(
        deriveSupplierDisplayName({
          supplier_name: 'Kanchi Kamakshi Silks Pvt Ltd',
          display_name: 'Kanchi Silks',
        })
      ).toBe('Kanchi Silks');

      expect(GSTIN_REGEX.test('33AABCK1234F1Z5')).toBe(true);
      expect(PAN_REGEX.test('AABCK1234F')).toBe(true);
      expect(IFSC_REGEX.test('SBIN0000845')).toBe(true);
      expect(IFSC_REGEX.test('BADIFSC')).toBe(false);

      expect(formatSequenceCode('SUP-', 1, 4)).toBe('SUP-0001');
      expect(formatSequenceCode('ST-', 12, 5)).toBe('ST-00012');
      expect(normalizeUpperCode('handloom weaver 1')).toBe('HANDLOOM_WEAVER_1');
    });
  });

  describe('DTO Mappers across all 7 tables', () => {
    it('should map supplier groups, suppliers, addresses, contacts, bank accounts, and documents accurately', () => {
      const groupDto = toSupplierGroupDTO({
        id: 1,
        company_id: 1,
        group_code: 'MANUFACTURER',
        group_name: 'Direct Manufacturers',
        default_credit_limit: '500000.00',
        default_credit_days: 45,
        is_active: true,
        supplier_count: '4',
      });
      expect(groupDto).toMatchObject({
        id: '1',
        group_code: 'MANUFACTURER',
        default_credit_limit: 500000,
        default_credit_days: 45,
        supplier_count: 4,
      });

      const supDto = toSupplierDTO({
        id: 101,
        company_id: 1,
        supplier_code: 'SUP-0001',
        supplier_type: 'business',
        supplier_name: 'Kanchi Kamakshi Silks',
        gst_registration_type: 'regular',
        credit_limit: '500000',
        credit_days: 45,
        opening_balance: '10000',
        opening_balance_type: 'payable',
        status: 'active',
        total_credit: '35000',
        total_debit: '20000',
        outstanding_balance: '15000',
      });
      expect(supDto).toMatchObject({
        id: '101',
        supplier_code: 'SUP-0001',
        total_credit: 35000,
        total_debit: 20000,
        outstanding_balance: 15000,
      });

      const addrDto = toSupplierAddressDTO({
        id: 1,
        company_id: 1,
        supplier_id: 101,
        address_type: 'warehouse',
        address_line1: 'Ring Road',
        city: 'Surat',
        is_default_billing: false,
        is_default_shipping: true,
        is_active: true,
      });
      expect(addrDto.is_default_shipping).toBe(true);
      expect(addrDto.address_type).toBe('warehouse');

      const contactDto = toSupplierContactDTO({
        id: 1,
        company_id: 1,
        supplier_id: 101,
        contact_name: 'Natarajan V',
        is_primary: true,
        is_active: true,
      });
      expect(contactDto.is_primary).toBe(true);

      const bankDto = toSupplierBankAccountDTO({
        id: 1,
        company_id: 1,
        supplier_id: 101,
        bank_name: 'State Bank of India',
        account_holder_name: 'Kanchi Silks',
        account_number: '301122330001',
        account_type: 'current',
        ifsc_code: 'SBIN0000845',
        is_primary: true,
        is_active: true,
      });
      expect(bankDto).toMatchObject({
        bank_name: 'State Bank of India',
        ifsc_code: 'SBIN0000845',
        is_primary: true,
      });

      const docDto = toSupplierDocumentDTO({
        id: 1,
        company_id: 1,
        supplier_id: 101,
        document_type: 'agreement',
        file_name: 'agreement.pdf',
        file_key: 'suppliers/company-1/supplier-101/agreement.pdf',
        file_size: '204800',
        expiry_date: '2020-01-01',
      });
      expect(docDto.file_size).toBe(204800);
      expect(docDto.expiry_date).toBe('2020-01-01');
      expect(docDto.is_expired).toBe(true);
    });

    it('should compute supplier outstanding payable as Credit - Debit and distinguish advance balance', () => {
      const txDto = toSupplierTransactionDTO({
        id: 1,
        company_id: 1,
        branch_id: 1,
        supplier_id: 101,
        transaction_no: 'ST-00002',
        transaction_date: '2026-12-03',
        transaction_type: 'purchase',
        debit_amount: '0',
        credit_amount: '25000',
        running_balance: '35000',
      });
      expect(txDto.credit_amount).toBe(25000);
      expect(txDto.running_balance).toBe(35000);
      expect(txDto.transaction_date).toBe('2026-12-03');

      const payableOut = toSupplierOutstandingDTO({
        id: 101,
        company_id: 1,
        supplier_code: 'SUP-0001',
        supplier_name: 'Kanchi Kamakshi Silks',
        supplier_type: 'business',
        status: 'active',
        credit_limit: '50000',
        credit_days: 30,
        total_debit: '20000',
        total_credit: '35000',
        outstanding_payable: '15000',
      });
      expect(payableOut.outstanding_payable).toBe(15000);
      expect(payableOut.balance_type).toBe('payable');
      expect(payableOut.available_credit).toBe(35000);

      const advanceOut = toSupplierOutstandingDTO({
        id: 102,
        company_id: 1,
        supplier_code: 'SUP-0002',
        supplier_name: 'Surat Textile Hub',
        supplier_type: 'business',
        status: 'active',
        credit_limit: '50000',
        total_debit: '10000',
        total_credit: '0',
      });
      expect(advanceOut.outstanding_payable).toBe(-10000);
      expect(advanceOut.balance_type).toBe('advance');
    });
  });

  describe('Zod Validation Schemas', () => {
    it('should validate supplier groups, suppliers, addresses, contacts, bank accounts, and documents', () => {
      expect(
        createSupplierGroupSchema.safeParse({
          group_name: 'Silk Artisans',
          default_credit_limit: 50000,
          default_credit_days: 30,
        }).success
      ).toBe(true);

      expect(
        updateSupplierGroupSchema.safeParse({}).success
      ).toBe(false);

      expect(
        createSupplierSchema.safeParse({
          supplier_name: 'Kanchi Silk House',
          gstin: 'INVALID_GSTIN',
        }).success
      ).toBe(false);

      const validSupplier = createSupplierSchema.safeParse({
        supplier_name: 'Kanchi Silk House',
        gst_registration_type: 'regular',
        gstin: '33aabck1234f1z5',
        pan_number: 'aabck1234f',
        opening_balance: 10000,
        opening_balance_type: 'payable',
        addresses: [{ address_type: 'both', address_line1: '42 Gandhi Rd' }],
        contacts: [{ contact_name: 'Natarajan V', is_primary: true }],
        bank_accounts: [
          {
            bank_name: 'SBI',
            account_holder_name: 'Kanchi Silk House',
            account_number: '123456789',
            ifsc_code: 'sbin0000845',
          },
        ],
      });
      expect(validSupplier.success).toBe(true);
      expect(validSupplier.data.gstin).toBe('33AABCK1234F1Z5');
      expect(validSupplier.data.pan_number).toBe('AABCK1234F');
      expect(validSupplier.data.bank_accounts[0].ifsc_code).toBe('SBIN0000845');

      expect(updateSupplierSchema.safeParse({}).success).toBe(false);
      expect(updateSupplierStatusSchema.safeParse({ status: 'blocked' }).success).toBe(true);

      expect(
        createSupplierAddressSchema.safeParse({
          supplier_id: '1',
          address_type: 'warehouse',
          address_line1: 'Plot 18 Textile Road',
        }).success
      ).toBe(true);

      expect(
        createSupplierContactSchema.safeParse({
          supplier_id: '1',
          contact_name: 'Suresh',
          email: 'suresh@example.com',
        }).success
      ).toBe(true);

      expect(
        createSupplierBankAccountSchema.safeParse({
          supplier_id: '1',
          bank_name: 'HDFC Bank',
          account_holder_name: 'Kanchi Silks',
          account_number: '502000112233',
          ifsc_code: 'INVALID',
        }).success
      ).toBe(false);

      const docParsed = createSupplierDocumentSchema.safeParse({
        supplier_id: '1',
        document_type: 'GST',
        file_name: 'gst.pdf',
        file_key: 'suppliers/1/gst.pdf',
      });
      expect(docParsed.success).toBe(true);
      expect(docParsed.data.document_type).toBe('gst');

      expect(
        createSupplierDocumentSchema.safeParse({
          supplier_id: '1',
          document_type: 'invalid_doc',
          file_name: 'x.pdf',
          file_key: 'x',
        }).success
      ).toBe(false);
    });

    it('should enforce strict XOR debit/credit invariant and payment validation on supplier transactions', () => {
      // Purchase credit succeeds
      expect(
        createSupplierTransactionSchema.safeParse({
          supplier_id: '101',
          transaction_type: 'purchase',
          debit_amount: 0,
          credit_amount: 25000,
        }).success
      ).toBe(true);

      // Payment debit succeeds
      expect(
        createSupplierTransactionSchema.safeParse({
          supplier_id: '101',
          transaction_type: 'payment',
          debit_amount: 15000,
          credit_amount: 0,
        }).success
      ).toBe(true);

      // Both > 0 must fail
      expect(
        createSupplierTransactionSchema.safeParse({
          supplier_id: '101',
          transaction_type: 'purchase',
          debit_amount: 100,
          credit_amount: 50,
        }).success
      ).toBe(false);

      // Both 0 must fail
      expect(
        createSupplierTransactionSchema.safeParse({
          supplier_id: '101',
          transaction_type: 'adjustment',
          debit_amount: 0,
          credit_amount: 0,
        }).success
      ).toBe(false);

      expect(
        recordSupplierPaymentSchema.safeParse({
          supplier_id: '101',
          amount: 15000,
        }).success
      ).toBe(true);

      expect(
        recordSupplierPaymentSchema.safeParse({
          supplier_id: '101',
          amount: 0,
        }).success
      ).toBe(false);

      expect(
        reverseSupplierTransactionSchema.safeParse({
          description: 'Reversing duplicate purchase entry',
        }).success
      ).toBe(true);
    });
  });

  describe('Express Router Mounting, Ordering, Auth, Tenant Guards & Postman Parity', () => {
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

    it('should register static and scoped routes before /:id on all 7 Supplier Management routers', () => {
      expect(getRouteIndex(supplierGroupRoutes, '/all', 'GET')).toBeLessThan(
        getRouteIndex(supplierGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierGroupRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(supplierGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierGroupRoutes, '/check-code', 'GET')).toBeLessThan(
        getRouteIndex(supplierGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierGroupRoutes, '/seed-defaults', 'POST')).toBeGreaterThan(-1);

      expect(getRouteIndex(supplierRoutes, '/all', 'GET')).toBeLessThan(
        getRouteIndex(supplierRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(supplierRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierRoutes, '/outstanding', 'GET')).toBeLessThan(
        getRouteIndex(supplierRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierRoutes, '/payables', 'GET')).toBeLessThan(
        getRouteIndex(supplierRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierRoutes, '/:id/summary', 'GET')).toBeLessThan(
        getRouteIndex(supplierRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(supplierAddressRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(supplierAddressRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierContactRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(supplierContactRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierBankAccountRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(supplierBankAccountRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierDocumentRoutes, '/supplier/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(supplierDocumentRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(supplierTransactionRoutes, '/outstanding', 'GET')).toBeLessThan(
        getRouteIndex(supplierTransactionRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierTransactionRoutes, '/payables', 'GET')).toBeLessThan(
        getRouteIndex(supplierTransactionRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierTransactionRoutes, '/statement/:supplierId', 'GET')).toBeLessThan(
        getRouteIndex(supplierTransactionRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(supplierTransactionRoutes, '/payment', 'POST')).toBeGreaterThan(-1);
      expect(getRouteIndex(supplierTransactionRoutes, '/:id/reverse', 'POST')).toBeGreaterThan(-1);

      // Umbrella router mounts all 7 sub-modules (6 hyphen/underscore pairs + /suppliers = 13)
      expect(supplierManagementRoutes.stack).toHaveLength(13);
    });

    it('should detect all 7 Supplier Management prefixes + umbrella prefix in apiDetector', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/supplier-groups' }).module).toBe(
        'SUPPLIER_GROUP'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/suppliers' }).module).toBe(
        'SUPPLIER'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/supplier-addresses' }).module).toBe(
        'SUPPLIER_ADDRESS'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/supplier-contacts' }).module).toBe(
        'SUPPLIER_CONTACT'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/supplier-bank-accounts' }).module
      ).toBe('SUPPLIER_BANK_ACCOUNT');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/supplier-documents' }).module).toBe(
        'SUPPLIER_DOCUMENT'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/supplier-transactions/statement/1' })
          .module
      ).toBe('SUPPLIER_TRANSACTION');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/supplier-management/suppliers' }).module
      ).toBe('SUPPLIER_MANAGEMENT');
    });

    it('should return 401 on unauthenticated request and 403 on cross-company access across controllers', async () => {
      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/suppliers' };
      const unauthRes = createMockRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      const crossTenantControllers = [
        supplierGroupController.getStats,
        supplierController.getStats,
        supplierTransactionController.getOutstandingReport,
      ];

      for (const handler of crossTenantControllers) {
        const req = {
          headers: { authorization: `Bearer ${tenantToken}` },
          method: 'GET',
          originalUrl: '/api/suppliers/stats?company_id=99',
          query: { company_id: '99' },
        };
        const res = createMockRes();
        await verifyToken(req, res, () => {});
        await handler(req, res, (err) => {
          if (err) errorHandler(err, req, res, () => {});
        });
        expect(res.statusCode).toBe(403);
      }
    });

    it('should return 400 Validation Error when invalid supplier transaction XOR payload reaches validator', async () => {
      const req = {
        headers: { authorization: `Bearer ${tenantToken}` },
        method: 'POST',
        originalUrl: '/api/supplier-transactions',
        body: {
          supplier_id: '101',
          transaction_type: 'purchase',
          debit_amount: 100,
          credit_amount: 100,
        },
      };
      const res = createMockRes();
      await verifyToken(req, res, () => {});
      await validate(createSupplierTransactionSchema, 'body')(req, res, (err) => {
        if (err) errorHandler(err, req, res, () => {});
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Validation Error');
    });

    it('should maintain 1:1 route parity between Express routers and Postman collection', () => {
      const postmanPath = path.resolve(
        'src/modules/Supplier Management/postman/suppliers.postman_collection.json'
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
        ['/api/supplier-groups', supplierGroupRoutes],
        ['/api/suppliers', supplierRoutes],
        ['/api/supplier-addresses', supplierAddressRoutes],
        ['/api/supplier-contacts', supplierContactRoutes],
        ['/api/supplier-bank-accounts', supplierBankAccountRoutes],
        ['/api/supplier-documents', supplierDocumentRoutes],
        ['/api/supplier-transactions', supplierTransactionRoutes],
      ];

      const missing = [];
      for (const [mountPrefix, router] of routerMounts) {
        for (const layer of router.stack) {
          if (!layer.route) continue;
          const normalizedRoute = `${mountPrefix}${layer.route.path === '/' ? '' : layer.route.path}`
            .replace(/\/:[A-Za-z0-9_]+/g, '/:param');
          for (const method of Object.keys(layer.route.methods)) {
            const key = `${method.toUpperCase()} ${normalizedRoute}`;
            if (!postmanRequests.has(key)) {
              missing.push(key);
            }
          }
        }
      }

      expect(missing).toEqual([]);
    });
  });
});

