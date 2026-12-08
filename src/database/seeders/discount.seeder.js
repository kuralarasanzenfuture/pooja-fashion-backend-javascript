import { getDatabasePool } from '../connection.js';

/**
 * ============================================================
 * STANDARD APPAREL & RETAIL DISCOUNTS SEED DATA (8 RECORDS)
 * ============================================================
 * Standard promotional & campaign discounts (034_discounts.sql):
 *   1. SUMMER10    - Summer Sale 10%      - PERCENTAGE (10),    Min Qty: NULL, Max Cap: 500
 *   2. FESTIVE15   - Festival Offer 15%   - PERCENTAGE (15),    Min Qty: NULL, Max Cap: 1000
 *   3. SHIRT100    - Shirt Discount ₹100  - FIXED_AMOUNT (100), Min Qty: 1,    Max Cap: NULL
 *   4. BUY2GET10   - Buy 2 Get 10% Off    - PERCENTAGE (10),    Min Qty: 2,    Max Cap: 300
 *   5. CLEARANCE20 - Clearance Sale 20%   - PERCENTAGE (20),    Min Qty: NULL, Max Cap: 2000
 *   6. FLAT200     - Flat ₹200 Discount   - FIXED_AMOUNT (200), Min Qty: NULL, Max Cap: NULL
 *   7. KIDS5       - Kids Wear 5% Off     - PERCENTAGE (5),     Min Qty: NULL, Max Cap: 250
 *   8. FABRIC50    - Fabric Discount ₹50  - FIXED_AMOUNT (50),  Min Qty: 2,    Max Cap: NULL
 * ============================================================
 */

export const REALISTIC_DISCOUNTS = [
  {
    discount_code: 'SUMMER10',
    discount_name: 'Summer Sale 10%',
    discount_type: 'PERCENTAGE',
    discount_value: 10.0,
    minimum_quantity: null,
    maximum_discount: 500.0,
    start_at: null,
    end_at: null,
    priority: 1,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'FESTIVE15',
    discount_name: 'Festival Offer 15%',
    discount_type: 'PERCENTAGE',
    discount_value: 15.0,
    minimum_quantity: null,
    maximum_discount: 1000.0,
    start_at: null,
    end_at: null,
    priority: 2,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'SHIRT100',
    discount_name: 'Shirt Discount ₹100',
    discount_type: 'FIXED_AMOUNT',
    discount_value: 100.0,
    minimum_quantity: 1,
    maximum_discount: null,
    start_at: null,
    end_at: null,
    priority: 3,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'BUY2GET10',
    discount_name: 'Buy 2 Get 10% Off',
    discount_type: 'PERCENTAGE',
    discount_value: 10.0,
    minimum_quantity: 2,
    maximum_discount: 300.0,
    start_at: null,
    end_at: null,
    priority: 4,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'CLEARANCE20',
    discount_name: 'Clearance Sale 20%',
    discount_type: 'PERCENTAGE',
    discount_value: 20.0,
    minimum_quantity: null,
    maximum_discount: 2000.0,
    start_at: null,
    end_at: null,
    priority: 5,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'FLAT200',
    discount_name: 'Flat ₹200 Discount',
    discount_type: 'FIXED_AMOUNT',
    discount_value: 200.0,
    minimum_quantity: null,
    maximum_discount: null,
    start_at: null,
    end_at: null,
    priority: 6,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'KIDS5',
    discount_name: 'Kids Wear 5% Off',
    discount_type: 'PERCENTAGE',
    discount_value: 5.0,
    minimum_quantity: null,
    maximum_discount: 250.0,
    start_at: null,
    end_at: null,
    priority: 7,
    is_stackable: false,
    is_active: true,
  },
  {
    discount_code: 'FABRIC50',
    discount_name: 'Fabric Discount ₹50',
    discount_type: 'FIXED_AMOUNT',
    discount_value: 50.0,
    minimum_quantity: 2,
    maximum_discount: null,
    start_at: null,
    end_at: null,
    priority: 8,
    is_stackable: false,
    is_active: true,
  },
];

/**
 * Seed realistic standard promotional discounts across all existing companies.
 * @param {Object} [options]
 * @param {number|string} [options.companyId]
 * @param {Object} [options.pool]
 * @returns {Promise<Object>}
 */
export const seedDiscounts = async ({ companyId, pool: customPool } = {}) => {
  const pool = customPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }

  const client = await pool.connect();

  try {
    // Check if any product_discounts reference discounts before attempting reset
    let canReset = false;
    try {
      const prodDiscCheck = await client.query(
        'SELECT 1 FROM product_discounts WHERE discount_id IS NOT NULL LIMIT 1'
      );
      canReset = prodDiscCheck.rowCount === 0;
    } catch {
      canReset = true;
    }

    await client.query('BEGIN');

    // Determine target companies
    let targetCompanies = [];
    if (companyId) {
      const compRes = await client.query(
        'SELECT id, company_name, company_code FROM companies WHERE id = $1',
        [companyId]
      );
      if (compRes.rows.length === 0) {
        throw new Error(`Company with ID ${companyId} not found in database.`);
      }
      targetCompanies = compRes.rows;
    } else {
      const allCompRes = await client.query(
        'SELECT id, company_name, company_code FROM companies ORDER BY id ASC'
      );
      targetCompanies = allCompRes.rows;
    }

    if (targetCompanies.length === 0) {
      throw new Error('No existing companies found in database to seed discounts for.');
    }

    if (canReset && !companyId) {
      await client.query('TRUNCATE TABLE discounts RESTART IDENTITY CASCADE');
    }

    console.log(
      `⏳ Starting Discounts Seeding across ${targetCompanies.length} existing company/companies (${REALISTIC_DISCOUNTS.length} campaigns each)...`
    );

    let totalDiscountsSeeded = 0;
    const companyResults = [];

    for (const company of targetCompanies) {
      const cId = Number(company.id);
      const cName = company.company_name;
      const cCode = company.company_code || `CMP-${cId}`;

      console.log(`\n🏢 [COMPANY ID ${cId}] ${cName} (${cCode})`);

      let companyDiscountsCount = 0;
      const processedDiscounts = [];

      for (const discountData of REALISTIC_DISCOUNTS) {
        const matchRes = await client.query(
          `SELECT id FROM discounts
           WHERE company_id = $1
             AND LOWER(discount_code) = LOWER($2)
           ORDER BY id ASC
           LIMIT 1`,
          [cId, discountData.discount_code]
        );

        let discount;
        if (matchRes.rows.length > 0) {
          const existingId = matchRes.rows[0].id;
          const updateRes = await client.query(
            `UPDATE discounts
             SET discount_code = $1,
                 discount_name = $2,
                 discount_type = $3,
                 discount_value = $4,
                 minimum_quantity = $5,
                 maximum_discount = $6,
                 start_at = $7,
                 end_at = $8,
                 priority = $9,
                 is_stackable = $10,
                 is_active = $11,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $12
             RETURNING id, company_id, discount_code, discount_name, discount_type, discount_value, minimum_quantity, maximum_discount, start_at, end_at, priority, is_stackable, is_active`,
            [
              discountData.discount_code,
              discountData.discount_name,
              discountData.discount_type,
              discountData.discount_value,
              discountData.minimum_quantity ?? null,
              discountData.maximum_discount ?? null,
              discountData.start_at ?? null,
              discountData.end_at ?? null,
              discountData.priority ?? 0,
              Boolean(discountData.is_stackable),
              discountData.is_active !== undefined ? Boolean(discountData.is_active) : true,
              existingId,
            ]
          );
          discount = updateRes.rows[0];
        } else {
          const insertRes = await client.query(
            `INSERT INTO discounts (
               company_id,
               discount_code,
               discount_name,
               discount_type,
               discount_value,
               minimum_quantity,
               maximum_discount,
               start_at,
               end_at,
               priority,
               is_stackable,
               is_active,
               created_at,
               updated_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             RETURNING id, company_id, discount_code, discount_name, discount_type, discount_value, minimum_quantity, maximum_discount, start_at, end_at, priority, is_stackable, is_active`,
            [
              cId,
              discountData.discount_code,
              discountData.discount_name,
              discountData.discount_type,
              discountData.discount_value,
              discountData.minimum_quantity ?? null,
              discountData.maximum_discount ?? null,
              discountData.start_at ?? null,
              discountData.end_at ?? null,
              discountData.priority ?? 0,
              Boolean(discountData.is_stackable),
              discountData.is_active !== undefined ? Boolean(discountData.is_active) : true,
            ]
          );
          discount = insertRes.rows[0];
        }

        companyDiscountsCount++;
        totalDiscountsSeeded++;
        processedDiscounts.push(discount);

        console.log(
          `  ✓ Discount [ID ${discount.id}] [${discount.discount_code}] "${discount.discount_name}" (${discount.discount_type}: ${discount.discount_value})`
        );
      }

      companyResults.push({
        companyId: cId,
        companyName: cName,
        companyCode: cCode,
        discountsCount: companyDiscountsCount,
        discounts: processedDiscounts,
      });

      console.log(
        `  ✅ Company [ID ${cId}] "${cName}" complete: ${companyDiscountsCount} discounts seeded.`
      );
    }

    await client.query('COMMIT');

    console.log(
      `\n🎉 [SEEDER:DISCOUNTS] Seeding Completed! (${totalDiscountsSeeded} discounts seeded across ${targetCompanies.length} company/companies)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalDiscountsSeeded,
      companies: companyResults,

      // Compatibility fields for single-company callers
      companyId: targetCompanies[0]?.id ? Number(targetCompanies[0].id) : null,
      discountsCount: totalDiscountsSeeded,
      discounts: companyResults[0]?.discounts || [],
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding discounts:', error.message);
    throw error;
  } finally {
    client.release();
  }
};

// Standalone execution support
if (process.argv[1] && process.argv[1].endsWith('discount.seeder.js')) {
  import('dotenv').then((dotenv) => {
    dotenv.default.config();
    import('../connection.js').then(async ({ connectDatabase }) => {
      try {
        await connectDatabase();
        await seedDiscounts();
        console.log('✅ [SEEDER:DISCOUNTS] Standalone discount seeding complete.');
        process.exit(0);
      } catch (err) {
        console.error('❌ [SEEDER:DISCOUNTS] Standalone seeding failed:', err.message);
        process.exit(1);
      }
    });
  });
}

export default {
  REALISTIC_DISCOUNTS,
  seedDiscounts,
};
