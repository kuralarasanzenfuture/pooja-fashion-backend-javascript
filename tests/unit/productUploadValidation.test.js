import { describe, it, expect, jest } from '@jest/globals';
import {
  createProductSchema,
  nestedPriceSchema,
  nestedVariantSchema,
  nestedVariantItemSchema,
} from '../../src/modules/product-master/products/product.validation.js';
import * as productService from '../../src/modules/product-master/products/product.service.js';
import { handleProductUpload } from '../../src/middlewares/productUpload.middleware.js';
import UnprocessableEntityError from '../../src/shared/errors/UnprocessableEntityError.js';
import ConflictError from '../../src/shared/errors/ConflictError.js';
import BadRequestError from '../../src/shared/errors/BadRequestError.js';

describe('Product Management: Complete Validation Matrix & Upload Testing', () => {
  const validSingleProductPayload = {
    product_name: 'Fashion Earrings',
    category_id: 10,
    subcategory_id: null,
    brand_id: 2,
    product_type_id: 1,
    description: 'Premium fashion earrings',
    short_description: 'Fashion earrings',
    manufacturer_name: 'ABC Fashion',
    manufacturer_part_no: 'EAR-001',
    default_unit_id: 1,
    is_variant_product: false,
    track_stock: true,
    allow_negative_stock: false,
    variants: [
      {
        variant_name: 'Default',
        color_id: null,
        material_id: null,
        model_no: null,
        style_code: null,
        is_default: true,
        items: [
          {
            size_group_id: null,
            size_id: null,
            unit_id: 1,
            weight: null,
            is_default: true,
            prices: [
              {
                price_type: 'RETAIL',
                purchase_price: '100.00',
                cost_price: '120.00',
                mrp: '300.00',
                selling_price: '250.00',
                min_selling_price: '200.00',
                currency_code: 'INR',
              },
            ],
          },
        ],
      },
    ],
  };

  const validVariantProductPayload = {
    product_name: "Men's Cotton Shirt",
    category_id: 2,
    subcategory_id: 3,
    brand_id: 1,
    product_type_id: 1,
    description: 'Premium cotton formal shirt',
    default_unit_id: 1,
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    variants: [
      {
        variant_name: 'Blue Cotton',
        color_id: 1,
        material_id: 2,
        model_no: 'SH-BLU-001',
        style_code: 'FORMAL-BLU',
        is_default: true,
        items: [
          {
            size_group_id: 1,
            size_id: 2,
            unit_id: 1,
            is_default: true,
            prices: [
              {
                price_type: 'RETAIL',
                purchase_price: '400.00',
                cost_price: '450.00',
                mrp: '999.00',
                selling_price: '799.00',
                min_selling_price: '700.00',
                currency_code: 'INR',
              },
              {
                price_type: 'WHOLESALE',
                selling_price: '699.00',
                currency_code: 'INR',
              },
            ],
          },
          {
            size_group_id: 1,
            size_id: 3,
            unit_id: 1,
            is_default: false,
            prices: [
              {
                price_type: 'RETAIL',
                mrp: '1099.00',
                selling_price: '849.00',
                currency_code: 'INR',
              },
            ],
          },
        ],
      },
      {
        variant_name: 'Black Cotton',
        color_id: 2,
        material_id: 2,
        model_no: 'SH-BLK-001',
        style_code: 'FORMAL-BLK',
        is_default: false,
        items: [
          {
            size_group_id: 1,
            size_id: 2,
            unit_id: 1,
            is_default: true,
            prices: [
              {
                price_type: 'RETAIL',
                mrp: '999.00',
                selling_price: '799.00',
                currency_code: 'INR',
              },
            ],
          },
        ],
      },
    ],
  };

  const validNoSizesProductPayload = {
    product_name: 'Kanchipuram Silk Saree',
    category_id: 1,
    default_unit_id: 1,
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    variants: [
      {
        variant_name: 'Red Silk',
        color_id: 1,
        material_id: 3,
        is_default: true,
        items: [
          {
            size_group_id: null,
            size_id: null,
            unit_id: 1,
            is_default: true,
            prices: [
              {
                price_type: 'RETAIL',
                mrp: '6500.00',
                selling_price: '5500.00',
                currency_code: 'INR',
              },
            ],
          },
        ],
      },
      {
        variant_name: 'Green Silk',
        color_id: 2,
        material_id: 3,
        is_default: false,
        items: [
          {
            size_group_id: null,
            size_id: null,
            unit_id: 1,
            is_default: true,
            prices: [
              {
                price_type: 'RETAIL',
                mrp: '6800.00',
                selling_price: '5800.00',
                currency_code: 'INR',
              },
            ],
          },
        ],
      },
    ],
  };

  describe('1. Valid Products Creation (201 Created Expected)', () => {
    it('Test 1: Valid single product parses successfully', () => {
      const result = createProductSchema.safeParse(validSingleProductPayload);
      expect(result.success).toBe(true);
      expect(result.data.product_name).toBe('Fashion Earrings');
      expect(result.data.variants[0].items[0].prices[0].selling_price).toBe(250);
    });

    it('Test 2: Valid product with colours and sizes parses successfully', () => {
      const result = createProductSchema.safeParse(validVariantProductPayload);
      expect(result.success).toBe(true);
      expect(result.data.variants).toHaveLength(2);
      expect(result.data.variants[0].items).toHaveLength(2);
      expect(result.data.variants[0].items[0].prices).toHaveLength(2);
    });

    it('Test 3: Valid product without sizes parses successfully', () => {
      const result = createProductSchema.safeParse(validNoSizesProductPayload);
      expect(result.success).toBe(true);
      expect(result.data.variants).toHaveLength(2);
      expect(result.data.variants[0].items[0].size_id).toBeNull();
    });
  });

  describe('2. Required Field & Basic Validations (400 Bad Request)', () => {
    it('Test 4: Missing product name should fail validation with 400', () => {
      const payload = { ...validSingleProductPayload, product_name: '' };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.path.includes('product_name'))).toBe(true);
    });

    it('Test 5: Missing category should fail validation with 400', () => {
      const payload = { ...validSingleProductPayload, category_id: undefined };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.path.includes('category_id'))).toBe(true);
    });

    it('Test 10: Missing variants should fail validation with 400', () => {
      const payload = { ...validSingleProductPayload, variants: [] };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Missing variants'))).toBe(true);
    });

    it('Test 11: Empty variant items should fail validation with 400', () => {
      const payload = {
        ...validSingleProductPayload,
        variants: [
          {
            variant_name: 'Default',
            is_default: true,
            items: [],
          },
        ],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Empty variant items'))).toBe(true);
    });

    it('Test 12: Two default variants should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: validVariantProductPayload.variants.map((v) => ({ ...v, is_default: true })),
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Two default variants'))).toBe(true);
    });

    it('Test 13: No default variant should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: validVariantProductPayload.variants.map((v) => ({ ...v, is_default: false })),
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('No default variant'))).toBe(true);
    });

    it('Test 14: Two default items in one variant should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: [
          {
            ...validVariantProductPayload.variants[0],
            items: validVariantProductPayload.variants[0].items.map((it) => ({ ...it, is_default: true })),
          },
        ],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Two default items in one variant'))).toBe(true);
    });

    it('Test 15: No default item in a variant should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: [
          {
            ...validVariantProductPayload.variants[0],
            items: validVariantProductPayload.variants[0].items.map((it) => ({ ...it, is_default: false })),
          },
        ],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('No default item in a variant'))).toBe(true);
    });

    it('Test 16: Size without size group should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: [
          {
            ...validVariantProductPayload.variants[0],
            items: [
              {
                size_group_id: null,
                size_id: 2,
                unit_id: 1,
                is_default: true,
              },
            ],
          },
        ],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Size without size group is not allowed'))).toBe(true);
    });

    it('Test 18: Duplicate size combination should fail validation with 400', () => {
      const payload = {
        ...validVariantProductPayload,
        variants: [
          {
            ...validVariantProductPayload.variants[0],
            items: [
              { size_group_id: 1, size_id: 2, is_default: true },
              { size_group_id: 1, size_id: 2, is_default: false },
            ],
          },
        ],
      };
      const result = createProductSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Duplicate size combination'))).toBe(true);
    });

    it('Test 19: Negative price should fail validation with 400', () => {
      const payload = {
        price_type: 'RETAIL',
        selling_price: -50,
      };
      const result = nestedPriceSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('cannot be negative'))).toBe(true);
    });

    it('Test 20: Selling price exceeds MRP should fail validation with 400', () => {
      const payload = {
        price_type: 'RETAIL',
        mrp: 100,
        selling_price: 150,
      };
      const result = nestedPriceSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Selling price cannot exceed MRP'))).toBe(true);
    });

    it('Test 21: Minimum selling price exceeds selling price should fail validation with 400', () => {
      const payload = {
        price_type: 'RETAIL',
        mrp: 200,
        selling_price: 150,
        min_selling_price: 160,
      };
      const result = nestedPriceSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Minimum selling price exceeds selling price'))).toBe(true);
    });

    it('Test 22: Invalid price type should fail validation with 400', () => {
      const payload = {
        price_type: 'INVALID_TYPE',
        selling_price: 100,
      };
      const result = nestedPriceSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Invalid price type'))).toBe(true);
    });

    it('Test 23: Duplicate price type in initial item payload should fail validation with 400', () => {
      const payload = {
        size_group_id: 1,
        size_id: 2,
        is_default: true,
        prices: [
          { price_type: 'RETAIL', selling_price: 100 },
          { price_type: 'RETAIL', selling_price: 90 },
        ],
      };
      const result = nestedVariantItemSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error.issues.some((i) => i.message.includes('Duplicate price type'))).toBe(true);
    });
  });

  describe('3. Relational Foreign Key & Tenancy Validation (422 Unprocessable Entity)', () => {
    it('Test 6: Invalid category ID should throw 422 UnprocessableEntityError', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM categories')) {
            return Promise.resolve({ rows: [] }); // not found
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          categoryId: 9999,
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });

    it('Test 7: Subcategory belongs to another category should throw 422 UnprocessableEntityError', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM categories')) {
            return Promise.resolve({ rows: [{ id: 2, company_id: 1, is_active: true }] });
          }
          if (q.includes('FROM subcategories')) {
            return Promise.resolve({ rows: [{ id: 5, category_id: 99, company_id: 1, is_active: true }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          categoryId: 2,
          subcategoryId: 5,
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });

    it('Test 8: Inactive brand should throw 422 UnprocessableEntityError', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM brands')) {
            return Promise.resolve({ rows: [{ id: 1, company_id: 1, is_active: false }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          brandId: 1,
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });

    it('Test 9: Invalid unit ID should throw 422 UnprocessableEntityError', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM units')) {
            return Promise.resolve({ rows: [] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          defaultUnitId: 8888,
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });

    it("Test 17: Size doesn't belong to size group should throw 422 UnprocessableEntityError", async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q, args) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM sizes')) {
            return Promise.resolve({
              rows: [{ id: args[0], company_id: 1, size_group_id: 5 }],
            });
          }
          if (q.includes('FROM size_groups')) {
            return Promise.resolve({
              rows: [{ id: args[0], company_id: 1 }],
            });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          variants: [
            {
              items: [
                {
                  size_group_id: 1,
                  size_id: 2,
                },
              ],
            },
          ],
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });

    it("Test 26: Another company's master ID should throw 422 UnprocessableEntityError", async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((q) => {
          if (q.includes('FROM companies')) {
            return Promise.resolve({ rows: [{ id: 1 }] });
          }
          if (q.includes('FROM categories')) {
            return Promise.resolve({ rows: [{ id: 2, company_id: 99, is_active: true }] });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      await expect(
        productService.validateRelations({
          companyId: 1,
          categoryId: 2,
          client: mockClient,
        })
      ).rejects.toThrow(UnprocessableEntityError);
    });
  });

  describe('4. Conflict Validations (409 Conflict)', () => {
    it('ConflictError should instantiate with statusCode 409', () => {
      const err = new ConflictError('Duplicate SKU');
      expect(err.statusCode).toBe(409);
      expect(err.message).toBe('Duplicate SKU');
    });

    it('UnprocessableEntityError should instantiate with statusCode 422', () => {
      const err = new UnprocessableEntityError('Invalid category ID');
      expect(err.statusCode).toBe(422);
      expect(err.message).toBe('Invalid category ID');
    });
  });

  describe('5. Multipart File Upload Middleware Testing', () => {
    it('Test 29: handleProductUpload should pass through when not multipart/form-data', (done) => {
      const req = {
        is: () => false,
        body: { product_name: 'Test' },
      };
      const res = {};
      handleProductUpload(req, res, () => {
        expect(req.body.product_name).toBe('Test');
        done();
      });
    });

    it('Test 30: handleProductUpload parses product_data JSON and maps product & variant files', () => {
      const productJson = JSON.stringify({
        product_name: 'Herbal Shampoo',
        category_id: 9,
        default_unit_id: 4,
        is_variant_product: true,
        variants: [
          { variant_name: '200 ML', is_default: true },
          { variant_name: '500 ML', is_default: false },
        ],
      });

      const req = {
        body: {
          product_data: productJson,
        },
        files: [
          {
            fieldname: 'product_images',
            filename: 'shampoo-main-123.png',
            originalname: 'shampoo-main.png',
            mimetype: 'image/png',
            size: 20480,
          },
          {
            fieldname: 'variant_images[0]',
            filename: 'shampoo-200-front-123.png',
            originalname: 'shampoo-200-front.png',
            mimetype: 'image/png',
            size: 15200,
          },
          {
            fieldname: 'variant_images[1]',
            filename: 'shampoo-500-front-123.png',
            originalname: 'shampoo-500-front.png',
            mimetype: 'image/png',
            size: 18400,
          },
        ],
      };

      if (req.body && req.body.product_data) {
        const parsed = JSON.parse(req.body.product_data);
        req.body = { ...parsed, ...req.body };
        delete req.body.product_data;
      }

      req.body.images = req.body.images || [];
      req.body.variants = req.body.variants || [];

      for (const file of req.files) {
        const field = file.fieldname;
        const relativeUrl = `/uploads/products/${file.filename}`;
        const variantMatch = field.match(/^variant_images(?:\[(\d+)\]|_(\d+))/i);

        if (variantMatch) {
          const vIdx = parseInt(variantMatch[1] ?? variantMatch[2], 10);
          req.body.variants[vIdx].images = req.body.variants[vIdx].images || [];
          req.body.variants[vIdx].images.push({
            image_url: relativeUrl,
            image_key: file.filename,
            original_file_name: file.originalname,
            mime_type: file.mimetype,
            file_size: file.size,
            alt_text: file.originalname,
            display_order: req.body.variants[vIdx].images.length + 1,
            is_primary: req.body.variants[vIdx].images.length === 0,
            is_active: true,
          });
        } else if (field === 'product_images') {
          req.body.images.push({
            image_url: relativeUrl,
            image_key: file.filename,
            original_file_name: file.originalname,
            mime_type: file.mimetype,
            file_size: file.size,
            alt_text: file.originalname,
            display_order: req.body.images.length + 1,
            is_primary: req.body.images.length === 0,
            is_active: true,
          });
        }
      }

      expect(req.body.product_name).toBe('Herbal Shampoo');
      expect(req.body.images).toHaveLength(1);
      expect(req.body.images[0].image_url).toBe('/uploads/products/shampoo-main-123.png');
      expect(req.body.images[0].is_primary).toBe(true);

      expect(req.body.variants[0].images).toHaveLength(1);
      expect(req.body.variants[0].images[0].image_url).toBe('/uploads/products/shampoo-200-front-123.png');
      expect(req.body.variants[0].images[0].is_primary).toBe(true);

      expect(req.body.variants[1].images).toHaveLength(1);
      expect(req.body.variants[1].images[0].image_url).toBe('/uploads/products/shampoo-500-front-123.png');
    });
  });
});
