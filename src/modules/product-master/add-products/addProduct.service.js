import fs from 'fs';
import { getDatabasePool } from '../../../database/connection.js';
import * as productRepository from '../products/product.repository.js';
import * as companyRepository from '../../companies/company.repository.js';
import { generateUniqueBarcode } from '../productBarcodes/productBarcode.service.js';
import { toFullProductDTO } from '../products/product.mapper.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import UnprocessableEntityError from '../../../shared/errors/UnprocessableEntityError.js';

/**
 * Auto-generate product code from company and product name
 */
export const generateAutoProductCode = async ({ companyId, categoryId, productName, client = null }) => {
  const runner = client || getDatabasePool();
  let prefix = 'PF';

  if (categoryId) {
    const catRes = await runner.query('SELECT category_code FROM categories WHERE id = $1', [categoryId]);
    if (catRes.rows[0]?.category_code) {
      prefix = catRes.rows[0].category_code.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'PF';
    }
  }

  const sanitizedName = (productName || 'PROD')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '_')
    .split('_')
    .filter(Boolean)
    .slice(0, 3)
    .join('-');

  let codeCandidate = `${prefix}-${sanitizedName}`.slice(0, 40);

  const exists = await productRepository.existsByCode(companyId, codeCandidate, null, runner);
  if (!exists) {
    return codeCandidate;
  }

  let counter = 1;
  while (counter <= 9999) {
    const numbered = `${codeCandidate}-${String(counter).padStart(3, '0')}`;
    if (!(await productRepository.existsByCode(companyId, numbered, null, runner))) {
      return numbered;
    }
    counter++;
  }

  return `${codeCandidate}-${Date.now().toString().slice(-4)}`;
};

/**
 * Validate relational foreign keys and company tenancy
 */
export const validateRelations = async ({
  companyId,
  categoryId,
  subcategoryId,
  brandId,
  productTypeId,
  defaultUnitId,
  variants = [],
  client = null,
}) => {
  const runner = client || getDatabasePool();

  if (companyId) {
    const compRes = await runner.query('SELECT id FROM companies WHERE id = $1', [companyId]);
    if (compRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Company with ID ${companyId} does not exist`);
    }
  }

  if (categoryId) {
    const catRes = await runner.query('SELECT id, is_active FROM categories WHERE id = $1', [categoryId]);
    if (catRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Category with ID ${categoryId} does not exist`);
    }
    if (!catRes.rows[0].is_active) {
      throw new UnprocessableEntityError(`Category with ID ${categoryId} is inactive`);
    }
  }

  if (subcategoryId) {
    const subRes = await runner.query(
      'SELECT id, category_id, is_active FROM subcategories WHERE id = $1',
      [subcategoryId]
    );
    if (subRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Subcategory with ID ${subcategoryId} does not exist`);
    }
    if (categoryId && Number(subRes.rows[0].category_id) !== Number(categoryId)) {
      throw new UnprocessableEntityError(
        `Subcategory ${subcategoryId} does not belong to category ${categoryId}`
      );
    }
  }

  if (brandId) {
    const brandRes = await runner.query('SELECT id, is_active FROM brands WHERE id = $1', [brandId]);
    if (brandRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Brand with ID ${brandId} does not exist`);
    }
    if (!brandRes.rows[0].is_active) {
      throw new UnprocessableEntityError(`Brand with ID ${brandId} is inactive`);
    }
  }

  if (productTypeId) {
    const typeRes = await runner.query(
      'SELECT id, is_active FROM product_types WHERE id = $1',
      [productTypeId]
    );
    if (typeRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Product type with ID ${productTypeId} does not exist`);
    }
  }

  if (defaultUnitId) {
    const unitRes = await runner.query('SELECT id, is_active FROM units WHERE id = $1', [defaultUnitId]);
    if (unitRes.rowCount === 0) {
      throw new UnprocessableEntityError(`Unit with ID ${defaultUnitId} does not exist`);
    }
  }

  for (const v of variants) {
    if (v.color_id) {
      const colRes = await runner.query('SELECT id, is_active FROM colors WHERE id = $1', [v.color_id]);
      if (colRes.rowCount === 0) {
        throw new UnprocessableEntityError(`Color with ID ${v.color_id} does not exist`);
      }
    }
    if (v.material_id) {
      const matRes = await runner.query('SELECT id, is_active FROM materials WHERE id = $1', [v.material_id]);
      if (matRes.rowCount === 0) {
        throw new UnprocessableEntityError(`Material with ID ${v.material_id} does not exist`);
      }
    }

    const items = Array.isArray(v.items) ? v.items : [];
    for (const it of items) {
      if (it.size_id) {
        const sizeRes = await runner.query(
          'SELECT id, size_group_id, is_active FROM sizes WHERE id = $1',
          [it.size_id]
        );
        if (sizeRes.rowCount === 0) {
          throw new UnprocessableEntityError(`Size with ID ${it.size_id} does not exist`);
        }
        if (it.size_group_id && Number(sizeRes.rows[0].size_group_id) !== Number(it.size_group_id)) {
          throw new UnprocessableEntityError(
            `Size ${it.size_id} does not belong to size group ${it.size_group_id}`
          );
        }
      }
    }
  }
};

/**
 * Storage cleanup helper on transaction failure
 */
const cleanupFailedFiles = (files = []) => {
  if (!Array.isArray(files)) return;
  for (const file of files) {
    try {
      const filePath = typeof file === 'string' ? file : file.path;
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup error
    }
  }
};

/**
 * Product Aggregate Service:
 * One combined save API executing all sub-services inside a single PostgreSQL Transaction
 */
export const createCompleteProduct = async (data) => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }

  const rawData = data.product ? { ...data.product, ...data } : data;
  const companyId = rawData.company_id || 1;
  const createdBy = rawData.created_by || null;
  const pricingMode = rawData.pricing_mode || 'PRODUCT_DEFAULT';

  // 1. Relational validations
  await validateRelations({
    companyId,
    categoryId: rawData.category_id,
    subcategoryId: rawData.subcategory_id,
    brandId: rawData.brand_id,
    productTypeId: rawData.product_type_id,
    defaultUnitId: rawData.default_unit_id,
    variants: rawData.variants || [],
  });

  // 2. Pre-check SKU & Barcode conflicts
  for (const v of rawData.variants || []) {
    if (v.sku && (await productRepository.existsItemBySku(companyId, v.sku))) {
      throw new ConflictError(`Duplicate SKU: SKU '${v.sku}' is already in use`);
    }
    if (Array.isArray(v.items)) {
      for (const it of v.items) {
        if (it.sku && (await productRepository.existsItemBySku(companyId, it.sku))) {
          throw new ConflictError(`Duplicate SKU: SKU '${it.sku}' is already in use`);
        }
      }
    }
    if (Array.isArray(v.barcodes)) {
      for (const b of v.barcodes) {
        if (b.barcode && (await productRepository.existsBarcode(companyId, b.barcode))) {
          throw new ConflictError(`Duplicate barcode: Barcode '${b.barcode}' is already in use`);
        }
      }
    }
  }

  // 3. Product code resolution
  let productCode = rawData.product_code;
  if (!productCode || !String(productCode).trim()) {
    productCode = await generateAutoProductCode({
      companyId,
      categoryId: rawData.category_id,
      productName: rawData.product_name,
    });
  } else {
    productCode = String(productCode).trim().toUpperCase();
  }

  const codeExists = await productRepository.existsByCode(companyId, productCode);
  if (codeExists) {
    throw new BadRequestError(`Product code '${productCode}' is already in use for this company`);
  }

  // 4. Begin PostgreSQL transaction
  const client = await pool.connect();
  const createdUploadedFiles = rawData._uploaded_files || [];

  try {
    await client.query('BEGIN');

    // 4.1 ProductService: Insert main product record
    const product = await productRepository.create(
      {
        company_id: companyId,
        product_code: productCode,
        product_name: rawData.product_name,
        category_id: rawData.category_id,
        subcategory_id: rawData.subcategory_id || null,
        brand_id: rawData.brand_id || null,
        product_type_id: rawData.product_type_id || null,
        description: rawData.description || null,
        short_description: rawData.short_description || null,
        manufacturer_name: rawData.manufacturer_name || null,
        manufacturer_part_no: rawData.manufacturer_part_no || null,
        default_unit_id: rawData.default_unit_id,
        is_variant_product: rawData.is_variant_product !== undefined ? Boolean(rawData.is_variant_product) : true,
        track_stock: rawData.track_stock !== undefined ? Boolean(rawData.track_stock) : true,
        allow_negative_stock: rawData.allow_negative_stock !== undefined ? Boolean(rawData.allow_negative_stock) : false,
        is_active: rawData.is_active !== undefined ? Boolean(rawData.is_active) : true,
        created_by: createdBy,
      },
      client
    );

    const productId = product.id;

    // 4.2 ProductImageService: Product-level images
    if (Array.isArray(rawData.images) && rawData.images.length > 0) {
      const hasExplicitPrimary = rawData.images.some((img) => img.is_primary === true);
      let primaryAssigned = false;
      for (let imgIdx = 0; imgIdx < rawData.images.length; imgIdx++) {
        const img = rawData.images[imgIdx];
        let isPrimary = false;
        if (hasExplicitPrimary) {
          if (img.is_primary && !primaryAssigned) {
            isPrimary = true;
            primaryAssigned = true;
          }
        } else if (imgIdx === 0) {
          isPrimary = true;
          primaryAssigned = true;
        }

        await productRepository.insertImage(
          {
            ...img,
            company_id: companyId,
            product_id: productId,
            variant_id: null,
            display_order: img.display_order !== undefined ? Number(img.display_order) : imgIdx,
            is_primary: isPrimary,
            created_by: createdBy,
          },
          client
        );
      }
    }

    // 4.3 ProductTaxService: Product-level taxes
    if (Array.isArray(rawData.taxes)) {
      for (const tax of rawData.taxes) {
        await productRepository.insertTax(
          {
            ...tax,
            company_id: companyId,
            product_id: productId,
            variant_id: null,
            created_by: createdBy,
          },
          client
        );
      }
    }

    // 4.4 ProductVariantService, VariantItemService, ProductPriceService, ProductBarcodeService
    let variantsToProcess = Array.isArray(rawData.variants) && rawData.variants.length > 0 ? rawData.variants : [];

    // If single product (non-variant) or empty variants array, construct standard default variant & item
    if (variantsToProcess.length === 0) {
      variantsToProcess = [
        {
          variant_code: productCode,
          variant_name: 'Default',
          is_default: true,
          unit_id: rawData.default_unit_id,
          prices: rawData.prices || [],
          barcodes: rawData.barcodes || [],
          items: [
            {
              sku: productCode,
              unit_id: rawData.default_unit_id,
              is_default: true,
              prices: rawData.prices || [],
              barcodes: rawData.barcodes || [],
            },
          ],
        },
      ];
    }

    const productDefaultPrices = Array.isArray(rawData.prices) ? rawData.prices : [];

    for (let vIdx = 0; vIdx < variantsToProcess.length; vIdx++) {
      const v = variantsToProcess[vIdx];

      // Auto resolve variant name if requested or omitted
      let variantName = v.variant_name;
      if (!variantName || v.variant_name_mode === 'AUTO') {
        let colorName = '';
        let materialName = '';
        if (v.color_id) {
          const col = await client.query('SELECT color_name FROM colors WHERE id = $1', [v.color_id]);
          colorName = col.rows[0]?.color_name || '';
        }
        if (v.material_id) {
          const mat = await client.query('SELECT material_name FROM materials WHERE id = $1', [v.material_id]);
          materialName = mat.rows[0]?.material_name || '';
        }

        if (colorName && materialName) {
          variantName = `${colorName} - ${materialName}`;
        } else if (colorName) {
          variantName = colorName;
        } else if (materialName) {
          variantName = materialName;
        } else if (!variantName) {
          variantName = variantsToProcess.length === 1 ? 'Default' : `Variant ${vIdx + 1}`;
        }
      }

      const variantCode = v.variant_code || `${productCode}-V${vIdx + 1}`;
      const isDefaultVariant = v.is_default !== undefined ? Boolean(v.is_default) : (vIdx === 0);

      // Insert into product_variants
      const createdVariant = await productRepository.insertVariant(
        {
          company_id: companyId,
          product_id: productId,
          variant_code: variantCode,
          variant_name: variantName,
          color_id: v.color_id || null,
          material_id: v.material_id || null,
          model_no: v.model_no || null,
          style_code: v.style_code || null,
          is_default: isDefaultVariant,
          is_active: v.is_active !== undefined ? Boolean(v.is_active) : true,
          created_by: createdBy,
        },
        client
      );

      // Insert variant-level images
      if (Array.isArray(v.images) && v.images.length > 0) {
        const hasExplicitVPrimary = v.images.some((img) => img.is_primary === true);
        let vPrimaryAssigned = false;
        for (let vImgIdx = 0; vImgIdx < v.images.length; vImgIdx++) {
          const vImg = v.images[vImgIdx];
          let isPrimary = false;
          if (hasExplicitVPrimary) {
            if (vImg.is_primary && !vPrimaryAssigned) {
              isPrimary = true;
              vPrimaryAssigned = true;
            }
          } else if (vImgIdx === 0) {
            isPrimary = true;
            vPrimaryAssigned = true;
          }

          await productRepository.insertImage(
            {
              ...vImg,
              company_id: companyId,
              product_id: productId,
              variant_id: createdVariant.id,
              display_order: vImg.display_order !== undefined ? Number(vImg.display_order) : vImgIdx,
              is_primary: isPrimary,
              created_by: createdBy,
            },
            client
          );
        }
      }

      // Variant items resolution
      let itemsToProcess = [];
      if (Array.isArray(v.items) && v.items.length > 0) {
        itemsToProcess = v.items;
      } else if (Array.isArray(v.selected_size_ids) && v.selected_size_ids.length > 0) {
        itemsToProcess = v.selected_size_ids.map((sId, sIdx) => ({
          sku: `${variantCode}-S${sId}`,
          unit_id: v.unit_id || rawData.default_unit_id,
          size_id: Number(sId),
          size_group_id: v.size_group_id || null,
          is_default: sIdx === 0,
          prices: v.prices || [],
          barcodes: v.barcodes || [],
        }));
      } else {
        itemsToProcess = [
          {
            sku: v.sku || `${variantCode}-STD`,
            unit_id: v.unit_id || rawData.default_unit_id,
            size_id: v.size_id || null,
            size_group_id: v.size_group_id || null,
            is_default: true,
            prices: v.prices || [],
            barcodes: v.barcodes || [],
          },
        ];
      }

      for (let itIdx = 0; itIdx < itemsToProcess.length; itIdx++) {
        const it = itemsToProcess[itIdx];

        // Resolve size group
        let sizeGroupId = it.size_group_id || null;
        if (it.size_id && !sizeGroupId) {
          const sRes = await client.query('SELECT size_group_id FROM sizes WHERE id = $1', [it.size_id]);
          sizeGroupId = sRes.rows[0]?.size_group_id || null;
        }

        // Auto-generate SKU if omitted
        let itemSku = it.sku;
        if (!itemSku || !String(itemSku).trim()) {
          let sizeCode = '';
          if (it.size_id) {
            const sRes = await client.query('SELECT size_code FROM sizes WHERE id = $1', [it.size_id]);
            sizeCode = sRes.rows[0]?.size_code || '';
          }
          itemSku = `${variantCode}${sizeCode ? `-${sizeCode}` : `-${itIdx + 1}`}`.toUpperCase();
        } else {
          itemSku = String(itemSku).trim().toUpperCase();
        }

        // Guarantee SKU uniqueness
        let candidateSku = itemSku;
        let suffix = 1;
        while (await productRepository.existsItemBySku(companyId, candidateSku, null, client)) {
          candidateSku = `${itemSku}-${String(suffix++).padStart(2, '0')}`;
        }
        itemSku = candidateSku;

        const itemUnitId = it.unit_id || v.unit_id || rawData.default_unit_id;
        const isDefaultItem = it.is_default !== undefined ? Boolean(it.is_default) : (itIdx === 0);

        // Insert into product_variant_items
        const createdItem = await productRepository.insertVariantItem(
          {
            company_id: companyId,
            product_id: productId,
            variant_id: createdVariant.id,
            size_group_id: sizeGroupId,
            size_id: it.size_id || null,
            sku: itemSku,
            unit_id: itemUnitId,
            weight: it.weight != null ? it.weight : null,
            track_stock: it.track_stock !== undefined ? Boolean(it.track_stock) : true,
            allow_negative_stock: it.allow_negative_stock !== undefined ? Boolean(it.allow_negative_stock) : false,
            is_default: isDefaultItem,
            is_active: it.is_active !== undefined ? Boolean(it.is_active) : true,
            created_by: createdBy,
          },
          client
        );

        // Price Inheritance Cascade:
        // 1. SKU/Item Override: it.prices
        // 2. Variant Override: v.prices (applies to ALL items of this variant)
        // 3. Product Default: productDefaultPrices (applies to all items if neither item nor variant overrides)
        let resolvedPrices = [];
        if (Array.isArray(it.prices) && it.prices.length > 0) {
          resolvedPrices = it.prices;
        } else if (Array.isArray(v.prices) && v.prices.length > 0) {
          resolvedPrices = v.prices;
        } else if (Array.isArray(productDefaultPrices) && productDefaultPrices.length > 0) {
          resolvedPrices = productDefaultPrices;
        }

        for (const pr of resolvedPrices) {
          await productRepository.insertPrice(
            {
              ...pr,
              company_id: companyId,
              product_id: productId,
              variant_id: createdVariant.id,
              variant_item_id: createdItem.id,
              created_by: createdBy,
            },
            client
          );
        }

        // Barcode Resolution & Auto-Generation
        let resolvedBarcodes = [];
        if (Array.isArray(it.barcodes) && it.barcodes.length > 0) {
          resolvedBarcodes = it.barcodes;
        } else if (itIdx === 0 && Array.isArray(v.barcodes) && v.barcodes.length > 0) {
          resolvedBarcodes = v.barcodes;
        } else {
          // Auto-generate GS1-compatible collision-free unique barcode via barcode service
          const candidateBarcode = await generateUniqueBarcode({
            companyId,
            variantId: createdVariant.id,
            client,
          });
          resolvedBarcodes = [
            {
              barcode: candidateBarcode,
              barcode_type: 'INTERNAL',
              is_primary: itIdx === 0,
            },
          ];
        }

        for (const bc of resolvedBarcodes) {
          await productRepository.insertBarcode(
            {
              ...bc,
              company_id: companyId,
              product_id: productId,
              variant_id: createdVariant.id,
              variant_item_id: bc.variant_item_id || createdItem.id,
              created_by: createdBy,
            },
            client
          );
        }
      }
    }

    await client.query('COMMIT');

    // Retrieve and return full composite representation
    const fullResult = await productRepository.findFullProductById(productId);
    return toFullProductDTO(fullResult.product, fullResult);
  } catch (error) {
    await client.query('ROLLBACK');
    cleanupFailedFiles(createdUploadedFiles);
    throw error;
  } finally {
    client.release();
  }
};

export default {
  generateAutoProductCode,
  validateRelations,
  createCompleteProduct,
};
