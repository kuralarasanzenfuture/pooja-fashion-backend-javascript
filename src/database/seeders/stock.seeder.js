import { getDatabasePool } from '../connection.js';
import { DEFAULT_STOCK_LOCATIONS } from '../../modules/Stock Management/stockLocations/stockLocation.types.js';

export const seedStock = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for stock seeding');
  }

  const client = await pool.connect();

  let totalLocationsSeeded = 0;
  let totalMovementsSeeded = 0;
  let totalTransfersSeeded = 0;
  let totalAdjustmentsSeeded = 0;
  let totalCountsSeeded = 0;
  let totalReservationsSeeded = 0;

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
        totalLocationsSeeded,
        totalMovementsSeeded,
        totalTransfersSeeded,
        totalAdjustmentsSeeded,
        totalCountsSeeded,
        totalReservationsSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      if (branchRes.rowCount === 0) continue;
      const branchId = Number(branchRes.rows[0].id);

      // 1. Seed Stock Locations
      const locationIdByCode = new Map();
      for (const loc of DEFAULT_STOCK_LOCATIONS) {
        const res = await client.query(
          `
            INSERT INTO stock_locations (
              company_id, branch_id, location_code, location_name,
              location_type, description, is_default, is_active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (company_id, branch_id, location_code)
            DO UPDATE SET
              location_name = EXCLUDED.location_name,
              description = EXCLUDED.description,
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            branchId,
            loc.location_code,
            loc.location_name,
            loc.location_type,
            loc.description,
            loc.is_default,
            loc.is_active,
          ]
        );
        locationIdByCode.set(loc.location_code, Number(res.rows[0].id));
        totalLocationsSeeded++;
      }

      const shopLocId = locationIdByCode.get('MAIN-SHOP');
      const whLocId = locationIdByCode.get('MAIN-WH');

      // 2. Fetch available product variants for sample stock balances & documents
      const variantRes = await client.query(
        `
          SELECT pv.id AS variant_id, pv.product_id, pv.variant_name, p.product_name
          FROM product_variants pv
          JOIN products p ON pv.product_id = p.id
          WHERE pv.company_id = $1 AND pv.is_active = TRUE
          ORDER BY pv.id ASC
          LIMIT 6
        `,
        [cId]
      );
      const variants = variantRes.rows;

      if (variants.length === 0 || !shopLocId || !whLocId) {
        continue;
      }

      // 3. Seed Opening Stock Balances & Movements idempotently
      for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        const movNo = `STK-SEED-${String(i + 1).padStart(3, '0')}`;
        const existingMov = await client.query(
          'SELECT id FROM stock_movements WHERE company_id = $1 AND movement_number = $2',
          [cId, movNo]
        );

        if (existingMov.rowCount === 0) {
          const qtyIn = 25 + i * 5;
          const unitCost = 450 + i * 100;
          await client.query(
            `
              INSERT INTO stock_balances (
                company_id, stock_location_id, product_id, variant_id,
                quantity_on_hand, quantity_reserved, average_cost
              ) VALUES ($1, $2, $3, $4, $5, 0, $6)
              ON CONFLICT (company_id, stock_location_id, variant_id)
              DO UPDATE SET
                quantity_on_hand = GREATEST(stock_balances.quantity_on_hand, EXCLUDED.quantity_on_hand),
                average_cost = CASE WHEN stock_balances.average_cost = 0 THEN EXCLUDED.average_cost ELSE stock_balances.average_cost END,
                updated_at = NOW()
            `,
            [cId, shopLocId, v.product_id, v.variant_id, qtyIn, unitCost]
          );

          await client.query(
            `
              INSERT INTO stock_movements (
                company_id, branch_id, stock_location_id, product_id, variant_id,
                movement_number, movement_type, source_type,
                quantity_in, quantity_out, unit_cost, balance_after, remarks
              ) VALUES ($1, $2, $3, $4, $5, $6, 'opening_stock', 'seeder', $7, 0, $8, $7, $9)
              ON CONFLICT (company_id, movement_number) DO NOTHING
            `,
            [
              cId,
              branchId,
              shopLocId,
              v.product_id,
              v.variant_id,
              movNo,
              qtyIn,
              unitCost,
              `Seeded opening stock for ${v.product_name}`,
            ]
          );
          totalMovementsSeeded++;
        }
      }

      // 4. Sample Draft Transfer (TRF-00001)
      const firstVariant = variants[0];
      const existingTrf = await client.query(
        'SELECT id FROM stock_transfers WHERE company_id = $1 AND branch_id = $2 AND transfer_number = $3',
        [cId, branchId, 'TRF-00001']
      );
      if (existingTrf.rowCount === 0) {
        const trfRes = await client.query(
          `
            INSERT INTO stock_transfers (
              company_id, branch_id, transfer_number, from_location_id, to_location_id, status, notes
            ) VALUES ($1, $2, 'TRF-00001', $3, $4, 'draft', 'Sample bay transfer')
            RETURNING id
          `,
          [cId, branchId, shopLocId, whLocId]
        );
        await client.query(
          `
            INSERT INTO stock_transfer_items (
              company_id, stock_transfer_id, product_id, variant_id, transfer_quantity, received_quantity, unit_cost
            ) VALUES ($1, $2, $3, $4, 3, 0, 450)
          `,
          [cId, trfRes.rows[0].id, firstVariant.product_id, firstVariant.variant_id]
        );
        totalTransfersSeeded++;
      }

      // 5. Sample Draft Adjustment (ADJ-00001)
      const existingAdj = await client.query(
        'SELECT id FROM stock_adjustments WHERE company_id = $1 AND branch_id = $2 AND adjustment_number = $3',
        [cId, branchId, 'ADJ-00001']
      );
      if (existingAdj.rowCount === 0) {
        const adjRes = await client.query(
          `
            INSERT INTO stock_adjustments (
              company_id, branch_id, stock_location_id, adjustment_number, adjustment_reason, status, remarks
            ) VALUES ($1, $2, $3, 'ADJ-00001', 'correction', 'draft', 'Sample audit stock adjustment')
            RETURNING id
          `,
          [cId, branchId, shopLocId]
        );
        await client.query(
          `
            INSERT INTO stock_adjustment_items (
              company_id, stock_adjustment_id, product_id, variant_id, adjustment_type, quantity, unit_cost
            ) VALUES ($1, $2, $3, $4, 'increase', 1, 450)
          `,
          [cId, adjRes.rows[0].id, firstVariant.product_id, firstVariant.variant_id]
        );
        totalAdjustmentsSeeded++;
      }

      // 6. Sample Stock Count (CNT-00001)
      const existingCnt = await client.query(
        'SELECT id FROM stock_counts WHERE company_id = $1 AND branch_id = $2 AND count_number = $3',
        [cId, branchId, 'CNT-00001']
      );
      if (existingCnt.rowCount === 0) {
        const cntRes = await client.query(
          `
            INSERT INTO stock_counts (
              company_id, branch_id, stock_location_id, count_number, status, notes
            ) VALUES ($1, $2, $3, 'CNT-00001', 'in_progress', 'Sample weekly showroom cycle count')
            RETURNING id
          `,
          [cId, branchId, shopLocId]
        );
        await client.query(
          `
            INSERT INTO stock_count_items (
              company_id, stock_count_id, product_id, variant_id, system_quantity, counted_quantity, unit_cost
            ) VALUES ($1, $2, $3, $4, 25, 25, 450)
          `,
          [cId, cntRes.rows[0].id, firstVariant.product_id, firstVariant.variant_id]
        );
        totalCountsSeeded++;
      }

      // 7. Sample Active Reservation (RES-00001)
      const existingResv = await client.query(
        'SELECT id FROM stock_reservations WHERE company_id = $1 AND reservation_number = $2',
        [cId, 'RES-00001']
      );
      if (existingResv.rowCount === 0) {
        await client.query(
          `
            INSERT INTO stock_reservations (
              company_id, branch_id, stock_location_id, product_id, variant_id,
              reservation_number, reference_type, reserved_quantity, status, remarks
            ) VALUES ($1, $2, $3, $4, $5, 'RES-00001', 'sales_hold', 2, 'active', 'Sample counter hold')
          `,
          [cId, branchId, shopLocId, firstVariant.product_id, firstVariant.variant_id]
        );
        await client.query(
          `
            UPDATE stock_balances
            SET quantity_reserved = GREATEST(quantity_reserved, 2), updated_at = NOW()
            WHERE company_id = $1 AND stock_location_id = $2 AND variant_id = $3
          `,
          [cId, shopLocId, firstVariant.variant_id]
        );
        totalReservationsSeeded++;
      }
    }

    await client.query('COMMIT');
    console.log(
      `\n🎉 [SEEDER:STOCK] Completed (${totalLocationsSeeded} locations, ${totalMovementsSeeded} opening movements)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalLocationsSeeded,
      totalMovementsSeeded,
      totalTransfersSeeded,
      totalAdjustmentsSeeded,
      totalCountsSeeded,
      totalReservationsSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding stock management:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

export default { seedStock };
