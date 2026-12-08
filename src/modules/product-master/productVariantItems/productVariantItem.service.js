import * as variantItemRepository from './productVariantItem.repository.js';
import * as productRepository from '../products/product.repository.js';
import * as productVariantRepository from '../productVariants/productVariant.repository.js';
import * as sizeRepository from '../sizes/size.repository.js';
import * as priceService from '../productPrices/productPrice.service.js';
import { toProductVariantItemDTO, toProductVariantItemListDTO } from './productVariantItem.mapper.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';

const buildAutoItemSku = ({ productCode, variantCode, sizeCode }) => {
  const parts = [];
  if (variantCode) {
    parts.push(variantCode.trim());
  } else if (productCode) {
    parts.push(productCode.trim());
  }
  if (sizeCode) {
    parts.push(sizeCode.trim());
  } else {
    parts.push('STD');
  }
  return parts
    .join('-')
    .toUpperCase()
    .replace(/[^A-Z0-9_.-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90);
};

export const getVariantItems = async (query) => {
  const { page, limit, offset, sortBy, sortOrder, search } = getPaginationParams(query);

  const { rows, total } = await variantItemRepository.findAll({
    limit,
    offset,
    search,
    companyId: query.company_id || null,
    productId: query.product_id || null,
    variantId: query.variant_id || null,
    sizeGroupId: query.size_group_id || null,
    sizeId: query.size_id || null,
    unitId: query.unit_id || null,
    isDefault: query.is_default !== undefined ? query.is_default : null,
    isActive: query.is_active !== undefined ? query.is_active : null,
    sortBy: sortBy || 'sku',
    sortOrder: sortOrder || 'ASC',
  });

  return {
    items: toProductVariantItemListDTO(rows),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

export const getVariantItemById = async (id) => {
  const row = await variantItemRepository.findById(id);
  if (!row) {
    throw new NotFoundError(`Product variant item with ID ${id} not found`);
  }
  return toProductVariantItemDTO(row);
};

export const getVariantItemsByVariantId = async (variantId) => {
  const rows = await variantItemRepository.findByVariantId(variantId);
  return toProductVariantItemListDTO(rows);
};

export const getVariantItemsByProductId = async (productId) => {
  const rows = await variantItemRepository.findByProductId(productId);
  return toProductVariantItemListDTO(rows);
};

export const getVariantItemBySku = async (companyId, sku) => {
  const row = await variantItemRepository.findBySku(companyId, sku);
  if (!row) {
    throw new NotFoundError(`Variant item with SKU '${sku}' not found for company ${companyId}`);
  }
  return toProductVariantItemDTO(row);
};

export const createVariantItem = async (data) => {
  const variant = await productVariantRepository.findById(data.variant_id);
  if (!variant) {
    throw new NotFoundError(`Product variant with ID ${data.variant_id} not found`);
  }

  const productId = Number(data.product_id || variant.product_id);
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError(`Product with ID ${productId} not found`);
  }

  if (Number(variant.product_id) !== Number(productId)) {
    throw new BadRequestError(`Variant ${data.variant_id} does not belong to product ${productId}`);
  }

  const companyId = Number(data.company_id || variant.company_id || product.company_id);

  // Auto-resolve size_group_id from size when omitted (satisfies chk_variant_item_size_group)
  const sizeId = data.size_id ? Number(data.size_id) : null;
  let sizeGroupId = data.size_group_id ? Number(data.size_group_id) : null;
  let sizeCode = null;
  if (sizeId) {
    const size = await sizeRepository.findById(sizeId);
    if (!size) {
      throw new NotFoundError(`Size with ID ${sizeId} not found`);
    }
    if (!sizeGroupId) {
      sizeGroupId = size.size_group_id ? Number(size.size_group_id) : null;
    }
    sizeCode = size.size_code || size.size_name || null;

    const sizeDuplicate = await variantItemRepository.existsByVariantAndSize(data.variant_id, sizeId);
    if (sizeDuplicate) {
      throw new ConflictError(`Size '${size.size_name || sizeId}' already exists on this variant`);
    }
  }

  const unitId = Number(data.unit_id || product.default_unit_id);
  if (!unitId) {
    throw new BadRequestError('Unit ID is required when product has no default unit');
  }

  // Generate or validate company-unique SKU
  let sku = data.sku ? String(data.sku).trim().toUpperCase() : '';
  if (sku) {
    const exists = await variantItemRepository.existsBySku(companyId, sku);
    if (exists) {
      throw new ConflictError(`Duplicate SKU: SKU '${sku}' is already in use`);
    }
  } else {
    const baseSku = buildAutoItemSku({
      productCode: product.product_code,
      variantCode: variant.variant_code,
      sizeCode,
    });
    sku = baseSku;
    let suffix = 1;
    while (await variantItemRepository.existsBySku(companyId, sku)) {
      sku = `${baseSku}-${String(suffix++).padStart(2, '0')}`;
    }
  }

  const existingItems = await variantItemRepository.findByVariantId(data.variant_id);
  const makeDefault = data.is_default === true || existingItems.length === 0;
  if (makeDefault && existingItems.length > 0) {
    await variantItemRepository.clearDefaultForVariant(data.variant_id);
  }

  const created = await variantItemRepository.create({
    ...data,
    company_id: companyId,
    product_id: productId,
    size_group_id: sizeGroupId,
    size_id: sizeId,
    sku,
    unit_id: unitId,
    is_default: makeDefault,
  });

  return toProductVariantItemDTO(created);
};

export const updateVariantItem = async (id, data) => {
  const existing = await variantItemRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant item with ID ${id} not found`);
  }

  const updatePayload = { ...data };

  if (updatePayload.sku) {
    updatePayload.sku = String(updatePayload.sku).trim().toUpperCase();
    if (updatePayload.sku.toLowerCase() !== String(existing.sku || '').toLowerCase()) {
      const exists = await variantItemRepository.existsBySku(existing.company_id, updatePayload.sku, id);
      if (exists) {
        throw new ConflictError(`Duplicate SKU: SKU '${updatePayload.sku}' is already in use`);
      }
    }
  }

  if (updatePayload.size_id !== undefined) {
    const newSizeId = updatePayload.size_id ? Number(updatePayload.size_id) : null;
    if (newSizeId) {
      const size = await sizeRepository.findById(newSizeId);
      if (!size) {
        throw new NotFoundError(`Size with ID ${newSizeId} not found`);
      }
      if (!updatePayload.size_group_id) {
        updatePayload.size_group_id = size.size_group_id ? Number(size.size_group_id) : null;
      }
      const sizeDuplicate = await variantItemRepository.existsByVariantAndSize(existing.variant_id, newSizeId, id);
      if (sizeDuplicate) {
        throw new ConflictError(`Size '${size.size_name || newSizeId}' already exists on this variant`);
      }
    } else {
      updatePayload.size_group_id = null;
    }
  }

  if (updatePayload.is_default === true) {
    await variantItemRepository.clearDefaultForVariant(existing.variant_id, id);
  }

  const updated = await variantItemRepository.update(id, updatePayload);
  return toProductVariantItemDTO(updated);
};

export const updateStatus = async (id, isActive, updatedBy = null) => {
  const existing = await variantItemRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant item with ID ${id} not found`);
  }

  const updated = await variantItemRepository.updateStatus(id, isActive, updatedBy);
  return toProductVariantItemDTO(updated);
};

export const deleteVariantItem = async (id) => {
  const existing = await variantItemRepository.findById(id);
  if (!existing) {
    throw new NotFoundError(`Product variant item with ID ${id} not found`);
  }

  const linkedPrices = await variantItemRepository.hasPrices(id);
  if (linkedPrices) {
    throw new ConflictError(
      `Cannot delete SKU '${existing.sku}' because pricing records reference it. Remove its prices or deactivate the SKU instead.`
    );
  }

  await variantItemRepository.deleteById(id);
  return { id: Number(id), message: 'Product variant item deleted successfully' };
};

export const addPriceToItem = async (itemId, priceData) => {
  const item = await variantItemRepository.findById(itemId);
  if (!item) {
    throw new NotFoundError(`Product variant item with ID ${itemId} not found`);
  }

  return priceService.createProductPrice(
    {
      ...priceData,
      company_id: item.company_id,
      product_id: item.product_id,
      variant_id: item.variant_id,
      variant_item_id: item.id,
      price_type: (priceData.price_type || 'RETAIL').toUpperCase(),
    },
    priceData.created_by || null
  );
};

export const getItemPrices = async (itemId) => {
  const item = await variantItemRepository.findById(itemId);
  if (!item) {
    throw new NotFoundError(`Product variant item with ID ${itemId} not found`);
  }

  const result = await priceService.getProductPrices({
    variant_item_id: itemId,
    limit: 100,
    page: 1,
  });
  return result.prices;
};

export default {
  getVariantItems,
  getVariantItemById,
  getVariantItemsByVariantId,
  getVariantItemsByProductId,
  getVariantItemBySku,
  createVariantItem,
  updateVariantItem,
  updateStatus,
  deleteVariantItem,
  addPriceToItem,
  getItemPrices,
};
