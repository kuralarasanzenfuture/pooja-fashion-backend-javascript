import { getDatabasePool } from '../../database/connection.js';
import { DEFAULT_BARCODE_SETTINGS } from './barcodeSetting.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const findByCompanyId = async (companyId, client = null) => {
  const runner = client || getPool();
  const res = await runner.query(
    `SELECT bs.*, c.company_name, c.company_code,
       bt.template_name AS default_barcode_template_name,
       bt.template_code AS default_barcode_template_code,
       lt.template_name AS default_label_template_name,
       lt.template_code AS default_label_template_code,
       bp.printer_name AS default_printer_name
     FROM barcode_settings bs
     JOIN companies c ON c.id = bs.company_id
     LEFT JOIN barcode_templates bt ON bt.id = bs.default_barcode_template_id
     LEFT JOIN label_templates lt ON lt.id = bs.default_label_template_id
     LEFT JOIN barcode_printers bp ON bp.id = bs.default_printer_id
     WHERE bs.company_id = $1`,
    [companyId]
  );
  return res.rows[0] || null;
};

export const upsert = async (companyId, data = {}, actorId = null, client = null) => {
  const runner = client || getPool();
  const existing = await findByCompanyId(companyId, runner);
  const merged = {
    ...DEFAULT_BARCODE_SETTINGS,
    ...(existing || {}),
    ...data,
  };

  await runner.query(
    `INSERT INTO barcode_settings (
      company_id, enable_barcode_module, auto_generate_on_variant_create,
      allow_duplicate_barcode, enforce_single_primary_barcode,
      default_barcode_type, barcode_prefix, code_length,
      default_barcode_template_id, default_label_template_id,
      default_preset_id, default_print_target, printer_dpi,
      default_price_group, custom_business_name, default_qty_per_variant,
      pos_scan_sound_enabled, pos_auto_focus_scanner, pos_scan_enter_submit,
      show_price_on_label, show_variation_on_label, show_sku_on_label,
      show_qr_on_label, default_printer_id, local_print_service_url,
      prefer_direct_print, print_density, default_command_language, updated_by
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29
    )
    ON CONFLICT (company_id) DO UPDATE SET
      enable_barcode_module = EXCLUDED.enable_barcode_module,
      auto_generate_on_variant_create = EXCLUDED.auto_generate_on_variant_create,
      allow_duplicate_barcode = EXCLUDED.allow_duplicate_barcode,
      enforce_single_primary_barcode = EXCLUDED.enforce_single_primary_barcode,
      default_barcode_type = EXCLUDED.default_barcode_type,
      barcode_prefix = EXCLUDED.barcode_prefix,
      code_length = EXCLUDED.code_length,
      default_barcode_template_id = EXCLUDED.default_barcode_template_id,
      default_label_template_id = EXCLUDED.default_label_template_id,
      default_preset_id = EXCLUDED.default_preset_id,
      default_print_target = EXCLUDED.default_print_target,
      printer_dpi = EXCLUDED.printer_dpi,
      default_price_group = EXCLUDED.default_price_group,
      custom_business_name = EXCLUDED.custom_business_name,
      default_qty_per_variant = EXCLUDED.default_qty_per_variant,
      pos_scan_sound_enabled = EXCLUDED.pos_scan_sound_enabled,
      pos_auto_focus_scanner = EXCLUDED.pos_auto_focus_scanner,
      pos_scan_enter_submit = EXCLUDED.pos_scan_enter_submit,
      show_price_on_label = EXCLUDED.show_price_on_label,
      show_variation_on_label = EXCLUDED.show_variation_on_label,
      show_sku_on_label = EXCLUDED.show_sku_on_label,
      show_qr_on_label = EXCLUDED.show_qr_on_label,
      default_printer_id = EXCLUDED.default_printer_id,
      local_print_service_url = EXCLUDED.local_print_service_url,
      prefer_direct_print = EXCLUDED.prefer_direct_print,
      print_density = EXCLUDED.print_density,
      default_command_language = EXCLUDED.default_command_language,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()`,
    [
      companyId,
      Boolean(merged.enable_barcode_module),
      Boolean(merged.auto_generate_on_variant_create),
      Boolean(merged.allow_duplicate_barcode),
      Boolean(merged.enforce_single_primary_barcode),
      merged.default_barcode_type || 'INTERNAL',
      merged.barcode_prefix ?? '890',
      Number(merged.code_length) || 13,
      merged.default_barcode_template_id ? Number(merged.default_barcode_template_id) : null,
      merged.default_label_template_id ? Number(merged.default_label_template_id) : null,
      merged.default_preset_id || 'roll_50x25',
      merged.default_print_target || 'sheet',
      Number(merged.printer_dpi) || 203,
      merged.default_price_group || 'RETAIL',
      merged.custom_business_name || null,
      Number(merged.default_qty_per_variant) || 10,
      Boolean(merged.pos_scan_sound_enabled),
      Boolean(merged.pos_auto_focus_scanner),
      Boolean(merged.pos_scan_enter_submit),
      Boolean(merged.show_price_on_label),
      Boolean(merged.show_variation_on_label),
      Boolean(merged.show_sku_on_label),
      Boolean(merged.show_qr_on_label),
      merged.default_printer_id ? Number(merged.default_printer_id) : null,
      merged.local_print_service_url || 'http://127.0.0.1:17890',
      merged.prefer_direct_print !== false,
      Number(merged.print_density || 8),
      merged.default_command_language || 'AUTO',
      actorId || null,
    ]
  );

  return findByCompanyId(companyId, runner);
};
