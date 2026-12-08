import { jest } from '@jest/globals';
import * as addProductService from '../../src/modules/product-master/add-products/addProduct.service.js';
import { combinedAddProductSchema } from '../../src/modules/product-master/add-products/addProduct.validation.js';

describe('Product Aggregate Service (Add Complete Product Workflow)', () => {
  describe('Zod Validation for Combined Payload', () => {
    it('should validate wrapped product payload with pricing_mode and variants', () => {
      const payload = {
        product: {
          product_code: 'SHIRT-001',
          product_name: 'Premium Cotton Shirt',
          category_id: 1,
          product_type_id: 1,
          default_unit_id: 1,
          is_variant_product: true,
        },
        pricing_mode: 'PRODUCT_DEFAULT',
        prices: [
          {
            price_type: 'RETAIL',
            purchase_price: 350,
            cost_price: 350,
            mrp: 899,
            selling_price: 699,
            currency_code: 'INR',
          },
          {
            price_type: 'WHOLESALE',
            selling_price: 550,
            currency_code: 'INR',
          },
        ],
        variants: [
          {
            variant_code: 'SHIRT-001-BLU',
            variant_name_mode: 'AUTO',
            color_id: 1,
            material_id: 2,
            items: [
              { sku: 'SHIRT-001-BLU-S', size_id: 1, unit_id: 1 },
              { sku: 'SHIRT-001-BLU-M', size_id: 2, unit_id: 1 },
            ],
          },
          {
            variant_code: 'SHIRT-001-BLK',
            variant_name_mode: 'AUTO',
            color_id: 2,
            material_id: 2,
            prices: [
              {
                price_type: 'RETAIL',
                purchase_price: 400,
                cost_price: 400,
                mrp: 999,
                selling_price: 799,
                currency_code: 'INR',
              },
            ],
            items: [
              { sku: 'SHIRT-001-BLK-S', size_id: 1, unit_id: 1 },
              { sku: 'SHIRT-001-BLK-M', size_id: 2, unit_id: 1 },
            ],
          },
        ],
      };

      const result = combinedAddProductSchema.safeParse(payload);
      expect(result.success).toBe(true);
      expect(result.data.product_name).toBe('Premium Cotton Shirt');
      expect(result.data.product_code).toBe('SHIRT-001');
      expect(result.data.pricing_mode).toBe('PRODUCT_DEFAULT');
      expect(result.data.prices).toHaveLength(2);
      expect(result.data.variants).toHaveLength(2);
      expect(result.data.variants[0].items).toHaveLength(2);
      expect(result.data.variants[1].prices).toHaveLength(1);
    });

    it('should validate flat payload without wrapped product key', () => {
      const flatPayload = {
        product_name: 'Summer Linen Kurta',
        category_id: 2,
        default_unit_id: 1,
        is_variant_product: false,
        prices: [
          {
            price_type: 'RETAIL',
            selling_price: 1299,
            mrp: 1499,
          },
        ],
      };

      const result = combinedAddProductSchema.safeParse(flatPayload);
      expect(result.success).toBe(true);
      expect(result.data.product_name).toBe('Summer Linen Kurta');
      expect(result.data.category_id).toBe(2);
      expect(result.data.is_variant_product).toBe(false);
    });

    it('should reject missing product name or category', () => {
      expect(combinedAddProductSchema.safeParse({}).success).toBe(false);
      expect(
        combinedAddProductSchema.safeParse({
          product_name: 'Test',
        }).success
      ).toBe(false);
    });
  });

  describe('createCompleteProduct Mock Database Execution', () => {
    let mockClient;

    beforeEach(() => {
      mockClient = {
        query: jest.fn((queryText, params) => {
          const sql = (queryText || '').toString();

          if (sql.includes('BEGIN') || sql.includes('COMMIT') || sql.includes('ROLLBACK')) {
            return Promise.resolve({ rows: [], rowCount: 1 });
          }

          if (sql.includes('SELECT id FROM companies') || sql.includes('SELECT * FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1, is_active: true, company_name: 'Pooja Fashion' }], rowCount: 1 });
          }

          if (sql.includes('FROM categories')) {
            return Promise.resolve({ rows: [{ id: 1, is_active: true, category_name: 'Men Wear', category_code: 'MEN' }], rowCount: 1 });
          }

          if (sql.includes('SELECT id, is_active FROM product_types')) {
            return Promise.resolve({ rows: [{ id: 1, is_active: true, type_name: 'Ready Made', type_code: 'READY' }], rowCount: 1 });
          }

          if (sql.includes('SELECT id, is_active FROM units')) {
            return Promise.resolve({ rows: [{ id: 1, is_active: true, unit_name: 'Piece', unit_code: 'PCS' }], rowCount: 1 });
          }

          if (sql.includes('SELECT id, is_active FROM colors')) {
            const id = params ? params[0] : 1;
            const name = id === 1 ? 'Blue' : 'Black';
            return Promise.resolve({ rows: [{ id, is_active: true, color_name: name, color_code: name.slice(0, 3).toUpperCase() }], rowCount: 1 });
          }

          if (sql.includes('SELECT id, is_active FROM materials')) {
            return Promise.resolve({ rows: [{ id: 2, is_active: true, material_name: 'Cotton', material_code: 'COT' }], rowCount: 1 });
          }

          if (sql.includes('SELECT id, size_group_id, is_active FROM sizes') || sql.includes('SELECT size_group_id FROM sizes')) {
            const sizeId = params ? params[0] : 1;
            const sizeName = sizeId === 1 ? 'S' : 'M';
            return Promise.resolve({ rows: [{ id: sizeId, size_group_id: 1, is_active: true, size_name: sizeName, size_code: sizeName }], rowCount: 1 });
          }

          if (sql.includes('SELECT color_name FROM colors')) {
            const id = params ? params[0] : 1;
            return Promise.resolve({ rows: [{ color_name: id === 1 ? 'Blue' : 'Black' }], rowCount: 1 });
          }

          if (sql.includes('SELECT material_name FROM materials')) {
            return Promise.resolve({ rows: [{ material_name: 'Cotton' }], rowCount: 1 });
          }

          if (sql.includes('SELECT size_code FROM sizes')) {
            const id = params ? params[0] : 1;
            return Promise.resolve({ rows: [{ size_code: id === 1 ? 'S' : 'M' }], rowCount: 1 });
          }

          if (sql.includes('SELECT 1 FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2)')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }

          if (sql.includes('SELECT 1 FROM product_variant_items WHERE company_id = $1 AND LOWER(sku) = LOWER($2)')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }

          if (sql.includes('SELECT 1 FROM product_barcodes WHERE company_id = $1 AND barcode = $2')) {
            return Promise.resolve({ rows: [], rowCount: 0 });
          }

          if (sql.includes('INSERT INTO products')) {
            return Promise.resolve({
              rows: [{
                id: 101,
                company_id: 1,
                product_code: 'SHIRT-001',
                product_name: 'Premium Cotton Shirt',
                category_id: 1,
                default_unit_id: 1,
                is_variant_product: true,
                track_stock: true,
                allow_negative_stock: false,
                is_active: true,
              }],
              rowCount: 1,
            });
          }

          if (sql.includes('INSERT INTO product_variants')) {
            const isBlue = params && params.includes('Blue - Cotton');
            return Promise.resolve({
              rows: [{
                id: isBlue ? 201 : 202,
                company_id: 1,
                product_id: 101,
                variant_code: params ? params[2] : 'SHIRT-001-V1',
                variant_name: params ? params[3] : 'Blue - Cotton',
                is_default: params ? params[8] : true,
                is_active: true,
              }],
              rowCount: 1,
            });
          }

          if (sql.includes('INSERT INTO product_variant_items')) {
            return Promise.resolve({
              rows: [{
                id: Math.floor(Math.random() * 900) + 300,
                company_id: 1,
                product_id: 101,
                variant_id: params ? params[2] : 201,
                sku: params ? params[5] : 'SKU-001',
                unit_id: 1,
                is_default: true,
                is_active: true,
              }],
              rowCount: 1,
            });
          }

          if (sql.includes('INSERT INTO product_prices')) {
            return Promise.resolve({
              rows: [{
                id: Math.floor(Math.random() * 900) + 400,
                company_id: 1,
                product_id: 101,
                variant_id: params ? params[2] : 201,
                variant_item_id: params ? params[3] : 301,
                price_type: params ? params[4] : 'RETAIL',
                selling_price: params ? params[8] : '699.00',
              }],
              rowCount: 1,
            });
          }

          if (sql.includes('INSERT INTO product_barcodes')) {
            return Promise.resolve({
              rows: [{
                id: 501,
                company_id: 1,
                product_id: 101,
                variant_id: 201,
                barcode: '890123456789',
              }],
              rowCount: 1,
            });
          }

          if (sql.includes('FROM products p') && sql.includes('WHERE p.id = $1')) {
            return Promise.resolve({
              rows: [{
                id: 101,
                company_id: 1,
                company_name: 'Pooja Fashion',
                company_code: 'PF-001',
                product_code: 'SHIRT-001',
                product_name: 'Premium Cotton Shirt',
                category_id: 1,
                category_name: 'Men Wear',
                category_code: 'MEN',
                subcategory_id: null,
                brand_id: null,
                product_type_id: 1,
                type_name: 'Ready Made',
                type_code: 'READY',
                default_unit_id: 1,
                unit_name: 'Piece',
                unit_code: 'PCS',
                is_variant_product: true,
                track_stock: true,
                allow_negative_stock: false,
                is_active: true,
              }],
              rowCount: 1,
            });
          }

          return Promise.resolve({ rows: [], rowCount: 0 });
        }),
        release: jest.fn(),
      };
    });

    it('should validate relations successfully without throwing error', async () => {
      await expect(
        addProductService.validateRelations({
          companyId: 1,
          categoryId: 1,
          defaultUnitId: 1,
          client: mockClient,
        })
      ).resolves.not.toThrow();
    });

    it('should auto-generate product code if omitted', async () => {
      const generated = await addProductService.generateAutoProductCode({
        companyId: 1,
        categoryId: 1,
        productName: 'Premium Cotton Shirt',
        client: mockClient,
      });
      expect(generated).toBeDefined();
      expect(generated.startsWith('MEN-')).toBe(true);
    });
  });
});
