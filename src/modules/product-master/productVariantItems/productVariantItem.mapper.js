/**
 * Product Variant Item Data Transfer Object (DTO) Mapper
 */

export const toProductVariantItemDTO = (item) => {
  if (!item) return null;

  return {
    id: Number(item.id),
    company_id: Number(item.company_id),
    product_id: Number(item.product_id),
    product_code: item.product_code || null,
    product_name: item.product_name || null,
    variant_id: Number(item.variant_id),
    variant_code: item.variant_code || null,
    variant_name: item.variant_name || null,
    size_group_id: item.size_group_id ? Number(item.size_group_id) : null,
    size_id: item.size_id ? Number(item.size_id) : null,
    size: item.size_name
      ? {
          id: Number(item.size_id),
          name: item.size_name,
          code: item.size_code,
        }
      : null,
    size_group: item.size_group_name
      ? {
          id: Number(item.size_group_id),
          name: item.size_group_name,
          code: item.size_group_code,
        }
      : null,
    sku: item.sku,
    unit_id: item.unit_id ? Number(item.unit_id) : null,
    unit: item.unit_name
      ? {
          id: Number(item.unit_id),
          name: item.unit_name,
          code: item.unit_code,
        }
      : null,
    active_selling_price: item.active_selling_price != null ? parseFloat(item.active_selling_price) : null,
    active_mrp: item.active_mrp != null ? parseFloat(item.active_mrp) : null,
    active_price_type: item.active_price_type || null,
    track_stock: Boolean(item.track_stock),
    allow_negative_stock: Boolean(item.allow_negative_stock),
    is_default: Boolean(item.is_default),
    is_active: Boolean(item.is_active),
    created_by: item.created_by ? Number(item.created_by) : null,
    updated_by: item.updated_by ? Number(item.updated_by) : null,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
};

export const toProductVariantItemListDTO = (items) => {
  if (!Array.isArray(items)) return [];
  return items.map(toProductVariantItemDTO).filter(Boolean);
};

export default {
  toProductVariantItemDTO,
  toProductVariantItemListDTO,
};
