import { describe, it, expect, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import customerManagementRoutes from '../../src/modules/Customer management/customerManagement.routes.js';
import customerGroupRoutes from '../../src/modules/Customer management/customerGroups/customerGroup.routes.js';
import customerRoutes from '../../src/modules/Customer management/customers/customer.routes.js';
import customerAddressRoutes from '../../src/modules/Customer management/customerAddresses/customerAddress.routes.js';
import customerContactRoutes from '../../src/modules/Customer management/customerContacts/customerContact.routes.js';
import customerDocumentRoutes from '../../src/modules/Customer management/customerDocuments/customerDocument.routes.js';
import customerTransactionRoutes from '../../src/modules/Customer management/customerTransactions/customerTransaction.routes.js';
import customerReceiptRoutes from '../../src/modules/Customer management/customerReceipts/customerReceipt.routes.js';
import customerReceiptAllocationRoutes from '../../src/modules/Customer management/customerReceiptAllocations/customerReceiptAllocation.routes.js';

import * as customerGroupController from '../../src/modules/Customer management/customerGroups/customerGroup.controller.js';
import * as customerController from '../../src/modules/Customer management/customers/customer.controller.js';
import * as customerTransactionController from '../../src/modules/Customer management/customerTransactions/customerTransaction.controller.js';
import * as customerReceiptController from '../../src/modules/Customer management/customerReceipts/customerReceipt.controller.js';

import { verifyToken } from '../../src/middlewares/auth.middleware.js';
import { validate } from '../../src/middlewares/validation.middleware.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import { detectApiContext } from '../../src/shared/utils/logger/apiDetector.js';
import ForbiddenError from '../../src/shared/errors/ForbiddenError.js';

import {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  deriveCustomerDisplayName,
  formatSequenceCode,
  normalizeUpperCode,
} from '../../src/modules/Customer management/shared/customerManagement.utils.js';

import { toCustomerGroupDTO } from '../../src/modules/Customer management/customerGroups/customerGroup.mapper.js';
import { toCustomerDTO } from '../../src/modules/Customer management/customers/customer.mapper.js';
import { toCustomerAddressDTO } from '../../src/modules/Customer management/customerAddresses/customerAddress.mapper.js';
import { toCustomerContactDTO } from '../../src/modules/Customer management/customerContacts/customerContact.mapper.js';
import { toCustomerDocumentDTO } from '../../src/modules/Customer management/customerDocuments/customerDocument.mapper.js';
import {
  toCustomerTransactionDTO,
  toCustomerOutstandingDTO,
} from '../../src/modules/Customer management/customerTransactions/customerTransaction.mapper.js';
import { toCustomerReceiptDTO } from '../../src/modules/Customer management/customerReceipts/customerReceipt.mapper.js';
import { toCustomerReceiptAllocationDTO } from '../../src/modules/Customer management/customerReceiptAllocations/customerReceiptAllocation.mapper.js';

import {
  createCustomerGroupSchema,
  updateCustomerGroupSchema,
} from '../../src/modules/Customer management/customerGroups/customerGroup.validation.js';
import {
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
} from '../../src/modules/Customer management/customers/customer.validation.js';
import { createCustomerAddressSchema } from '../../src/modules/Customer management/customerAddresses/customerAddress.validation.js';
import { createCustomerContactSchema } from '../../src/modules/Customer management/customerContacts/customerContact.validation.js';
import { createCustomerDocumentSchema } from '../../src/modules/Customer management/customerDocuments/customerDocument.validation.js';
import { createCustomerTransactionSchema } from '../../src/modules/Customer management/customerTransactions/customerTransaction.validation.js';
import {
  createCustomerReceiptSchema,
  cancelCustomerReceiptSchema,
} from '../../src/modules/Customer management/customerReceipts/customerReceipt.validation.js';
import {
  createAllocationSchema,
  bulkAllocateReceiptSchema,
} from '../../src/modules/Customer management/customerReceiptAllocations/customerReceiptAllocation.validation.js';

describe('Customer Management Module - Unit & Pipeline Tests', () => {
  describe('Shared Multi-Tenancy & Helper Utilities', () => {
    it('should isolate company selection to SUPERADMIN and unattached ADMIN', () => {
      expect(canUserSelectCompany({ id: 1, role: 'SUPERADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 2, roleCode: 'ADMIN' })).toBe(true);
      expect(canUserSelectCompany({ id: 3, role: 'ADMIN', company_id: 1 })).toBe(false);
      expect(canUserSelectCompany({ id: 4, role: 'CASHIER', companyId: 2 })).toBe(false);

      expect(resolveEffectiveCompanyId({ id: 3, role: 'ADMIN', company_id: 1 }, null)).toBe(1);
      expect(() =>
        resolveEffectiveCompanyId({ id: 3, role: 'ADMIN', company_id: 1 }, 2)
      ).toThrow(ForbiddenError);
      expect(() => assertTenantAccess({ id: 3, role: 'CASHIER', company_id: 1 }, 2)).toThrow(
        ForbiddenError
      );
    });

    it('should derive customer display names and format codes cleanly', () => {
      expect(
        deriveCustomerDisplayName({
          customer_type: 'individual',
          first_name: 'Ravi',
          last_name: 'Kumar',
        })
      ).toBe('Ravi Kumar');
      expect(
        deriveCustomerDisplayName({
          customer_type: 'business',
          business_name: 'Sri Lakshmi Textiles',
        })
      ).toBe('Sri Lakshmi Textiles');
      expect(formatSequenceCode('CUS-', 1, 4)).toBe('CUS-0001');
      expect(formatSequenceCode('CT-', 12, 5)).toBe('CT-00012');
      expect(normalizeUpperCode('retail_vip 1')).toBe('RETAIL_VIP_1');
    });
  });

  describe('DTO Mappers across All 8 Tables', () => {
    it('should map CustomerGroup, Customer, Address, Contact, and Document DTOs accurately', () => {
      const grpDto = toCustomerGroupDTO({
        id: 2,
        company_id: 1,
        group_code: 'WHOLESALE',
        group_name: 'Wholesale Customer',
        default_credit_limit: '50000.00',
        default_credit_days: 30,
        is_active: true,
        customer_count: 5,
      });
      expect(grpDto.default_credit_limit).toBe(50000);
      expect(grpDto.default_credit_days).toBe(30);
      expect(grpDto.customer_count).toBe(5);

      const custDto = toCustomerDTO({
        id: 103,
        company_id: 1,
        customer_group_id: 2,
        customer_code: 'CUS-0003',
        customer_type: 'business',
        display_name: 'Sri Lakshmi Textiles',
        gst_registration_type: 'regular',
        gstin: '33ABCDE1234F1Z5',
        pan_number: 'ABCDE1234F',
        credit_limit: '50000.00',
        credit_days: 30,
        status: 'active',
        total_debit: '5000.00',
        total_credit: '3000.00',
        outstanding_balance: '2000.00',
      });
      expect(custDto.outstanding_balance).toBe(2000);
      expect(custDto.gstin).toBe('33ABCDE1234F1Z5');

      const addrDto = toCustomerAddressDTO({
        id: 1,
        company_id: 1,
        customer_id: 101,
        address_type: 'both',
        address_line1: '12 Gandhi Road',
        city: 'Krishnagiri',
        state: 'Tamil Nadu',
        is_default_billing: true,
        is_default_shipping: true,
        is_active: true,
      });
      expect(addrDto.is_default_billing).toBe(true);
      expect(addrDto.country).toBe('India');

      const contactDto = toCustomerContactDTO({
        id: 1,
        company_id: 1,
        customer_id: 103,
        contact_name: 'Rajesh',
        designation: 'Owner',
        is_primary: true,
        is_active: true,
      });
      expect(contactDto.is_primary).toBe(true);

      const docDto = toCustomerDocumentDTO({
        id: 1,
        company_id: 1,
        customer_id: 103,
        document_type: 'GST_CERTIFICATE',
        file_name: 'gst_certificate.pdf',
        file_key: 'customers/samples/gst_certificate.pdf',
        file_size: 204800,
      });
      expect(docDto.file_size).toBe(204800);
    });

    it('should map Ledger Transaction, Outstanding Summary, Receipt, and Allocation DTOs', () => {
      const txDto = toCustomerTransactionDTO({
        id: 1,
        company_id: 1,
        customer_id: 101,
        transaction_no: 'CT-00001',
        transaction_type: 'sale',
        debit_amount: '5000.00',
        credit_amount: '0.00',
        running_balance: '5000.00',
      });
      expect(txDto.debit_amount).toBe(5000);
      expect(txDto.running_balance).toBe(5000);

      const outDto = toCustomerOutstandingDTO({
        id: 101,
        company_id: 1,
        customer_code: 'CUS-0001',
        display_name: 'Ravi Kumar',
        credit_limit: '10000.00',
        total_debit: '5000.00',
        total_credit: '3000.00',
        outstanding_balance: '2000.00',
      });
      expect(outDto.available_credit).toBe(8000);

      const recDto = toCustomerReceiptDTO({
        id: 1,
        company_id: 1,
        customer_id: 101,
        receipt_no: 'CR-00001',
        amount: '1000.00',
        allocated_amount: '600.00',
        payment_method: 'cash',
        status: 'posted',
      });
      expect(recDto.unallocated_amount).toBe(400);

      const allocDto = toCustomerReceiptAllocationDTO({
        id: 1,
        company_id: 1,
        customer_id: 101,
        receipt_id: 1,
        sales_id: 501,
        allocated_amount: '600.00',
      });
      expect(allocDto.allocated_amount).toBe(600);
    });
  });

  describe('Zod Validation Schemas across All 8 Tables', () => {
    it('should validate customer group creation and reject empty updates', () => {
      const ok = createCustomerGroupSchema.safeParse({
        group_name: 'Wholesale Customer',
        default_credit_limit: 50000,
        default_credit_days: 30,
      });
      expect(ok.success).toBe(true);
      expect(updateCustomerGroupSchema.safeParse({}).success).toBe(false);
    });

    it('should validate GSTIN and PAN formats on customer schema and reject invalid ones', () => {
      const validBiz = createCustomerSchema.safeParse({
        customer_type: 'business',
        business_name: 'Sri Lakshmi Textiles',
        gst_registration_type: 'regular',
        gstin: '33abcde1234f1z5',
        pan_number: 'abcde1234f',
      });
      expect(validBiz.success).toBe(true);
      expect(validBiz.data.gstin).toBe('33ABCDE1234F1Z5');
      expect(validBiz.data.pan_number).toBe('ABCDE1234F');

      const badGstin = createCustomerSchema.safeParse({
        display_name: 'Test Biz',
        gstin: 'INVALID123',
      });
      expect(badGstin.success).toBe(false);

      const badPan = createCustomerSchema.safeParse({
        display_name: 'Test Ind',
        pan_number: '12345ABCDE',
      });
      expect(badPan.success).toBe(false);

      expect(updateCustomerSchema.safeParse({}).success).toBe(false);
      expect(updateCustomerStatusSchema.safeParse({ status: 'blocked' }).success).toBe(true);
      expect(updateCustomerStatusSchema.safeParse({ status: 'deleted' }).success).toBe(false);
    });

    it('should validate addresses, contacts, and documents payloads', () => {
      expect(
        createCustomerAddressSchema.safeParse({
          customer_id: '101',
          address_type: 'billing',
          address_line1: '108 Main Street',
          city: 'Salem',
          state: 'Tamil Nadu',
          is_default_billing: true,
        }).success
      ).toBe(true);

      expect(
        createCustomerContactSchema.safeParse({
          customer_id: '103',
          contact_name: 'Rajesh',
          designation: 'Owner',
          is_primary: true,
        }).success
      ).toBe(true);

      const docOk = createCustomerDocumentSchema.safeParse({
        customer_id: '103',
        document_type: 'gst_certificate',
        file_name: 'gst.pdf',
        file_key: 'customers/gst.pdf',
      });
      expect(docOk.success).toBe(true);
      expect(docOk.data.document_type).toBe('GST_CERTIFICATE');
    });

    it('should enforce strict ledger XOR (debit vs credit) and receipt allocation bounds', () => {
      expect(
        createCustomerTransactionSchema.safeParse({
          customer_id: '101',
          transaction_type: 'sale',
          debit_amount: 5000,
          credit_amount: 0,
        }).success
      ).toBe(true);

      expect(
        createCustomerTransactionSchema.safeParse({
          customer_id: '101',
          transaction_type: 'sale_payment',
          debit_amount: 0,
          credit_amount: 2000,
        }).success
      ).toBe(true);

      // Both > 0 must fail
      expect(
        createCustomerTransactionSchema.safeParse({
          customer_id: '101',
          transaction_type: 'sale',
          debit_amount: 100,
          credit_amount: 50,
        }).success
      ).toBe(false);

      // Both 0 must fail
      expect(
        createCustomerTransactionSchema.safeParse({
          customer_id: '101',
          transaction_type: 'adjustment',
          debit_amount: 0,
          credit_amount: 0,
        }).success
      ).toBe(false);

      // Receipt inline allocations exceeding receipt amount must fail
      expect(
        createCustomerReceiptSchema.safeParse({
          customer_id: '101',
          amount: 1000,
          payment_method: 'upi',
          allocations: [
            { sales_id: '501', allocated_amount: 700 },
            { sales_id: '502', allocated_amount: 500 },
          ],
        }).success
      ).toBe(false);

      expect(
        cancelCustomerReceiptSchema.safeParse({
          cancellation_reason: 'Cheque bounced',
          release_allocations: true,
        }).success
      ).toBe(true);

      expect(
        createAllocationSchema.safeParse({
          receipt_id: '1',
          sales_id: '501',
          allocated_amount: 1000,
        }).success
      ).toBe(true);

      expect(
        bulkAllocateReceiptSchema.safeParse({
          receipt_id: '1',
          allocations: [],
        }).success
      ).toBe(false);
    });
  });

  describe('Express Router Mounting, Ordering, Auth & Tenant Guards', () => {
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

    const getRouteIndex = (router, path, method) => {
      const routes = router.stack
        .filter((l) => l.route)
        .map((l) => ({
          path: l.route.path,
          methods: Object.keys(l.route.methods).map((m) => m.toUpperCase()),
        }));
      return routes.findIndex((r) => r.path === path && r.methods.includes(method));
    };

    it('should register static and scoped routes before /:id on all Customer Management routers', () => {
      expect(getRouteIndex(customerGroupRoutes, '/all', 'GET')).toBeLessThan(
        getRouteIndex(customerGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerGroupRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(customerGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerGroupRoutes, '/check-code', 'GET')).toBeLessThan(
        getRouteIndex(customerGroupRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerGroupRoutes, '/seed-defaults', 'POST')).toBeGreaterThan(-1);

      expect(getRouteIndex(customerRoutes, '/all', 'GET')).toBeLessThan(
        getRouteIndex(customerRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(customerRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerRoutes, '/outstanding', 'GET')).toBeLessThan(
        getRouteIndex(customerRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerRoutes, '/:id/summary', 'GET')).toBeLessThan(
        getRouteIndex(customerRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(customerAddressRoutes, '/customer/:customerId', 'GET')).toBeLessThan(
        getRouteIndex(customerAddressRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerContactRoutes, '/customer/:customerId', 'GET')).toBeLessThan(
        getRouteIndex(customerContactRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerDocumentRoutes, '/customer/:customerId', 'GET')).toBeLessThan(
        getRouteIndex(customerDocumentRoutes, '/:id', 'GET')
      );

      expect(getRouteIndex(customerTransactionRoutes, '/outstanding', 'GET')).toBeLessThan(
        getRouteIndex(customerTransactionRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerTransactionRoutes, '/statement/:customerId', 'GET')).toBeLessThan(
        getRouteIndex(customerTransactionRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerTransactionRoutes, '/:id/reverse', 'POST')).toBeGreaterThan(-1);

      expect(getRouteIndex(customerReceiptRoutes, '/stats', 'GET')).toBeLessThan(
        getRouteIndex(customerReceiptRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerReceiptRoutes, '/:id/allocations', 'GET')).toBeLessThan(
        getRouteIndex(customerReceiptRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerReceiptRoutes, '/:id/cancel', 'POST')).toBeGreaterThan(-1);

      expect(getRouteIndex(customerReceiptAllocationRoutes, '/receipt/:receiptId', 'GET')).toBeLessThan(
        getRouteIndex(customerReceiptAllocationRoutes, '/:id', 'GET')
      );
      expect(getRouteIndex(customerReceiptAllocationRoutes, '/sales/:salesId', 'GET')).toBeLessThan(
        getRouteIndex(customerReceiptAllocationRoutes, '/:id', 'GET')
      );

      // Umbrella router mounts all 8 sub-modules (7 hyphen/underscore pairs + /customers = 15)
      expect(customerManagementRoutes.stack).toHaveLength(15);
    });

    it('should detect all 8 Customer Management prefixes in apiDetector', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/customer-groups' }).module).toBe(
        'CUSTOMER_GROUP'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/customers' }).module).toBe(
        'CUSTOMER'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/customer-addresses' }).module).toBe(
        'CUSTOMER_ADDRESS'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/customer-contacts' }).module).toBe(
        'CUSTOMER_CONTACT'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/customer-documents' }).module).toBe(
        'CUSTOMER_DOCUMENT'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/customer-transactions/statement/1' })
          .module
      ).toBe('CUSTOMER_TRANSACTION');
      expect(detectApiContext({ method: 'POST', originalUrl: '/api/customer-receipts' }).module).toBe(
        'CUSTOMER_RECEIPT'
      );
      expect(
        detectApiContext({ method: 'POST', originalUrl: '/api/customer-receipt-allocations' })
          .module
      ).toBe('CUSTOMER_RECEIPT_ALLOCATION');
    });

    it('should return 401 on unauthenticated request and 403 on cross-company access across controllers', async () => {
      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/customers' };
      const unauthRes = createMockRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      const crossTenantControllers = [
        customerGroupController.getStats,
        customerController.getStats,
        customerTransactionController.getOutstandingReport,
        customerReceiptController.getStats,
      ];

      for (const handler of crossTenantControllers) {
        const req = {
          headers: { authorization: `Bearer ${tenantToken}` },
          method: 'GET',
          originalUrl: '/api/customers/stats?company_id=99',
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

    it('should return 400 Validation Error when invalid customer transaction XOR payload reaches validator', async () => {
      const req = {
        headers: { authorization: `Bearer ${tenantToken}` },
        method: 'POST',
        originalUrl: '/api/customer-transactions',
        body: {
          customer_id: '101',
          transaction_type: 'sale',
          debit_amount: 100,
          credit_amount: 100,
        },
      };
      const res = createMockRes();
      await verifyToken(req, res, () => {});
      await validate(createCustomerTransactionSchema, 'body')(req, res, (err) => {
        if (err) errorHandler(err, req, res, () => {});
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Validation Error');
    });
  });
});

