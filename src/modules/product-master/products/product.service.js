import * as productRepository from './product.repository.js';
import * as productVariantRepository from '../productVariants/productVariant.repository.js';
import * as colorRepository from '../colors/color.repository.js';
import * as sizeRepository from '../sizes/size.repository.js';
import * as materialRepository from '../materials/material.repository.js';
import * as companyRepository from '../../companies/company.repository.js';
import * as categoryRepository from '../categories/category.repository.js';
import * as subCategoryRepository from '../subCategories/subCategory.repository.js';
import * as brandRepository from '../brands/brand.repository.js';
import * as productTypeRepository from '../productTypes/productType.repository.js';
import * as unitRepository from '../units/unit.repository.js';
import * as productPriceService from '../productPrices/productPrice.service.js';
import * as priceRepo from '../productPrices/productPrice.repository.js';
import {
  generateInternalBarcode as generateGs1Ean13Barcode,
  generateUniqueBarcode,
} from '../productBarcodes/productBarcode.service.js';
import {
  toProductDTO,
  toProductListDTO,
  toFullProductDTO,
  toProductVariantItemDTO,
  toProductVariantItemListDTO,
} from './product.mapper.js';
import { getDatabasePool } from '../../../database/connection.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import UnprocessableEntityError from '../../../shared/errors/UnprocessableEntityError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';

/**
 * Standard fashion short code abbreviations for SKU generation
 */
export const COLOR_SHORT_CODES = {
  BLACK: 'BLK',
  WHITE: 'WHT',
  BLUE: 'BLU',
  RED: 'RED',
  GREEN: 'GRN',
  YELLOW: 'YEL',
  PINK: 'PNK',
  ORANGE: 'ORG',
  PURPLE: 'PUR',
  GREY: 'GRY',
  GRAY: 'GRY',
  BROWN: 'BRN',
  MAROON: 'MAR',
  BEIGE: 'BGE',
  CREAM: 'CRM',
  GOLD: 'GLD',
  SILVER: 'SLV',
  NAVY: 'NVY',
  'SKY-BLUE': 'SKY',
  'LIGHT-BLUE': 'LBL',
  'DARK-BLUE': 'DBL',
  'DARK-GREEN': 'DGR',
  OLIVE: 'OLV',
  LAVENDER: 'LAV',
  MAGENTA: 'MAG',
  TURQUOISE: 'TRQ',
  PEACH: 'PCH',
  WINE: 'WIN',
  TEAL: 'TEL',
  CORAL: 'CRL',
  MUSTARD: 'MUS',
  RUST: 'RST',
  TAN: 'TAN',
  KHAKI: 'KHK',
  COFFEE: 'COF',
  CHOCOLATE: 'CHO',
  CHARCOAL: 'CHA',
  'OFF-WHITE': 'OFW',
  IVORY: 'IVR',
  FUCHSIA: 'FUC',
};

/**
 * Generate fallback uppercase product code from name if omitted
 * @param {string} name 
 * @returns {string}
 */
export const generateProductCode = (name) => {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 50);
};

/**
 * Generate standard product code PF-<CAT>-<SEQ> (e.g. PF-MEN-001)
 */
export const generateAutoProductCode = async ({ companyId, categoryId, productName = '', client = null }) => {
  let catPrefix = 'PRD';
  if (categoryId) {
    const pool = client || getDatabasePool();
    const catRes = await pool.query('SELECT category_code, category_name FROM categories WHERE id = $1', [categoryId]);
    const cat = catRes.rows[0];
    if (cat?.category_code) {
      const code = cat.category_code.toUpperCase();
      const firstPart = code.split('-')[0].replace(/[^A-Z]/g, '');
      if (firstPart.startsWith('MEN')) catPrefix = 'MEN';
      else if (firstPart.startsWith('WOM')) catPrefix = 'WOM';
      else if (firstPart.startsWith('KID')) catPrefix = 'KID';
      else if (firstPart.startsWith('BOY')) catPrefix = 'BOY';
      else if (firstPart.startsWith('GIR')) catPrefix = 'GIR';
      else if (firstPart.startsWith('ETH')) catPrefix = 'ETH';
      else if (firstPart.startsWith('WES')) catPrefix = 'WES';
      else if (firstPart.startsWith('SAR')) catPrefix = 'SAR';
      else if (firstPart.startsWith('DUP')) catPrefix = 'DUP';
      else if (firstPart.startsWith('FOO')) catPrefix = 'FOO';
      else if (firstPart.startsWith('FAB')) catPrefix = 'FAB';
      else if (firstPart.startsWith('BAG')) catPrefix = 'BAG';
      else if (firstPart.startsWith('ACC')) catPrefix = 'ACC';
      else catPrefix = firstPart.slice(0, 3) || 'PRD';
    }
  }

  const prefix = `PF-${catPrefix}`;
  let seq = await productRepository.findNextSequenceForPrefix(companyId, prefix, client);
  let candidate = `${prefix}-${String(seq).padStart(3, '0')}`;

  while (await productRepository.existsByCode(companyId, candidate, null, client)) {
    seq++;
    candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
  }

  return candidate;
};

/**
 * Generate standard variant SKU from product code and variant attributes
 * Format: <product_code>-<color>-<size> (e.g. PF-MEN-001-BLU-M)
 */
export const generateAutoSku = async ({
  productCode,
  sizeId,
  colorId,
  materialId,
  sizeCode,
  colorCode,
  materialCode,
  index = 0,
  client = null,
}) => {
  const pool = client || getDatabasePool();
  let resolvedColor = colorCode;
  let resolvedSize = sizeCode;
  let resolvedMaterial = materialCode;

  if (!resolvedColor && colorId) {
    const res = await pool.query('SELECT color_code FROM colors WHERE id = $1', [colorId]);
    resolvedColor = res.rows[0]?.color_code;
  }

  if (!resolvedSize && sizeId) {
    const res = await pool.query('SELECT size_code FROM sizes WHERE id = $1', [sizeId]);
    resolvedSize = res.rows[0]?.size_code;
  }

  if (!resolvedMaterial && materialId) {
    const res = await pool.query('SELECT material_code FROM materials WHERE id = $1', [materialId]);
    resolvedMaterial = res.rows[0]?.material_code;
  }

  let colorPart = null;
  if (resolvedColor) {
    const upper = resolvedColor.toUpperCase().trim();
    colorPart = COLOR_SHORT_CODES[upper] || upper.replace(/[^A-Z0-9]/g, '').slice(0, 3);
  }

  let sizePart = null;
  if (resolvedSize) {
    const upper = resolvedSize.toUpperCase().trim();
    if (upper === 'FREE' || upper === 'FREE-SIZE' || upper === 'FREE SIZE') {
      sizePart = '01';
    } else {
      sizePart = upper.replace(/[^A-Z0-9]/g, '');
    }
  }

  let materialPart = null;
  if (resolvedMaterial) {
    const upper = resolvedMaterial.toUpperCase().trim();
    materialPart = upper.replace(/[^A-Z0-9]/g, '').slice(0, 3);
  }

  const parts = [productCode];
  if (colorPart) parts.push(colorPart);
  if (sizePart) parts.push(sizePart);
  if (!colorPart && !sizePart && materialPart) parts.push(materialPart);

  if (parts.length === 1) {
    parts.push(`VAR-${String(index + 1).padStart(2, '0')}`);
  }

  return parts.join('-');
};

/**
 * Generate standard variant name from attributes (e.g. "Blue / M")
 */
export const generateAutoVariantName = async ({
  productName,
  sizeId,
  colorId,
  sizeName,
  colorName,
  index = 0,
  client = null,
}) => {
  const pool = client || getDatabasePool();
  let cName = colorName;
  let sName = sizeName;

  if (!cName && colorId) {
    const res = await pool.query('SELECT color_name FROM colors WHERE id = $1', [colorId]);
    cName = res.rows[0]?.color_name;
  }
  if (!sName && sizeId) {
    const res = await pool.query('SELECT size_name, size_code FROM sizes WHERE id = $1', [sizeId]);
    sName = res.rows[0]?.size_name || res.rows[0]?.size_code;
  }

  if (cName && sName) {
    return `${cName} / ${sName}`;
  }
  if (cName) return cName;
  if (sName) return sName;
  return `${productName || 'Product'} - Variant ${index + 1}`;
};

/**
 * Generate unique internal retail barcode
 * @param {number|string} companyId 
 * @param {number|string} variantId 
 * @returns {string}
 */
export const generateInternalBarcode = (companyId = 1, variantId = 1) => {
  return generateGs1Ean13Barcode(companyId, variantId);
};

/**
 * Resolve size_group_id from size if not explicitly provided
 */
export const resolveSizeGroupId = async (sizeId, sizeGroupId, client = null) => {
  if (sizeGroupId) return sizeGroupId;
  if (!sizeId) return null;
  const pool = client || getDatabasePool();
  const res = await pool.query('SELECT size_group_id FROM sizes WHERE id = $1', [sizeId]);
  return res.rows[0]?.size_group_id || null;
};

/**
 * Helper to validate relational existence and company tenancy (throws UnprocessableEntityError 422)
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
  const pool = client || getDatabasePool();

  if (companyId !== undefined && companyId !== null) {
    const compRes = await pool.query('SELECT * FROM companies WHERE id = $1', [companyId]);
    const company = compRes.rows[0];
    if (!company) {
      throw new NotFoundError(`Company with ID ${companyId} not found`);
    }
  }

  if (categoryId !== undefined && categoryId !== null) {
    const catRes = await pool.query('SELECT * FROM categories WHERE id = $1', [categoryId]);
    const category = catRes.rows[0];
    if (!category) {
      throw new UnprocessableEntityError(`Invalid category ID: Category ${categoryId} not found`);
    }
    if (companyId && Number(category.company_id) !== Number(companyId)) {
      throw new UnprocessableEntityError(`Category ${categoryId} belongs to another company`);
    }
    if (category.is_active === false) {
      throw new UnprocessableEntityError(`Category ${categoryId} is inactive`);
    }
  }

  if (subcategoryId !== undefined && subcategoryId !== null) {
    const subRes = await pool.query('SELECT * FROM subcategories WHERE id = $1', [subcategoryId]);
    const subcategory = subRes.rows[0];
    if (!subcategory) {
      throw new UnprocessableEntityError(`Invalid subcategory ID: Subcategory ${subcategoryId} not found`);
    }
    if (companyId && Number(subcategory.company_id) !== Number(companyId)) {
      throw new UnprocessableEntityError(`Subcategory ${subcategoryId} belongs to another company`);
    }
    if (categoryId && Number(subcategory.category_id) !== Number(categoryId)) {
      throw new UnprocessableEntityError(`Subcategory belongs to another category`);
    }
  }

  if (brandId !== undefined && brandId !== null) {
    const bRes = await pool.query('SELECT * FROM brands WHERE id = $1', [brandId]);
    const brand = bRes.rows[0];
    if (!brand) {
      throw new UnprocessableEntityError(`Invalid brand ID: Brand ${brandId} not found`);
    }
    if (companyId && Number(brand.company_id) !== Number(companyId)) {
      throw new UnprocessableEntityError(`Brand ${brandId} belongs to another company`);
    }
    if (brand.is_active === false) {
      throw new UnprocessableEntityError(`Inactive brand: Brand ${brandId} is inactive`);
    }
  }

  if (productTypeId !== undefined && productTypeId !== null) {
    const ptRes = await pool.query('SELECT * FROM product_types WHERE id = $1', [productTypeId]);
    const productType = ptRes.rows[0];
    if (!productType) {
      throw new UnprocessableEntityError(`Invalid product type ID: Product type ${productTypeId} not found`);
    }
    if (companyId && Number(productType.company_id) !== Number(companyId)) {
      throw new UnprocessableEntityError(`Product type ${productTypeId} belongs to another company`);
    }
  }

  if (defaultUnitId !== undefined && defaultUnitId !== null) {
    const uRes = await pool.query('SELECT * FROM units WHERE id = $1', [defaultUnitId]);
    const unit = uRes.rows[0];
    if (!unit) {
      throw new UnprocessableEntityError(`Invalid unit ID: Unit ${defaultUnitId} not found`);
    }
    if (companyId && Number(unit.company_id) !== Number(companyId)) {
      throw new UnprocessableEntityError(`Default unit ${defaultUnitId} belongs to another company`);
    }
    if (unit.is_active === false) {
      throw new UnprocessableEntityError(`Unit ${defaultUnitId} is inactive`);
    }
  }

  // Validate variant attributes & relational tenancy
  for (const v of variants) {
    if (v.color_id) {
      const colRes = await pool.query('SELECT * FROM colors WHERE id = $1', [v.color_id]);
      const col = colRes.rows[0];
      if (!col) {
        throw new UnprocessableEntityError(`Invalid color ID: Color ${v.color_id} not found`);
      }
      if (companyId && Number(col.company_id) !== Number(companyId)) {
        throw new UnprocessableEntityError(`Color ${v.color_id} belongs to another company`);
      }
    }
    if (v.material_id) {
      const matRes = await pool.query('SELECT * FROM materials WHERE id = $1', [v.material_id]);
      const mat = matRes.rows[0];
      if (!mat) {
        throw new UnprocessableEntityError(`Invalid material ID: Material ${v.material_id} not found`);
      }
      if (companyId && Number(mat.company_id) !== Number(companyId)) {
        throw new UnprocessableEntityError(`Material ${v.material_id} belongs to another company`);
      }
    }

    const items = Array.isArray(v.items) && v.items.length > 0 ? v.items : [v];
    for (const it of items) {
      if (it.size_id) {
        const sizeRes = await pool.query('SELECT * FROM sizes WHERE id = $1', [it.size_id]);
        const size = sizeRes.rows[0];
        if (!size) {
          throw new UnprocessableEntityError(`Invalid size ID: Size ${it.size_id} not found`);
        }
        if (companyId && Number(size.company_id) !== Number(companyId)) {
          throw new UnprocessableEntityError(`Size ${it.size_id} belongs to another company`);
        }
        if (it.size_group_id && Number(size.size_group_id) !== Number(it.size_group_id)) {
          throw new UnprocessableEntityError(`Size doesn't belong to size group`);
        }
      }
      if (it.size_group_id) {
        const sgRes = await pool.query('SELECT * FROM size_groups WHERE id = $1', [it.size_group_id]);
        const sg = sgRes.rows[0];
        if (!sg) {
          throw new UnprocessableEntityError(`Invalid size group ID: Size group ${it.size_group_id} not found`);
        }
        if (companyId && Number(sg.company_id) !== Number(companyId)) {
          throw new UnprocessableEntityError(`Size group ${it.size_group_id} belongs to another company`);
        }
      }
      if (it.unit_id) {
        const uRes = await pool.query('SELECT * FROM units WHERE id = $1', [it.unit_id]);
        const u = uRes.rows[0];
        if (!u) {
          throw new UnprocessableEntityError(`Invalid unit ID: Unit ${it.unit_id} not found`);
        }
        if (companyId && Number(u.company_id) !== Number(companyId)) {
          throw new UnprocessableEntityError(`Unit ${it.unit_id} belongs to another company`);
        }
      }
    }
  }
};

/**
 * List products with pagination, filtering, and search
 */
export const getProducts = async (query) => {
  const { page, limit, offset, sortBy, sortOrder, search } = getPaginationParams(query);
  const companyId = query.company_id || query.companyId || null;
  const categoryId = query.category_id || null;
  const subcategoryId = query.subcategory_id || null;
  const brandId = query.brand_id || null;
  const productTypeId = query.product_type_id || null;
  const defaultUnitId = query.default_unit_id || null;
  const isVariantProduct = query.is_variant_product !== undefined ? query.is_variant_product : null;
  const trackStock = query.track_stock !== undefined ? query.track_stock : null;
  const allowNegativeStock = query.allow_negative_stock !== undefined ? query.allow_negative_stock : null;
  const isActive = query.is_active !== undefined ? query.is_active : null;
  const stockStatus = query.stock_status || null;

  const { rows, total } = await productRepository.findAll({
    limit,
    offset,
    search,
    companyId,
    categoryId,
    subcategoryId,
    brandId,
    productTypeId,
    defaultUnitId,
    isVariantProduct,
    trackStock,
    allowNegativeStock,
    isActive,
    stockStatus,
    sortBy: sortBy || 'product_name',
    sortOrder: sortOrder || 'ASC',
  });

  return {
    products: toProductListDTO(rows),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

/**
 * Get all products unpaginated (for dropdown lists)
 */
export const getAllProducts = async (query = {}) => {
  const companyId = query.company_id || query.companyId || null;
  const categoryId = query.category_id || null;
  const brandId = query.brand_id || null;
  const isActive = query.is_active !== undefined ? query.is_active : true;

  const rows = await productRepository.findAllUnpaginated({
    companyId,
    categoryId,
    brandId,
    isActive,
    search: query.search || null,
  });

  return toProductListDTO(rows);
};

/**
 * Check if a product code is available for a company
 */
export const checkProductCode = async (companyId, code, excludeId = null) => {
  if (!code) {
    throw new BadRequestError('Product code is required');
  }
  const exists = await productRepository.existsByCode(companyId, code, excludeId);
  return {
    available: !exists,
    code,
  };
};

/**
 * Get product by primary key ID
 */
export const getProductById = async (id, { includeFull = false } = {}) => {
  if (includeFull) {
    return getFullProductById(id);
  }
  const row = await productRepository.findById(id);
  if (!row) {
    throw new NotFoundError(`Product with ID ${id} not found`);
  }
  const dto = toProductDTO(row);
  const images = await productRepository.findImagesByProductId(id);
  dto.images = images.map((i) => ({
    id: Number(i.id),
    company_id: Number(i.company_id),
    product_id: Number(i.product_id),
    variant_id: i.variant_id ? Number(i.variant_id) : null,
    image_url: i.image_url,
    image_key: i.image_key || null,
    original_file_name: i.original_file_name || null,
    mime_type: i.mime_type || null,
    file_size: i.file_size ? Number(i.file_size) : null,
    width: i.width ? Number(i.width) : null,
    height: i.height ? Number(i.height) : null,
    alt_text: i.alt_text || null,
    display_order: Number(i.display_order || 0),
    is_primary: Boolean(i.is_primary),
    is_active: Boolean(i.is_active),
    created_at: i.created_at ? new Date(i.created_at).toISOString() : null,
  }));
  return dto;
};

/**
 * Get full composite product with all 6 tables populated
 */
export const getFullProductById = async (id) => {
  const result = await productRepository.findFullProductById(id);
  if (!result || !result.product) {
    throw new NotFoundError(`Product with ID ${id} not found`);
  }
  return toFullProductDTO(result.product, result);
};

/**
 * Get product by company ID and product code
 */
export const getProductByCode = async (companyId, productCode) => {
  const row = await productRepository.findByCode(companyId, productCode);
  if (!row) {
    throw new NotFoundError(`Product with code '${productCode}' not found for company ${companyId}`);
  }
  return toProductDTO(row);
};

/**
 * Create a new product (handles both simple product and 6-table composite payload)
 */
export const createProduct = async (data, user = null, requestContext = null) => {
  await validateRelations({
    companyId: data.company_id,
    categoryId: data.category_id,
    subcategoryId: data.subcategory_id,
    brandId: data.brand_id,
    productTypeId: data.product_type_id,
    defaultUnitId: data.default_unit_id,
    variants: data.variants || [],
  });

  // Proactive conflict checks for explicit SKU and Barcode (409 Conflict)
  for (const v of data.variants || []) {
    if (v.sku && (await productRepository.existsItemBySku(data.company_id, v.sku))) {
      throw new ConflictError(`Duplicate SKU: SKU '${v.sku}' is already in use`);
    }
    if (Array.isArray(v.items)) {
      for (const it of v.items) {
        if (it.sku && (await productRepository.existsItemBySku(data.company_id, it.sku))) {
          throw new ConflictError(`Duplicate SKU: SKU '${it.sku}' is already in use`);
        }
      }
    }
    if (Array.isArray(v.barcodes)) {
      for (const b of v.barcodes) {
        if (b.barcode && (await productRepository.existsBarcode(data.company_id, b.barcode))) {
          throw new ConflictError(`Duplicate barcode: Barcode '${b.barcode}' is already in use`);
        }
      }
    }
  }
  if (Array.isArray(data.barcodes)) {
    for (const b of data.barcodes) {
      if (b.barcode && (await productRepository.existsBarcode(data.company_id, b.barcode))) {
        throw new ConflictError(`Duplicate barcode: Barcode '${b.barcode}' is already in use`);
      }
    }
  }

  // Product code auto-generation with manual override
  let productCode = data.product_code;
  if (!productCode || !String(productCode).trim()) {
    productCode = await generateAutoProductCode({
      companyId: data.company_id,
      categoryId: data.category_id,
      productName: data.product_name,
    });
  } else {
    productCode = String(productCode).trim().toUpperCase();
  }

  const codeExists = await productRepository.existsByCode(data.company_id, productCode);
  if (codeExists) {
    throw new BadRequestError(`Product code '${productCode}' is already in use for this company`);
  }

  const hasNestedData =
    (Array.isArray(data.variants) && data.variants.length > 0) ||
    (Array.isArray(data.images) && data.images.length > 0) ||
    (Array.isArray(data.taxes) && data.taxes.length > 0) ||
    (Array.isArray(data.barcodes) && data.barcodes.length > 0) ||
    (Array.isArray(data.prices) && data.prices.length > 0);

  // If no composite arrays, perform standard simple insert
  if (!hasNestedData) {
    const created = await productRepository.create({
      ...data,
      product_code: productCode,
    });
    await recordAuditLog({
      action: 'CREATE',
      module: 'products',
      entityType: 'Product',
      entityId: created.id,
      entityName: created.product_name,
      companyId: created.company_id,
      userId: user?.id || data.created_by,
      description: `Product "${created.product_name}" (Code: ${created.product_code}) created`,
      oldData: null,
      newData: created,
      requestContext,
    });
    return toProductDTO(created);
  }

  // Transactional composite insert for all 6 tables
  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const product = await productRepository.create(
      {
        ...data,
        product_code: productCode,
      },
      client
    );

    const productId = product.id;
    const companyId = product.company_id;

    // 1. Insert product-level taxes
    if (Array.isArray(data.taxes)) {
      for (const tax of data.taxes) {
        await productRepository.insertTax(
          {
            ...tax,
            company_id: companyId,
            product_id: productId,
            created_by: data.created_by,
          },
          client
        );
      }
    }

    // 2. Insert variants and their nested barcodes, prices, images, taxes
    let variantsToProcess = Array.isArray(data.variants) && data.variants.length > 0 ? data.variants : [];
    if (variantsToProcess.length === 0 && (data.prices?.length > 0 || data.barcodes?.length > 0)) {
      variantsToProcess = [
        {
          sku: productCode,
          variant_code: productCode,
          variant_name: data.product_name,
          unit_id: data.default_unit_id,
          is_default: true,
          track_stock: data.track_stock !== undefined ? data.track_stock : true,
          allow_negative_stock: data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
          is_active: data.is_active !== undefined ? data.is_active : true,
          barcodes: data.barcodes || [],
          prices: data.prices || [],
        },
      ];
    }

    const createdVariants = [];
    if (variantsToProcess.length > 0) {
      for (let i = 0; i < variantsToProcess.length; i++) {
        const v = variantsToProcess[i];

        // Auto-generate variant name if omitted
        let variantName = v.variant_name;
        if (!variantName || !String(variantName).trim()) {
          variantName = await generateAutoVariantName({
            productName: data.product_name,
            sizeId: v.size_id || (v.items && v.items[0]?.size_id),
            colorId: v.color_id,
            sizeName: v.size_name || (v.items && v.items[0]?.size_name),
            colorName: v.color_name,
            index: i,
            client,
          });
        }

        const isDefault = v.is_default !== undefined ? Boolean(v.is_default) : (i === 0);

        if (isDefault) {
          await client.query('UPDATE product_variants SET is_default = FALSE WHERE product_id = $1', [productId]);
        }

        const createdVariant = await productRepository.insertVariant(
          {
            ...v,
            variant_name: variantName,
            variant_code: v.variant_code || `${productCode}-V${i + 1}`,
            company_id: companyId,
            product_id: productId,
            is_default: isDefault,
            created_by: data.created_by,
          },
          client
        );
        createdVariants.push(createdVariant);

        // Process variant items (Level 3 SKU/Size items)
        let primaryVariantItemId = null;
        const itemsToProcess = Array.isArray(v.items) && v.items.length > 0 ? v.items : null;
        if (itemsToProcess) {
          for (let itIdx = 0; itIdx < itemsToProcess.length; itIdx++) {
            const it = itemsToProcess[itIdx];
            const sizeGroupId = await resolveSizeGroupId(it.size_id, it.size_group_id, client);

            let itemSku = it.sku;
            if (!itemSku || !String(itemSku).trim()) {
              itemSku = await generateAutoSku({
                productCode,
                sizeId: it.size_id,
                colorId: v.color_id,
                materialId: v.material_id,
                sizeCode: it.size_code,
                colorCode: it.color_code,
                materialCode: it.material_code,
                index: itIdx,
                client,
              });
            } else {
              itemSku = String(itemSku).trim().toUpperCase();
            }

            let candidateSku = itemSku;
            let skuSuffix = 1;
            while (await productRepository.existsItemBySku(companyId, candidateSku, null, client)) {
              candidateSku = `${itemSku}-${String(skuSuffix++).padStart(2, '0')}`;
            }
            itemSku = candidateSku;

            const itemUnitId = it.unit_id || v.unit_id || data.default_unit_id;
            const itemIsDefault = it.is_default !== undefined ? Boolean(it.is_default) : (itIdx === 0);

            if (itemIsDefault) {
              await client.query('UPDATE product_variant_items SET is_default = FALSE WHERE variant_id = $1', [createdVariant.id]);
            }

            const createdItem = await productRepository.insertVariantItem(
              {
                ...it,
                company_id: companyId,
                product_id: productId,
                variant_id: createdVariant.id,
                size_group_id: sizeGroupId,
                size_id: it.size_id || null,
                sku: itemSku,
                unit_id: itemUnitId,
                track_stock: it.track_stock !== undefined ? it.track_stock : (v.track_stock !== undefined ? v.track_stock : true),
                allow_negative_stock: it.allow_negative_stock !== undefined ? it.allow_negative_stock : (v.allow_negative_stock !== undefined ? v.allow_negative_stock : false),
                is_default: itemIsDefault,
                is_active: it.is_active !== undefined ? it.is_active : true,
                created_by: data.created_by,
              },
              client
            );
            if (itemIsDefault || !primaryVariantItemId) {
              primaryVariantItemId = createdItem.id;
            }

            // Item-level prices (Priority: Item override > Variant override > Product default price)
            let pricesForThisItem = [];
            if (Array.isArray(it.prices) && it.prices.length > 0) {
              pricesForThisItem = it.prices;
            } else if (Array.isArray(v.prices) && v.prices.length > 0) {
              pricesForThisItem = v.prices;
            } else if (Array.isArray(data.prices) && data.prices.length > 0) {
              pricesForThisItem = data.prices;
            }

            for (const p of pricesForThisItem) {
              await productRepository.insertPrice(
                {
                  ...p,
                  company_id: companyId,
                  product_id: productId,
                  variant_id: createdVariant.id,
                  variant_item_id: createdItem.id,
                  created_by: data.created_by,
                },
                client
              );
            }
          }
        } else {
          // Default item for variant
          const sizeGroupId = await resolveSizeGroupId(v.size_id, v.size_group_id, client);
          let defaultSku = v.sku;
          if (!defaultSku || !String(defaultSku).trim()) {
            defaultSku = await generateAutoSku({
              productCode,
              sizeId: v.size_id,
              colorId: v.color_id,
              materialId: v.material_id,
              sizeCode: v.size_code,
              colorCode: v.color_code,
              materialCode: v.material_code,
              index: i,
              client,
            });
          } else {
            defaultSku = String(defaultSku).trim().toUpperCase();
          }

          let candidateSku = defaultSku;
          let skuSuffix = 1;
          while (await productRepository.existsItemBySku(companyId, candidateSku, null, client)) {
            candidateSku = `${defaultSku}-${String(skuSuffix++).padStart(2, '0')}`;
          }
          defaultSku = candidateSku;

          const defaultUnitId = v.unit_id || data.default_unit_id;
          const createdDefaultItem = await productRepository.insertVariantItem(
            {
              company_id: companyId,
              product_id: productId,
              variant_id: createdVariant.id,
              size_group_id: sizeGroupId,
              size_id: v.size_id || null,
              sku: defaultSku,
              unit_id: defaultUnitId,
              track_stock: v.track_stock !== undefined ? v.track_stock : (data.track_stock !== undefined ? data.track_stock : true),
              allow_negative_stock: v.allow_negative_stock !== undefined ? v.allow_negative_stock : (data.allow_negative_stock !== undefined ? data.allow_negative_stock : false),
              is_default: true,
              is_active: v.is_active !== undefined ? v.is_active : true,
              created_by: data.created_by,
            },
            client
          );
          primaryVariantItemId = createdDefaultItem.id;

          let pricesForThisDefaultItem = [];
          if (Array.isArray(v.prices) && v.prices.length > 0) {
            pricesForThisDefaultItem = v.prices;
          } else if (Array.isArray(data.prices) && data.prices.length > 0) {
            pricesForThisDefaultItem = data.prices;
          }

          for (const p of pricesForThisDefaultItem) {
            await productRepository.insertPrice(
              {
                ...p,
                company_id: companyId,
                product_id: productId,
                variant_id: createdVariant.id,
                variant_item_id: createdDefaultItem.id,
                created_by: data.created_by,
              },
              client
            );
          }
        }

        // Variant Barcodes:
        // Always auto-generate for new variants unless an existing manufacturer barcode is supplied.
        // Primary barcode: Automatically set for the first barcode of each variant.
        const rawBarcodes = (Array.isArray(v.barcodes) && v.barcodes.length > 0)
          ? v.barcodes
          : (i === 0 && Array.isArray(data.barcodes) ? data.barcodes : []);

        let barcodesToInsert = [...rawBarcodes];

        if (barcodesToInsert.length === 0) {
          // Auto-generate GS1-compatible collision-free unique barcode for new variant
          const barcodeValue = await generateUniqueBarcode({
            companyId,
            variantId: createdVariant.id,
            client,
          });
          barcodesToInsert = [
            {
              barcode: barcodeValue,
              barcode_type: 'INTERNAL',
              is_primary: true,
              is_active: true,
            },
          ];
        } else {
          const hasExplicitPrimary = barcodesToInsert.some((b) => b.is_primary === true);
          let primaryAssigned = false;
          const resolvedBarcodes = [];

          for (let bIdx = 0; bIdx < barcodesToInsert.length; bIdx++) {
            const b = barcodesToInsert[bIdx];
            let bVal = b.barcode ? String(b.barcode).trim() : '';
            let bType = (b.barcode_type || (bVal ? 'EAN' : 'INTERNAL')).toUpperCase();

            if (!bVal) {
              bVal = await generateUniqueBarcode({
                companyId,
                variantId: createdVariant.id,
                client,
              });
              bType = 'INTERNAL';
            }

            let isPrimary = false;
            if (hasExplicitPrimary) {
              if (b.is_primary && !primaryAssigned) {
                isPrimary = true;
                primaryAssigned = true;
              }
            } else if (bIdx === 0) {
              isPrimary = true;
              primaryAssigned = true;
            }

            resolvedBarcodes.push({
              ...b,
              barcode: bVal,
              barcode_type: bType,
              is_primary: isPrimary,
            });
          }
          barcodesToInsert = resolvedBarcodes;
        }

        for (const b of barcodesToInsert) {
          await productRepository.insertBarcode(
            {
              ...b,
              company_id: companyId,
              product_id: productId,
              variant_id: createdVariant.id,
              variant_item_id: b.variant_item_id || primaryVariantItemId,
              created_by: data.created_by,
            },
            client
          );
        }

        // Variant Images nested under variant
        if (Array.isArray(v.images) && v.images.length > 0) {
          let vImgPrimarySet = false;
          for (let vImgIdx = 0; vImgIdx < v.images.length; vImgIdx++) {
            const img = v.images[vImgIdx];
            const isPrimary = Boolean(img.is_primary) && !vImgPrimarySet;
            if (isPrimary) vImgPrimarySet = true;
            await productRepository.insertImage(
              {
                ...img,
                company_id: companyId,
                product_id: productId,
                variant_id: createdVariant.id,
                display_order: img.display_order !== undefined ? Number(img.display_order) : vImgIdx,
                is_primary: isPrimary,
                created_by: data.created_by,
              },
              client
            );
          }
        }

        // Variant Taxes nested under variant
        if (Array.isArray(v.taxes)) {
          for (const tax of v.taxes) {
            await productRepository.insertTax(
              {
                ...tax,
                company_id: companyId,
                product_id: productId,
                variant_id: createdVariant.id,
                created_by: data.created_by,
              },
              client
            );
          }
        }
      }
    }

    // 3. Insert images (product-level or variant-indexed via variant_index)
    if (Array.isArray(data.images) && data.images.length > 0) {
      const hasExplicitProductPrimary = data.images.some((img) => img.is_primary === true && !img.variant_id);
      let productPrimaryAssigned = false;
      const assignedVariantPrimaries = new Set();

      for (let imgIdx = 0; imgIdx < data.images.length; imgIdx++) {
        const img = data.images[imgIdx];
        let variantId = img.variant_id || null;
        if (variantId === null && img.variant_index !== undefined && img.variant_index !== null && createdVariants[img.variant_index]) {
          variantId = createdVariants[img.variant_index].id;
        }

        let isPrimary = false;
        if (!variantId) {
          if (hasExplicitProductPrimary) {
            if (img.is_primary && !productPrimaryAssigned) {
              isPrimary = true;
              productPrimaryAssigned = true;
            }
          } else if (imgIdx === 0) {
            isPrimary = true;
            productPrimaryAssigned = true;
          }
        } else {
          if (img.is_primary && !assignedVariantPrimaries.has(variantId)) {
            isPrimary = true;
            assignedVariantPrimaries.add(variantId);
          } else {
            isPrimary = false;
          }
        }

        await productRepository.insertImage(
          {
            ...img,
            company_id: companyId,
            product_id: productId,
            variant_id: variantId,
            display_order: img.display_order !== undefined ? Number(img.display_order) : imgIdx,
            is_primary: isPrimary,
            created_by: data.created_by,
          },
          client
        );
      }
    }

    const full = await productRepository.findFullProductById(productId, client);
    await client.query('COMMIT');
    await recordAuditLog({
      action: 'CREATE',
      module: 'products',
      entityType: 'Product',
      entityId: product.id,
      entityName: product.product_name,
      companyId: product.company_id,
      userId: user?.id || data.created_by,
      description: `Product "${product.product_name}" (Code: ${product.product_code}) created`,
      oldData: null,
      newData: full.product,
      requestContext,
    });
    return toFullProductDTO(full.product, full);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Update an existing product with relational validation and unique code check
 */
export const updateProduct = async (id, data, user = null, requestContext = null) => {
  const existing = await productRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product with ID ${id} not found`);
  }

  const effectiveCompanyId = data.company_id !== undefined ? data.company_id : Number(existing.company_id);
  const effectiveCategoryId = data.category_id !== undefined ? data.category_id : Number(existing.category_id);
  const effectiveSubcategoryId =
    data.subcategory_id !== undefined
      ? data.subcategory_id
      : existing.subcategory_id
      ? Number(existing.subcategory_id)
      : null;
  const effectiveBrandId =
    data.brand_id !== undefined
      ? data.brand_id
      : existing.brand_id
      ? Number(existing.brand_id)
      : null;
  const effectiveProductTypeId =
    data.product_type_id !== undefined
      ? data.product_type_id
      : existing.product_type_id
      ? Number(existing.product_type_id)
      : null;
  const effectiveDefaultUnitId =
    data.default_unit_id !== undefined ? data.default_unit_id : Number(existing.default_unit_id);

  await validateRelations({
    companyId: effectiveCompanyId,
    categoryId: effectiveCategoryId,
    subcategoryId: effectiveSubcategoryId,
    brandId: effectiveBrandId,
    productTypeId: effectiveProductTypeId,
    defaultUnitId: effectiveDefaultUnitId,
  });

  if (data.product_code) {
    const codeExists = await productRepository.existsByCode(effectiveCompanyId, data.product_code, id);
    if (codeExists) {
      throw new BadRequestError(`Product code '${data.product_code}' is already in use for this company`);
    }
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const updated = await productRepository.update(id, data, client);

    // Sync product images if provided in payload
    if (data.images !== undefined && Array.isArray(data.images)) {
      const existingImagesRes = await client.query(
        'SELECT id, image_url, is_primary FROM product_images WHERE product_id = $1 AND variant_id IS NULL',
        [id]
      );
      const existingImages = existingImagesRes.rows;
      const incomingImageIds = new Set(data.images.filter((img) => img.id).map((img) => Number(img.id)));

      // Delete images removed in UI
      for (const exImg of existingImages) {
        if (!incomingImageIds.has(Number(exImg.id))) {
          await client.query('DELETE FROM product_images WHERE id = $1', [exImg.id]);
        }
      }

      // Reset is_primary = FALSE to avoid unique constraint collision during updates
      await client.query(
        'UPDATE product_images SET is_primary = FALSE WHERE product_id = $1 AND variant_id IS NULL',
        [id]
      );

      const hasExplicitPrimary = data.images.some((img) => img.is_primary === true);
      let primaryAssigned = false;

      for (let imgIdx = 0; imgIdx < data.images.length; imgIdx++) {
        const img = data.images[imgIdx];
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

        if (img.id && existingImages.some((ex) => Number(ex.id) === Number(img.id))) {
          await client.query(
            `UPDATE product_images
             SET alt_text = $1, display_order = $2, is_primary = $3, is_active = $4
             WHERE id = $5`,
            [
              img.alt_text !== undefined ? img.alt_text : null,
              img.display_order !== undefined ? Number(img.display_order) : imgIdx,
              isPrimary,
              img.is_active !== undefined ? Boolean(img.is_active) : true,
              img.id,
            ]
          );
        } else if (img.image_url) {
          await productRepository.insertImage(
            {
              company_id: effectiveCompanyId,
              product_id: id,
              variant_id: img.variant_id || null,
              image_url: img.image_url,
              image_key: img.image_key || null,
              original_file_name: img.original_file_name || null,
              mime_type: img.mime_type || null,
              file_size: img.file_size || null,
              width: img.width || null,
              height: img.height || null,
              alt_text: img.alt_text || null,
              display_order: img.display_order !== undefined ? Number(img.display_order) : imgIdx,
              is_primary: isPrimary,
              is_active: img.is_active !== undefined ? Boolean(img.is_active) : true,
              created_by: data.updated_by || null,
            },
            client
          );
        }
      }
    }

    await client.query('COMMIT');
    await recordAuditLog({
      action: 'UPDATE',
      module: 'products',
      entityType: 'Product',
      entityId: updated.id,
      entityName: updated.product_name,
      companyId: updated.company_id,
      userId: user?.id || data.updated_by,
      description: `Product "${updated.product_name}" (Code: ${updated.product_code}) updated`,
      oldData: existing,
      newData: updated,
      requestContext,
    });
    return getProductById(id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Toggle or set product active status
 */
export const updateStatus = async (id, isActive, updatedBy = null, user = null, requestContext = null) => {
  const existing = await productRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product with ID ${id} not found`);
  }

  const updated = await productRepository.updateStatus(id, isActive, updatedBy);
  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'products',
    entityType: 'Product',
    entityId: updated.id,
    entityName: updated.product_name,
    companyId: updated.company_id,
    userId: user?.id || updatedBy,
    description: `Product "${updated.product_name}" ${isActive ? 'activated' : 'deactivated'}`,
    oldData: { is_active: existing.is_active },
    newData: { is_active: updated.is_active },
    requestContext,
  });
  return toProductDTO(updated);
};

/**
 * Safely delete product, verifying dependent variants first
 */
export const deleteProduct = async (id, user = null, requestContext = null) => {
  const existing = await productRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product with ID ${id} not found`);
  }

  const variantCount = await productRepository.countVariants(id);
  if (variantCount > 0) {
    throw new BadRequestError(
      `Cannot delete product '${existing.product_name}' because it has ${variantCount} associated product variant(s)`
    );
  }

  const deleted = await productRepository.deleteById(id);
  await recordAuditLog({
    action: 'DELETE',
    module: 'products',
    entityType: 'Product',
    entityId: Number(id),
    entityName: existing.product_name,
    companyId: existing.company_id,
    userId: user?.id,
    description: `Product "${existing.product_name}" (Code: ${existing.product_code}) deleted`,
    oldData: existing,
    newData: null,
    requestContext,
  });
  return toProductDTO(deleted);
};

// ============================================================================
// SUB-RESOURCE METHODS (UNIFIED PRODUCT MODULE)
// ============================================================================

export const getProductVariants = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);
  return productRepository.findVariantsByProductId(productId);
};

export const addProductVariant = async (productId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  const companyId = data.company_id || product.company_id;

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Auto-generate variant name if omitted
    let variantName = data.variant_name;
    if (!variantName || !String(variantName).trim()) {
      variantName = await generateAutoVariantName({
        productName: product.product_name,
        sizeId: data.size_id || (data.items && data.items[0]?.size_id),
        colorId: data.color_id,
        sizeName: data.size_name || (data.items && data.items[0]?.size_name),
        colorName: data.color_name,
        client,
      });
    }

    if (data.is_default) {
      await client.query('UPDATE product_variants SET is_default = FALSE WHERE product_id = $1', [productId]);
    }

    const createdVariant = await productRepository.insertVariant(
      {
        ...data,
        variant_name: variantName,
        variant_code: data.variant_code || `${product.product_code}-V${Date.now()}`,
        company_id: companyId,
        product_id: productId,
        is_default: Boolean(data.is_default),
        created_by: data.created_by,
      },
      client
    );

    // Process items (Level 3 SKU/Size items)
    const itemsToProcess = Array.isArray(data.items) && data.items.length > 0 ? data.items : null;
    const createdItems = [];

    if (itemsToProcess) {
      for (let itIdx = 0; itIdx < itemsToProcess.length; itIdx++) {
        const it = itemsToProcess[itIdx];
        const sizeGroupId = await resolveSizeGroupId(it.size_id, it.size_group_id, client);

        let itemSku = it.sku;
        if (!itemSku || !String(itemSku).trim()) {
          itemSku = await generateAutoSku({
            productCode: product.product_code,
            sizeId: it.size_id,
            colorId: data.color_id,
            materialId: data.material_id,
            sizeCode: it.size_code,
            colorCode: it.color_code,
            materialCode: it.material_code,
            index: itIdx,
            client,
          });
        } else {
          itemSku = String(itemSku).trim().toUpperCase();
        }

        let candidateSku = itemSku;
        let skuSuffix = 1;
        while (await productRepository.existsItemBySku(companyId, candidateSku, null, client)) {
          candidateSku = `${itemSku}-${String(skuSuffix++).padStart(2, '0')}`;
        }
        itemSku = candidateSku;

        const itemUnitId = it.unit_id || data.unit_id || product.default_unit_id;
        const itemIsDefault = it.is_default !== undefined ? Boolean(it.is_default) : (itIdx === 0);

        if (itemIsDefault) {
          await client.query('UPDATE product_variant_items SET is_default = FALSE WHERE variant_id = $1', [createdVariant.id]);
        }

        const insertedItem = await productRepository.insertVariantItem(
          {
            ...it,
            company_id: companyId,
            product_id: productId,
            variant_id: createdVariant.id,
            size_group_id: sizeGroupId,
            size_id: it.size_id || null,
            sku: itemSku,
            unit_id: itemUnitId,
            track_stock: it.track_stock !== undefined ? it.track_stock : (data.track_stock !== undefined ? data.track_stock : true),
            allow_negative_stock: it.allow_negative_stock !== undefined ? it.allow_negative_stock : (data.allow_negative_stock !== undefined ? data.allow_negative_stock : false),
            is_default: itemIsDefault,
            is_active: it.is_active !== undefined ? it.is_active : true,
            created_by: data.created_by,
          },
          client
        );
        createdItems.push(insertedItem);
      }
    } else {
      const sizeGroupId = await resolveSizeGroupId(data.size_id, data.size_group_id, client);
      let defaultSku = data.sku;
      if (!defaultSku || !String(defaultSku).trim()) {
        defaultSku = await generateAutoSku({
          productCode: product.product_code,
          sizeId: data.size_id,
          colorId: data.color_id,
          materialId: data.material_id,
          sizeCode: data.size_code,
          colorCode: data.color_code,
          materialCode: data.material_code,
          client,
        });
      } else {
        defaultSku = String(defaultSku).trim().toUpperCase();
      }

      let candidateSku = defaultSku;
      let skuSuffix = 1;
      while (await productRepository.existsItemBySku(companyId, candidateSku, null, client)) {
        candidateSku = `${defaultSku}-${String(skuSuffix++).padStart(2, '0')}`;
      }
      defaultSku = candidateSku;

      const defaultUnitId = data.unit_id || product.default_unit_id;
      const insertedItem = await productRepository.insertVariantItem(
        {
          company_id: companyId,
          product_id: productId,
          variant_id: createdVariant.id,
          size_group_id: sizeGroupId,
          size_id: data.size_id || null,
          sku: defaultSku,
          unit_id: defaultUnitId,
          track_stock: data.track_stock !== undefined ? data.track_stock : true,
          allow_negative_stock: data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
          is_default: true,
          is_active: data.is_active !== undefined ? data.is_active : true,
          created_by: data.created_by,
        },
        client
      );
      createdItems.push(insertedItem);
    }

    // Barcode: Always auto-generate for new variants unless an existing manufacturer barcode is supplied
    // Primary barcode: Automatically set for the first barcode of each variant
    const rawBarcodes = Array.isArray(data.barcodes) ? data.barcodes : [];
    let barcodesToInsert = [...rawBarcodes];

    if (barcodesToInsert.length === 0) {
      const autoBarcode = await generateUniqueBarcode({
        companyId,
        variantId: createdVariant.id,
        client,
      });
      barcodesToInsert = [
        {
          barcode: autoBarcode,
          barcode_type: 'INTERNAL',
          is_primary: true,
          is_active: true,
        },
      ];
    } else {
      const hasExplicitPrimary = barcodesToInsert.some((b) => b.is_primary === true);
      let primaryAssigned = false;
      const resolvedBarcodes = [];

      for (let bIdx = 0; bIdx < barcodesToInsert.length; bIdx++) {
        const b = barcodesToInsert[bIdx];
        let bVal = b.barcode ? String(b.barcode).trim() : '';
        let bType = (b.barcode_type || (bVal ? 'EAN' : 'INTERNAL')).toUpperCase();

        if (!bVal) {
          bVal = await generateUniqueBarcode({
            companyId,
            variantId: createdVariant.id,
            client,
          });
          bType = 'INTERNAL';
        }

        let isPrimary = false;
        if (hasExplicitPrimary) {
          if (b.is_primary && !primaryAssigned) {
            isPrimary = true;
            primaryAssigned = true;
          }
        } else if (bIdx === 0) {
          isPrimary = true;
          primaryAssigned = true;
        }

        resolvedBarcodes.push({
          ...b,
          barcode: bVal,
          barcode_type: bType,
          is_primary: isPrimary,
        });
      }
      barcodesToInsert = resolvedBarcodes;
    }

    const defaultInsertedItem = createdItems.find((it) => it.is_default) || createdItems[0];
    for (const b of barcodesToInsert) {
      await productRepository.insertBarcode(
        {
          ...b,
          company_id: companyId,
          product_id: productId,
          variant_id: createdVariant.id,
          variant_item_id: b.variant_item_id || defaultInsertedItem?.id,
          created_by: data.created_by,
        },
        client
      );
    }

    if (Array.isArray(data.prices) && defaultInsertedItem) {
      for (const p of data.prices) {
        const targetItemId = p.variant_item_id || defaultInsertedItem.id;
        const createdPrice = await priceRepo.createPrice(
          {
            ...p,
            company_id: companyId,
            product_id: productId,
            variant_id: createdVariant.id,
            variant_item_id: targetItemId,
            price_type: (p.price_type || 'RETAIL').toUpperCase(),
            created_by: data.created_by || null,
          },
          client
        );
        await priceRepo.createPriceHistory(
          {
            company_id: companyId,
            product_id: productId,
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
            reason: p.reason || 'Initial variant setup',
            changed_by: data.created_by || null,
          },
          client
        );
      }
    }

    if (Array.isArray(data.images)) {
      for (const img of data.images) {
        await productRepository.insertImage(
          {
            ...img,
            company_id: companyId,
            product_id: productId,
            variant_id: createdVariant.id,
            created_by: data.created_by,
          },
          client
        );
      }
    }

    await client.query('COMMIT');
    const primaryItem = createdItems.find((it) => it.is_default) || createdItems[0] || null;
    return {
      ...createdVariant,
      items: createdItems.map(toProductVariantItemDTO),
      sku: primaryItem?.sku || createdVariant.variant_code,
      size_id: primaryItem?.size_id || null,
      unit_id: primaryItem?.unit_id || null,
      track_stock: primaryItem ? Boolean(primaryItem.track_stock) : true,
      allow_negative_stock: primaryItem ? Boolean(primaryItem.allow_negative_stock) : false,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getProductBarcodes = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);
  return productRepository.findBarcodesByProductId(productId);
};

export const addProductBarcode = async (productId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  const companyId = data.company_id || product.company_id;
  let variantId = data.variant_id;
  let variantItemId = data.variant_item_id || null;
  if (!variantId) {
    const variants = await productRepository.findVariantsByProductId(productId);
    variantId = variants.find((v) => v.is_default)?.id || variants[0]?.id;
    if (!variantId) {
      const createdVariant = await productRepository.insertVariant({
        company_id: companyId,
        product_id: productId,
        variant_code: `${product.product_code}-DEFAULT`,
        variant_name: product.product_name,
        is_default: true,
        created_by: data.created_by,
      });
      variantId = createdVariant.id;
      const createdDefaultItem = await productRepository.insertVariantItem({
        company_id: companyId,
        product_id: productId,
        variant_id: variantId,
        sku: `${product.product_code}-DEFAULT`,
        unit_id: product.default_unit_id,
        is_default: true,
        created_by: data.created_by,
      });
      variantItemId = createdDefaultItem?.id || null;
    }
  }

  if (!variantItemId) {
    const items = await productRepository.findVariantItemsByVariantId(variantId);
    variantItemId = (items.find((it) => it.is_default) || items[0])?.id || null;
  }
  if (!variantItemId) {
    throw new BadRequestError('Variant has no size/unit SKU item yet. Add a SKU item first.');
  }

  let barcodeValue = data.barcode ? String(data.barcode).trim() : '';
  let bType = (data.barcode_type || (barcodeValue ? 'EAN' : 'INTERNAL')).toUpperCase();

  if (!barcodeValue) {
    barcodeValue = await generateUniqueBarcode({ companyId, variantId });
    bType = 'INTERNAL';
  }

  // Check if variant already has a primary barcode
  const existingBarcodes = await productRepository.findBarcodesByProductId(productId);
  const variantBarcodes = existingBarcodes.filter((b) => Number(b.variant_id) === Number(variantId));
  const hasPrimary = variantBarcodes.some((b) => b.is_primary === true);

  // Automatically set primary if this is the first barcode for the variant
  const isPrimary = data.is_primary !== undefined
    ? Boolean(data.is_primary)
    : !hasPrimary;

  if (isPrimary && hasPrimary) {
    const pool = getDatabasePool();
    await pool.query(
      'UPDATE product_barcodes SET is_primary = FALSE WHERE variant_id = $1',
      [variantId]
    );
  }

  return productRepository.insertBarcode({
    ...data,
    barcode: barcodeValue,
    barcode_type: bType,
    is_primary: isPrimary,
    company_id: companyId,
    product_id: productId,
    variant_id: variantId,
    variant_item_id: variantItemId,
    created_by: data.created_by,
  });
};

export const getProductImages = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);
  return productRepository.findImagesByProductId(productId);
};

export const addProductImage = async (productId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  return productRepository.insertImage({
    ...data,
    company_id: product.company_id,
    product_id: productId,
  });
};

export const getProductPrices = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);
  return productRepository.findPricesByProductId(productId);
};

export const addProductPrice = async (productId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  let variantId = data.variant_id;
  if (!variantId) {
    const variants = await productRepository.findVariantsByProductId(productId);
    variantId = variants.find((v) => v.is_default)?.id || variants[0]?.id;
    if (!variantId) {
      const createdVariant = await productRepository.insertVariant({
        company_id: product.company_id,
        product_id: productId,
        variant_code: `${product.product_code}-DEFAULT`,
        variant_name: product.product_name,
        is_default: true,
      });
      variantId = createdVariant.id;
      await productRepository.insertVariantItem({
        company_id: product.company_id,
        product_id: productId,
        variant_id: variantId,
        sku: `${product.product_code}-DEFAULT`,
        unit_id: product.default_unit_id,
        is_default: true,
      });
    }
  }

  return productPriceService.createProductPrice(
    {
      ...data,
      company_id: product.company_id,
      product_id: productId,
      variant_id: variantId,
      price_type: (data.price_type || 'RETAIL').toUpperCase(),
    },
    data.created_by || null
  );
};

export const getProductVariantItems = async (productId, variantId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  const variant = await productRepository.findVariantById(variantId);
  if (!variant || Number(variant.product_id) !== Number(productId)) {
    throw new NotFoundError(`Variant with ID ${variantId} not found for product ${productId}`);
  }

  const items = await productRepository.findVariantItemsByVariantId(variantId);
  return toProductVariantItemListDTO(items);
};

export const getAllProductVariantItems = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  const items = await productRepository.findVariantItemsByProductId(productId);
  return toProductVariantItemListDTO(items);
};

export const addProductVariantItem = async (productId, variantId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  const variant = await productRepository.findVariantById(variantId);
  if (!variant || Number(variant.product_id) !== Number(productId)) {
    throw new NotFoundError(`Variant with ID ${variantId} not found for product ${productId}`);
  }

  const companyId = data.company_id || product.company_id;
  const sizeGroupId = await resolveSizeGroupId(data.size_id, data.size_group_id);

  let sku = data.sku;
  if (!sku || !String(sku).trim()) {
    sku = await generateAutoSku({
      productCode: product.product_code,
      sizeId: data.size_id,
      colorId: variant.color_id,
      materialId: variant.material_id,
      sizeCode: data.size_code,
      colorCode: data.color_code,
      materialCode: data.material_code,
    });
  } else {
    sku = String(sku).trim().toUpperCase();
  }

  if (await productRepository.existsItemBySku(companyId, sku)) {
    throw new BadRequestError(`SKU "${sku}" already exists for company ${companyId}`);
  }

  const unitId = data.unit_id || product.default_unit_id;
  const isDefault = data.is_default !== undefined ? Boolean(data.is_default) : false;

  const pool = getDatabasePool();
  if (isDefault) {
    await pool.query('UPDATE product_variant_items SET is_default = FALSE WHERE variant_id = $1', [variantId]);
  }

  const created = await productRepository.insertVariantItem({
    ...data,
    company_id: companyId,
    product_id: productId,
    variant_id: variantId,
    size_group_id: sizeGroupId,
    size_id: data.size_id || null,
    sku,
    unit_id: unitId,
    track_stock: data.track_stock !== undefined ? data.track_stock : true,
    allow_negative_stock: data.allow_negative_stock !== undefined ? data.allow_negative_stock : false,
    is_default: isDefault,
    is_active: data.is_active !== undefined ? data.is_active : true,
    created_by: data.created_by,
  });

  return toProductVariantItemDTO(created);
};

export const updateProductVariantItem = async (productId, variantId, itemId, data) => {
  const item = await productRepository.findVariantItemById(itemId);
  if (!item || Number(item.variant_id) !== Number(variantId) || Number(item.product_id) !== Number(productId)) {
    throw new NotFoundError(`Variant item with ID ${itemId} not found for variant ${variantId}`);
  }

  const companyId = data.company_id || item.company_id;
  let sku = data.sku;
  if (sku) {
    sku = String(sku).trim().toUpperCase();
    if (await productRepository.existsItemBySku(companyId, sku, itemId)) {
      throw new BadRequestError(`SKU "${sku}" already exists for company ${companyId}`);
    }
  }

  let sizeGroupId = data.size_group_id;
  if (data.size_id && !sizeGroupId) {
    sizeGroupId = await resolveSizeGroupId(data.size_id, null);
  }

  if (data.is_default) {
    const pool = getDatabasePool();
    await pool.query('UPDATE product_variant_items SET is_default = FALSE WHERE variant_id = $1 AND id <> $2', [variantId, itemId]);
  }

  const updated = await productRepository.updateVariantItem(itemId, {
    ...data,
    sku: sku || undefined,
    size_group_id: sizeGroupId !== undefined ? sizeGroupId : undefined,
  });

  return toProductVariantItemDTO(updated);
};

export const deleteProductVariantItem = async (productId, variantId, itemId) => {
  const item = await productRepository.findVariantItemById(itemId);
  if (!item || Number(item.variant_id) !== Number(variantId) || Number(item.product_id) !== Number(productId)) {
    throw new NotFoundError(`Variant item with ID ${itemId} not found for variant ${variantId}`);
  }

  const deleted = await productRepository.deleteVariantItem(itemId);
  return toProductVariantItemDTO(deleted);
};

export const getProductTaxes = async (productId) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);
  return productRepository.findTaxesByProductId(productId);
};

export const addProductTax = async (productId, data) => {
  const product = await productRepository.findById(productId);
  if (!product) throw new NotFoundError(`Product with ID ${productId} not found`);

  return productRepository.insertTax({
    ...data,
    company_id: product.company_id,
    product_id: productId,
  });
};

export default {
  generateProductCode,
  generateAutoProductCode,
  generateAutoSku,
  generateAutoVariantName,
  generateInternalBarcode,
  resolveSizeGroupId,
  getProducts,
  getProductById,
  getFullProductById,
  getProductByCode,
  createProduct,
  updateProduct,
  updateStatus,
  deleteProduct,
  getProductVariants,
  addProductVariant,
  getProductVariantItems,
  getAllProductVariantItems,
  addProductVariantItem,
  updateProductVariantItem,
  deleteProductVariantItem,
  getProductBarcodes,
  addProductBarcode,
  getProductImages,
  addProductImage,
  getProductPrices,
  addProductPrice,
  getProductTaxes,
  addProductTax,
};
