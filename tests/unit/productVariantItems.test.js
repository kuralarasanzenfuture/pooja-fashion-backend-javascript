import { jest } from '@jest/globals';
import * as productRepository from '../../src/modules/product-master/products/product.repository.js';
import {
  toProductVariantItemDTO,
  toProductVariantItemListDTO,
  toFullProductDTO,
} from '../../src/modules/product-master/products/product.mapper.js';
import {
  addProductVariantItemSchema,
  updateProductVariantItemSchema,
  nestedVariantItemSchema,
  nestedVariantSchema,
} from '../../src/modules/product-master/products/product.validation.js';

describe('Product Master: 3-Tier Variant & Variant Items (027 & 028 Migrations)', () => {
  describe('Zod Validation Schemas', () => {
    it('should validate valid nested variant item schema', () => {
      const validItem = {
        size_id: 4,
        size_group_id: 2,
        sku: 'PF-MEN-001-BLU-M',
        unit_id: 1,
        track_stock: true,
        allow_negative_stock: false,
        is_default: true,
        is_active: true,
      };

      const parsed = nestedVariantItemSchema.parse(validItem);
      expect(parsed.size_id).toBe(4);
      expect(parsed.size_group_id).toBe(2);
      expect(parsed.sku).toBe('PF-MEN-001-BLU-M');
      expect(parsed.track_stock).toBe(true);
      expect(parsed.allow_negative_stock).toBe(false);
      expect(parsed.is_default).toBe(true);
      expect(parsed.is_active).toBe(true);
    });

    it('should validate nested variant with 3-tier items array', () => {
      const variantWithItems = {
        variant_code: 'PF-MEN-001-BLU',
        variant_name: 'Blue',
        color_id: 1,
        material_id: 1,
        is_default: true,
        items: [
          {
            size_id: 4,
            size_group_id: 2,
            sku: 'PF-MEN-001-BLU-M',
            unit_id: 1,
            is_default: true,
          },
          {
            size_id: 5,
            size_group_id: 2,
            sku: 'PF-MEN-001-BLU-L',
            unit_id: 1,
            is_default: false,
          },
        ],
      };

      const parsed = nestedVariantSchema.parse(variantWithItems);
      expect(parsed.variant_code).toBe('PF-MEN-001-BLU');
      expect(parsed.items.length).toBe(2);
      expect(parsed.items[0].sku).toBe('PF-MEN-001-BLU-M');
      expect(parsed.items[1].sku).toBe('PF-MEN-001-BLU-L');
    });

    it('should validate addProductVariantItemSchema', () => {
      const parsed = addProductVariantItemSchema.parse({
        size_id: 4,
        size_group_id: 2,
        sku: 'PF-MEN-001-BLU-M',
        unit_id: 1,
        track_stock: 'true',
      });
      expect(parsed.sku).toBe('PF-MEN-001-BLU-M');
      expect(parsed.track_stock).toBe(true);
    });

    it('should validate updateProductVariantItemSchema', () => {
      const parsed = updateProductVariantItemSchema.parse({
        sku: 'PF-MEN-001-BLU-M-UPDATED',
        is_active: false,
      });
      expect(parsed.sku).toBe('PF-MEN-001-BLU-M-UPDATED');
      expect(parsed.is_active).toBe(false);
    });
  });

  describe('Product Variant Item Mapper', () => {
    it('should map raw DB variant item row to ProductVariantItemDTO', () => {
      const rawRow = {
        id: '101',
        company_id: '1',
        product_id: '3',
        variant_id: '10',
        variant_name: 'Blue',
        variant_code: 'PF-MEN-001-BLU',
        size_group_id: '2',
        size_group_name: 'Standard Men',
        size_group_code: 'MEN_STD',
        size_id: '4',
        size_name: 'Medium',
        size_code: 'M',
        sku: 'PF-MEN-001-BLU-M',
        unit_id: '1',
        unit_name: 'Pieces',
        unit_code: 'PCS',
        unit_symbol: 'pc',
        track_stock: true,
        allow_negative_stock: false,
        is_default: true,
        is_active: true,
        created_at: '2026-11-19T10:00:00Z',
        updated_at: '2026-11-19T10:00:00Z',
      };

      const dto = toProductVariantItemDTO(rawRow);
      expect(dto).toBeDefined();
      expect(dto.id).toBe(101);
      expect(dto.company_id).toBe(1);
      expect(dto.product_id).toBe(3);
      expect(dto.variant_id).toBe(10);
      expect(dto.sku).toBe('PF-MEN-001-BLU-M');
      expect(dto.size_name).toBe('Medium');
      expect(dto.size_code).toBe('M');
      expect(dto.unit_code).toBe('PCS');
      expect(dto.is_default).toBe(true);
    });

    it('should map toFullProductDTO with nested items and backwards compatibility', () => {
      const productRow = {
        id: '3',
        company_id: '1',
        product_code: 'PF-MEN-001',
        product_name: "Men's Cotton Formal Shirt",
        category_id: '1',
        default_unit_id: '1',
        is_variant_product: true,
        track_stock: true,
        allow_negative_stock: false,
        is_active: true,
      };

      const variants = [
        {
          id: '10',
          company_id: '1',
          product_id: '3',
          variant_code: 'PF-MEN-001-BLU',
          variant_name: 'Blue',
          color_id: '1',
          color_name: 'Blue',
          material_id: '1',
          material_name: 'Cotton',
          is_default: true,
          is_active: true,
        },
      ];

      const items = [
        {
          id: '101',
          company_id: '1',
          product_id: '3',
          variant_id: '10',
          sku: 'PF-MEN-001-BLU-M',
          size_id: '4',
          size_name: 'Medium',
          size_code: 'M',
          unit_id: '1',
          unit_code: 'PCS',
          track_stock: true,
          allow_negative_stock: false,
          is_default: true,
          is_active: true,
        },
        {
          id: '102',
          company_id: '1',
          product_id: '3',
          variant_id: '10',
          sku: 'PF-MEN-001-BLU-L',
          size_id: '5',
          size_name: 'Large',
          size_code: 'L',
          unit_id: '1',
          unit_code: 'PCS',
          track_stock: true,
          allow_negative_stock: false,
          is_default: false,
          is_active: true,
        },
      ];

      const fullDto = toFullProductDTO(productRow, { variants, items });
      expect(fullDto).toBeDefined();
      expect(fullDto.product_code).toBe('PF-MEN-001');
      expect(fullDto.variants.length).toBe(1);

      // Verify nested items inside variant
      const variant = fullDto.variants[0];
      expect(variant.items).toBeDefined();
      expect(variant.items.length).toBe(2);
      expect(variant.items[0].sku).toBe('PF-MEN-001-BLU-M');
      expect(variant.items[1].sku).toBe('PF-MEN-001-BLU-L');

      // Verify backward-compatibility attributes on the variant
      expect(variant.sku).toBe('PF-MEN-001-BLU-M');
      expect(variant.size_id).toBe(4);
      expect(variant.size_code).toBe('M');

      // Verify top-level items array
      expect(fullDto.items).toBeDefined();
      expect(fullDto.items.length).toBe(2);
    });
  });

  describe('Repository: 3-Tier Queries & Mutations', () => {
    it('insertVariant should insert style/color/material attributes into product_variants', async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: '10',
              company_id: '1',
              product_id: '3',
              variant_code: 'PF-MEN-001-BLU',
              variant_name: 'Blue',
              color_id: '1',
              material_id: '1',
              model_no: 'MDL-01',
              style_code: 'STL-01',
              is_default: true,
              is_active: true,
            },
          ],
        }),
      };

      const result = await productRepository.insertVariant(
        {
          company_id: 1,
          product_id: 3,
          variant_code: 'PF-MEN-001-BLU',
          variant_name: 'Blue',
          color_id: 1,
          material_id: 1,
          model_no: 'MDL-01',
          style_code: 'STL-01',
          is_default: true,
          is_active: true,
        },
        mockClient
      );

      expect(result).toBeDefined();
      expect(result.id).toBe('10');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO product_variants'),
        expect.arrayContaining([1, 3, 'PF-MEN-001-BLU', 'Blue', 1, 1, 'MDL-01', 'STL-01', true, true, null])
      );
    });

    it('insertVariantItem should insert sellable SKU into product_variant_items', async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: '101',
              company_id: '1',
              product_id: '3',
              variant_id: '10',
              size_group_id: '2',
              size_id: '4',
              sku: 'PF-MEN-001-BLU-M',
              unit_id: '1',
              track_stock: true,
              allow_negative_stock: false,
              is_default: true,
              is_active: true,
            },
          ],
        }),
      };

      const result = await productRepository.insertVariantItem(
        {
          company_id: 1,
          product_id: 3,
          variant_id: 10,
          size_group_id: 2,
          size_id: 4,
          sku: 'PF-MEN-001-BLU-M',
          unit_id: 1,
          track_stock: true,
          allow_negative_stock: false,
          is_default: true,
          is_active: true,
        },
        mockClient
      );

      expect(result).toBeDefined();
      expect(result.id).toBe('101');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO product_variant_items'),
        expect.arrayContaining([1, 3, 10, 2, 4, 'PF-MEN-001-BLU-M', 1, true, false, true, true, null])
      );
    });

    it('findVariantItemsByVariantId should query items joined with sizes, size_groups, units', async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: '101',
              variant_id: '10',
              sku: 'PF-MEN-001-BLU-M',
              size_name: 'Medium',
              size_code: 'M',
              unit_code: 'PCS',
            },
          ],
        }),
      };

      const items = await productRepository.findVariantItemsByVariantId(10, mockClient);
      expect(items.length).toBe(1);
      expect(items[0].sku).toBe('PF-MEN-001-BLU-M');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM product_variant_items pvi'),
        [10]
      );
    });

    it('findFullProductById should enrich variants with items and maintain backward compatibility', async () => {
      const mockClient = {
        query: jest.fn().mockImplementation((queryText) => {
          if (queryText.includes('FROM products p')) {
            return Promise.resolve({
              rows: [{ id: '3', company_id: '1', product_code: 'PF-MEN-001', product_name: 'Shirt' }],
            });
          }
          if (queryText.includes('FROM product_variants pv')) {
            return Promise.resolve({
              rows: [{ id: '10', company_id: '1', product_id: '3', variant_code: 'PF-MEN-001-BLU', variant_name: 'Blue' }],
            });
          }
          if (queryText.includes('FROM product_variant_items pvi')) {
            return Promise.resolve({
              rows: [
                {
                  id: '101',
                  company_id: '1',
                  product_id: '3',
                  variant_id: '10',
                  sku: 'PF-MEN-001-BLU-M',
                  size_id: '4',
                  size_name: 'Medium',
                  unit_id: '1',
                  is_default: true,
                },
              ],
            });
          }
          return Promise.resolve({ rows: [] });
        }),
      };

      const full = await productRepository.findFullProductById(3, mockClient);
      expect(full).toBeDefined();
      expect(full.variants.length).toBe(1);
      expect(full.variants[0].items.length).toBe(1);
      expect(full.variants[0].items[0].sku).toBe('PF-MEN-001-BLU-M');
      // Backward-compatible properties derived on variant
      expect(full.variants[0].sku).toBe('PF-MEN-001-BLU-M');
      expect(full.variants[0].size_id).toBe(4);
      expect(full.items.length).toBe(1);
    });
  });
});
