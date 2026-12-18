export const toBarcodeSettingsDTO = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? { id: Number(row.company_id), name: row.company_name, code: row.company_code }
      : undefined,
    enable_barcode_module: Boolean(row.enable_barcode_module),
    auto_generate_on_variant_create: Boolean(row.auto_generate_on_variant_create),
    allow_duplicate_barcode: Boolean(row.allow_duplicate_barcode),
    enforce_single_primary_barcode: Boolean(row.enforce_single_primary_barcode),
    default_barcode_type: row.default_barcode_type,
    barcode_prefix: row.barcode_prefix,
    code_length: Number(row.code_length),
    default_barcode_template_id: row.default_barcode_template_id
      ? Number(row.default_barcode_template_id)
      : null,
    default_barcode_template_name: row.default_barcode_template_name || null,
    default_label_template_id: row.default_label_template_id
      ? Number(row.default_label_template_id)
      : null,
    default_label_template_name: row.default_label_template_name || null,
    default_preset_id: row.default_preset_id,
    default_print_target: row.default_print_target,
    printer_dpi: Number(row.printer_dpi),
    default_price_group: row.default_price_group,
    custom_business_name: row.custom_business_name || '',
    default_qty_per_variant: Number(row.default_qty_per_variant),
    pos_scan_sound_enabled: Boolean(row.pos_scan_sound_enabled),
    pos_auto_focus_scanner: Boolean(row.pos_auto_focus_scanner),
    pos_scan_enter_submit: Boolean(row.pos_scan_enter_submit),
    show_price_on_label: Boolean(row.show_price_on_label),
    show_variation_on_label: Boolean(row.show_variation_on_label),
    show_sku_on_label: Boolean(row.show_sku_on_label),
    show_qr_on_label: Boolean(row.show_qr_on_label),
    default_printer_id: row.default_printer_id ? Number(row.default_printer_id) : null,
    default_printer_name: row.default_printer_name || null,
    local_print_service_url: row.local_print_service_url || 'http://127.0.0.1:17890',
    prefer_direct_print: row.prefer_direct_print !== false,
    print_density: Number(row.print_density || 8),
    default_command_language: row.default_command_language || 'AUTO',
    updated_by: row.updated_by ? Number(row.updated_by) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};
