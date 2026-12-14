import { formatGeneratedBarcode } from '../../shared/utils/barcode.js';

export const toBarcodeTemplateDTO = (row) => {
  if (!row) return null;
  const sampleCode = formatGeneratedBarcode({
    companyId: Number(row.company_id),
    variantId: 1024,
    sku: 'SILK102',
    barcodeType: row.barcode_type,
    prefix: row.prefix,
    codeLength: row.code_length,
    separator: row.separator,
    includeCheckDigit: row.include_check_digit,
    attempt: 0,
  });

  return {
    id: Number(row.id),
    company_id: Number(row.company_id),
    company: row.company_name
      ? { id: Number(row.company_id), name: row.company_name, code: row.company_code }
      : undefined,
    template_code: row.template_code,
    template_name: row.template_name,
    barcode_type: row.barcode_type,
    prefix: row.prefix,
    code_length: Number(row.code_length),
    padding_char: row.padding_char,
    separator: row.separator,
    include_check_digit: Boolean(row.include_check_digit),
    bar_width_px: Number(row.bar_width_px),
    bar_height_px: Number(row.bar_height_px),
    font_size_px: Number(row.font_size_px),
    quiet_zone_px: Number(row.quiet_zone_px),
    show_human_readable: Boolean(row.show_human_readable),
    text_align: row.text_align,
    foreground_color: row.foreground_color,
    background_color: row.background_color,
    description: row.description || null,
    sample_barcode: sampleCode,
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
    created_by: row.created_by ? Number(row.created_by) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

export const toBarcodeTemplatesDTO = (rows = []) => rows.map(toBarcodeTemplateDTO);
