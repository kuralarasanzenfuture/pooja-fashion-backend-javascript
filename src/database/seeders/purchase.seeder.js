import { getDatabasePool } from '../connection.js';

export const seedPurchases = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for purchase seeding');
  }

  const client = await pool.connect();

  let totalOrdersSeeded = 0;
  let totalReceiptsSeeded = 0;
  let totalInvoicesSeeded = 0;
  let totalPaymentsSeeded = 0;
  let totalAllocationsSeeded = 0;
  let totalReturnsSeeded = 0;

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
        totalOrdersSeeded,
        totalReceiptsSeeded,
        totalInvoicesSeeded,
        totalPaymentsSeeded,
        totalAllocationsSeeded,
        totalReturnsSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      const supplierRes = await client.query(
        `SELECT id FROM suppliers WHERE company_id = $1 AND status = 'active' ORDER BY id ASC LIMIT 1`,
        [cId]
      );
      const locRes = await client.query(
        `SELECT id FROM stock_locations WHERE company_id = $1 AND is_active = TRUE ORDER BY is_default DESC, id ASC LIMIT 1`,
        [cId]
      );
      const varRes = await client.query(
        `
          SELECT pv.id AS variant_id, pv.product_id, COALESCE(pv.variant_name, '') AS variant_name,
                 COALESCE(pv.variant_code, p.product_code) AS sku,
                 p.product_name, p.default_unit_id AS unit_id
          FROM product_variants pv
          JOIN products p ON pv.product_id = p.id
          WHERE pv.company_id = $1 AND pv.is_active = TRUE
          ORDER BY pv.id ASC
          LIMIT 1
        `,
        [cId]
      );

      if (
        branchRes.rowCount === 0 ||
        supplierRes.rowCount === 0 ||
        locRes.rowCount === 0 ||
        varRes.rowCount === 0
      ) {
        continue;
      }

      const branchId = Number(branchRes.rows[0].id);
      const supplierId = Number(supplierRes.rows[0].id);
      const stockLocId = Number(locRes.rows[0].id);
      const v = varRes.rows[0];

      // 1. Seed PO-00001
      const existingPo = await client.query(
        'SELECT id FROM purchase_orders WHERE company_id = $1 AND branch_id = $2 AND order_no = $3',
        [cId, branchId, 'PO-00001']
      );
      let poId;
      let poItemId;
      if (existingPo.rowCount === 0) {
        const poRes = await client.query(
          `
            INSERT INTO purchase_orders (
              company_id, branch_id, supplier_id, order_no,
              order_status, subtotal, discount_amount, tax_amount, grand_total, notes
            ) VALUES ($1, $2, $3, 'PO-00001', 'completed', 9000.00, 0, 450.00, 9450.00, 'Seeded initial PO')
            RETURNING id
          `,
          [cId, branchId, supplierId]
        );
        poId = Number(poRes.rows[0].id);
        const poiRes = await client.query(
          `
            INSERT INTO purchase_order_items (
              company_id, purchase_order_id, product_id, variant_id, unit_id,
              sku, product_name, variant_name,
              ordered_quantity, received_quantity, unit_cost, tax_rate, tax_amount, line_total
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 20, 20, 450, 5, 450, 9450)
            RETURNING id
          `,
          [cId, poId, v.product_id, v.variant_id, v.unit_id, v.sku, v.product_name, v.variant_name]
        );
        poItemId = Number(poiRes.rows[0].id);
        totalOrdersSeeded++;
      } else {
        poId = Number(existingPo.rows[0].id);
        const poiRes = await client.query(
          'SELECT id FROM purchase_order_items WHERE company_id = $1 AND purchase_order_id = $2 LIMIT 1',
          [cId, poId]
        );
        poItemId = poiRes.rows[0]?.id ? Number(poiRes.rows[0].id) : null;
      }

      // 2. Seed GRN-00001
      const existingGrn = await client.query(
        'SELECT id FROM goods_receipts WHERE company_id = $1 AND branch_id = $2 AND grn_number = $3',
        [cId, branchId, 'GRN-00001']
      );
      let grnId;
      let grnItemId;
      if (existingGrn.rowCount === 0) {
        const grnRes = await client.query(
          `
            INSERT INTO goods_receipts (
              company_id, branch_id, supplier_id, purchase_order_id, stock_location_id,
              grn_number, status, notes
            ) VALUES ($1, $2, $3, $4, $5, 'GRN-00001', 'posted', 'Seeded GRN for PO-00001')
            RETURNING id
          `,
          [cId, branchId, supplierId, poId, stockLocId]
        );
        grnId = Number(grnRes.rows[0].id);
        const griRes = await client.query(
          `
            INSERT INTO goods_receipt_items (
              company_id, goods_receipt_id, purchase_order_item_id,
              product_id, variant_id, unit_id,
              received_quantity, accepted_quantity, rejected_quantity, unit_cost
            ) VALUES ($1, $2, $3, $4, $5, $6, 20, 20, 0, 450)
            RETURNING id
          `,
          [cId, grnId, poItemId, v.product_id, v.variant_id, v.unit_id]
        );
        grnItemId = Number(griRes.rows[0].id);
        totalReceiptsSeeded++;
      } else {
        grnId = Number(existingGrn.rows[0].id);
        const griRes = await client.query(
          'SELECT id FROM goods_receipt_items WHERE company_id = $1 AND goods_receipt_id = $2 LIMIT 1',
          [cId, grnId]
        );
        grnItemId = griRes.rows[0]?.id ? Number(griRes.rows[0].id) : null;
      }

      // 3. Seed PINV-00001
      const existingInv = await client.query(
        'SELECT id FROM purchase_invoices WHERE company_id = $1 AND branch_id = $2 AND invoice_number = $3',
        [cId, branchId, 'PINV-00001']
      );
      let invoiceId;
      let invoiceItemId;
      if (existingInv.rowCount === 0) {
        const invRes = await client.query(
          `
            INSERT INTO purchase_invoices (
              company_id, branch_id, supplier_id, purchase_order_id, goods_receipt_id,
              invoice_number, supplier_invoice_number, invoice_date, status,
              subtotal, taxable_amount, cgst_amount, sgst_amount, grand_total, notes
            ) VALUES (
              $1, $2, $3, $4, $5,
              'PINV-00001', 'SUP-BILL-SEED-001', CURRENT_DATE, 'partially_paid',
              9000.00, 9000.00, 225.00, 225.00, 9450.00, 'Seeded purchase invoice'
            )
            RETURNING id
          `,
          [cId, branchId, supplierId, poId, grnId]
        );
        invoiceId = Number(invRes.rows[0].id);
        const piiRes = await client.query(
          `
            INSERT INTO purchase_invoice_items (
              company_id, purchase_invoice_id, goods_receipt_item_id,
              product_id, variant_id, unit_id,
              sku_snapshot, product_name_snapshot, variant_name_snapshot,
              quantity, unit_cost, taxable_amount, cgst_amount, sgst_amount, line_total
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 20, 450, 9000, 225, 225, 9450)
            RETURNING id
          `,
          [
            cId,
            invoiceId,
            grnItemId,
            v.product_id,
            v.variant_id,
            v.unit_id,
            v.sku,
            v.product_name,
            v.variant_name,
          ]
        );
        invoiceItemId = Number(piiRes.rows[0].id);
        totalInvoicesSeeded++;
      } else {
        invoiceId = Number(existingInv.rows[0].id);
        const piiRes = await client.query(
          'SELECT id FROM purchase_invoice_items WHERE company_id = $1 AND purchase_invoice_id = $2 LIMIT 1',
          [cId, invoiceId]
        );
        invoiceItemId = piiRes.rows[0]?.id ? Number(piiRes.rows[0].id) : null;
      }

      // 4. Seed PP-00001 + Allocation
      const existingPay = await client.query(
        'SELECT id FROM purchase_payments WHERE company_id = $1 AND branch_id = $2 AND payment_number = $3',
        [cId, branchId, 'PP-00001']
      );
      if (existingPay.rowCount === 0 && invoiceId) {
        const payRes = await client.query(
          `
            INSERT INTO purchase_payments (
              company_id, branch_id, supplier_id, payment_number,
              payment_method, amount, reference_number, status, notes
            ) VALUES ($1, $2, $3, 'PP-00001', 'bank_transfer', 5000.00, 'NEFT-SEED-001', 'posted', 'Seeded part payment')
            RETURNING id
          `,
          [cId, branchId, supplierId]
        );
        const payId = Number(payRes.rows[0].id);
        totalPaymentsSeeded++;

        await client.query(
          `
            INSERT INTO purchase_payment_allocations (
              company_id, purchase_payment_id, purchase_invoice_id, allocated_amount
            ) VALUES ($1, $2, $3, 5000.00)
            ON CONFLICT (company_id, purchase_payment_id, purchase_invoice_id) DO NOTHING
          `,
          [cId, payId, invoiceId]
        );
        totalAllocationsSeeded++;
      }

      // 5. Seed Draft Purchase Return PRET-00001
      const existingRet = await client.query(
        'SELECT id FROM purchase_returns WHERE company_id = $1 AND branch_id = $2 AND return_number = $3',
        [cId, branchId, 'PRET-00001']
      );
      if (existingRet.rowCount === 0 && invoiceId && invoiceItemId) {
        const retRes = await client.query(
          `
            INSERT INTO purchase_returns (
              company_id, branch_id, supplier_id, purchase_invoice_id,
              return_number, settlement_type, status, subtotal, tax_amount, grand_total, reason
            ) VALUES (
              $1, $2, $3, $4,
              'PRET-00001', 'supplier_credit', 'draft', 450.00, 22.50, 472.50, 'Seeded sample draft return'
            )
            RETURNING id
          `,
          [cId, branchId, supplierId, invoiceId]
        );
        await client.query(
          `
            INSERT INTO purchase_return_items (
              company_id, purchase_return_id, purchase_invoice_item_id,
              product_id, variant_id, quantity, unit_cost, tax_amount, line_total
            ) VALUES ($1, $2, $3, $4, $5, 1, 450.00, 22.50, 472.50)
          `,
          [cId, retRes.rows[0].id, invoiceItemId, v.product_id, v.variant_id]
        );
        totalReturnsSeeded++;
      }
    }

    await client.query('COMMIT');
    console.log(
      `\n🎉 [SEEDER:PURCHASE] Completed (${totalOrdersSeeded} POs, ${totalReceiptsSeeded} GRNs, ${totalInvoicesSeeded} invoices)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalOrdersSeeded,
      totalReceiptsSeeded,
      totalInvoicesSeeded,
      totalPaymentsSeeded,
      totalAllocationsSeeded,
      totalReturnsSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding purchase management:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

export default { seedPurchases };
