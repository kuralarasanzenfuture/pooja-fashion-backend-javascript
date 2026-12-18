import * as productVariantRepository from './productVariant.repository.js';
import * as companyRepository from '../../companies/company.repository.js';
import * as productRepository from '../products/product.repository.js';
import * as sizeGroupRepository from '../sizeGroups/sizeGroup.repository.js';
import * as sizeRepository from '../sizes/size.repository.js';
import * as colorRepository from '../colors/color.repository.js';
import * as materialRepository from '../materials/material.repository.js';
import * as unitRepository from '../units/unit.repository.js';
import * as productBarcodeRepository from '../productBarcodes/productBarcode.repository.js';
import { generateUniqueBarcode } from '../productBarcodes/productBarcode.service.js';
import * as priceRepo from '../productPrices/productPrice.repository.js';
import { toProductPricesDTO, toProductPriceHistoriesDTO } from '../productPrices/productPrice.mapper.js';
import { toProductVariantItemListDTO } from '../productVariantItems/productVariantItem.mapper.js';
import { toProductBarcodeListDTO } from '../productBarcodes/productBarcode.mapper.js';
import { toProductImageListDTO } from '../productImages/productImage.mapper.js';
import { toProductTaxesDTO } from '../productTaxes/productTax.mapper.js';
import { toProductVariantDTO, toProductVariantListDTO } from './productVariant.mapper.js';
import { getDatabasePool } from '../../../database/connection.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';

/**
 * Generate standard retail SKU from product and attribute codes
 */
export const generateSku = ({ productCode, sizeCode, colorCode, materialCode, suffix } = {}) => {
  const parts = [];
  if (productCode) parts.push(productCode.trim());
  if (colorCode) parts.push(colorCode.trim());
  if (sizeCode) parts.push(sizeCode.trim());
  if (materialCode) parts.push(materialCode.trim());
  if (suffix) parts.push(suffix.trim());

  if (parts.length === 0) {
    parts.push('SKU', Math.random().toString(36).substring(2, 7).toUpperCase());
  } else if (parts.length === 1) {
    parts.push('STD');
  }

  return parts
    .join('-')
    .toUpperCase()
    .replace(/[^A-Z0-9_.-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90);
};

/**
 * Resolve size_group_id from size when omitted (enforces DB constraint chk_variant_item_size_group)
 */
const resolveSizeGroupForSize = async (sizeId, sizeGroupId, client = null) => {
  if (sizeGroupId) return Number(sizeGroupId);
  if (!sizeId) return null;
  const s = await sizeRepository.findById(sizeId, client);
  return s?.size_group_id ? Number(s.size_group_id) : null;
};

/**
 * Helper to validate relational existence and company tenancy
 */
const validateRelations = async ({
  companyId,
  productId,
  sizeGroupId,
  sizeId,
  colorId,
  materialId,
  unitId,
}) => {
  let product = null;
  let resolvedCompanyId = companyId ? Number(companyId) : null;

  if (productId !== undefined && productId !== null) {
    product = await productRepository.findById(productId);
    if (!product) {
      throw new NotFoundError(`Product with ID ${productId} not found`);
    }
    if (!resolvedCompanyId) {
      resolvedCompanyId = Number(product.company_id);
    }
    if (resolvedCompanyId && Number(product.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Product ${productId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  if (resolvedCompanyId !== null) {
    const company = await companyRepository.findById(resolvedCompanyId);
    if (!company) {
      throw new NotFoundError(`Company with ID ${resolvedCompanyId} not found`);
    }
  }

  if (sizeGroupId !== undefined && sizeGroupId !== null) {
    const sizeGroup = await sizeGroupRepository.findById(sizeGroupId);
    if (!sizeGroup) {
      throw new NotFoundError(`Size group with ID ${sizeGroupId} not found`);
    }
    if (resolvedCompanyId && Number(sizeGroup.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Size group ${sizeGroupId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  if (sizeId !== undefined && sizeId !== null) {
    const size = await sizeRepository.findById(sizeId);
    if (!size) {
      throw new NotFoundError(`Size with ID ${sizeId} not found`);
    }
    if (resolvedCompanyId && Number(size.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Size ${sizeId} does not belong to company ${resolvedCompanyId}`);
    }
    if (sizeGroupId && Number(size.size_group_id) !== Number(sizeGroupId)) {
      throw new BadRequestError(`Size ${sizeId} does not belong to size group ${sizeGroupId}`);
    }
  }

  if (colorId !== undefined && colorId !== null) {
    const color = await colorRepository.findById(colorId);
    if (!color) {
      throw new NotFoundError(`Color with ID ${colorId} not found`);
    }
    if (resolvedCompanyId && Number(color.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Color ${colorId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  if (materialId !== undefined && materialId !== null) {
    const material = await materialRepository.findById(materialId);
    if (!material) {
      throw new NotFoundError(`Material with ID ${materialId} not found`);
    }
    if (resolvedCompanyId && Number(material.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Material ${materialId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  if (unitId !== undefined && unitId !== null) {
    const unit = await unitRepository.findById(unitId);
    if (!unit) {
      throw new NotFoundError(`Unit with ID ${unitId} not found`);
    }
    if (resolvedCompanyId && Number(unit.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Unit ${unitId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  return { product, companyId: resolvedCompanyId };
};

/**
 * List product variants with pagination, filtering, and search
 */
export const getProductVariants = async (query) => {
  const { page, limit, offset, sortBy, sortOrder, search } = getPaginationParams(query);
  const companyId = query.company_id || query.companyId || null;
  const productId = query.product_id || query.productId || null;
  const sizeGroupId = query.size_group_id || null;
  const sizeId = query.size_id || null;
  const colorId = query.color_id || null;
  const materialId = query.material_id || null;
  const unitId = query.unit_id || null;
  const isDefault = query.is_default !== undefined ? query.is_default : null;
  const trackStock = query.track_stock !== undefined ? query.track_stock : null;
  const allowNegativeStock = query.allow_negative_stock !== undefined ? query.allow_negative_stock : null;
  const isActive = query.is_active !== undefined ? query.is_active : null;
  const hasBarcode = query.has_barcode !== undefined ? query.has_barcode : null;
  const hasPrice = query.has_price !== undefined ? query.has_price : null;
  const stockStatus = query.stock_status || null;

  const { rows, total } = await productVariantRepository.findAll({
    limit,
    offset,
    search,
    companyId,
    productId,
    sizeGroupId,
    sizeId,
    colorId,
    materialId,
    unitId,
    isDefault,
    trackStock,
    allowNegativeStock,
    isActive,
    hasBarcode,
    hasPrice,
    stockStatus,
    sortBy: sortBy || 'id',
    sortOrder: sortOrder || 'DESC',
  });

  return {
    variants: toProductVariantListDTO(rows),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

/**
 * Get product variant by primary key ID
 */
export const getProductVariantById = async (id) => {
  const row = await productVariantRepository.findById(id);
  if (!row) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }
  return toProductVariantDTO(row);
};

/**
 * Get full 360-degree composite variant with items, barcodes, prices, price history, images, and taxes
 */
export const getFullVariantById = async (id) => {
  const result = await productVariantRepository.findFullVariantById(id);
  if (!result) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }

  return {
    ...toProductVariantDTO(result.variant),
    items: toProductVariantItemListDTO(result.items),
    barcodes: toProductBarcodeListDTO(result.barcodes),
    prices: toProductPricesDTO(result.prices),
    price_history: toProductPriceHistoriesDTO(result.priceHistory),
    images: toProductImageListDTO(result.images),
    taxes: toProductTaxesDTO(result.taxes),
    stock_balances: (result.stockBalances || []).map((sb) => ({
      id: Number(sb.id),
      stock_location_id: Number(sb.stock_location_id),
      location_code: sb.location_code || null,
      location_name: sb.location_name || null,
      location_type: sb.location_type || null,
      is_default_location: Boolean(sb.is_default_location),
      branch_id: sb.branch_id ? Number(sb.branch_id) : null,
      branch_code: sb.branch_code || null,
      branch_name: sb.branch_name || null,
      quantity_on_hand: Number(sb.quantity_on_hand || 0),
      quantity_reserved: Number(sb.quantity_reserved || 0),
      available_quantity: Number(sb.available_quantity || 0),
      average_cost: Number(sb.average_cost || 0),
      updated_at: sb.updated_at ? new Date(sb.updated_at).toISOString() : null,
    })),
  };
};

/**
 * Get product variant by company ID and SKU
 */
export const getProductVariantBySku = async (companyId, sku) => {
  const row = await productVariantRepository.findBySku(companyId, sku);
  if (!row) {
    throw new NotFoundError(`Product variant with SKU '${sku}' not found for company ${companyId}`);
  }
  return toProductVariantDTO(row);
};

/**
 * Get all product variants for a given product
 */
export const getVariantsByProductId = async (productId, { isActive = null } = {}) => {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError(`Product with ID ${productId} not found`);
  }

  const rows = await productVariantRepository.findByProductId(productId, { isActive });
  return toProductVariantListDTO(rows);
};

/**
 * Create a new product variant + Level-3 items + initial pricing + automatic GS1/Internal barcode
 */
export const createProductVariant = async (data) => {
  const { product, companyId } = await validateRelations({
    companyId: data.company_id,
    productId: data.product_id,
    sizeGroupId: data.size_group_id,
    sizeId: data.size_id,
    colorId: data.color_id,
    materialId: data.material_id,
    unitId: data.unit_id,
  });

  const defaultUnitId = data.unit_id || (product ? Number(product.default_unit_id) : null);
  if (!defaultUnitId) {
    throw new BadRequestError('Unit ID is required or must be set on parent product');
  }

  const colorObj = data.color_id ? await colorRepository.findById(data.color_id) : null;
  const materialObj = data.material_id ? await materialRepository.findById(data.material_id) : null;

  // Derive clean variant_name & variant_code if omitted
  let variantName = data.variant_name;
  if (!variantName || !String(variantName).trim()) {
    const parts = [colorObj?.color_name, materialObj?.material_name].filter(Boolean);
    if (parts.length > 0) {
      variantName = parts.join(' / ');
    } else if (data.size_id) {
      const sz = await sizeRepository.findById(data.size_id);
      variantName = sz?.size_name || `${product.product_name} Variant`;
    } else {
      const existingCnt = await productVariantRepository.countByProductId(data.product_id);
      variantName = existingCnt === 0 ? 'Default' : `Variant ${existingCnt + 1}`;
    }
  }

  let variantCode = data.variant_code;
  if (!variantCode || !String(variantCode).trim()) {
    const cCode = colorObj?.color_code || '';
    const mCode = materialObj?.material_code || '';
    const existingCnt = await productVariantRepository.countByProductId(data.product_id);
    const attrSlug = [cCode, mCode].filter(Boolean).join('-');
    variantCode = attrSlug
      ? `${product.product_code}-${attrSlug}`.slice(0, 95)
      : `${product.product_code}-V${existingCnt + 1}`.slice(0, 95);
  } else {
    variantCode = String(variantCode).trim().toUpperCase();
  }

  // Validate manual barcode early if supplied
  const manualBarcode = data.barcode ? String(data.barcode).trim() : null;
  if (manualBarcode) {
    const bcExists = await productBarcodeRepository.existsByBarcode(companyId, manualBarcode);
    if (bcExists) {
      throw new ConflictError(`Barcode '${manualBarcode}' is already registered for this company`);
    }
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingVariantCount = await productVariantRepository.countByProductId(data.product_id, client);
    const shouldBeDefault = data.is_default === true || existingVariantCount === 0;

    if (shouldBeDefault) {
      await productVariantRepository.clearDefault(data.product_id, client);
    }

    const createdVariant = await productVariantRepository.create(
      {
        company_id: companyId,
        product_id: data.product_id,
        variant_code: variantCode,
        variant_name: variantName,
        color_id: data.color_id || null,
        material_id: data.material_id || null,
        model_no: data.model_no || null,
        style_code: data.style_code || null,
        is_default: shouldBeDefault,
        is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
        created_by: data.created_by || null,
      },
      client
    );

    // Prepare Level-3 items to create
    let rawItems = [];
    if (Array.isArray(data.items) && data.items.length > 0) {
      rawItems = data.items;
    } else if (Array.isArray(data.selected_size_ids) && data.selected_size_ids.length > 0) {
      rawItems = data.selected_size_ids.map((sId, idx) => ({
        size_id: Number(sId),
        size_group_id: data.size_group_id || null,
        unit_id: defaultUnitId,
        track_stock: data.track_stock !== undefined ? data.track_stock : true,
        allow_negative_stock: data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
        is_default: idx === 0,
        is_active: true,
      }));
    } else {
      rawItems = [
        {
          sku: data.sku || null,
          size_id: data.size_id || null,
          size_group_id: data.size_group_id || null,
          unit_id: defaultUnitId,
          track_stock: data.track_stock !== undefined ? data.track_stock : true,
          allow_negative_stock: data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
          is_default: true,
          is_active: true,
        },
      ];
    }

    // Prepare initial pricing list (either data.prices array or flat price fields)
    const flatHasPrice =
      data.selling_price !== undefined && data.selling_price !== null ||
      data.mrp !== undefined && data.mrp !== null ||
      data.purchase_price !== undefined && data.purchase_price !== null ||
      data.cost_price !== undefined && data.cost_price !== null;

    const variantDefaultPrices =
      Array.isArray(data.prices) && data.prices.length > 0
        ? data.prices
        : flatHasPrice
        ? [
            {
              price_type: (data.price_type || 'RETAIL').toUpperCase(),
              purchase_price: data.purchase_price ?? null,
              cost_price: data.cost_price ?? null,
              mrp: data.mrp ?? null,
              selling_price: data.selling_price ?? null,
              min_selling_price: data.min_selling_price ?? null,
              currency_code: data.currency_code || 'INR',
              reason: data.reason || 'Initial variant setup',
            },
          ]
        : [];

    let hasDefaultItemAssigned = false;
    const createdItems = [];

    for (let itIdx = 0; itIdx < rawItems.length; itIdx++) {
      const it = rawItems[itIdx];
      const itemSizeId = it.size_id ? Number(it.size_id) : null;
      const itemSizeGroupId = await resolveSizeGroupForSize(itemSizeId, it.size_group_id || data.size_group_id, client);

      let itemSku = it.sku ? String(it.sku).trim().toUpperCase() : '';
      if (!itemSku) {
        let sizeCode = null;
        if (itemSizeId) {
          const s = await sizeRepository.findById(itemSizeId);
          sizeCode = s?.size_code || s?.size_name || null;
        }
        itemSku = generateSku({
          productCode: product?.product_code,
          colorCode: colorObj?.color_code,
          sizeCode,
          materialCode: materialObj?.material_code,
        });
      }

      // Guarantee company-wide SKU uniqueness
      let candidateSku = itemSku;
      let suffix = 1;
      while (await productVariantRepository.existsBySku(companyId, candidateSku, null, client)) {
        candidateSku = `${itemSku}-${String(suffix++).padStart(2, '0')}`;
      }
      itemSku = candidateSku;

      let itemIsDefault = false;
      if (it.is_default === true && !hasDefaultItemAssigned) {
        itemIsDefault = true;
        hasDefaultItemAssigned = true;
      } else if (!hasDefaultItemAssigned && itIdx === 0) {
        itemIsDefault = true;
        hasDefaultItemAssigned = true;
      }

      const itemRes = await client.query(
        `
        INSERT INTO product_variant_items (
          company_id, product_id, variant_id, size_group_id, size_id,
          sku, unit_id, track_stock, allow_negative_stock,
          is_default, is_active, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
        `,
        [
          companyId,
          data.product_id,
          createdVariant.id,
          itemSizeGroupId,
          itemSizeId,
          itemSku,
          it.unit_id || defaultUnitId,
          it.track_stock !== undefined ? Boolean(it.track_stock) : true,
          it.allow_negative_stock !== undefined ? Boolean(it.allow_negative_stock) : false,
          itemIsDefault,
          it.is_active !== undefined ? Boolean(it.is_active) : true,
          data.created_by || null,
        ]
      );
      const createdItemId = itemRes.rows[0].id;
      createdItems.push({ id: createdItemId, is_default: itemIsDefault });

      // Insert prices for this item + record initial audit history
      const itemPrices =
        Array.isArray(it.prices) && it.prices.length > 0 ? it.prices : variantDefaultPrices;

      for (const pr of itemPrices) {
        const createdPrice = await priceRepo.createPrice(
          {
            company_id: companyId,
            product_id: data.product_id,
            variant_id: createdVariant.id,
            variant_item_id: createdItemId,
            price_type: (pr.price_type || 'RETAIL').toUpperCase(),
            purchase_price: pr.purchase_price ?? null,
            cost_price: pr.cost_price ?? null,
            mrp: pr.mrp ?? null,
            selling_price: pr.selling_price ?? null,
            min_selling_price: pr.min_selling_price ?? null,
            currency_code: pr.currency_code || 'INR',
            is_active: true,
            created_by: data.created_by || null,
          },
          client
        );

        await priceRepo.createPriceHistory(
          {
            company_id: companyId,
            product_id: data.product_id,
            variant_id: createdVariant.id,
            product_price_id: createdPrice.id,
            price_type: createdPrice.price_type,
            old_purchase_price: null,
            new_purchase_price: createdPrice.purchase_price,
            old_cost_price: null,
            new_cost_price: createdPrice.cost_price,
            old_mrp: null,
            new_mrp: createdPrice.mrp,
            old_selling_price: null,
            new_selling_price: createdPrice.selling_price,
            reason: pr.reason || 'Initial variant setup',
            changed_by: data.created_by || null,
          },
          client
        );
      }
    }

    // Automatic Backend Barcode Generation (ALWAYS runs per created SKU item so every variant/item has an instant POS barcode!)
    const defaultCreatedItem =
      createdItems.find((item) => item.is_default) || createdItems[0] || null;
    if (!defaultCreatedItem) {
      throw new BadRequestError('Variant must have at least one sellable SKU item');
    }

    for (const item of createdItems) {
      const isPrimaryItem = item.id === defaultCreatedItem.id;
      const useManual = Boolean(manualBarcode) && isPrimaryItem;
      const barcodeValue = useManual
        ? manualBarcode
        : await generateUniqueBarcode({
            companyId,
            variantId: createdVariant.id,
            client,
          });
      const barcodeType = useManual
        ? (data.barcode_type || 'EAN').toUpperCase()
        : (isPrimaryItem && data.barcode_type ? data.barcode_type : 'INTERNAL').toUpperCase();

      await client.query(
        `INSERT INTO product_barcodes (
           company_id, product_id, variant_id, variant_item_id, barcode, barcode_type, is_primary, is_active, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)`,
        [
          companyId,
          data.product_id,
          createdVariant.id,
          item.id,
          barcodeValue,
          barcodeType,
          isPrimaryItem,
          data.created_by || null,
        ]
      );
    }

    // Optional tax assignment
    if (data.tax_id) {
      await client.query(
        `INSERT INTO product_taxes (company_id, product_id, variant_id, tax_id, is_primary, is_active, created_by, updated_by)
         VALUES ($1, $2, $3, $4, TRUE, TRUE, $5, $5)`,
        [companyId, data.product_id, createdVariant.id, Number(data.tax_id), data.created_by || null]
      );
    }

    await client.query('COMMIT');
    return toProductVariantDTO(await productVariantRepository.findById(createdVariant.id));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Update an existing product variant (and optionally sync default item fields if supplied)
 */
export const updateProductVariant = async (id, data) => {
  const existing = await productVariantRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }

  const effectiveCompanyId = data.company_id !== undefined ? Number(data.company_id) : Number(existing.company_id);
  const effectiveProductId = data.product_id !== undefined ? Number(data.product_id) : Number(existing.product_id);
  const effectiveColorId =
    data.color_id !== undefined ? data.color_id : existing.color_id ? Number(existing.color_id) : null;
  const effectiveMaterialId =
    data.material_id !== undefined ? data.material_id : existing.material_id ? Number(existing.material_id) : null;

  await validateRelations({
    companyId: effectiveCompanyId,
    productId: effectiveProductId,
    colorId: effectiveColorId,
    materialId: effectiveMaterialId,
  });

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (data.is_default) {
      await productVariantRepository.clearDefault(effectiveProductId, client);
    }

    await productVariantRepository.update(id, data, client);

    // If default item fields (sku, size_id, unit_id, track_stock, allow_negative_stock) were passed, update default item
    if (existing.default_item_id) {
      const itemUpdates = [];
      const itemValues = [];
      let pIdx = 1;

      if (data.sku) {
        const skuExists = await productVariantRepository.existsBySku(
          effectiveCompanyId,
          data.sku,
          existing.default_item_id,
          client
        );
        if (skuExists) {
          throw new BadRequestError(`SKU '${data.sku}' is already in use for this company`);
        }
        itemUpdates.push(`sku = $${pIdx++}`);
        itemValues.push(data.sku);
      }
      if (data.size_id !== undefined) {
        const sgId = await resolveSizeGroupForSize(data.size_id, data.size_group_id, client);
        itemUpdates.push(`size_id = $${pIdx++}`);
        itemValues.push(data.size_id);
        itemUpdates.push(`size_group_id = $${pIdx++}`);
        itemValues.push(sgId);
      }
      if (data.unit_id !== undefined && data.unit_id !== null) {
        itemUpdates.push(`unit_id = $${pIdx++}`);
        itemValues.push(data.unit_id);
      }
      if (data.track_stock !== undefined) {
        itemUpdates.push(`track_stock = $${pIdx++}`);
        itemValues.push(Boolean(data.track_stock));
      }
      if (data.allow_negative_stock !== undefined) {
        itemUpdates.push(`allow_negative_stock = $${pIdx++}`);
        itemValues.push(Boolean(data.allow_negative_stock));
      }

      if (itemUpdates.length > 0) {
        itemUpdates.push(`updated_at = CURRENT_TIMESTAMP`);
        itemValues.push(existing.default_item_id);
        await client.query(
          `UPDATE product_variant_items SET ${itemUpdates.join(', ')} WHERE id = $${pIdx}`,
          itemValues
        );
      }
    }

    await client.query('COMMIT');
    return toProductVariantDTO(await productVariantRepository.findById(id));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Toggle or set product variant active status
 */
export const updateStatus = async (id, isActive, updatedBy = null) => {
  const existing = await productVariantRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }

  const updated = await productVariantRepository.updateStatus(id, isActive, updatedBy);
  return toProductVariantDTO(updated);
};

/**
 * Designate a variant as the default variant for its product
 */
export const setDefaultVariant = async (id, updatedBy = null) => {
  const existing = await productVariantRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await productVariantRepository.clearDefault(existing.product_id, client);
    const updated = await productVariantRepository.update(id, { is_default: true, updated_by: updatedBy }, client);
    await client.query('COMMIT');
    return toProductVariantDTO(updated);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Delete product variant by ID
 */
export const deleteProductVariant = async (id) => {
  const existing = await productVariantRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant with ID ${id} not found`);
  }

  const [priceHistoryCount, pricesCount] = await Promise.all([
    productVariantRepository.countPriceHistories(id),
    productVariantRepository.countPrices(id),
  ]);

  if (priceHistoryCount > 0 || pricesCount > 0) {
    throw new BadRequestError(
      `Cannot delete product variant '${existing.sku || existing.variant_name}' because it has ${pricesCount} active/recorded price tier(s) and ${priceHistoryCount} price audit log(s). Deactivate it instead to preserve pricing history.`
    );
  }

  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const deleted = await productVariantRepository.deleteById(id, client);
    await client.query('COMMIT');
    return toProductVariantDTO(deleted);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export default {
  generateSku,
  getProductVariants,
  getProductVariantById,
  getFullVariantById,
  getProductVariantBySku,
  getVariantsByProductId,
  createProductVariant,
  updateProductVariant,
  updateStatus,
  setDefaultVariant,
  deleteProductVariant,
};
