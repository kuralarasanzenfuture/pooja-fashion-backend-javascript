import { jest } from '@jest/globals';
import {
  REALISTIC_SUPPLIER_GROUPS,
  REALISTIC_SUPPLIERS,
  REALISTIC_SUPPLIER_LEDGER_ENTRIES,
  seedSuppliers,
} from '../../src/database/seeders/supplier.seeder.js';
import { DEFAULT_SUPPLIER_GROUPS } from '../../src/modules/Supplier Management/supplierGroups/supplierGroup.types.js';
import {
  GSTIN_REGEX,
  PAN_REGEX,
  IFSC_REGEX,
} from '../../src/modules/Supplier Management/shared/supplierManagement.utils.js';
import { createSupplierSchema } from '../../src/modules/Supplier Management/suppliers/supplier.validation.js';

describe('Supplier Seeder - 50 Supplier Dataset Integrity & Transactional Execution', () => {
  it('should define TEXTILE, GARMENT, FABRIC, and ACCESSORY supplier groups matching default tiers', () => {
    expect(REALISTIC_SUPPLIER_GROUPS).toEqual([
      expect.objectContaining({
        group_code: 'TEXTILE',
        group_name: 'Textile Wholesalers',
        default_credit_limit: 100000,
        default_credit_days: 30,
      }),
      expect.objectContaining({
        group_code: 'GARMENT',
        group_name: 'Garment Manufacturers',
        default_credit_limit: 200000,
        default_credit_days: 45,
      }),
      expect.objectContaining({
        group_code: 'FABRIC',
        group_name: 'Fabric Suppliers',
        default_credit_limit: 150000,
        default_credit_days: 30,
      }),
      expect.objectContaining({
        group_code: 'ACCESSORY',
        group_name: 'Accessories Suppliers',
        default_credit_limit: 50000,
        default_credit_days: 15,
      }),
    ]);

    expect(DEFAULT_SUPPLIER_GROUPS.map((g) => g.group_code)).toEqual([
      'TEXTILE',
      'GARMENT',
      'FABRIC',
      'ACCESSORY',
    ]);
  });

  it('should define exactly 50 unique realistic suppliers (SUP-0001 to SUP-0050) matching showcase rows and DB constraints', () => {
    expect(REALISTIC_SUPPLIERS).toHaveLength(50);

    const codes = REALISTIC_SUPPLIERS.map((s) => s.supplier_code);
    const phones = REALISTIC_SUPPLIERS.map((s) => s.phone);
    const emails = REALISTIC_SUPPLIERS.map((s) => s.email);
    const gstins = REALISTIC_SUPPLIERS.map((s) => s.gstin).filter(Boolean);
    const pans = REALISTIC_SUPPLIERS.map((s) => s.pan_number).filter(Boolean);

    expect(new Set(codes).size).toBe(50);
    expect(new Set(phones).size).toBe(50);
    expect(new Set(emails).size).toBe(50);
    expect(new Set(gstins).size).toBe(gstins.length);
    expect(new Set(pans).size).toBe(pans.length);
    expect(codes[0]).toBe('SUP-0001');
    expect(codes[49]).toBe('SUP-0050');

    // Showcase SUP-0001..SUP-0004 exact fields, addresses & contacts
    expect(REALISTIC_SUPPLIERS[0]).toMatchObject({
      supplier_code: 'SUP-0001',
      supplier_name: 'Sri Lakshmi Textile Traders',
      group_code: 'TEXTILE',
      phone: '9876543210',
      gst_registration_type: 'regular',
      credit_limit: 100000,
      credit_days: 30,
      status: 'active',
    });
    expect(REALISTIC_SUPPLIERS[0].addresses[0]).toMatchObject({
      address_name: 'Main Office',
      city: 'Tiruppur',
      state: 'Tamil Nadu',
      postal_code: '641601',
      is_default_billing: true,
      is_default_shipping: true,
    });
    expect(REALISTIC_SUPPLIERS[0].contacts).toEqual([
      expect.objectContaining({
        contact_name: 'Ramesh Kumar',
        designation: 'Owner',
        phone: '9876543210',
        is_primary: true,
      }),
      expect.objectContaining({
        contact_name: 'Karthik',
        designation: 'Sales Manager',
        phone: '9876543214',
        is_primary: false,
      }),
    ]);

    expect(REALISTIC_SUPPLIERS[1]).toMatchObject({
      supplier_code: 'SUP-0002',
      supplier_name: 'Kovai Garments Manufacturing',
      group_code: 'GARMENT',
      phone: '9876543211',
      credit_limit: 200000,
      credit_days: 45,
    });
    expect(REALISTIC_SUPPLIERS[1].addresses[0]).toMatchObject({
      address_name: 'Factory Address',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      postal_code: '641018',
      is_default_billing: true,
      is_default_shipping: true,
    });

    expect(REALISTIC_SUPPLIERS[2]).toMatchObject({
      supplier_code: 'SUP-0003',
      supplier_name: 'Chennai Silk and Cotton House',
      group_code: 'FABRIC',
      phone: '9876543212',
      credit_limit: 150000,
      credit_days: 30,
    });
    expect(REALISTIC_SUPPLIERS[2].addresses[0]).toMatchObject({
      address_name: 'Main Branch',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postal_code: '600017',
      is_default_billing: true,
      is_default_shipping: true,
    });

    expect(REALISTIC_SUPPLIERS[3]).toMatchObject({
      supplier_code: 'SUP-0004',
      supplier_name: 'Fashion Accessories Depot',
      group_code: 'ACCESSORY',
      phone: '9876543213',
      gst_registration_type: 'unregistered',
      credit_limit: 50000,
      credit_days: 15,
    });
    expect(REALISTIC_SUPPLIERS[3].addresses[0]).toMatchObject({
      address_name: 'Warehouse',
      city: 'Erode',
      state: 'Tamil Nadu',
      postal_code: '638001',
      is_default_billing: true,
      is_default_shipping: true,
    });

    for (const sup of REALISTIC_SUPPLIERS) {
      if (sup.gstin) {
        expect(GSTIN_REGEX.test(sup.gstin)).toBe(true);
      }
      if (sup.pan_number) {
        expect(PAN_REGEX.test(sup.pan_number)).toBe(true);
      }
      for (const bank of sup.bank_accounts || []) {
        if (bank.ifsc_code) {
          expect(IFSC_REGEX.test(bank.ifsc_code)).toBe(true);
        }
      }

      const defaultBillingCount = (sup.addresses || []).filter((a) => a.is_default_billing).length;
      const defaultShippingCount = (sup.addresses || []).filter((a) => a.is_default_shipping).length;
      const primaryContactCount = (sup.contacts || []).filter((c) => c.is_primary).length;
      const primaryBankCount = (sup.bank_accounts || []).filter((b) => b.is_primary).length;
      expect(defaultBillingCount).toBeLessThanOrEqual(1);
      expect(defaultShippingCount).toBeLessThanOrEqual(1);
      expect(primaryContactCount).toBeLessThanOrEqual(1);
      expect(primaryBankCount).toBeLessThanOrEqual(1);

      const parsed = createSupplierSchema.safeParse(sup);
      expect(parsed.success).toBe(true);
    }

    // Verify SUP-0001 Accounts Payable ledger math matches Credit - Debit = 15,000 payable
    const sup1Ledger = REALISTIC_SUPPLIER_LEDGER_ENTRIES.filter((e) => e.supplier_code === 'SUP-0001');
    const sup1Credit = sup1Ledger.reduce((sum, e) => sum + e.credit_amount, 0);
    const sup1Debit = sup1Ledger.reduce((sum, e) => sum + e.debit_amount, 0);
    expect(sup1Credit).toBe(35000);
    expect(sup1Debit).toBe(20000);
    expect(sup1Credit - sup1Debit).toBe(15000);

    // Every ledger entry satisfies strict XOR constraint
    for (const entry of REALISTIC_SUPPLIER_LEDGER_ENTRIES) {
      const hasDebitOnly = entry.debit_amount > 0 && entry.credit_amount === 0;
      const hasCreditOnly = entry.credit_amount > 0 && entry.debit_amount === 0;
      expect(hasDebitOnly || hasCreditOnly).toBe(true);
    }
  });

  it('should seed all 50 suppliers and all linked sub-tables cleanly inside a single DB transaction', async () => {
    let nextId = 100;
    const queryMock = jest.fn(async (sql) => {
      const s = String(sql).trim();
      if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (s.includes('FROM companies')) {
        return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
      }
      if (s.includes('FROM branches')) {
        return { rows: [{ id: 1 }], rowCount: 1 };
      }
      if (s.includes('INSERT INTO supplier_groups') || s.includes('INSERT INTO suppliers')) {
        nextId += 1;
        return { rows: [{ id: nextId }], rowCount: 1 };
      }
      if (s.startsWith('SELECT 1 FROM')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    });

    const releaseMock = jest.fn();
    const mockPool = {
      connect: jest.fn(async () => ({ query: queryMock, release: releaseMock })),
    };

    const expectedAddresses = REALISTIC_SUPPLIERS.reduce((sum, s) => sum + s.addresses.length, 0);
    const expectedContacts = REALISTIC_SUPPLIERS.reduce((sum, s) => sum + s.contacts.length, 0);
    const expectedBanks = REALISTIC_SUPPLIERS.reduce((sum, s) => sum + s.bank_accounts.length, 0);
    const expectedDocs = REALISTIC_SUPPLIERS.reduce((sum, s) => sum + s.documents.length, 0);

    const stats = await seedSuppliers({ companyId: 1, pool: mockPool });
    expect(stats.totalCompanies).toBe(1);
    expect(stats.totalGroupsSeeded).toBe(4);
    expect(stats.totalSuppliersSeeded).toBe(50);
    expect(stats.totalAddressesSeeded).toBe(expectedAddresses);
    expect(stats.totalContactsSeeded).toBe(expectedContacts);
    expect(stats.totalBankAccountsSeeded).toBe(expectedBanks);
    expect(stats.totalDocumentsSeeded).toBe(expectedDocs);
    expect(stats.totalTransactionsSeeded).toBe(REALISTIC_SUPPLIER_LEDGER_ENTRIES.length);
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('should rollback transaction cleanly if a DB failure occurs during supplier seeding', async () => {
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

    await expect(seedSuppliers({ companyId: 1, pool: mockPool })).rejects.toThrow('Simulated DB Failure');
    expect(queryMock).toHaveBeenCalledWith('ROLLBACK');
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });
});
