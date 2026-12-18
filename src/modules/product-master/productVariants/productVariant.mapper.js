/**
 * Maps a raw database row to a ProductVariantDTO
 * @param {Object} row Raw database row
 * @returns {import('./productVariant.types.js').ProductVariantDTO|null} Product Variant DTO
 */
export const toProductVariantDTO = (row) => {
  if (!row) return null;

  const parseNum = (v) => (v !== null && v !== undefined && v !== '' ? Number(v) : null);

  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company_name: row.company_name || null,
    company: row.company_name
      ? {
          id: Number(row.company_id),
          name: row.company_name,
          code: row.company_code || null,
        }
      : undefined,
    product_id: Number(row.product_id),
    product_name: row.product_name || null,
    product_code: row.product_code || null,
    product: row.product_name
      ? {
          id: Number(row.product_id),
          name: row.product_name,
          code: row.product_code || null,
        }
      : undefined,
    default_item_id: row.default_item_id ? Number(row.default_item_id) : null,
    sku: row.sku || row.variant_code || null,
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    size_group_id: row.size_group_id ? Number(row.size_group_id) : null,
    size_group_name: row.size_group_name || null,
    size_group: row.size_group_id && row.size_group_name
      ? {
          id: Number(row.size_group_id),
          name: row.size_group_name,
          code: row.size_group_code || null,
        }
      : null,
    size_id: row.size_id ? Number(row.size_id) : null,
    size_name: row.size_name || null,
    size_code: row.size_code || null,
    size: row.size_id && row.size_name
      ? {
          id: Number(row.size_id),
          name: row.size_name,
          code: row.size_code || null,
        }
      : null,
    color_id: row.color_id ? Number(row.color_id) : null,
    color_name: row.color_name || null,
    color_hex_code: row.color_hex_code || null,
    color: row.color_id && row.color_name
      ? {
          id: Number(row.color_id),
          name: row.color_name,
          code: row.color_code || null,
          hex_code: row.color_hex_code || null,
        }
      : null,
    material_id: row.material_id ? Number(row.material_id) : null,
    material_name: row.material_name || null,
    material: row.material_id && row.material_name
      ? {
          id: Number(row.material_id),
          name: row.material_name,
          code: row.material_code || null,
        }
      : null,
    unit_id: row.unit_id ? Number(row.unit_id) : null,
    unit_name: row.unit_name || null,
    unit_code: row.unit_code || null,
    unit: row.unit_name
      ? {
          id: Number(row.unit_id),
          name: row.unit_name,
          code: row.unit_code || null,
          symbol: row.unit_symbol || row.unit_code || null,
        }
      : undefined,
    model_no: row.model_no || null,
    style_code: row.style_code || null,
    weight: parseNum(row.weight),
    track_stock: row.track_stock !== undefined ? Boolean(row.track_stock) : true,
    allow_negative_stock: row.allow_negative_stock !== undefined ? Boolean(row.allow_negative_stock) : false,
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),

    // Summary enrichments for Variant Master table/cards
    items_count: row.items_count !== undefined ? Number(row.items_count) : undefined,
    items: Array.isArray(row.sizes_summary) ? row.sizes_summary : undefined,
    default_image: row.default_image || null,
    images_count: row.images_count !== undefined ? Number(row.images_count) : undefined,
    primary_barcode: row.primary_barcode || null,
    primary_barcode_type: row.primary_barcode_type || null,
    barcode_count: row.barcode_count !== undefined ? Number(row.barcode_count) : undefined,
    active_retail_price: parseNum(row.active_retail_price),
    active_wholesale_price: parseNum(row.active_wholesale_price),
    active_mrp: parseNum(row.active_mrp),
    active_purchase_price: parseNum(row.active_purchase_price),
    active_cost_price: parseNum(row.active_cost_price),
    active_min_selling_price: parseNum(row.active_min_selling_price),
    price_count: row.price_count !== undefined ? Number(row.price_count) : undefined,
    primary_tax_id: row.primary_tax_id ? Number(row.primary_tax_id) : null,
    primary_tax_name: row.primary_tax_name || null,
    primary_tax_rate: parseNum(row.primary_tax_rate),

    // Live inventory stock telemetry aggregated from stock_balances
    stock_on_hand: row.stock_on_hand !== undefined ? Number(row.stock_on_hand) : 0,
    stock_reserved: row.stock_reserved !== undefined ? Number(row.stock_reserved) : 0,
    stock_available: row.stock_available !== undefined ? Number(row.stock_available) : 0,
    sellable_stock: row.sellable_stock !== undefined ? Number(row.sellable_stock) : 0,
    damaged_stock: row.damaged_stock !== undefined ? Number(row.damaged_stock) : 0,
    stock_locations_count: row.stock_locations_count !== undefined ? Number(row.stock_locations_count) : 0,

    created_by: row.created_by ? Number(row.created_by) : null,
    updated_by: row.updated_by ? Number(row.updated_by) : null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
};

/**
 * Maps an array of database rows to an array of ProductVariantDTOs
 * @param {Array<Object>} rows Array of raw database rows
 * @returns {Array<import('./productVariant.types.js').ProductVariantDTO>} Array of Product Variant DTOs
 */
export const toProductVariantListDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toProductVariantDTO).filter(Boolean);
};

export default {
  toProductVariantDTO,
  toProductVariantListDTO,
};
