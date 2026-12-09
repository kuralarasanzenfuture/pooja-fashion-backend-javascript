import { jest } from '@jest/globals';
import {
  REALISTIC_CUSTOMER_GROUPS,
  REALISTIC_CUSTOMERS,
  REALISTIC_SAMPLE_LEDGER_ENTRIES,
  REALISTIC_SAMPLE_RECEIPTS,
  seedCustomers,
} from '../../src/database/seeders/customer.seeder.js';
import {
  GSTIN_REGEX,
  PAN_REGEX,
} from '../../src/modules/Customer management/shared/customerManagement.utils.js';
import { createCustomerSchema } from '../../src/modules/Customer management/customers/customer.validation.js';

describe('Customer Seeder - 50 Customer Dataset Integrity & Transactional Execution', () => {
  it('should define RETAIL, WHOLESALE, and VIP groups matching sample credit terms', () => {
    expect(REALISTIC_CUSTOMER_GROUPS.map((g) => g.group_code)).toEqual([
      'RETAIL',
      'WHOLESALE',
      'VIP',
    ]);
    expect(REALISTIC_CUSTOMER_GROUPS[1]).toMatchObject({
      group_code: 'WHOLESALE',
      default_credit_limit: 50000,
      default_credit_days: 30,
    });
    expect(REALISTIC_CUSTOMER_GROUPS[2]).toMatchObject({
      group_code: 'VIP',
      default_credit_limit: 25000,
      default_credit_days: 15,
    });
  });

  it('should define exactly 50 unique realistic customers (CUS-0001 to CUS-0050) compliant with DB constraints', () => {
    expect(REALISTIC_CUSTOMERS).toHaveLength(50);

    const codes = REALISTIC_CUSTOMERS.map((c) => c.customer_code);
    const phones = REALISTIC_CUSTOMERS.map((c) => c.phone);
    const emails = REALISTIC_CUSTOMERS.map((c) => c.email);

    expect(new Set(codes).size).toBe(50);
    expect(new Set(phones).size).toBe(50);
    expect(new Set(emails).size).toBe(50);
    expect(codes[0]).toBe('CUS-0001');
    expect(codes[49]).toBe('CUS-0050');

    // Showcase customers remain intact
    expect(REALISTIC_CUSTOMERS[0].display_name).toBe('Ravi Kumar');
    expect(REALISTIC_CUSTOMERS[1].display_name).toBe('Priya');
    expect(REALISTIC_CUSTOMERS[2].display_name).toBe('Sri Lakshmi Textiles');
    expect(REALISTIC_CUSTOMERS[2].gstin).toBe('33ABCDE1234F1Z5');

    for (const cust of REALISTIC_CUSTOMERS) {
      if (cust.gstin) {
        expect(GSTIN_REGEX.test(cust.gstin)).toBe(true);
      }
      if (cust.pan_number) {
        expect(PAN_REGEX.test(cust.pan_number)).toBe(true);
      }

      // Check address and contact default-uniqueness constraints
      const defaultBillingCount = (cust.addresses || []).filter((a) => a.is_default_billing).length;
      const defaultShippingCount = (cust.addresses || []).filter((a) => a.is_default_shipping).length;
      const primaryContactCount = (cust.contacts || []).filter((c) => c.is_primary).length;
      expect(defaultBillingCount).toBeLessThanOrEqual(1);
      expect(defaultShippingCount).toBeLessThanOrEqual(1);
      expect(primaryContactCount).toBeLessThanOrEqual(1);

      // Validate through Zod schema
      const parsed = createCustomerSchema.safeParse({
        customer_code: cust.customer_code,
        customer_type: cust.customer_type,
        first_name: cust.first_name,
        last_name: cust.last_name,
        business_name: cust.business_name,
        display_name: cust.display_name,
        phone: cust.phone,
        email: cust.email,
        gender: cust.gender,
        gst_registration_type: cust.gst_registration_type,
        gstin: cust.gstin,
        pan_number: cust.pan_number,
        credit_limit: cust.credit_limit,
        credit_days: cust.credit_days,
        status: cust.status,
      });
      expect(parsed.success).toBe(true);
    }

    expect(REALISTIC_SAMPLE_LEDGER_ENTRIES).toHaveLength(10);
    expect(REALISTIC_SAMPLE_RECEIPTS).toHaveLength(5);
  });

  it('should seed all 50 customers and linked tables cleanly inside a single DB transaction', async () => {
    let nextId = 100;
    const queryMock = jest.fn(async (sql) => {
      const s = String(sql).trim();
      if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (s.includes('FROM companies')) {
        return { rows: [{ id: 1, company_name: 'Pooja Fashion', company_code: 'PF-001' }], rowCount: 1 };
      }
      if (s.includes('FROM branches')) {
        return { rows: [{ id: 1 }], rowCount: 1 };
      }
      if (s.includes('INSERT INTO customer_groups') || s.includes('INSERT INTO customers') || s.includes('INSERT INTO customer_receipts')) {
        nextId += 1;
        return { rows: [{ id: nextId }], rowCount: 1 };
      }
      if (s.startsWith('SELECT 1 FROM') || s.startsWith('SELECT id FROM customer_transactions') || s.startsWith('SELECT id FROM customer_receipts')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    });

    const releaseMock = jest.fn();
    const mockPool = {
      connect: jest.fn(async () => ({ query: queryMock, release: releaseMock })),
    };

    const stats = await seedCustomers({ companyId: 1, pool: mockPool });
    expect(stats.totalCompanies).toBe(1);
    expect(stats.totalGroupsSeeded).toBe(3);
    expect(stats.totalCustomersSeeded).toBe(50);
    expect(stats.totalAddressesSeeded).toBe(65);
    expect(stats.totalContactsSeeded).toBe(16);
    expect(stats.totalDocumentsSeeded).toBe(16);
    expect(stats.totalTransactionsSeeded).toBe(15);
    expect(stats.totalReceiptsSeeded).toBe(5);
    expect(stats.totalAllocationsSeeded).toBe(4);
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('should rollback transaction cleanly if a DB failure occurs during customer seeding', async () => {
    const queryMock = jest.fn(async (sql) => {
      const s = String(sql).trim();
      if (s === 'BEGIN' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (s.includes('FROM companies')) {
        return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
      }
      throw new Error('Simulated DB Failure');
    });
    const releaseMock = jest.fn();
    const mockPool = {
      connect: jest.fn(async () => ({ query: queryMock, release: releaseMock })),
    };

    await expect(seedCustomers({ companyId: 1, pool: mockPool })).rejects.toThrow('Simulated DB Failure');
    expect(queryMock).toHaveBeenCalledWith('ROLLBACK');
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });
});
