import { getDatabasePool } from '../connection.js';
import { DEFAULT_PAYMENT_METHODS } from '../../modules/POS/paymentMethods/paymentMethod.types.js';

export const seedPOS = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for POS seeding');
  }

  const client = await pool.connect();

  let totalRegistersSeeded = 0;
  let totalSessionsSeeded = 0;
  let totalPaymentMethodsSeeded = 0;
  let totalSalesSeeded = 0;
  let totalReturnsSeeded = 0;
  let totalExchangesSeeded = 0;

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
        totalRegistersSeeded,
        totalSessionsSeeded,
        totalPaymentMethodsSeeded,
        totalSalesSeeded,
        totalReturnsSeeded,
        totalExchangesSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      const locRes = await client.query(
        `SELECT id FROM stock_locations WHERE company_id = $1 ORDER BY is_default DESC, id ASC LIMIT 1`,
        [cId]
      );
      const userRes = await client.query(
        `SELECT id FROM users WHERE company_id = $1 OR company_id IS NULL ORDER BY id ASC LIMIT 1`,
        [cId]
      );
      if (branchRes.rowCount === 0 || locRes.rowCount === 0 || userRes.rowCount === 0) continue;

      const branchId = Number(branchRes.rows[0].id);
      const stockLocationId = Number(locRes.rows[0].id);
      const cashierUserId = Number(userRes.rows[0].id);

      // 1. Seed Payment Methods (CASH, UPI, CARD, BANK, CREDIT)
      const methodIdByCode = new Map();
      for (const pm of DEFAULT_PAYMENT_METHODS) {
        const res = await client.query(
          `
            INSERT INTO payment_methods (
              company_id, method_code, method_name, method_type,
              requires_reference, is_active, display_order
            ) VALUES ($1, $2, $3, $4, $5, TRUE, $6)
            ON CONFLICT (company_id, method_code)
            DO UPDATE SET method_name = EXCLUDED.method_name, updated_at = NOW()
            RETURNING id
          `,
          [cId, pm.method_code, pm.method_name, pm.method_type, pm.requires_reference, pm.display_order]
        );
        methodIdByCode.set(pm.method_code, Number(res.rows[0].id));
        totalPaymentMethodsSeeded++;
      }

      // 2. Seed POS Registers (POS-01, POS-02)
      const registers = [
        { code: 'POS-01', name: 'Main Billing Counter', isDefault: true },
        { code: 'POS-02', name: 'Second Billing Counter', isDefault: false },
      ];
      const registerIdByCode = new Map();
      for (const reg of registers) {
        const res = await client.query(
          `
            INSERT INTO pos_registers (
              company_id, branch_id, register_code, register_name,
              stock_location_id, is_active, is_default, created_by, updated_by
            ) VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7, $7)
            ON CONFLICT (company_id, branch_id, register_code)
            DO UPDATE SET register_name = EXCLUDED.register_name, updated_at = NOW()
            RETURNING id
          `,
          [cId, branchId, reg.code, reg.name, stockLocationId, reg.isDefault, cashierUserId]
        );
        registerIdByCode.set(reg.code, Number(res.rows[0].id));
        totalRegistersSeeded++;
      }

      const pos01Id = registerIdByCode.get('POS-01');
      if (!pos01Id) continue;

      // 3. Seed Closed + Open POS Register Sessions
      await client.query(
        `
          INSERT INTO pos_register_sessions (
            company_id, branch_id, pos_register_id, session_number, cashier_user_id,
            opened_at, opening_cash, closed_at, expected_cash, actual_cash, cash_difference,
            status, opening_notes, closing_notes
          )
          VALUES (
            $1, $2, $3, 'SES-2026-0001', $4,
            NOW() - INTERVAL '1 day', 5000.00, NOW() - INTERVAL '12 hours',
            8000.00, 8000.00, 0.00,
            'closed', 'Morning shift opening float', 'Balanced shift close'
          )
          ON CONFLICT (company_id, branch_id, session_number) DO NOTHING
        `,
        [cId, branchId, pos01Id, cashierUserId]
      );
      totalSessionsSeeded++;

      await client.query(
        `
          INSERT INTO pos_register_sessions (
            company_id, branch_id, pos_register_id, session_number, cashier_user_id,
            opening_cash, expected_cash, status, opening_notes
          )
          VALUES (
            $1, $2, $3, 'SES-2026-0002', $4,
            5000.00, 5000.00, 'open', 'Active billing shift'
          )
          ON CONFLICT DO NOTHING
        `,
        [cId, branchId, pos01Id, cashierUserId]
      );
      const sesRes = await client.query(
        `SELECT id FROM pos_register_sessions WHERE company_id = $1 AND branch_id = $2 AND session_number = 'SES-2026-0002'`,
        [cId, branchId]
      );
      const openSessionId = sesRes.rows[0]?.id ? Number(sesRes.rows[0].id) : null;
      if (openSessionId) totalSessionsSeeded++;

      // 4. Lookup Variants & Customers for Sample Bills, Returns & Exchange
      const variantRes = await client.query(
        `
          SELECT pv.id AS variant_id, pv.product_id, pv.variant_name,
                 p.product_name, p.default_unit_id,
                 (SELECT sku FROM product_variant_items WHERE variant_id = pv.id LIMIT 1) AS sku
          FROM product_variants pv
          JOIN products p ON pv.product_id = p.id
          WHERE pv.company_id = $1
          ORDER BY pv.id ASC
          LIMIT 2
        `,
        [cId]
      );
      if (variantRes.rowCount === 0) continue;

      const v1 = variantRes.rows[0];
      const v2 = variantRes.rows[1] || v1;

      const custRes = await client.query(
        `SELECT id, display_name, phone FROM customers WHERE company_id = $1 ORDER BY id ASC LIMIT 2`,
        [cId]
      );
      const cust1 = custRes.rows[0] || null;
      const cust2 = custRes.rows[1] || cust1;

      const cashId = methodIdByCode.get('CASH');
      const upiId = methodIdByCode.get('UPI');
      if (!cashId || !upiId) continue;

      // 4A. Sample Sale 1 (SALE-2026-0001: ₹2,100 split Cash 1000 + UPI 1100)
      const s1Check = await client.query(
        `SELECT id FROM sales WHERE company_id = $1 AND branch_id = $2 AND sale_number = 'SALE-2026-0001'`,
        [cId, branchId]
      );
      let sale1Id = s1Check.rows[0]?.id ? Number(s1Check.rows[0].id) : null;
      let sale1Item1Id = null;
      if (!sale1Id) {
        const s1Res = await client.query(
          `
            INSERT INTO sales (
              company_id, branch_id, pos_register_id, pos_session_id, stock_location_id, customer_id,
              sale_number, invoice_number, sale_type, status,
              customer_name_snapshot, customer_phone_snapshot,
              item_count, total_quantity, subtotal, item_discount_amount, bill_discount_amount,
              taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount,
              round_off, grand_total, paid_amount, due_amount, notes, created_by, posted_by, posted_at
            )
            VALUES (
              $1, $2, $3, $4, $5, $6,
              'SALE-2026-0001', 'INV-2026-0001', 'pos', 'partially_returned',
              $7, $8,
              1, 2.000, 2000.00, 0, 0,
              2000.00, 50.00, 50.00, 0, 0,
              0, 2100.00, 2100.00, 0, 'Sample split-payment POS sale', $9, $9, NOW()
            )
            RETURNING id
          `,
          [
            cId,
            branchId,
            pos01Id,
            openSessionId,
            stockLocationId,
            cust1?.id ?? null,
            cust1?.display_name ?? 'Customer 1',
            cust1?.phone ?? null,
            cashierUserId,
          ]
        );
        sale1Id = Number(s1Res.rows[0].id);

        const si1 = await client.query(
          `
            INSERT INTO sales_items (
              company_id, sale_id, product_id, variant_id, unit_id,
              sku_snapshot, product_name_snapshot, variant_name_snapshot,
              quantity, unit_price, unit_cost, gross_amount, discount_amount,
              taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount,
              igst_rate, igst_amount, line_total
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 2.000, 1000.00, 500.00, 2000.00, 0, 2000.00, 2.5, 50.00, 2.5, 50.00, 0, 0, 2100.00)
            RETURNING id
          `,
          [cId, sale1Id, v1.product_id, v1.variant_id, v1.default_unit_id, v1.sku, v1.product_name, v1.variant_name]
        );
        sale1Item1Id = Number(si1.rows[0].id);

        await client.query(
          `
            INSERT INTO sales_payments (
              company_id, branch_id, sale_id, pos_session_id, payment_method_id,
              payment_number, amount, reference_number, status, created_by
            )
            VALUES
              ($1, $2, $3, $4, $5, 'SPAY-2026-0001', 1000.00, NULL, 'posted', $7),
              ($1, $2, $3, $4, $6, 'SPAY-2026-0002', 1100.00, 'UPI-REF-1001', 'posted', $7)
            ON CONFLICT (company_id, payment_number) DO NOTHING
          `,
          [cId, branchId, sale1Id, openSessionId, cashId, upiId, cashierUserId]
        );
        totalSalesSeeded++;
      }

      // 4B. Sample Sale 2 (SALE-2026-0002: ₹3,000 paid 2000, due 1000)
      const s2Check = await client.query(
        `SELECT id FROM sales WHERE company_id = $1 AND branch_id = $2 AND sale_number = 'SALE-2026-0002'`,
        [cId, branchId]
      );
      let sale2Id = s2Check.rows[0]?.id ? Number(s2Check.rows[0].id) : null;
      let sale2Item1Id = null;
      if (!sale2Id) {
        const s2Res = await client.query(
          `
            INSERT INTO sales (
              company_id, branch_id, pos_register_id, pos_session_id, stock_location_id, customer_id,
              sale_number, invoice_number, sale_type, status,
              customer_name_snapshot, customer_phone_snapshot,
              item_count, total_quantity, subtotal, item_discount_amount, bill_discount_amount,
              taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount,
              round_off, grand_total, paid_amount, due_amount, notes, created_by, posted_by, posted_at
            )
            VALUES (
              $1, $2, $3, $4, $5, $6,
              'SALE-2026-0002', 'INV-2026-0002', 'pos', 'returned',
              $7, $8,
              1, 1.000, 2857.14, 0, 0,
              2857.14, 71.43, 71.43, 0, 0,
              0, 3000.00, 2000.00, 1000.00, 'Sample partial due POS sale', $9, $9, NOW()
            )
            RETURNING id
          `,
          [
            cId,
            branchId,
            pos01Id,
            openSessionId,
            stockLocationId,
            cust2?.id ?? null,
            cust2?.display_name ?? 'Customer 2',
            cust2?.phone ?? null,
            cashierUserId,
          ]
        );
        sale2Id = Number(s2Res.rows[0].id);

        const si2 = await client.query(
          `
            INSERT INTO sales_items (
              company_id, sale_id, product_id, variant_id, unit_id,
              sku_snapshot, product_name_snapshot, variant_name_snapshot,
              quantity, unit_price, unit_cost, gross_amount, discount_amount,
              taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount,
              igst_rate, igst_amount, line_total
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1.000, 2857.14, 1500.00, 2857.14, 0, 2857.14, 2.5, 71.43, 2.5, 71.43, 0, 0, 3000.00)
            RETURNING id
          `,
          [cId, sale2Id, v2.product_id, v2.variant_id, v2.default_unit_id, v2.sku, v2.product_name, v2.variant_name]
        );
        sale2Item1Id = Number(si2.rows[0].id);

        await client.query(
          `
            INSERT INTO sales_payments (
              company_id, branch_id, sale_id, pos_session_id, payment_method_id,
              payment_number, amount, reference_number, status, created_by
            )
            VALUES
              ($1, $2, $3, $4, $5, 'SPAY-2026-0003', 1000.00, NULL, 'posted', $7),
              ($1, $2, $3, $4, $6, 'SPAY-2026-0004', 1000.00, 'UPI-REF-1002', 'posted', $7)
            ON CONFLICT (company_id, payment_number) DO NOTHING
          `,
          [cId, branchId, sale2Id, openSessionId, cashId, upiId, cashierUserId]
        );
        totalSalesSeeded++;
      }

      // 4C. Sample Held Bill (SALE-2026-0003: Walk-in held bill ₹1,500)
      const s3Check = await client.query(
        `SELECT id FROM sales WHERE company_id = $1 AND branch_id = $2 AND sale_number = 'SALE-2026-0003'`,
        [cId, branchId]
      );
      if (s3Check.rowCount === 0) {
        const s3Res = await client.query(
          `
            INSERT INTO sales (
              company_id, branch_id, pos_register_id, pos_session_id, stock_location_id, customer_id,
              sale_number, invoice_number, sale_type, status,
              customer_name_snapshot, item_count, total_quantity, subtotal,
              taxable_amount, cgst_amount, sgst_amount, grand_total, paid_amount, due_amount,
              notes, created_by
            )
            VALUES (
              $1, $2, $3, $4, $5, NULL,
              'SALE-2026-0003', NULL, 'pos', 'held',
              'Walk-in Customer', 1, 1.000, 1428.57,
              1428.57, 35.72, 35.71, 1500.00, 0, 0,
              'Held bill waiting for customer counter return', $6
            )
            RETURNING id
          `,
          [cId, branchId, pos01Id, openSessionId, stockLocationId, cashierUserId]
        );
        await client.query(
          `
            INSERT INTO sales_items (
              company_id, sale_id, product_id, variant_id, unit_id,
              sku_snapshot, product_name_snapshot, variant_name_snapshot,
              quantity, unit_price, unit_cost, gross_amount, discount_amount,
              taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount,
              igst_rate, igst_amount, line_total
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1.000, 1428.57, 700.00, 1428.57, 0, 1428.57, 2.5, 35.72, 2.5, 35.71, 0, 0, 1500.00)
          `,
          [cId, s3Res.rows[0].id, v1.product_id, v1.variant_id, v1.default_unit_id, v1.sku, v1.product_name, v1.variant_name]
        );
        totalSalesSeeded++;
      }

      // 4D. Sample Replacement Sale for Exchange (SALE-2026-0004: ₹3,500)
      const s4Check = await client.query(
        `SELECT id FROM sales WHERE company_id = $1 AND branch_id = $2 AND sale_number = 'SALE-2026-0004'`,
        [cId, branchId]
      );
      let sale4Id = s4Check.rows[0]?.id ? Number(s4Check.rows[0].id) : null;
      let sale4Item1Id = null;
      if (!sale4Id) {
        const s4Res = await client.query(
          `
            INSERT INTO sales (
              company_id, branch_id, pos_register_id, pos_session_id, stock_location_id, customer_id,
              sale_number, invoice_number, sale_type, status,
              customer_name_snapshot, customer_phone_snapshot,
              item_count, total_quantity, subtotal, taxable_amount,
              cgst_amount, sgst_amount, grand_total, paid_amount, due_amount,
              notes, created_by, posted_by, posted_at
            )
            VALUES (
              $1, $2, $3, $4, $5, $6,
              'SALE-2026-0004', 'INV-2026-0004', 'pos', 'posted',
              $7, $8,
              1, 1.000, 3333.33, 3333.33,
              83.34, 83.33, 3500.00, 500.00, 0,
              'Replacement sale against SRET-2026-0002 (₹500 paid extra)', $9, $9, NOW()
            )
            RETURNING id
          `,
          [
            cId,
            branchId,
            pos01Id,
            openSessionId,
            stockLocationId,
            cust2?.id ?? null,
            cust2?.display_name ?? 'Customer 2',
            cust2?.phone ?? null,
            cashierUserId,
          ]
        );
        sale4Id = Number(s4Res.rows[0].id);

        const si4 = await client.query(
          `
            INSERT INTO sales_items (
              company_id, sale_id, product_id, variant_id, unit_id,
              sku_snapshot, product_name_snapshot, variant_name_snapshot,
              quantity, unit_price, unit_cost, gross_amount, discount_amount,
              taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount,
              igst_rate, igst_amount, line_total
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1.000, 3333.33, 1800.00, 3333.33, 0, 3333.33, 2.5, 83.34, 2.5, 83.33, 0, 0, 3500.00)
            RETURNING id
          `,
          [cId, sale4Id, v2.product_id, v2.variant_id, v2.default_unit_id, v2.sku, v2.product_name, v2.variant_name]
        );
        sale4Item1Id = Number(si4.rows[0].id);

        await client.query(
          `
            INSERT INTO sales_payments (
              company_id, branch_id, sale_id, pos_session_id, payment_method_id,
              payment_number, amount, reference_number, status, created_by
            )
            VALUES ($1, $2, $3, $4, $5, 'SPAY-2026-0005', 500.00, NULL, 'posted', $6)
            ON CONFLICT (company_id, payment_number) DO NOTHING
          `,
          [cId, branchId, sale4Id, openSessionId, cashId, cashierUserId]
        );
        totalSalesSeeded++;
      }

      // 5. Seed Sales Returns & Refunds (SRET-2026-0001 + SRET-2026-0002)
      if (sale1Id && sale1Item1Id) {
        const sr1Check = await client.query(
          `SELECT id FROM sales_returns WHERE company_id = $1 AND branch_id = $2 AND return_number = 'SRET-2026-0001'`,
          [cId, branchId]
        );
        if (sr1Check.rowCount === 0) {
          const sr1Res = await client.query(
            `
              INSERT INTO sales_returns (
                company_id, branch_id, original_sale_id, customer_id, stock_location_id,
                return_number, return_reason, settlement_type, status,
                subtotal, discount_amount, tax_amount, grand_total, notes, created_by, posted_by, posted_at
              )
              VALUES (
                $1, $2, $3, $4, $5,
                'SRET-2026-0001', 'wrong_size', 'refund', 'posted',
                1000.00, 0, 50.00, 1050.00, 'Partial return refunded via UPI', $6, $6, NOW()
              )
              RETURNING id
            `,
            [cId, branchId, sale1Id, cust1?.id ?? null, stockLocationId, cashierUserId]
          );
          const ret1Id = Number(sr1Res.rows[0].id);
          await client.query(
            `
              INSERT INTO sales_return_items (
                company_id, sales_return_id, original_sale_item_id, product_id, variant_id,
                sku_snapshot, product_name_snapshot, return_quantity,
                unit_price, discount_amount, taxable_amount, tax_amount, line_total, stock_disposition
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, 1.000, 1000.00, 0, 1000.00, 50.00, 1050.00, 'resalable')
            `,
            [cId, ret1Id, sale1Item1Id, v1.product_id, v1.variant_id, v1.sku, v1.product_name]
          );
          await client.query(
            `
              INSERT INTO sales_return_refunds (
                company_id, branch_id, sales_return_id, payment_method_id,
                refund_number, refund_amount, reference_number, status, created_by
              )
              VALUES ($1, $2, $3, $4, 'SRF-2026-0001', 1050.00, 'REFUND-UPI-001', 'posted', $5)
              ON CONFLICT (company_id, refund_number) DO NOTHING
            `,
            [cId, branchId, ret1Id, upiId, cashierUserId]
          );
          totalReturnsSeeded++;
        }
      }

      if (sale2Id && sale2Item1Id && sale4Id && sale4Item1Id) {
        const sr2Check = await client.query(
          `SELECT id FROM sales_returns WHERE company_id = $1 AND branch_id = $2 AND return_number = 'SRET-2026-0002'`,
          [cId, branchId]
        );
        let ret2Id = sr2Check.rows[0]?.id ? Number(sr2Check.rows[0].id) : null;
        let ret2ItemId = null;
        if (!ret2Id) {
          const sr2Res = await client.query(
            `
              INSERT INTO sales_returns (
                company_id, branch_id, original_sale_id, customer_id, stock_location_id,
                return_number, return_reason, settlement_type, status,
                subtotal, discount_amount, tax_amount, grand_total, notes, created_by, posted_by, posted_at
              )
              VALUES (
                $1, $2, $3, $4, $5,
                'SRET-2026-0002', 'wrong_size', 'exchange', 'posted',
                2857.14, 0, 142.86, 3000.00, 'Returned for ₹3,500 saree exchange', $6, $6, NOW()
              )
              RETURNING id
            `,
            [cId, branchId, sale2Id, cust2?.id ?? null, stockLocationId, cashierUserId]
          );
          ret2Id = Number(sr2Res.rows[0].id);

          const sri2 = await client.query(
            `
              INSERT INTO sales_return_items (
                company_id, sales_return_id, original_sale_item_id, product_id, variant_id,
                sku_snapshot, product_name_snapshot, return_quantity,
                unit_price, discount_amount, taxable_amount, tax_amount, line_total, stock_disposition
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, 1.000, 2857.14, 0, 2857.14, 142.86, 3000.00, 'resalable')
              RETURNING id
            `,
            [cId, ret2Id, sale2Item1Id, v2.product_id, v2.variant_id, v2.sku, v2.product_name]
          );
          ret2ItemId = Number(sri2.rows[0].id);
          totalReturnsSeeded++;
        }

        // 6. Seed Sales Exchange (EXC-2026-0001)
        if (ret2Id && ret2ItemId) {
          const exCheck = await client.query(
            `SELECT id FROM sales_exchanges WHERE company_id = $1 AND branch_id = $2 AND exchange_number = 'EXC-2026-0001'`,
            [cId, branchId]
          );
          if (exCheck.rowCount === 0) {
            const exRes = await client.query(
              `
                INSERT INTO sales_exchanges (
                  company_id, branch_id, exchange_number, sales_return_id, replacement_sale_id,
                  returned_amount, replacement_amount, status, notes, created_by, posted_by, posted_at
                )
                VALUES (
                  $1, $2, 'EXC-2026-0001', $3, $4,
                  3000.00, 3500.00, 'posted', 'Customer upgrades ₹3,000 saree to ₹3,500 saree (+₹500)', $5, $5, NOW()
                )
                RETURNING id
              `,
              [cId, branchId, ret2Id, sale4Id, cashierUserId]
            );
            await client.query(
              `
                INSERT INTO sales_exchange_items (
                  company_id, sales_exchange_id, sales_return_item_id, replacement_sale_item_id,
                  returned_quantity, replacement_quantity
                )
                VALUES ($1, $2, $3, $4, 1.000, 1.000)
              `,
              [cId, exRes.rows[0].id, ret2ItemId, sale4Item1Id]
            );
            totalExchangesSeeded++;
          }
        }
      }
    }

    await client.query('COMMIT');
    console.log(
      `\n🎉 [SEEDER:POS] Completed (${totalRegistersSeeded} registers, ${totalPaymentMethodsSeeded} payment methods, ${totalSalesSeeded} sales, ${totalExchangesSeeded} exchanges)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalRegistersSeeded,
      totalSessionsSeeded,
      totalPaymentMethodsSeeded,
      totalSalesSeeded,
      totalReturnsSeeded,
      totalExchangesSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding POS management:', err.message);
    throw err;
  } finally {
    client.release();
  }
};
