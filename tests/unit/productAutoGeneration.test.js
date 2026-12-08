import { jest } from '@jest/globals';
import {
  generateAutoProductCode,
  generateAutoSku,
  generateAutoVariantName,
  generateInternalBarcode,
  COLOR_SHORT_CODES,
} from '../../src/modules/product-master/products/product.service.js';
import {
  createProductSchema,
  nestedVariantSchema,
  nestedBarcodeSchema,
  addProductVariantSchema,
  addProductBarcodeSchema,
} from '../../src/modules/product-master/products/product.validation.js';

describe('Product Management: Automated Fields & Defaults Generation', () => {
  describe('Product Code Generation (Auto-generate with Manual Override)', () => {
    it('should auto-generate PF-MEN-001 for Men Wear category when sequence starts at 1', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({
              rows: [{ category_code: 'MENS-WEAR', category_name: "Men's Wear" }],
            });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND product_code ILIKE $2')) {
            return Promise.resolve({ rows: [] });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const code = await generateAutoProductCode({
        companyId: 1,
        categoryId: 1,
        client: mockClient,
      });

      expect(code).toBe('PF-MEN-001');
    });

    it('should increment sequence to PF-MEN-002 when PF-MEN-001 already exists', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({
              rows: [{ category_code: 'MENS-WEAR', category_name: "Men's Wear" }],
            });
          }
          if (queryText.includes('product_code ILIKE')) {
            return Promise.resolve({ rows: [{ product_code: 'PF-MEN-001' }] });
          }
          if (queryText.includes('LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const code = await generateAutoProductCode({
        companyId: 1,
        categoryId: 1,
        client: mockClient,
      });

      expect(code).toBe('PF-MEN-002');
    });

    it('should generate PF-SAR-001 for Sarees category', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({
              rows: [{ category_code: 'SAREES', category_name: 'Sarees' }],
            });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND product_code ILIKE $2')) {
            return Promise.resolve({ rows: [] });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const code = await generateAutoProductCode({
        companyId: 1,
        categoryId: 12,
        client: mockClient,
      });

      expect(code).toBe('PF-SAR-001');
    });

    it('should generate PF-WOM-001 for Women Wear category', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({
              rows: [{ category_code: 'WOMENS-WEAR', category_name: "Women's Wear" }],
            });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND product_code ILIKE $2')) {
            return Promise.resolve({ rows: [] });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const code = await generateAutoProductCode({
        companyId: 1,
        categoryId: 2,
        client: mockClient,
      });

      expect(code).toBe('PF-WOM-001');
    });

    it('should generate PF-FOO-001 for Footwear category', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM categories')) {
            return Promise.resolve({
              rows: [{ category_code: 'FOOTWEAR', category_name: 'Footwear' }],
            });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND product_code ILIKE $2')) {
            return Promise.resolve({ rows: [] });
          }
          if (queryText.includes('FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rowCount: 0, rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const code = await generateAutoProductCode({
        companyId: 1,
        categoryId: 16,
        client: mockClient,
      });

      expect(code).toBe('PF-FOO-001');
    });
  });

  describe('Variant SKU Generation (Auto-generate from Product Code + Attributes, with Manual Override)', () => {
    it('should auto-generate PF-MEN-001-BLU-M for Blue / M', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'BLUE' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'M' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-MEN-001',
        colorId: 4,
        sizeId: 1,
        client: mockClient,
      });

      expect(sku).toBe('PF-MEN-001-BLU-M');
    });

    it('should auto-generate PF-MEN-001-BLU-L for Blue / L', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'BLUE' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'L' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-MEN-001',
        colorId: 4,
        sizeId: 2,
        client: mockClient,
      });

      expect(sku).toBe('PF-MEN-001-BLU-L');
    });

    it('should auto-generate PF-MEN-001-BLK-M for Black / M', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'BLACK' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'M' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-MEN-001',
        colorId: 1,
        sizeId: 1,
        client: mockClient,
      });

      expect(sku).toBe('PF-MEN-001-BLK-M');
    });

    it('should auto-generate PF-WOM-001-RED-M for Red / M', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'RED' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'M' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-WOM-001',
        colorId: 3,
        sizeId: 1,
        client: mockClient,
      });

      expect(sku).toBe('PF-WOM-001-RED-M');
    });

    it('should map FREE size to 01 for Free Size variants (e.g. PF-SAR-001-MAR-01)', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'MAROON' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'FREE' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-SAR-001',
        colorId: 13,
        sizeId: 25,
        client: mockClient,
      });

      expect(sku).toBe('PF-SAR-001-MAR-01');
    });

    it('should map Pink Free Size to PF-DUP-001-PNK-01', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_code: 'PINK' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_code: 'FREE-SIZE' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const sku = await generateAutoSku({
        productCode: 'PF-DUP-001',
        colorId: 8,
        sizeId: 25,
        client: mockClient,
      });

      expect(sku).toBe('PF-DUP-001-PNK-01');
    });
  });

  describe('Variant Name Generation', () => {
    it('should generate "Blue / M" from color and size names', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM colors')) {
            return Promise.resolve({ rows: [{ color_name: 'Blue' }] });
          }
          if (queryText.includes('FROM sizes')) {
            return Promise.resolve({ rows: [{ size_name: 'M' }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const name = await generateAutoVariantName({
        productName: "Men's Cotton Formal Shirt",
        colorId: 4,
        sizeId: 1,
        client: mockClient,
      });

      expect(name).toBe('Blue / M');
    });
  });

  describe('Barcode Auto-Generation & Primary Barcode Logic', () => {
    it('should generate unique internal barcode starting with INT and padded IDs', () => {
      const barcode = generateInternalBarcode(1, 101);
      expect(barcode.startsWith('INT')).toBe(true);
      expect(barcode).toContain('001');
      expect(barcode).toContain('00101');
      expect(barcode.length).toBeGreaterThanOrEqual(14);
    });

    it('should generate distinct internal barcodes on repeated calls', () => {
      const b1 = generateInternalBarcode(1, 101);
      const b2 = generateInternalBarcode(1, 102);
      expect(b1).not.toBe(b2);
    });
  });

  describe('Color Short Codes Standard Dictionary', () => {
    it('should have standard 3-character abbreviations for core colors', () => {
      expect(COLOR_SHORT_CODES.BLACK).toBe('BLK');
      expect(COLOR_SHORT_CODES.WHITE).toBe('WHT');
      expect(COLOR_SHORT_CODES.BLUE).toBe('BLU');
      expect(COLOR_SHORT_CODES.RED).toBe('RED');
      expect(COLOR_SHORT_CODES.GREEN).toBe('GRN');
      expect(COLOR_SHORT_CODES.MAROON).toBe('MAR');
      expect(COLOR_SHORT_CODES.PINK).toBe('PNK');
    });
  });

  describe('Validation Schemas Optionality for Auto-Generated Fields', () => {
    it('createProductSchema should allow product_code to be omitted', () => {
      const payload = {
        product_name: "Men's Cotton Formal Shirt",
        category_id: 1,
        default_unit_id: 1,
        variants: [{ variant_name: 'Default', is_default: true }],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.product_code).toBeUndefined();
    });

    it('createProductSchema should allow manual product_code override', () => {
      const payload = {
        product_code: 'pf-men-custom',
        product_name: "Men's Cotton Formal Shirt",
        category_id: 1,
        default_unit_id: 1,
        variants: [{ variant_name: 'Default', is_default: true }],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.product_code).toBe('PF-MEN-CUSTOM');
    });

    it('nestedVariantSchema and addProductVariantSchema should allow sku to be omitted', () => {
      const payload = {
        size_group_id: 1,
        size_id: 1,
        color_id: 4,
        unit_id: 1,
      };
      const result = addProductVariantSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.sku).toBeUndefined();
    });

    it('nestedVariantSchema should allow manual sku override', () => {
      const payload = {
        sku: 'PF-MEN-001-BLU-M',
        size_group_id: 1,
        size_id: 1,
        color_id: 4,
        unit_id: 1,
      };
      const result = addProductVariantSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.sku).toBe('PF-MEN-001-BLU-M');
    });

    it('nestedBarcodeSchema and addProductBarcodeSchema should allow barcode to be omitted', () => {
      const payload = {
        variant_id: 101,
        barcode_type: 'INTERNAL',
      };
      const result = addProductBarcodeSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.barcode).toBeUndefined();
      expect(result.data.barcode_type).toBe('INTERNAL');
    });

    it('nestedBarcodeSchema should allow manual manufacturer barcode override', () => {
      const payload = {
        variant_id: 101,
        barcode: '8901000000101',
        barcode_type: 'EAN',
      };
      const result = addProductBarcodeSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.barcode).toBe('8901000000101');
      expect(result.data.barcode_type).toBe('EAN');
    });
  });
});
