/**
 * Maps a raw database row to a ProductDTO
 * @param {Object} row Raw database row
 * @returns {import('./product.types.js').ProductDTO|null} Product DTO
 */
export const toProductDTO = (row) => {
  if (!row) return null;

  const dto = {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? {
          id: Number(row.company_id),
          name: row.company_name,
          code: row.company_code || null,
        }
      : undefined,
    product_code: row.product_code,
    product_name: row.product_name,
    category_id: Number(row.category_id),
    category: row.category_name
      ? {
          id: Number(row.category_id),
          name: row.category_name,
          code: row.category_code || null,
        }
      : undefined,
    subcategory_id: row.subcategory_id ? Number(row.subcategory_id) : null,
    subcategory: row.subcategory_id && row.subcategory_name
      ? {
          id: Number(row.subcategory_id),
          name: row.subcategory_name,
          code: row.subcategory_code || null,
        }
      : null,
    brand_id: row.brand_id ? Number(row.brand_id) : null,
    brand: row.brand_id && row.brand_name
      ? {
          id: Number(row.brand_id),
          name: row.brand_name,
          code: row.brand_code || null,
        }
      : null,
    product_type_id: row.product_type_id ? Number(row.product_type_id) : null,
    product_type: row.product_type_id && row.type_name
      ? {
          id: Number(row.product_type_id),
          name: row.type_name,
          code: row.type_code || null,
        }
      : null,
    description: row.description || null,
    short_description: row.short_description || null,
    manufacturer_name: row.manufacturer_name || null,
    manufacturer_part_no: row.manufacturer_part_no || null,
    default_unit_id: Number(row.default_unit_id),
    default_unit: row.unit_name
      ? {
          id: Number(row.default_unit_id),
          name: row.unit_name,
          code: row.unit_code || null,
          symbol: row.unit_symbol || null,
        }
      : undefined,
    is_variant_product: Boolean(row.is_variant_product),
    track_stock: Boolean(row.track_stock),
    allow_negative_stock: Boolean(row.allow_negative_stock),
    is_active: Boolean(row.is_active),
    created_by: row.created_by ? Number(row.created_by) : null,
    updated_by: row.updated_by ? Number(row.updated_by) : null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };

  if (row.default_image !== undefined) {
    dto.default_image = row.default_image;
  }
  if (row.variant_count !== undefined) {
    dto.variant_count = Number(row.variant_count);
  }
  if (row.representative_price !== undefined) {
    dto.representative_price = row.representative_price !== null ? Number(row.representative_price) : null;
  }
  dto.stock_on_hand = row.stock_on_hand !== undefined ? Number(row.stock_on_hand) : 0;
  dto.stock_reserved = row.stock_reserved !== undefined ? Number(row.stock_reserved) : 0;
  dto.stock_available = row.stock_available !== undefined ? Number(row.stock_available) : 0;
  dto.sellable_stock = row.sellable_stock !== undefined ? Number(row.sellable_stock) : 0;
  dto.damaged_stock = row.damaged_stock !== undefined ? Number(row.damaged_stock) : 0;
  dto.stock_locations_count = row.stock_locations_count !== undefined ? Number(row.stock_locations_count) : 0;

  return dto;
};

/**
 * Maps an array of database rows to an array of ProductDTOs
 * @param {Array<Object>} rows Array of raw database rows
 * @returns {Array<import('./product.types.js').ProductDTO>} Array of Product DTOs
 */
export const toProductListDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toProductDTO).filter(Boolean);
};

/**
 * Maps a raw database row to a ProductVariantItemDTO
 */
export const toProductVariantItemDTO = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    product_id: Number(row.product_id),
    variant_id: Number(row.variant_id),
    variant_name: row.variant_name || null,
    variant_code: row.variant_code || null,
    size_group_id: row.size_group_id ? Number(row.size_group_id) : null,
    size_group_name: row.size_group_name || null,
    size_group_code: row.size_group_code || null,
    size_id: row.size_id ? Number(row.size_id) : null,
    size_name: row.size_name || null,
    size_code: row.size_code || null,
    sku: row.sku,
    unit_id: Number(row.unit_id),
    unit_name: row.unit_name || null,
    unit_code: row.unit_code || null,
    unit_symbol: row.unit_symbol || null,
    track_stock: Boolean(row.track_stock),
    allow_negative_stock: Boolean(row.allow_negative_stock),
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
    created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
};

/**
 * Maps an array of database rows to an array of ProductVariantItemDTOs
 */
export const toProductVariantItemListDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toProductVariantItemDTO).filter(Boolean);
};

/**
 * Maps database entities to a Full Composite Product DTO
 */
export const toFullProductDTO = (productRow, related = {}) => {
  const base = toProductDTO(productRow);
  if (!base) return null;

  const allItems = Array.isArray(related.items) ? related.items : [];

  return {
    ...base,
    variants: (related.variants || []).map((v) => {
      const rawVariantItems = (Array.isArray(v.items) && v.items.length > 0)
        ? v.items
        : allItems.filter((it) => Number(it.variant_id) === Number(v.id));
      const variantItems = rawVariantItems.map(toProductVariantItemDTO);
      const defaultItem = variantItems.find((it) => it.is_default) || variantItems[0] || null;

      return {
        id: Number(v.id),
        company_id: Number(v.company_id),
        product_id: Number(v.product_id),
        variant_code: v.variant_code || null,
        variant_name: v.variant_name || null,
        color_id: v.color_id ? Number(v.color_id) : null,
        color_name: v.color_name || null,
        color_code: v.color_code || null,
        hex_code: v.hex_code || null,
        material_id: v.material_id ? Number(v.material_id) : null,
        material_name: v.material_name || null,
        material_code: v.material_code || null,
        model_no: v.model_no || null,
        style_code: v.style_code || null,
        is_default: Boolean(v.is_default),
        is_active: Boolean(v.is_active),
        created_at: v.created_at ? new Date(v.created_at).toISOString() : null,
        updated_at: v.updated_at ? new Date(v.updated_at).toISOString() : null,

        // 3-tier items
        items: variantItems,

        // Backward compatibility flattened properties:
        sku: v.sku || defaultItem?.sku || v.variant_code || null,
        size_id: v.size_id ? Number(v.size_id) : (defaultItem?.size_id ? Number(defaultItem.size_id) : null),
        size_name: v.size_name || defaultItem?.size_name || null,
        size_code: v.size_code || defaultItem?.size_code || null,
        size_group_id: v.size_group_id ? Number(v.size_group_id) : (defaultItem?.size_group_id ? Number(defaultItem.size_group_id) : null),
        unit_id: v.unit_id ? Number(v.unit_id) : (defaultItem?.unit_id ? Number(defaultItem.unit_id) : null),
        unit_name: v.unit_name || defaultItem?.unit_name || null,
        unit_code: v.unit_code || defaultItem?.unit_code || null,
        weight: v.weight !== null && v.weight !== undefined ? Number(v.weight) : null,
        track_stock: v.track_stock !== undefined ? Boolean(v.track_stock) : (defaultItem ? Boolean(defaultItem.track_stock) : true),
        allow_negative_stock: v.allow_negative_stock !== undefined ? Boolean(v.allow_negative_stock) : (defaultItem ? Boolean(defaultItem.allow_negative_stock) : false),
        stock_on_hand: v.stock_on_hand !== undefined ? Number(v.stock_on_hand) : 0,
        stock_reserved: v.stock_reserved !== undefined ? Number(v.stock_reserved) : 0,
        stock_available: v.stock_available !== undefined ? Number(v.stock_available) : 0,
        sellable_stock: v.sellable_stock !== undefined ? Number(v.sellable_stock) : 0,
        damaged_stock: v.damaged_stock !== undefined ? Number(v.damaged_stock) : 0,
        stock_locations_count: v.stock_locations_count !== undefined ? Number(v.stock_locations_count) : 0,
        stock_balances: (related.stockBalances || [])
          .filter((sb) => Number(sb.variant_id) === Number(v.id))
          .map((sb) => ({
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

        barcodes: (related.barcodes || []).filter((b) => Number(b.variant_id) === Number(v.id)),
        prices: (related.prices || []).filter((p) => Number(p.variant_id) === Number(v.id)),
        images: (related.images || []).filter((i) => Number(i.variant_id) === Number(v.id)),
        taxes: (related.taxes || []).filter((t) => Number(t.variant_id) === Number(v.id)),
      };
    }),
    items: allItems.map(toProductVariantItemDTO),
    barcodes: (related.barcodes || []).map((b) => ({
      id: Number(b.id),
      company_id: Number(b.company_id),
      product_id: Number(b.product_id),
      variant_id: Number(b.variant_id),
      variant_sku: b.variant_sku || null,
      barcode: b.barcode,
      barcode_type: b.barcode_type,
      is_primary: Boolean(b.is_primary),
      is_active: Boolean(b.is_active),
      created_at: b.created_at ? new Date(b.created_at).toISOString() : null,
    })),
    images: (related.images || []).map((i) => ({
      id: Number(i.id),
      company_id: Number(i.company_id),
      product_id: Number(i.product_id),
      variant_id: i.variant_id ? Number(i.variant_id) : null,
      variant_sku: i.variant_sku || null,
      image_url: i.image_url,
      image_key: i.image_key || null,
      alt_text: i.alt_text || null,
      display_order: Number(i.display_order || 0),
      is_primary: Boolean(i.is_primary),
      is_active: Boolean(i.is_active),
      created_at: i.created_at ? new Date(i.created_at).toISOString() : null,
    })),
    prices: (related.prices || []).map((p) => ({
      id: Number(p.id),
      company_id: Number(p.company_id),
      product_id: Number(p.product_id),
      variant_id: Number(p.variant_id),
      variant_sku: p.variant_sku || null,
      price_type: p.price_type,
      purchase_price: p.purchase_price !== null ? Number(p.purchase_price) : null,
      cost_price: p.cost_price !== null ? Number(p.cost_price) : null,
      mrp: p.mrp !== null ? Number(p.mrp) : null,
      selling_price: p.selling_price !== null ? Number(p.selling_price) : null,
      min_selling_price: p.min_selling_price !== null ? Number(p.min_selling_price) : null,
      currency_code: p.currency_code || 'INR',
      effective_from: p.effective_from ? new Date(p.effective_from).toISOString() : null,
      effective_to: p.effective_to ? new Date(p.effective_to).toISOString() : null,
      is_active: Boolean(p.is_active),
      created_at: p.created_at ? new Date(p.created_at).toISOString() : null,
    })),
    stock_balances: (related.stockBalances || []).map((sb) => ({
      id: Number(sb.id),
      stock_location_id: Number(sb.stock_location_id),
      variant_id: sb.variant_id ? Number(sb.variant_id) : null,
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
    taxes: (related.taxes || []).map((t) => ({
      id: Number(t.id),
      company_id: Number(t.company_id),
      product_id: Number(t.product_id),
      variant_id: t.variant_id ? Number(t.variant_id) : null,
      variant_sku: t.variant_sku || null,
      tax_id: Number(t.tax_id),
      tax_code: t.tax_code || null,
      tax_name: t.tax_name || null,
      rate: t.rate !== null && t.rate !== undefined ? Number(t.rate) : null,
      cgst_rate: t.cgst_rate !== null && t.cgst_rate !== undefined ? Number(t.cgst_rate) : null,
      sgst_rate: t.sgst_rate !== null && t.sgst_rate !== undefined ? Number(t.sgst_rate) : null,
      igst_rate: t.igst_rate !== null && t.igst_rate !== undefined ? Number(t.igst_rate) : null,
      is_primary: Boolean(t.is_primary),
      is_active: Boolean(t.is_active),
      effective_from: t.effective_from ? new Date(t.effective_from).toISOString() : null,
      effective_to: t.effective_to ? new Date(t.effective_to).toISOString() : null,
      created_at: t.created_at ? new Date(t.created_at).toISOString() : null,
    })),
  };
};

export default {
  toProductDTO,
  toProductListDTO,
  toProductVariantItemDTO,
  toProductVariantItemListDTO,
  toFullProductDTO,
};
