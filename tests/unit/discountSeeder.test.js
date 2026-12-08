import { jest } from '@jest/globals';
import { REALISTIC_DISCOUNTS, seedDiscounts } from '../../src/database/seeders/discount.seeder.js';

describe('Discount Seeder - Standard Promotional Campaigns & Multi-Company Execution', () => {
  describe('Standard Discounts Dataset Integrity (034_discounts.sql)', () => {
    it('should define 8 standard retail promotional discounts', () => {
      expect(Array.isArray(REALISTIC_DISCOUNTS)).toBe(true);
      expect(REALISTIC_DISCOUNTS.length).toBe(8);
    });

    it('should contain all 8 requested discount codes in exact order', () => {
      const codes = REALISTIC_DISCOUNTS.map((d) => d.discount_code);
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

    it('should match the exact values specified for all 8 seed records', () => {
      expect(REALISTIC_DISCOUNTS[0]).toMatchObject({
        discount_code: 'SUMMER10',
        discount_name: 'Summer Sale 10%',
        discount_type: 'PERCENTAGE',
        discount_value: 10,
        minimum_quantity: null,
        maximum_discount: 500,
      });
      expect(REALISTIC_DISCOUNTS[1]).toMatchObject({
        discount_code: 'FESTIVE15',
        discount_name: 'Festival Offer 15%',
        discount_type: 'PERCENTAGE',
        discount_value: 15,
        minimum_quantity: null,
        maximum_discount: 1000,
      });
      expect(REALISTIC_DISCOUNTS[2]).toMatchObject({
        discount_code: 'SHIRT100',
        discount_name: 'Shirt Discount ₹100',
        discount_type: 'FIXED_AMOUNT',
        discount_value: 100,
        minimum_quantity: 1,
        maximum_discount: null,
      });
      expect(REALISTIC_DISCOUNTS[3]).toMatchObject({
        discount_code: 'BUY2GET10',
        discount_name: 'Buy 2 Get 10% Off',
        discount_type: 'PERCENTAGE',
        discount_value: 10,
        minimum_quantity: 2,
        maximum_discount: 300,
      });
      expect(REALISTIC_DISCOUNTS[4]).toMatchObject({
        discount_code: 'CLEARANCE20',
        discount_name: 'Clearance Sale 20%',
        discount_type: 'PERCENTAGE',
        discount_value: 20,
        minimum_quantity: null,
        maximum_discount: 2000,
      });
      expect(REALISTIC_DISCOUNTS[5]).toMatchObject({
        discount_code: 'FLAT200',
        discount_name: 'Flat ₹200 Discount',
        discount_type: 'FIXED_AMOUNT',
        discount_value: 200,
        minimum_quantity: null,
        maximum_discount: null,
      });
      expect(REALISTIC_DISCOUNTS[6]).toMatchObject({
        discount_code: 'KIDS5',
        discount_name: 'Kids Wear 5% Off',
        discount_type: 'PERCENTAGE',
        discount_value: 5,
        minimum_quantity: null,
        maximum_discount: 250,
      });
      expect(REALISTIC_DISCOUNTS[7]).toMatchObject({
        discount_code: 'FABRIC50',
        discount_name: 'Fabric Discount ₹50',
        discount_type: 'FIXED_AMOUNT',
        discount_value: 50,
        minimum_quantity: 2,
        maximum_discount: null,
      });
    });

    it('each discount should satisfy all 034_discounts.sql CHECK constraints', () => {
      REALISTIC_DISCOUNTS.forEach((discount) => {
        expect(discount.discount_code.trim().length).toBeGreaterThan(0);
        expect(discount.discount_code.length).toBeLessThanOrEqual(50);
        expect(discount.discount_name.trim().length).toBeGreaterThan(0);
        expect(discount.discount_name.length).toBeLessThanOrEqual(150);
        expect(['PERCENTAGE', 'FIXED_AMOUNT']).toContain(discount.discount_type);
        expect(discount.discount_value).toBeGreaterThanOrEqual(0);
        if (discount.discount_type === 'PERCENTAGE') {
          expect(discount.discount_value).toBeLessThanOrEqual(100);
        }
        if (discount.minimum_quantity !== null) {
          expect(discount.minimum_quantity).toBeGreaterThan(0);
        }
        if (discount.maximum_discount !== null) {
          expect(discount.maximum_discount).toBeGreaterThanOrEqual(0);
        }
        expect(Number.isInteger(discount.priority)).toBe(true);
        expect(typeof discount.is_stackable).toBe('boolean');
        expect(discount.is_active).toBe(true);
      });
    });
  });

  describe('seedDiscounts Multi-Company Execution with Client Mocking', () => {
    let mockClient;
    let mockPool;

    beforeEach(() => {
      mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };
      mockPool = {
        connect: jest.fn().mockResolvedValue(mockClient),
      };
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should seed all 8 discount campaigns across ALL existing companies in the database', async () => {
      const mockCompanies = [
        { id: 1, company_name: 'Pooja Fashion Main Store', company_code: 'PF-001' },
        { id: 2, company_name: 'Pooja Fashion Wholesale', company_code: 'PF-002' },
      ];

      mockClient.query.mockImplementation((queryText, values) => {
        if (typeof queryText === 'string') {
          if (queryText.includes('SELECT 1 FROM product_discounts')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.startsWith('BEGIN') || queryText.startsWith('COMMIT')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('TRUNCATE TABLE discounts')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('FROM companies ORDER BY id ASC')) {
            return Promise.resolve({ rows: mockCompanies, rowCount: mockCompanies.length });
          }
          if (queryText.includes('SELECT id FROM discounts')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO discounts')) {
            return Promise.resolve({
              rows: [
                {
                  id: 700 + Math.floor(Math.random() * 100),
                  company_id: values[0],
                  discount_code: values[1],
                  discount_name: values[2],
                  discount_type: values[3],
                  discount_value: values[4],
                  minimum_quantity: values[5],
                  maximum_discount: values[6],
                  start_at: values[7],
                  end_at: values[8],
                  priority: values[9],
                  is_stackable: values[10],
                  is_active: values[11],
                },
              ],
              rowCount: 1,
            });
          }
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      const result = await seedDiscounts({ pool: mockPool });

      expect(mockPool.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);

      expect(result.totalCompanies).toBe(2);
      expect(result.totalDiscountsSeeded).toBe(16);
      expect(result.companies).toHaveLength(2);
      expect(result.companies[0].discountsCount).toBe(8);
      expect(result.companies[1].discountsCount).toBe(8);
    });

    it('should update existing discounts when already present and referenced by product_discounts', async () => {
      const mockCompanies = [{ id: 1, company_name: 'Pooja Fashion', company_code: 'PF-001' }];

      mockClient.query.mockImplementation((queryText, values) => {
        if (typeof queryText === 'string') {
          if (queryText.includes('SELECT 1 FROM product_discounts')) {
            return Promise.resolve({ rowCount: 1, rows: [{ '1': 1 }] });
          }
          if (queryText.startsWith('BEGIN') || queryText.startsWith('COMMIT')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('FROM companies ORDER BY id ASC')) {
            return Promise.resolve({ rows: mockCompanies, rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM discounts')) {
            return Promise.resolve({ rows: [{ id: 701 }], rowCount: 1 });
          }
          if (queryText.includes('UPDATE discounts')) {
            return Promise.resolve({
              rows: [
                {
                  id: 701,
                  company_id: 1,
                  discount_code: values[0],
                  discount_name: values[1],
                  discount_type: values[2],
                  discount_value: values[3],
                  minimum_quantity: values[4],
                  maximum_discount: values[5],
                  start_at: values[6],
                  end_at: values[7],
                  priority: values[8],
                  is_stackable: values[9],
                  is_active: values[10],
                },
              ],
              rowCount: 1,
            });
          }
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      const result = await seedDiscounts({ pool: mockPool });

      expect(result.totalCompanies).toBe(1);
      expect(result.totalDiscountsSeeded).toBe(8);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it('should seed discounts for a specific companyId when requested', async () => {
      mockClient.query.mockImplementation((queryText, values) => {
        if (typeof queryText === 'string') {
          if (queryText.includes('SELECT 1 FROM product_discounts')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.startsWith('BEGIN') || queryText.startsWith('COMMIT')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('WHERE id = $1')) {
            return Promise.resolve({
              rows: [{ id: values[0], company_name: 'Target Store', company_code: 'PF-TARGET' }],
              rowCount: 1,
            });
          }
          if (queryText.includes('SELECT id FROM discounts')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO discounts')) {
            return Promise.resolve({
              rows: [
                {
                  id: 701,
                  company_id: values[0],
                  discount_code: values[1],
                  discount_name: values[2],
                  discount_type: values[3],
                  discount_value: values[4],
                },
              ],
              rowCount: 1,
            });
          }
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      const result = await seedDiscounts({ companyId: 99, pool: mockPool });

      expect(result.totalCompanies).toBe(1);
      expect(result.totalDiscountsSeeded).toBe(8);
      expect(result.companies[0].companyId).toBe(99);
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it('should rollback transaction and release client on database error', async () => {
      mockClient.query.mockImplementation((queryText) => {
        if (typeof queryText === 'string') {
          if (queryText.includes('SELECT 1 FROM product_discounts')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.startsWith('BEGIN')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('FROM companies ORDER BY id ASC')) {
            return Promise.reject(new Error('Simulated Database Crash'));
          }
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      await expect(seedDiscounts({ pool: mockPool })).rejects.toThrow('Simulated Database Crash');
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });
  });
});
