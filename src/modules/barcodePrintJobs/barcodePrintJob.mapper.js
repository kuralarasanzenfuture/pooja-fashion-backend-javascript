export const toPrintJobItemDTO = (item) => ({
  id: Number(item.id),
  print_job_id: Number(item.print_job_id),
  product_id: item.product_id ? Number(item.product_id) : null,
  variant_id: item.variant_id ? Number(item.variant_id) : null,
  product_name_snapshot: item.product_name_snapshot,
  variant_name_snapshot: item.variant_name_snapshot || '',
  sku_snapshot: item.sku_snapshot || '',
  barcode_snapshot: item.barcode_snapshot || '',
  barcode_type_snapshot: item.barcode_type_snapshot || 'INTERNAL',
  quantity: Number(item.quantity),
  price_group: item.price_group || 'RETAIL',
  unit_price_snapshot: item.unit_price_snapshot != null ? Number(item.unit_price_snapshot) : null,
  mrp_snapshot: item.mrp_snapshot != null ? Number(item.mrp_snapshot) : null,
  wholesale_price_snapshot:
    item.wholesale_price_snapshot != null ? Number(item.wholesale_price_snapshot) : null,
  min_selling_price_snapshot:
    item.min_selling_price_snapshot != null ? Number(item.min_selling_price_snapshot) : null,
  packing_date: item.packing_date || '',
  image_url_snapshot: item.image_url_snapshot || null,
});

export const toBarcodePrintJobDTO = (row) => {
  if (!row) return null;
  const items = Array.isArray(row.items) ? row.items.map(toPrintJobItemDTO) : [];
  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? { id: Number(row.company_id), name: row.company_name, code: row.company_code }
      : undefined,
    branch_id: row.branch_id ? Number(row.branch_id) : null,
    job_number: row.job_number,
    label_template_id: row.label_template_id ? Number(row.label_template_id) : null,
    preset_id: row.preset_id,
    template_name: row.template_name,
    print_target: row.print_target,
    paper_size_label: row.paper_size_label || row.template_name,
    total_products: Number(row.total_products),
    total_labels: Number(row.total_labels),
    total_sheets: Number(row.total_sheets),
    reprint_count: Number(row.reprint_count || 0),
    price_group: row.price_group,
    business_name_snapshot: row.business_name_snapshot || '',
    config_snapshot: row.config_snapshot || {},
    status: row.status,
    status_upper: String(row.status || '').toUpperCase(),
    external_job_id: row.external_job_id || null,
    printer_id: row.printer_id ? Number(row.printer_id) : null,
    printer_name: row.printer_name || null,
    printer_connection_type: row.printer_connection_type || null,
    command_language: row.command_language || null,
    print_channel: row.print_channel || 'browser',
    label_width_mm: row.label_width_mm != null ? Number(row.label_width_mm) : null,
    label_height_mm: row.label_height_mm != null ? Number(row.label_height_mm) : null,
    submitted_labels: Number(row.submitted_labels ?? 0),
    completed_labels:
      row.completed_labels !== null && row.completed_labels !== undefined
        ? Number(row.completed_labels)
        : null,
    failed_labels: Number(row.failed_labels ?? 0),
    started_at: row.started_at || row.printed_at || row.created_at,
    completed_at: row.completed_at || null,
    error_message: row.error_message || null,
    spooler_meta: row.spooler_meta || {},
    notes: row.notes || null,
    printed_by: row.printed_by ? Number(row.printed_by) : null,
    printed_by_name: row.printed_by_name || 'System User',
    printed_at: row.printed_at,
    last_reprinted_at: row.last_reprinted_at || null,
    created_at: row.created_at,
    items,
  };
};

export const toBarcodePrintJobsDTO = (rows = []) => rows.map(toBarcodePrintJobDTO);
