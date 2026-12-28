import { getDatabasePool } from '../connection.js';
import { DEFAULT_BARCODE_TEMPLATES } from '../../modules/barcodeTemplates/barcodeTemplate.types.js';
import { DEFAULT_LABEL_TEMPLATES } from '../../modules/labelTemplates/labelTemplate.types.js';
import { DEFAULT_BARCODE_SETTINGS } from '../../modules/barcodeSettings/barcodeSetting.types.js';

export const seedBarcodeModule = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for Barcode seeding');
  }

  const client = await pool.connect();

  let totalBarcodeTemplatesSeeded = 0;
  let totalLabelTemplatesSeeded = 0;
  let totalSettingsSeeded = 0;
  let totalPrintJobsSeeded = 0;

  try {
    await client.query('BEGIN');

    const companiesRes = companyId
      ? await client.query('SELECT id, company_name FROM companies WHERE id = $1', [companyId])
      : await client.query('SELECT id, company_name FROM companies ORDER BY id ASC');
    const targetCompanies = companiesRes.rows;

    if (targetCompanies.length === 0) {
      await client.query('COMMIT');
      return {
        totalCompanies: 0,
        totalBarcodeTemplatesSeeded,
        totalLabelTemplatesSeeded,
        totalSettingsSeeded,
        totalPrintJobsSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);
      const userRes = await client.query(
        `SELECT u.id, u.username,
                COALESCE(
                  NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''),
                  u.username
                ) AS actor_name
         FROM users u
         LEFT JOIN employees e ON e.id = u.employee_id
         WHERE u.company_id = $1 OR u.company_id IS NULL
         ORDER BY u.id ASC
         LIMIT 1`,
        [cId]
      );
      const actorId = userRes.rows[0]?.id ? Number(userRes.rows[0].id) : null;
      const actorName = userRes.rows[0]?.actor_name || userRes.rows[0]?.username || 'Pooja Admin';

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      const branchId = branchRes.rows[0]?.id ? Number(branchRes.rows[0].id) : null;

      // 1. Seed Barcode Symbology Templates
      let defaultBcTplId = null;
      const existingBcRes = await client.query(
        `SELECT id, template_code, is_default FROM barcode_templates WHERE company_id = $1`,
        [cId]
      );
      const bcMap = new Map(existingBcRes.rows.map((r) => [r.template_code, r]));
      const hasDefaultBc = existingBcRes.rows.some((r) => r.is_default);

      for (const tpl of DEFAULT_BARCODE_TEMPLATES) {
        const existing = bcMap.get(tpl.template_code);
        if (existing) {
          if (existing.is_default || tpl.is_default) defaultBcTplId = Number(existing.id);
          continue;
        }
        const inserted = await client.query(
          `INSERT INTO barcode_templates (
            company_id, template_code, template_name, barcode_type, prefix, code_length,
            padding_char, separator, include_check_digit, bar_width_px, bar_height_px,
            font_size_px, quiet_zone_px, show_human_readable, text_align,
            foreground_color, background_color, description, is_default, is_active, created_by
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,TRUE,$20
          ) RETURNING id`,
          [
            cId,
            tpl.template_code,
            tpl.template_name,
            tpl.barcode_type,
            tpl.prefix,
            tpl.code_length,
            tpl.padding_char,
            tpl.separator,
            tpl.include_check_digit,
            tpl.bar_width_px,
            tpl.bar_height_px,
            tpl.font_size_px,
            tpl.quiet_zone_px,
            tpl.show_human_readable,
            tpl.text_align,
            tpl.foreground_color,
            tpl.background_color,
            tpl.description,
            tpl.is_default && !hasDefaultBc,
            actorId,
          ]
        );
        if (tpl.is_default) defaultBcTplId = Number(inserted.rows[0].id);
        totalBarcodeTemplatesSeeded++;
      }

      // 2. Seed Label Templates
      let defaultLblTplId = null;
      let secondLblTplId = null;
      const existingLblRes = await client.query(
        `SELECT id, template_code, is_default FROM label_templates WHERE company_id = $1`,
        [cId]
      );
      const lblMap = new Map(existingLblRes.rows.map((r) => [r.template_code, r]));
      const hasDefaultLbl = existingLblRes.rows.some((r) => r.is_default);

      for (const tpl of DEFAULT_LABEL_TEMPLATES) {
        const existing = lblMap.get(tpl.template_code);
        if (existing) {
          if (tpl.template_code === 'LBL-50X25-STD') defaultLblTplId = Number(existing.id);
          if (tpl.template_code === 'LBL-50X30-GARMENT') secondLblTplId = Number(existing.id);
          continue;
        }
        const inserted = await client.query(
          `INSERT INTO label_templates (
            company_id, template_code, template_name, category, preset_id, print_target,
            label_width_mm, label_height_mm, cols, rows, gap_mm, page_margin_mm, price_group,
            show_business_image, business_image_size, image_source, show_barcode, barcode_height,
            show_qr_code, qr_size, show_product_name, product_name_size, show_sku, sku_size,
            show_variation, variation_size, show_price, price_size, show_business_name,
            business_name_size, custom_business_name, show_packing_date, packing_date_size,
            show_label_border, is_recommended, is_first_choice, is_default, is_active, notes, created_by
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
            $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,TRUE,$38,$39
          ) RETURNING id`,
          [
            cId,
            tpl.template_code,
            tpl.template_name,
            tpl.category,
            tpl.preset_id,
            tpl.print_target,
            tpl.label_width_mm,
            tpl.label_height_mm,
            tpl.cols,
            tpl.rows,
            tpl.gap_mm,
            tpl.page_margin_mm,
            tpl.price_group,
            tpl.show_business_image,
            tpl.business_image_size,
            tpl.image_source,
            tpl.show_barcode,
            tpl.barcode_height,
            tpl.show_qr_code,
            tpl.qr_size,
            tpl.show_product_name,
            tpl.product_name_size,
            tpl.show_sku,
            tpl.sku_size,
            tpl.show_variation,
            tpl.variation_size,
            tpl.show_price,
            tpl.price_size,
            tpl.show_business_name,
            tpl.business_name_size,
            tpl.custom_business_name,
            tpl.show_packing_date,
            tpl.packing_date_size,
            tpl.show_label_border,
            tpl.is_recommended,
            tpl.is_first_choice,
            tpl.is_default && !hasDefaultLbl,
            tpl.notes,
            actorId,
          ]
        );
        const insertedId = Number(inserted.rows[0].id);
        if (tpl.template_code === 'LBL-50X25-STD') defaultLblTplId = insertedId;
        if (tpl.template_code === 'LBL-50X30-GARMENT') secondLblTplId = insertedId;
        totalLabelTemplatesSeeded++;
      }

      // 3. Seed Barcode Settings per Company
      const setRes = await client.query(
        `SELECT id FROM barcode_settings WHERE company_id = $1`,
        [cId]
      );
      if (setRes.rowCount === 0) {
        await client.query(
          `INSERT INTO barcode_settings (
            company_id, enable_barcode_module, auto_generate_on_variant_create,
            allow_duplicate_barcode, enforce_single_primary_barcode,
            default_barcode_type, barcode_prefix, code_length,
            default_barcode_template_id, default_label_template_id,
            default_preset_id, default_print_target, printer_dpi,
            default_price_group, custom_business_name, default_qty_per_variant,
            pos_scan_sound_enabled, pos_auto_focus_scanner, pos_scan_enter_submit,
            show_price_on_label, show_variation_on_label, show_sku_on_label, show_qr_on_label,
            updated_by
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
          )`,
          [
            cId,
            DEFAULT_BARCODE_SETTINGS.enable_barcode_module,
            DEFAULT_BARCODE_SETTINGS.auto_generate_on_variant_create,
            DEFAULT_BARCODE_SETTINGS.allow_duplicate_barcode,
            DEFAULT_BARCODE_SETTINGS.enforce_single_primary_barcode,
            DEFAULT_BARCODE_SETTINGS.default_barcode_type,
            DEFAULT_BARCODE_SETTINGS.barcode_prefix,
            DEFAULT_BARCODE_SETTINGS.code_length,
            defaultBcTplId,
            defaultLblTplId,
            DEFAULT_BARCODE_SETTINGS.default_preset_id,
            DEFAULT_BARCODE_SETTINGS.default_print_target,
            DEFAULT_BARCODE_SETTINGS.printer_dpi,
            DEFAULT_BARCODE_SETTINGS.default_price_group,
            company.company_name?.replace(/\s*,?\s*\b(?:private\s+limited|pvt\.?\s*ltd\.?)\b/i, '').trim() || null,
            DEFAULT_BARCODE_SETTINGS.default_qty_per_variant,
            DEFAULT_BARCODE_SETTINGS.pos_scan_sound_enabled,
            DEFAULT_BARCODE_SETTINGS.pos_auto_focus_scanner,
            DEFAULT_BARCODE_SETTINGS.pos_scan_enter_submit,
            DEFAULT_BARCODE_SETTINGS.show_price_on_label,
            DEFAULT_BARCODE_SETTINGS.show_variation_on_label,
            DEFAULT_BARCODE_SETTINGS.show_sku_on_label,
            DEFAULT_BARCODE_SETTINGS.show_qr_on_label,
            actorId,
          ]
        );
        totalSettingsSeeded++;
      }

      // 4. Seed Sample Print History Jobs if none exist yet for company
      const jobsCount = await client.query(
        `SELECT COUNT(*)::INT AS c FROM barcode_print_jobs WHERE company_id = $1`,
        [cId]
      );
      if (Number(jobsCount.rows[0]?.c || 0) === 0) {
        const sampleVariantsRes = await client.query(
          `SELECT
             pb.product_id, pb.variant_id, pb.barcode, pb.barcode_type,
             p.product_name, pv.variant_name,
             COALESCE(pvi.sku, pv.variant_code) AS sku,
             (SELECT selling_price FROM product_prices pp WHERE pp.variant_id = pb.variant_id AND pp.is_active = TRUE ORDER BY pp.id DESC LIMIT 1) AS retail_price,
             (SELECT mrp FROM product_prices pp WHERE pp.variant_id = pb.variant_id AND pp.is_active = TRUE ORDER BY pp.id DESC LIMIT 1) AS mrp
           FROM product_barcodes pb
           JOIN products p ON p.id = pb.product_id
           JOIN product_variants pv ON pv.id = pb.variant_id
           LEFT JOIN product_variant_items pvi ON pvi.id = pb.variant_item_id
           WHERE pb.company_id = $1 AND pb.is_active = TRUE
           ORDER BY pb.id ASC
           LIMIT 5`,
          [cId]
        );

        if (sampleVariantsRes.rowCount > 0) {
          const rows = sampleVariantsRes.rows;
          const batch1 = rows.slice(0, 3);
          const batch2 = rows.slice(0, Math.min(2, rows.length));
          const year = new Date().getUTCFullYear();

          const batches = [
            {
              jobNumber: `PRT-${year}-0001`,
              labelTemplateId: defaultLblTplId,
              presetId: 'roll_50x25',
              templateName: '50 × 25 mm — Barcode + Price',
              printTarget: 'sheet',
              paperSize: '50 × 25 mm',
              items: batch1.map((r) => ({ ...r, qty: 20 })),
              daysAgo: 2,
              notes: 'New festive saree arrival counter tagging',
            },
            {
              jobNumber: `PRT-${year}-0002`,
              labelTemplateId: secondLblTplId || defaultLblTplId,
              presetId: 'roll_50x30',
              templateName: '50 × 30 mm — Garment Tag',
              printTarget: 'roll',
              paperSize: '50 × 30 mm',
              items: batch2.map((r) => ({ ...r, qty: 15 })),
              daysAgo: 0,
              notes: 'Direct thermal roll rack replenishment',
            },
          ];

          for (const b of batches) {
            const totalLabels = b.items.reduce((s, it) => s + it.qty, 0);
            const insertedJob = await client.query(
              `INSERT INTO barcode_print_jobs (
                company_id, branch_id, job_number, label_template_id, preset_id, template_name,
                print_target, paper_size_label, total_products, total_labels, total_sheets,
                price_group, business_name_snapshot, config_snapshot, status, notes,
                printed_by, printed_by_name, printed_at
              ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'RETAIL',$12,$13,'completed',$14,$15,$16,NOW() - ($17 || ' days')::INTERVAL
              ) RETURNING id`,
              [
                cId,
                branchId,
                b.jobNumber,
                b.labelTemplateId,
                b.presetId,
                b.templateName,
                b.printTarget,
                b.paperSize,
                b.items.length,
                totalLabels,
                b.printTarget === 'roll' ? totalLabels : Math.ceil(totalLabels / 30),
                company.company_name || 'Pooja Fashion Shop',
                JSON.stringify({ presetId: b.presetId, printTarget: b.printTarget, priceGroup: 'RETAIL' }),
                b.notes,
                actorId,
                actorName,
                String(b.daysAgo),
              ]
            );
            const jId = insertedJob.rows[0].id;
            for (const it of b.items) {
              await client.query(
                `INSERT INTO barcode_print_job_items (
                  print_job_id, product_id, variant_id, product_name_snapshot,
                  variant_name_snapshot, sku_snapshot, barcode_snapshot,
                  barcode_type_snapshot, quantity, price_group,
                  unit_price_snapshot, mrp_snapshot
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'RETAIL',$10,$11)`,
                [
                  jId,
                  it.product_id,
                  it.variant_id,
                  it.product_name,
                  it.variant_name,
                  it.sku,
                  it.barcode,
                  it.barcode_type || 'INTERNAL',
                  it.qty,
                  it.retail_price ?? null,
                  it.mrp ?? null,
                ]
              );
            }
            totalPrintJobsSeeded++;
          }
        }
      }
    }

    await client.query('COMMIT');
    return {
      totalCompanies: targetCompanies.length,
      totalBarcodeTemplatesSeeded,
      totalLabelTemplatesSeeded,
      totalSettingsSeeded,
      totalPrintJobsSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
