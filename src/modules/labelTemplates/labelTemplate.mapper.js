export const toLabelTemplateDTO = (row) => {
  if (!row) return null;
  const w = Number(row.label_width_mm);
  const h = Number(row.label_height_mm);
  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? { id: Number(row.company_id), name: row.company_name, code: row.company_code }
      : undefined,
    template_code: row.template_code,
    template_name: row.template_name,
    category: row.category,
    preset_id: row.preset_id,
    print_target: row.print_target,
    label_width_mm: w,
    label_height_mm: h,
    dimensions_text: `${w} × ${h} mm`,
    cols: Number(row.cols),
    rows: Number(row.rows),
    gap_mm: Number(row.gap_mm),
    page_margin_mm: Number(row.page_margin_mm),
    price_group: row.price_group,
    show_business_image: Boolean(row.show_business_image),
    business_image_size: Number(row.business_image_size),
    image_source: row.image_source,
    show_barcode: Boolean(row.show_barcode),
    barcode_height: Number(row.barcode_height),
    show_qr_code: Boolean(row.show_qr_code),
    qr_size: Number(row.qr_size),
    show_product_name: Boolean(row.show_product_name),
    product_name_size: Number(row.product_name_size),
    show_sku: Boolean(row.show_sku),
    sku_size: Number(row.sku_size),
    show_variation: Boolean(row.show_variation),
    variation_size: Number(row.variation_size),
    show_price: Boolean(row.show_price),
    price_size: Number(row.price_size),
    show_business_name: Boolean(row.show_business_name),
    business_name_size: Number(row.business_name_size),
    custom_business_name: row.custom_business_name || '',
    show_packing_date: Boolean(row.show_packing_date),
    packing_date_size: Number(row.packing_date_size),
    show_label_border: Boolean(row.show_label_border),
    is_recommended: Boolean(row.is_recommended),
    is_first_choice: Boolean(row.is_first_choice),
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
    notes: row.notes || null,
    created_by: row.created_by ? Number(row.created_by) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

export const toLabelTemplatesDTO = (rows = []) => rows.map(toLabelTemplateDTO);
