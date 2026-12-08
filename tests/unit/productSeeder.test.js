import { jest } from '@jest/globals';
import {
  SAMPLE_PRODUCTS,
  SAMPLE_VARIANTS,
  SAMPLE_BARCODES,
  SAMPLE_IMAGES,
  SAMPLE_PRICES,
  SAMPLE_TAXES,
  seedProducts,
} from '../../src/database/seeders/product.seeder.js';

describe('Product Seeder - 6 Tables Unified Master Seeding', () => {
  describe('Dataset Integrity Checks', () => {
    it('should define exactly 6 realistic main products', () => {
      expect(Array.isArray(SAMPLE_PRODUCTS)).toBe(true);
      expect(SAMPLE_PRODUCTS.length).toBe(6);
      const codes = SAMPLE_PRODUCTS.map((p) => p.product_code);
      expect(codes).toEqual([
        'PF-SAR-001',
        'PF-SAR-002',
        'PF-MEN-001',
        'PF-WOM-001',
        'PF-DUP-001',
        'PF-FOO-001',
      ]);
    });

    it('should define exactly 7 product variants matching specification', () => {
      expect(Array.isArray(SAMPLE_VARIANTS)).toBe(true);
      expect(SAMPLE_VARIANTS.length).toBe(7);
      const skus = SAMPLE_VARIANTS.map((v) => v.sku);
      expect(skus).toEqual([
        'PF-MEN-001-BLU-M',
        'PF-MEN-001-BLU-L',
        'PF-MEN-001-BLK-M',
        'PF-WOM-001-RED-M',
        'PF-WOM-001-RED-L',
        'PF-SAR-001-MAR-01',
        'PF-DUP-001-PNK-01',
      ]);
    });

    it('should define exactly 6 barcodes with valid EAN codes', () => {
      expect(Array.isArray(SAMPLE_BARCODES)).toBe(true);
      expect(SAMPLE_BARCODES.length).toBe(6);
      SAMPLE_BARCODES.forEach((b) => {
        expect(b.barcode).toMatch(/^890100000010[1-6]$/);
        expect(b.barcode_type).toBe('EAN');
        expect(b.is_primary).toBe(true);
      });
    });

    it('should define exactly 6 images matching product and variant specifications', () => {
      expect(Array.isArray(SAMPLE_IMAGES)).toBe(true);
      expect(SAMPLE_IMAGES.length).toBe(6);
      SAMPLE_IMAGES.forEach((img) => {
        expect(img.image_url).toMatch(/^\/uploads\/products\/.+\.jpg$/);
        expect(typeof img.alt_text).toBe('string');
        expect(img.display_order).toBeGreaterThanOrEqual(1);
      });
    });

    it('should define exactly 8 price records with proper profit margins and non-negative constraints', () => {
      expect(Array.isArray(SAMPLE_PRICES)).toBe(true);
      expect(SAMPLE_PRICES.length).toBe(8);
      SAMPLE_PRICES.forEach((pr) => {
        expect(['RETAIL', 'WHOLESALE']).toContain(pr.price_type);
        expect(pr.mrp).toBeGreaterThan(pr.selling_price);
        expect(pr.selling_price).toBeGreaterThan(pr.cost_price);
        expect(pr.cost_price).toBeGreaterThanOrEqual(pr.purchase_price);
        expect(pr.currency_code).toBe('INR');
      });
    });

    it('should define exactly 6 product tax mappings to correct GST slabs', () => {
      expect(Array.isArray(SAMPLE_TAXES)).toBe(true);
      expect(SAMPLE_TAXES.length).toBe(6);
      SAMPLE_TAXES.forEach((tx) => {
        expect(['GST_5', 'GST_12', 'GST_18']).toContain(tx.tax_code);
        expect(tx.is_primary).toBe(true);
      });
    });
  });

  describe('seedProducts Multi-Company Execution with Client Mocking', () => {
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

    it('should seed 6 tables across existing company with transactional rollback safety', async () => {
      const mockCompanies = [
        { id: 1, company_name: 'Pooja Fashion Main Store', company_code: 'PF-001' },
      ];

      let productIdCounter = 1;
      let variantIdCounter = 101;

      mockClient.query.mockImplementation((queryText, values) => {
        if (typeof queryText === 'string') {
          if (queryText.startsWith('BEGIN') || queryText.startsWith('COMMIT') || queryText.startsWith('ROLLBACK')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          if (queryText.includes('FROM companies ORDER BY id ASC')) {
            return Promise.resolve({ rows: mockCompanies, rowCount: mockCompanies.length });
          }
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({ rows: [{ id: 10 }], rowCount: 1 });
          }
          if (queryText.includes('FROM subcategories')) {
            return Promise.resolve({ rows: [{ id: 20 }], rowCount: 1 });
          }
          if (queryText.includes('FROM brands')) {
            return Promise.resolve({ rows: [{ id: 30 }], rowCount: 1 });
          }
          if (queryText.includes('FROM units')) {
            return Promise.resolve({ rows: [{ id: 1 }], rowCount: 1 });
          }
          if (queryText.includes('FROM product_types')) {
            return Promise.resolve({ rows: [{ id: 5 }], rowCount: 1 });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ id: 40, size_group_id: 2 }], rowCount: 1 });
          }
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ id: 50 }], rowCount: 1 });
          }
          if (queryText.includes('FROM materials')) {
            return Promise.resolve({ rows: [{ id: 60 }], rowCount: 1 });
          }
          if (queryText.includes('FROM taxes')) {
            return Promise.resolve({ rows: [{ id: 70 }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO products')) {
            return Promise.resolve({ rows: [{ id: productIdCounter++ }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM product_variants WHERE company_id = $1 AND LOWER(sku) = LOWER($2)')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO product_variants')) {
            return Promise.resolve({ rows: [{ id: variantIdCounter++ }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM product_barcodes')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO product_barcodes')) {
            return Promise.resolve({ rows: [{ id: 201 }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM product_images')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO product_images')) {
            return Promise.resolve({ rows: [{ id: 301 }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM product_prices')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO product_prices')) {
            return Promise.resolve({ rows: [{ id: 401 }], rowCount: 1 });
          }
          if (queryText.includes('SELECT id FROM product_taxes')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }
          if (queryText.includes('INSERT INTO product_taxes')) {
            return Promise.resolve({ rows: [{ id: 701 }], rowCount: 1 });
          }
          if (queryText.includes('UPDATE')) {
            return Promise.resolve({ rowCount: 1, rows: [] });
          }
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      const result = await seedProducts({ pool: mockPool });

      expect(mockPool.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);

      expect(result.totalCompanies).toBe(1);
      expect(result.totalProductsSeeded).toBe(6);
      expect(result.totalVariantsSeeded).toBe(7);
      expect(result.totalBarcodesSeeded).toBe(6);
      expect(result.totalImagesSeeded).toBe(6);
      expect(result.totalPricesSeeded).toBe(8);
      expect(result.totalTaxesSeeded).toBe(6);
    });

    it('should rollback transaction and throw error on failure', async () => {
      mockClient.query.mockImplementation((queryText) => {
        if (queryText === 'BEGIN') {
          return Promise.resolve();
        }
        if (queryText.includes('FROM companies')) {
          return Promise.reject(new Error('Database disk full'));
        }
        if (queryText === 'ROLLBACK') {
          return Promise.resolve();
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      });

      await expect(seedProducts({ pool: mockPool })).rejects.toThrow('Database disk full');
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });
  });
});

