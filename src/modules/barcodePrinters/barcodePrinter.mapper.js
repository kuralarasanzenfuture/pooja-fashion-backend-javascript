export const toBarcodePrinterDTO = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? { id: Number(row.company_id), name: row.company_name, code: row.company_code }
      : undefined,
    printer_code: row.printer_code,
    printer_name: row.printer_name,
    os_printer_name: row.os_printer_name || row.printer_name,
    manufacturer: row.manufacturer || '',
    model_name: row.model_name || '',
    driver_name: row.driver_name || '',
    port_name: row.port_name || '',
    connection_type: row.connection_type || 'USB',
    ip_address: row.ip_address || '',
    port: row.port ? Number(row.port) : 9100,
    command_language: row.command_language || 'AUTO',
    paper_mode: row.paper_mode || 'roll',
    dpi: Number(row.dpi || 203),
    default_width_mm: row.default_width_mm != null ? Number(row.default_width_mm) : 50,
    default_height_mm: row.default_height_mm != null ? Number(row.default_height_mm) : 30,
    default_gap_mm: row.default_gap_mm != null ? Number(row.default_gap_mm) : 2,
    print_density: Number(row.print_density || 8),
    print_speed: Number(row.print_speed || 4),
    orientation: row.orientation || 'portrait',
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
    supports_paper_status: Boolean(row.supports_paper_status),
    capabilities_json: row.capabilities_json || {},
    last_status: row.last_status || 'Disconnected',
    last_error_message: row.last_error_message || null,
    last_seen_at: row.last_seen_at || null,
    created_by: row.created_by ? Number(row.created_by) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

export const toBarcodePrintersDTO = (rows = []) => rows.map(toBarcodePrinterDTO);
