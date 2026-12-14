import * as productBarcodeRepository from './productBarcode.repository.js';
import * as companyRepository from '../../companies/company.repository.js';
import * as productRepository from '../products/product.repository.js';
import * as productVariantRepository from '../productVariants/productVariant.repository.js';
import * as barcodeTemplateRepository from '../../barcodeTemplates/barcodeTemplate.repository.js';
import * as barcodeSettingRepository from '../../barcodeSettings/barcodeSetting.repository.js';
import { toProductBarcodeDTO, toProductBarcodeListDTO } from './productBarcode.mapper.js';
import { getDatabasePool } from '../../../database/connection.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  calculateEan13CheckDigit,
  formatGeneratedBarcode,
} from '../../../shared/utils/barcode.js';

export { calculateEan13CheckDigit };

export const generateInternalBarcode = (companyId = 1, variantId = 1, attempt = 0) =>
  formatGeneratedBarcode({ companyId, variantId, barcodeType: 'INTERNAL', attempt });

/**
 * Generate a collision-free unique barcode verified against database records
 */
export const generateUniqueBarcode = async ({
  companyId = 1,
  variantId = 1,
  sku = '',
  barcodeType = 'INTERNAL',
  prefix = '',
  codeLength = 13,
  separator = '',
  includeCheckDigit = true,
  client = null,
} = {}) => {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = formatGeneratedBarcode({
      companyId,
      variantId,
      sku,
      barcodeType,
      prefix,
      codeLength,
      separator,
      includeCheckDigit,
      attempt,
    });
    const exists = await productBarcodeRepository.existsByBarcode(companyId, candidate, null, client);
    if (!exists) {
      return candidate;
    }
  }
  const ts12 = `890${String(companyId || 1).padStart(2, '0').slice(-2)}${Date.now().toString().slice(-7)}`;
  return `${ts12}${calculateEan13CheckDigit(ts12)}`;
};

/**
 * Helper to validate relations between company, product, and variant
 */
const validateRelations = async ({ companyId, productId, variantId, variantItemId = null }) => {
  let resolvedCompanyId = companyId;
  let resolvedProductId = productId;
  let resolvedVariantId = variantId;
  let resolvedVariantItemId = variantItemId ? Number(variantItemId) : null;

  if (resolvedVariantItemId) {
    const item = await productBarcodeRepository.findVariantItemById(resolvedVariantItemId);
    if (!item) {
      throw new NotFoundError(`Product variant item with ID ${resolvedVariantItemId} not found`);
    }
    if (resolvedVariantId && Number(item.variant_id) !== Number(resolvedVariantId)) {
      throw new BadRequestError(`Variant item ${resolvedVariantItemId} does not belong to variant ${resolvedVariantId}`);
    }
    if (!resolvedVariantId) resolvedVariantId = Number(item.variant_id);
    if (!resolvedProductId) resolvedProductId = Number(item.product_id);
    if (!resolvedCompanyId) resolvedCompanyId = Number(item.company_id);
  }

  if (companyId !== undefined && companyId !== null) {
    const company = await companyRepository.findById(companyId);
    if (!company) {
      throw new NotFoundError(`Company with ID ${companyId} not found`);
    }
  }

  if (resolvedVariantId !== undefined && resolvedVariantId !== null) {
    const variant = await productVariantRepository.findById(resolvedVariantId);
    if (!variant) {
      throw new NotFoundError(`Product variant with ID ${resolvedVariantId} not found`);
    }
    if (!resolvedCompanyId) resolvedCompanyId = Number(variant.company_id);
    if (!resolvedProductId) resolvedProductId = Number(variant.product_id);
    if (resolvedCompanyId && Number(variant.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Variant ${resolvedVariantId} does not belong to company ${resolvedCompanyId}`);
    }
    if (resolvedProductId && Number(variant.product_id) !== Number(resolvedProductId)) {
      throw new BadRequestError(`Variant ${resolvedVariantId} does not belong to product ${resolvedProductId}`);
    }
    if (!resolvedVariantItemId) {
      resolvedVariantItemId =
        (variant.default_item_id ? Number(variant.default_item_id) : null) ||
        (await productBarcodeRepository.findDefaultVariantItemId(resolvedVariantId));
    }
  }

  if (resolvedProductId !== undefined && resolvedProductId !== null) {
    const product = await productRepository.findById(resolvedProductId);
    if (!product) {
      throw new NotFoundError(`Product with ID ${resolvedProductId} not found`);
    }
    if (!resolvedCompanyId) resolvedCompanyId = Number(product.company_id);
    if (resolvedCompanyId && Number(product.company_id) !== Number(resolvedCompanyId)) {
      throw new BadRequestError(`Product ${resolvedProductId} does not belong to company ${resolvedCompanyId}`);
    }
  }

  if (!resolvedVariantItemId) {
    throw new BadRequestError('Variant has no size/unit SKU item yet. Add a SKU item before creating a barcode.');
  }

  return {
    companyId: resolvedCompanyId,
    productId: resolvedProductId,
    variantId: resolvedVariantId,
    variantItemId: resolvedVariantItemId,
  };
};

/**
 * List product barcodes with pagination, filtering, and search
 */
export const getProductBarcodes = async (query) => {
  const { page, limit, offset, sortBy, sortOrder, search } = getPaginationParams(query);
  const companyId = query.company_id || query.companyId || null;
  const productId = query.product_id || query.productId || null;
  const variantId = query.variant_id || query.variantId || null;
  const barcodeType = query.barcode_type || null;
  const isPrimary = query.is_primary !== undefined ? query.is_primary : null;
  const isActive = query.is_active !== undefined ? query.is_active : null;

  const { rows, total } = await productBarcodeRepository.findAll({
    limit,
    offset,
    search,
    companyId,
    productId,
    variantId,
    barcodeType,
    isPrimary,
    isActive,
    sortBy: sortBy || 'id',
    sortOrder: sortOrder || 'DESC',
  });

  return {
    barcodes: toProductBarcodeListDTO(rows),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

/**
 * Get barcode by primary key ID
 */
export const getBarcodeById = async (id) => {
  const row = await productBarcodeRepository.findById(id);
  if (!row) {
    throw new NotFoundError(`Product barcode with ID ${id} not found`);
  }
  return toProductBarcodeDTO(row);
};

/**
 * POS scan barcode resolver
 */
export const scanBarcode = async (companyId, barcode) => {
  const row = await productBarcodeRepository.findByBarcode(companyId, barcode);
  if (!row) {
    throw new NotFoundError(`No product or variant found for barcode '${barcode}'`);
  }
  return toProductBarcodeDTO(row);
};

/**
 * Get all barcodes for a variant
 */
export const getBarcodesByVariantId = async (variantId, { isActive = null } = {}) => {
  const variant = await productVariantRepository.findById(variantId);
  if (!variant) {
    throw new NotFoundError(`Product variant with ID ${variantId} not found`);
  }

  const rows = await productBarcodeRepository.findByVariantId(variantId, { isActive });
  return toProductBarcodeListDTO(rows);
};

/**
 * Create a new product barcode with automatic generation and atomic primary check
 */
export const createProductBarcode = async (data) => {
  const { companyId, productId, variantId, variantItemId } = await validateRelations({
    companyId: data.company_id,
    productId: data.product_id,
    variantId: data.variant_id,
    variantItemId: data.variant_item_id,
  });

  const shouldAutoGen = !data.barcode || !String(data.barcode).trim() || data.auto_generate === true;
  const barcode = shouldAutoGen
    ? await generateUniqueBarcode({
        companyId,
        variantId,
        sku: data.sku || '',
        barcodeType: data.barcode_type || 'INTERNAL',
        prefix: data.prefix || '',
        codeLength: data.code_length || 13,
        separator: data.separator || '',
        includeCheckDigit: data.include_check_digit !== false,
      })
    : String(data.barcode).trim();

  if (!shouldAutoGen) {
    const barcodeExists = await productBarcodeRepository.existsByBarcode(companyId, barcode);
    if (barcodeExists) {
      throw new BadRequestError(`Barcode '${barcode}' is already in use for this company`);
    }
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const alreadyHasPrimary = await productBarcodeRepository.hasPrimaryBarcode(variantId, client);
    const makePrimary = data.is_primary === true || !alreadyHasPrimary;

    if (makePrimary && alreadyHasPrimary) {
      await productBarcodeRepository.clearPrimary(variantId, client);
    }

    const created = await productBarcodeRepository.create(
      {
        ...data,
        company_id: companyId,
        product_id: productId,
        variant_id: variantId,
        variant_item_id: variantItemId,
        barcode,
        barcode_type: (data.barcode_type || (shouldAutoGen ? 'INTERNAL' : 'EAN')).toUpperCase(),
        is_primary: makePrimary,
      },
      client
    );

    await client.query('COMMIT');
    return toProductBarcodeDTO(created);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const resolveGenerationProfile = async ({
  company_id,
  barcode_template_id,
  barcode_type,
  prefix,
  code_length,
  separator,
  include_check_digit,
}) => {
  let tpl = null;
  if (barcode_template_id) {
    tpl = await barcodeTemplateRepository.findById(barcode_template_id);
  }
  let settings = null;
  if (!tpl && company_id) {
    settings = await barcodeSettingRepository.findByCompanyId(company_id);
  }
  return {
    barcodeType: (barcode_type || tpl?.barcode_type || settings?.default_barcode_type || 'INTERNAL').toUpperCase(),
    prefix: prefix ?? tpl?.prefix ?? settings?.barcode_prefix ?? '890',
    codeLength: Number(code_length ?? tpl?.code_length ?? settings?.code_length ?? 13),
    separator: separator ?? tpl?.separator ?? '',
    includeCheckDigit:
      include_check_digit !== undefined
        ? Boolean(include_check_digit)
        : tpl?.include_check_digit !== undefined
        ? Boolean(tpl.include_check_digit)
        : true,
  };
};

export const getMissingVariants = async (query = {}) => {
  const companyId = query.company_id || query.companyId || null;
  const productId = query.product_id || query.productId || null;
  const rows = await productBarcodeRepository.findVariantsWithoutBarcodes({
    companyId,
    productId,
    search: query.search || null,
    limit: query.limit || 100,
  });
  return rows.map((r) => ({
    id: Number(r.id),
    variant_id: Number(r.id),
    company_id: Number(r.company_id),
    product_id: Number(r.product_id),
    product_name: r.product_name,
    product_code: r.product_code,
    variant_name: r.variant_name || r.variant_code || `Variant #${r.id}`,
    variant_code: r.variant_code,
    sku: r.sku || r.variant_code || '',
    color_name: r.color_name || '',
    size_name: r.size_name || '',
    default_item_id: r.default_item_id ? Number(r.default_item_id) : null,
    active_retail_price: r.active_retail_price != null ? Number(r.active_retail_price) : null,
  }));
};

export const previewGeneratedBarcode = async (data = {}) => {
  const profile = await resolveGenerationProfile(data);
  const barcode = formatGeneratedBarcode({
    companyId: data.company_id || 1,
    variantId: data.variant_id || 1001,
    sku: data.sku || '',
    barcodeType: profile.barcodeType,
    prefix: profile.prefix,
    codeLength: profile.codeLength,
    separator: profile.separator,
    includeCheckDigit: profile.includeCheckDigit,
    attempt: 0,
  });
  return {
    barcode,
    barcode_type: profile.barcodeType,
    prefix: profile.prefix,
    code_length: profile.codeLength,
  };
};

/**
 * Automatically generate and persist a fresh backend barcode for a single variant, explicit list of variants, OR all missing variants
 */
export const autoGenerateBarcodes = async ({
  company_id = null,
  product_id = null,
  variant_id = null,
  variant_ids = null,
  variant_item_id = null,
  barcode_template_id = null,
  barcode_type = undefined,
  prefix = undefined,
  code_length = undefined,
  separator = undefined,
  include_check_digit = undefined,
  is_primary = undefined,
  created_by = null,
} = {}) => {
  const profile = await resolveGenerationProfile({
    company_id,
    barcode_template_id,
    barcode_type,
    prefix,
    code_length,
    separator,
    include_check_digit,
  });

  if (variant_id) {
    return createProductBarcode({
      company_id: company_id || undefined,
      product_id: product_id || undefined,
      variant_id,
      variant_item_id: variant_item_id || undefined,
      barcode_type: profile.barcodeType,
      prefix: profile.prefix,
      code_length: profile.codeLength,
      separator: profile.separator,
      include_check_digit: profile.includeCheckDigit,
      is_primary: is_primary !== undefined ? Boolean(is_primary) : undefined,
      auto_generate: true,
      created_by,
    });
  }

  if (Array.isArray(variant_ids) && variant_ids.length > 0) {
    const generated = [];
    for (const vId of variant_ids) {
      const created = await createProductBarcode({
        company_id: company_id || undefined,
        variant_id: Number(vId),
        barcode_type: profile.barcodeType,
        prefix: profile.prefix,
        code_length: profile.codeLength,
        separator: profile.separator,
        include_check_digit: profile.includeCheckDigit,
        is_primary: is_primary !== undefined ? Boolean(is_primary) : true,
        auto_generate: true,
        created_by,
      });
      generated.push(created);
    }
    return { generated_count: generated.length, barcodes: generated };
  }

  const missingVariants = await productBarcodeRepository.findVariantsWithoutBarcodes({
    companyId: company_id,
    productId: product_id,
  });

  if (missingVariants.length === 0) {
    return { generated_count: 0, barcodes: [] };
  }

  const generated = [];
  for (const v of missingVariants) {
    const created = await createProductBarcode({
      company_id: Number(v.company_id),
      product_id: Number(v.product_id),
      variant_id: Number(v.id),
      variant_item_id: v.default_item_id ? Number(v.default_item_id) : undefined,
      sku: v.sku || v.variant_code || '',
      barcode_type: profile.barcodeType,
      prefix: profile.prefix,
      code_length: profile.codeLength,
      separator: profile.separator,
      include_check_digit: profile.includeCheckDigit,
      is_primary: true,
      auto_generate: true,
      created_by,
    });
    generated.push(created);
  }

  return {
    generated_count: generated.length,
    barcodes: generated,
  };
};

/**
 * Update an existing product barcode
 */
export const updateProductBarcode = async (id, data) => {
  const existing = await productBarcodeRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product barcode with ID ${id} not found`);
  }

  if (data.barcode) {
    const barcodeExists = await productBarcodeRepository.existsByBarcode(existing.company_id, data.barcode, id);
    if (barcodeExists) {
      throw new BadRequestError(`Barcode '${data.barcode}' is already in use for this company`);
    }
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (data.is_primary) {
      await productBarcodeRepository.clearPrimary(existing.variant_id, client);
    }

    const updated = await productBarcodeRepository.update(id, data, client);

    await client.query('COMMIT');
    return toProductBarcodeDTO(updated);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Toggle or update barcode active status
 */
export const updateStatus = async (id, isActive) => {
  const existing = await productBarcodeRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product barcode with ID ${id} not found`);
  }

  const updated = await productBarcodeRepository.updateStatus(id, isActive);
  return toProductBarcodeDTO(updated);
};

/**
 * Designate a barcode as primary for its variant
 */
export const setPrimaryBarcode = async (id) => {
  const existing = await productBarcodeRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product barcode with ID ${id} not found`);
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await productBarcodeRepository.clearPrimary(existing.variant_id, client);
    const updated = await productBarcodeRepository.update(id, { is_primary: true }, client);
    await client.query('COMMIT');
    return toProductBarcodeDTO(updated);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Delete barcode by ID
 */
export const deleteProductBarcode = async (id) => {
  const existing = await productBarcodeRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product barcode with ID ${id} not found`);
  }

  const deleted = await productBarcodeRepository.deleteById(id);
  return toProductBarcodeDTO(deleted);
};

export default {
  calculateEan13CheckDigit,
  generateInternalBarcode,
  generateUniqueBarcode,
  getProductBarcodes,
  getBarcodeById,
  scanBarcode,
  getBarcodesByVariantId,
  createProductBarcode,
  autoGenerateBarcodes,
  updateProductBarcode,
  updateStatus,
  setPrimaryBarcode,
  deleteProductBarcode,
};
