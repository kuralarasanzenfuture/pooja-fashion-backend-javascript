import { getDatabasePool } from '../connection.js';

/**
 * ============================================================
 * REALISTIC PRODUCT MASTER SAMPLE DATA (6 CONNECTED TABLES)
 * ============================================================
 * 1. products (6 Main Products)
 *    - PF-SAR-001: Kanchipuram Silk Saree (Sarees / Silk Sarees / Pothys / PCS / READY_MADE)
 *    - PF-SAR-002: Cotton Printed Saree (Sarees / Cotton Sarees / Aadhya / PCS / READY_MADE)
 *    - PF-MEN-001: Men's Cotton Formal Shirt (Men's Wear / Shirts / Raymond / PCS / READY_MADE)
 *    - PF-WOM-001: Women's Anarkali Kurti (Women's Wear / Kurtis / Aurelia / PCS / READY_MADE)
 *    - PF-DUP-001: Designer Chiffon Dupatta (Dupattas / Chiffon / Aadhya / PCS / READY_MADE)
 *    - PF-FOO-001: Women's Casual Sandal (Footwear / Sandals / Metro / PAIR / FOOTWEAR)
 *
 * 2. product_variants (7 Variants)
 *    - 101: PF-MEN-001-BLU-M (Blue / M, Cotton, Default)
 *    - 102: PF-MEN-001-BLU-L (Blue / L, Cotton)
 *    - 103: PF-MEN-001-BLK-M (Black / M, Cotton)
 *    - 104: PF-WOM-001-RED-M (Red / M, Rayon, Default)
 *    - 105: PF-WOM-001-RED-L (Red / L, Rayon)
 *    - 106: PF-SAR-001-MAR-01 (Maroon / Free Size, Silk, Default)
 *    - 107: PF-DUP-001-PNK-01 (Pink / Free Size, Chiffon, Default)
 *
 * 3. product_barcodes (6 Barcodes - EAN)
 *    - 201: 8901000000101 (PF-MEN-001-BLU-M, Primary)
 *    - 202: 8901000000102 (PF-MEN-001-BLU-L, Primary)
 *    - 203: 8901000000103 (PF-MEN-001-BLK-M, Primary)
 *    - 204: 8901000000104 (PF-WOM-001-RED-M, Primary)
 *    - 205: 8901000000105 (PF-SAR-001-MAR-01, Primary)
 *    - 206: 8901000000106 (PF-DUP-001-PNK-01, Primary)
 *
 * 4. product_images (6 Images)
 *    - 301: PF-SAR-001 | /uploads/products/silk-saree.jpg | Maroon silk saree | Order 1 | Primary
 *    - 302: PF-SAR-002 | /uploads/products/cotton-saree.jpg | Cotton printed saree | Order 1 | Primary
 *    - 303: PF-MEN-001 | /uploads/products/formal-shirt.jpg | Men's formal shirt | Order 1 | Primary
 *    - 304: PF-MEN-001-BLU-M | /uploads/products/shirt-blue.jpg | Blue shirt | Order 2 | Primary
 *    - 305: PF-MEN-001-BLK-M | /uploads/products/shirt-black.jpg | Black shirt | Order 2 | Primary
 *    - 306: PF-WOM-001 | /uploads/products/anarkali.jpg | Red Anarkali kurti | Order 1 | Primary
 *
 * 5. product_prices (8 Price Records)
 *    - 401: PF-MEN-001-BLU-M | RETAIL | 450.00 / 470.00 / 999.00 / 799.00
 *    - 402: PF-MEN-001-BLU-M | WHOLESALE | 450.00 / 470.00 / 999.00 / 699.00
 *    - 403: PF-MEN-001-BLU-L | RETAIL | 450.00 / 470.00 / 999.00 / 799.00
 *    - 404: PF-MEN-001-BLK-M | RETAIL | 450.00 / 470.00 / 999.00 / 799.00
 *    - 405: PF-WOM-001-RED-M | RETAIL | 550.00 / 580.00 / 1499.00 / 1199.00
 *    - 406: PF-WOM-001-RED-L | RETAIL | 550.00 / 580.00 / 1499.00 / 1199.00
 *    - 407: PF-SAR-001-MAR-01 | RETAIL | 2800.00 / 2900.00 / 5999.00 / 4999.00
 *    - 408: PF-DUP-001-PNK-01 | RETAIL | 180.00 / 190.00 / 499.00 / 399.00
 *
 * 6. product_taxes (6 Product Taxes)
 *    - 701: PF-SAR-001 | GST_12 (12%) | Primary
 *    - 702: PF-SAR-002 | GST_5 (5%) | Primary
 *    - 703: PF-MEN-001 | GST_12 (12%) | Primary
 *    - 704: PF-WOM-001 | GST_12 (12%) | Primary
 *    - 705: PF-DUP-001 | GST_5 (5%) | Primary
 *    - 706: PF-FOO-001 | GST_18 (18%) | Primary
 * ============================================================
 */

export const SAMPLE_PRODUCTS = [
  {
    product_code: 'PF-SAR-001',
    product_name: 'Kanchipuram Silk Saree',
    category_code: 'SAREES',
    category_name: 'Sarees',
    subcategory_code: 'SAREE-SILK',
    subcategory_name: 'Silk Sarees',
    brand_name: 'Pothys',
    unit_code: 'PCS',
    product_type_code: 'READY_MADE',
    description: 'Traditional Kanchipuram pure silk saree with intricate golden zari pallu and temple border work.',
    short_description: 'Kanchipuram Silk Saree',
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
  {
    product_code: 'PF-SAR-002',
    product_name: 'Cotton Printed Saree',
    category_code: 'SAREES',
    category_name: 'Sarees',
    subcategory_code: 'SAREE-COTTON',
    subcategory_name: 'Cotton Sarees',
    brand_name: 'Aadhya',
    unit_code: 'PCS',
    product_type_code: 'READY_MADE',
    description: 'Breathable and lightweight pure cotton block-printed saree suitable for daily and office wear.',
    short_description: 'Cotton Printed Saree',
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    product_name: "Men's Cotton Formal Shirt",
    category_code: 'MENS-WEAR',
    category_name: "Men's Wear",
    subcategory_code: 'MENS-SHIRTS',
    subcategory_name: 'Shirts',
    brand_name: 'Raymond',
    unit_code: 'PCS',
    product_type_code: 'READY_MADE',
    description: "Premium pure 100% combed cotton men's slim fit formal long-sleeve shirt with spread collar.",
    short_description: "Men's Cotton Formal Shirt",
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    product_name: "Women's Anarkali Kurti",
    category_code: 'WOMENS-WEAR',
    category_name: "Women's Wear",
    subcategory_code: 'WOMENS-KURTIS',
    subcategory_name: 'Kurtis',
    brand_name: 'Aurelia',
    unit_code: 'PCS',
    product_type_code: 'READY_MADE',
    description: "Flared floor-length rayon embroidered Anarkali kurti with round neck and three-quarter sleeves.",
    short_description: "Women's Anarkali Kurti",
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
  {
    product_code: 'PF-DUP-001',
    product_name: 'Designer Chiffon Dupatta',
    category_code: 'DUPATTAS',
    category_name: 'Dupattas',
    subcategory_code: 'DUPATTA-CHIFFON',
    subcategory_name: 'Chiffon Dupattas',
    brand_name: 'Aadhya',
    unit_code: 'PCS',
    product_type_code: 'READY_MADE',
    description: 'Lightweight designer chiffon dupatta with embellished scalloped zari lace border.',
    short_description: 'Designer Chiffon Dupatta',
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
  {
    product_code: 'PF-FOO-001',
    product_name: "Women's Casual Sandal",
    category_code: 'FOOTWEAR',
    category_name: 'Footwear',
    subcategory_code: 'SANDALS',
    subcategory_name: 'Sandals',
    brand_name: 'Metro',
    unit_code: 'PAIR',
    product_type_code: 'FOOTWEAR',
    description: "Comfortable cushioned soft-bed open-toe women's slip-on casual daily wear sandals.",
    short_description: "Women's Casual Sandal",
    is_variant_product: true,
    track_stock: true,
    allow_negative_stock: false,
    is_active: true,
  },
];

export const SAMPLE_VARIANTS = [
  {
    product_code: 'PF-MEN-001',
    sku: 'PF-MEN-001-BLU-M',
    variant_name: 'Blue / M',
    size_code: 'M',
    color_code: 'BLUE',
    material_code: 'COTTON',
    unit_code: 'PCS',
    is_default: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    sku: 'PF-MEN-001-BLU-L',
    variant_name: 'Blue / L',
    size_code: 'L',
    color_code: 'BLUE',
    material_code: 'COTTON',
    unit_code: 'PCS',
    is_default: false,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    sku: 'PF-MEN-001-BLK-M',
    variant_name: 'Black / M',
    size_code: 'M',
    color_code: 'BLACK',
    material_code: 'COTTON',
    unit_code: 'PCS',
    is_default: false,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    sku: 'PF-WOM-001-RED-M',
    variant_name: 'Red / M',
    size_code: 'M',
    color_code: 'RED',
    material_code: 'RAYON',
    unit_code: 'PCS',
    is_default: true,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    sku: 'PF-WOM-001-RED-L',
    variant_name: 'Red / L',
    size_code: 'L',
    color_code: 'RED',
    material_code: 'RAYON',
    unit_code: 'PCS',
    is_default: false,
    is_active: true,
  },
  {
    product_code: 'PF-SAR-001',
    sku: 'PF-SAR-001-MAR-01',
    variant_name: 'Maroon / Free Size',
    size_code: 'FREE',
    color_code: 'MAROON',
    material_code: 'SILK',
    unit_code: 'PCS',
    is_default: true,
    is_active: true,
  },
  {
    product_code: 'PF-DUP-001',
    sku: 'PF-DUP-001-PNK-01',
    variant_name: 'Pink / Free Size',
    size_code: 'FREE',
    color_code: 'PINK',
    material_code: 'CHIFFON',
    unit_code: 'PCS',
    is_default: true,
    is_active: true,
  },
];

export const SAMPLE_BARCODES = [
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-M',
    barcode: '8901000000101',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-L',
    barcode: '8901000000102',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLK-M',
    barcode: '8901000000103',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    variant_sku: 'PF-WOM-001-RED-M',
    barcode: '8901000000104',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-SAR-001',
    variant_sku: 'PF-SAR-001-MAR-01',
    barcode: '8901000000105',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-DUP-001',
    variant_sku: 'PF-DUP-001-PNK-01',
    barcode: '8901000000106',
    barcode_type: 'EAN',
    is_primary: true,
    is_active: true,
  },
];

export const SAMPLE_IMAGES = [
  {
    product_code: 'PF-SAR-001',
    variant_sku: null,
    image_url: '/uploads/products/silk-saree.jpg',
    alt_text: 'Maroon silk saree',
    display_order: 1,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-SAR-002',
    variant_sku: null,
    image_url: '/uploads/products/cotton-saree.jpg',
    alt_text: 'Cotton printed saree',
    display_order: 1,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: null,
    image_url: '/uploads/products/formal-shirt.jpg',
    alt_text: "Men's formal shirt",
    display_order: 1,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-M',
    image_url: '/uploads/products/shirt-blue.jpg',
    alt_text: 'Blue shirt',
    display_order: 2,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLK-M',
    image_url: '/uploads/products/shirt-black.jpg',
    alt_text: 'Black shirt',
    display_order: 2,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    variant_sku: null,
    image_url: '/uploads/products/anarkali.jpg',
    alt_text: 'Red Anarkali kurti',
    display_order: 1,
    is_primary: true,
    is_active: true,
  },
];

export const SAMPLE_PRICES = [
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-M',
    price_type: 'RETAIL',
    purchase_price: 450.0,
    cost_price: 470.0,
    mrp: 999.0,
    selling_price: 799.0,
    min_selling_price: 750.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-M',
    price_type: 'WHOLESALE',
    purchase_price: 450.0,
    cost_price: 470.0,
    mrp: 999.0,
    selling_price: 699.0,
    min_selling_price: 650.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLU-L',
    price_type: 'RETAIL',
    purchase_price: 450.0,
    cost_price: 470.0,
    mrp: 999.0,
    selling_price: 799.0,
    min_selling_price: 750.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: 'PF-MEN-001-BLK-M',
    price_type: 'RETAIL',
    purchase_price: 450.0,
    cost_price: 470.0,
    mrp: 999.0,
    selling_price: 799.0,
    min_selling_price: 750.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    variant_sku: 'PF-WOM-001-RED-M',
    price_type: 'RETAIL',
    purchase_price: 550.0,
    cost_price: 580.0,
    mrp: 1499.0,
    selling_price: 1199.0,
    min_selling_price: 1100.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    variant_sku: 'PF-WOM-001-RED-L',
    price_type: 'RETAIL',
    purchase_price: 550.0,
    cost_price: 580.0,
    mrp: 1499.0,
    selling_price: 1199.0,
    min_selling_price: 1100.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-SAR-001',
    variant_sku: 'PF-SAR-001-MAR-01',
    price_type: 'RETAIL',
    purchase_price: 2800.0,
    cost_price: 2900.0,
    mrp: 5999.0,
    selling_price: 4999.0,
    min_selling_price: 4500.0,
    currency_code: 'INR',
    is_active: true,
  },
  {
    product_code: 'PF-DUP-001',
    variant_sku: 'PF-DUP-001-PNK-01',
    price_type: 'RETAIL',
    purchase_price: 180.0,
    cost_price: 190.0,
    mrp: 499.0,
    selling_price: 399.0,
    min_selling_price: 350.0,
    currency_code: 'INR',
    is_active: true,
  },
];

export const SAMPLE_TAXES = [
  {
    product_code: 'PF-SAR-001',
    variant_sku: null,
    tax_code: 'GST_12',
    rate: 12.0,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-SAR-002',
    variant_sku: null,
    tax_code: 'GST_5',
    rate: 5.0,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-MEN-001',
    variant_sku: null,
    tax_code: 'GST_12',
    rate: 12.0,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-WOM-001',
    variant_sku: null,
    tax_code: 'GST_12',
    rate: 12.0,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-DUP-001',
    variant_sku: null,
    tax_code: 'GST_5',
    rate: 5.0,
    is_primary: true,
    is_active: true,
  },
  {
    product_code: 'PF-FOO-001',
    variant_sku: null,
    tax_code: 'GST_18',
    rate: 18.0,
    is_primary: true,
    is_active: true,
  },
];

/**
 * Helper to guarantee brand exists for company
 */
const ensureBrand = async (client, companyId, brandName) => {
  const code = brandName.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const findRes = await client.query(
    `SELECT id FROM brands 
     WHERE company_id = $1 
       AND (LOWER(brand_name) = LOWER($2) OR LOWER(brand_code) = LOWER($3))
     LIMIT 1`,
    [companyId, brandName, code]
  );
  if (findRes.rows.length > 0) {
    return findRes.rows[0].id;
  }

  const insertRes = await client.query(
    `INSERT INTO brands (company_id, brand_code, brand_name, description, display_order, is_active)
     VALUES ($1, $2, $3, $4, 50, TRUE)
     RETURNING id`,
    [companyId, code, brandName, `${brandName} Fashion Brand`]
  );
  return insertRes.rows[0].id;
};

/**
 * Seed realistic products and related sub-tables across existing companies
 * @param {Object} [options]
 * @param {number|string} [options.companyId]
 * @param {Object} [options.pool]
 * @returns {Promise<Object>}
 */
export const seedProducts = async ({ companyId, pool: customPool } = {}) => {
  const pool = customPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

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
      throw new Error('No existing companies found in database to seed products for.');
    }

    console.log(
      `⏳ Starting Products Seeding across ${targetCompanies.length} company/companies (6 tables unified)...`
    );

    let totalProductsSeeded = 0;
    let totalVariantsSeeded = 0;
    let totalBarcodesSeeded = 0;
    let totalImagesSeeded = 0;
    let totalPricesSeeded = 0;
    let totalTaxesSeeded = 0;

    for (const company of targetCompanies) {
      const cId = Number(company.id);
      const cName = company.company_name;
      const cCode = company.company_code || `CMP-${cId}`;

      console.log(`\n🏢 [COMPANY ID ${cId}] ${cName} (${cCode})`);

      // Maps to track created IDs for this company
      const productIdMap = new Map(); // product_code -> product_id
      const variantIdMap = new Map(); // variant_sku -> variant_id
      const variantItemIdMap = new Map(); // variant_sku -> variant_item_id

      // ----------------------------------------------------
      // 1. Seed Main Products
      // ----------------------------------------------------
      for (const p of SAMPLE_PRODUCTS) {
        // Resolve Category
        const catRes = await client.query(
          `SELECT id FROM categories 
           WHERE company_id = $1 
             AND (LOWER(category_code) = LOWER($2) OR LOWER(category_name) = LOWER($3))
           LIMIT 1`,
          [cId, p.category_code, p.category_name]
        );
        const categoryId = catRes.rows[0]?.id || null;
        if (!categoryId) {
          console.warn(`⚠️ Category '${p.category_code}' not found for company ${cId}, skipping product ${p.product_code}`);
          continue;
        }

        // Resolve Subcategory
        let subcategoryId = null;
        if (p.subcategory_code || p.subcategory_name) {
          const subRes = await client.query(
            `SELECT id FROM subcategories 
             WHERE category_id = $1 
               AND (
                 LOWER(subcategory_code) = LOWER($2) 
                 OR LOWER(subcategory_name) = LOWER($3)
                 OR LOWER(subcategory_name) LIKE '%' || LOWER($3) || '%'
               )
             LIMIT 1`,
            [categoryId, p.subcategory_code || '', p.subcategory_name || '']
          );
          subcategoryId = subRes.rows[0]?.id || null;
        }

        // Resolve Brand
        const brandId = await ensureBrand(client, cId, p.brand_name);

        // Resolve Unit
        const unitRes = await client.query(
          `SELECT id FROM units 
           WHERE company_id = $1 
             AND (LOWER(unit_code) = LOWER($2) OR LOWER(unit_name) LIKE LOWER($2) || '%')
           LIMIT 1`,
          [cId, p.unit_code]
        );
        const defaultUnitId = unitRes.rows[0]?.id;
        if (!defaultUnitId) {
          console.warn(`⚠️ Unit '${p.unit_code}' not found for company ${cId}, skipping product ${p.product_code}`);
          continue;
        }

        // Resolve Product Type
        const ptRes = await client.query(
          `SELECT id FROM product_types 
           WHERE (company_id = $1 OR company_id IS NULL)
             AND (LOWER(type_code) = LOWER($2) OR LOWER(type_name) LIKE '%' || LOWER($2) || '%')
           LIMIT 1`,
          [cId, p.product_type_code]
        );
        const productTypeId = ptRes.rows[0]?.id || null;

        // Upsert Product
        const existingProdRes = await client.query(
          `SELECT id FROM products WHERE company_id = $1 AND LOWER(product_code) = LOWER($2) LIMIT 1`,
          [cId, p.product_code]
        );

        let productId;
        if (existingProdRes.rows.length > 0) {
          productId = existingProdRes.rows[0].id;
          await client.query(
            `UPDATE products
             SET product_name = $1,
                 category_id = $2,
                 subcategory_id = $3,
                 brand_id = $4,
                 product_type_id = $5,
                 description = $6,
                 short_description = $7,
                 default_unit_id = $8,
                 is_variant_product = $9,
                 track_stock = $10,
                 allow_negative_stock = $11,
                 is_active = $12,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $13`,
            [
              p.product_name,
              categoryId,
              subcategoryId,
              brandId,
              productTypeId,
              p.description,
              p.short_description,
              defaultUnitId,
              p.is_variant_product,
              p.track_stock,
              p.allow_negative_stock,
              p.is_active,
              productId,
            ]
          );
        } else {
          const insertProdRes = await client.query(
            `INSERT INTO products (
               company_id, product_code, product_name, category_id, subcategory_id,
               brand_id, product_type_id, description, short_description,
               default_unit_id, is_variant_product, track_stock, allow_negative_stock,
               is_active, created_by
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 1
             ) RETURNING id`,
            [
              cId,
              p.product_code,
              p.product_name,
              categoryId,
              subcategoryId,
              brandId,
              productTypeId,
              p.description,
              p.short_description,
              defaultUnitId,
              p.is_variant_product,
              p.track_stock,
              p.allow_negative_stock,
              p.is_active,
            ]
          );
          productId = insertProdRes.rows[0].id;
        }

        productIdMap.set(p.product_code, productId);
        totalProductsSeeded++;
      }

      // ----------------------------------------------------
      // 2. Seed Product Variants
      // ----------------------------------------------------
      for (const v of SAMPLE_VARIANTS) {
        const productId = productIdMap.get(v.product_code);
        if (!productId) continue;

        // Resolve Size (prefer exact match on size_code or size_name)
        const sizeRes = await client.query(
          `SELECT id, size_group_id FROM sizes 
           WHERE company_id = $1 
             AND (
               LOWER(size_code) = LOWER($2) 
               OR LOWER(size_name) = LOWER($2)
               OR (LOWER($2) = 'free' AND LOWER(size_name) LIKE 'free%')
             )
           ORDER BY id ASC LIMIT 1`,
          [cId, v.size_code]
        );
        const sizeId = sizeRes.rows[0]?.id || null;
        const sizeGroupId = sizeRes.rows[0]?.size_group_id || null;

        // Resolve Color
        const colorRes = await client.query(
          `SELECT id FROM colors 
           WHERE company_id = $1 
             AND (LOWER(color_code) = LOWER($2) OR LOWER(color_name) = LOWER($2))
           LIMIT 1`,
          [cId, v.color_code]
        );
        const colorId = colorRes.rows[0]?.id || null;

        // Resolve Material
        const matRes = await client.query(
          `SELECT id FROM materials 
           WHERE company_id = $1 
             AND (LOWER(material_code) = LOWER($2) OR LOWER(material_name) = LOWER($2))
           LIMIT 1`,
          [cId, v.material_code]
        );
        const materialId = matRes.rows[0]?.id || null;

        // Resolve Unit
        const unitRes = await client.query(
          `SELECT id FROM units 
           WHERE company_id = $1 
             AND (LOWER(unit_code) = LOWER($2) OR LOWER(unit_name) LIKE LOWER($2) || '%')
           LIMIT 1`,
          [cId, v.unit_code]
        );
        const unitId = unitRes.rows[0]?.id;
        if (!unitId) continue;

        const variantCode = `${v.product_code}-${v.color_code || 'VAR'}`;
        const variantName = v.color_code
          ? `${v.color_code.charAt(0).toUpperCase() + v.color_code.slice(1).toLowerCase()}`
          : v.variant_name;

        // Check or insert into product_variants (Level 2 Style/Color/Material variant)
        const existingVarRes = await client.query(
          `SELECT id FROM product_variants 
           WHERE company_id = $1 
             AND product_id = $2 
             AND (
               variant_code = $3 
               OR (color_id IS NOT DISTINCT FROM $4 AND material_id IS NOT DISTINCT FROM $5)
             )
           LIMIT 1`,
          [cId, productId, variantCode, colorId, materialId]
        );

        let variantId;
        if (existingVarRes.rows.length > 0) {
          variantId = existingVarRes.rows[0].id;
          await client.query(
            `UPDATE product_variants
             SET variant_name = $1,
                 color_id = $2,
                 material_id = $3,
                 is_active = $4,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $5`,
            [variantName, colorId, materialId, v.is_active, variantId]
          );
        } else {
          // If this variant is default, ensure no other default for the product
          if (v.is_default) {
            await client.query(
              `UPDATE product_variants SET is_default = FALSE WHERE product_id = $1`,
              [productId]
            );
          }

          const insertVarRes = await client.query(
            `INSERT INTO product_variants (
               company_id, product_id, variant_code, variant_name,
               color_id, material_id, is_default, is_active, created_by
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8, 1
             ) RETURNING id`,
            [
              cId,
              productId,
              variantCode,
              variantName,
              colorId,
              materialId,
              v.is_default,
              v.is_active,
            ]
          );
          variantId = insertVarRes.rows[0].id;
          totalVariantsSeeded++;
        }

        variantIdMap.set(v.sku, variantId);

        // Check or insert into product_variant_items (Level 3 SKU/Size item)
        if (v.is_default) {
          await client.query(
            `UPDATE product_variant_items SET is_default = FALSE WHERE variant_id = $1 AND LOWER(sku) <> LOWER($2)`,
            [variantId, v.sku]
          );
        }

        const existingItemRes = await client.query(
          `SELECT id FROM product_variant_items WHERE company_id = $1 AND LOWER(sku) = LOWER($2) LIMIT 1`,
          [cId, v.sku]
        );

        let variantItemId;
        if (existingItemRes.rows.length > 0) {
          variantItemId = existingItemRes.rows[0].id;
          await client.query(
            `UPDATE product_variant_items
             SET product_id = $1,
                 variant_id = $2,
                 size_group_id = $3,
                 size_id = $4,
                 unit_id = $5,
                 is_default = $6,
                 is_active = $7,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $8`,
            [
              productId,
              variantId,
              sizeGroupId,
              sizeId,
              unitId,
              v.is_default,
              v.is_active,
              variantItemId,
            ]
          );
        } else {
          const insertItemRes = await client.query(
            `INSERT INTO product_variant_items (
               company_id, product_id, variant_id, size_group_id, size_id,
               sku, unit_id, track_stock, allow_negative_stock, is_default, is_active, created_by
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, TRUE, FALSE, $8, $9, 1
             ) RETURNING id`,
            [
              cId,
              productId,
              variantId,
              sizeGroupId,
              sizeId,
              v.sku,
              unitId,
              v.is_default,
              v.is_active,
            ]
          );
          variantItemId = insertItemRes.rows[0].id;
        }
        variantItemIdMap.set(v.sku, variantItemId);
      }

      // ----------------------------------------------------
      // 3. Seed Product Barcodes
      // ----------------------------------------------------
      for (const b of SAMPLE_BARCODES) {
        const productId = productIdMap.get(b.product_code);
        const variantId = variantIdMap.get(b.variant_sku);
        const variantItemId = variantItemIdMap.get(b.variant_sku);
        if (!productId || !variantId || !variantItemId) continue;

        if (b.is_primary) {
          await client.query(
            `UPDATE product_barcodes SET is_primary = FALSE WHERE variant_id = $1 AND barcode <> $2`,
            [variantId, b.barcode]
          );
        }

        const existingBcRes = await client.query(
          `SELECT id FROM product_barcodes WHERE company_id = $1 AND barcode = $2 LIMIT 1`,
          [cId, b.barcode]
        );

        if (existingBcRes.rows.length > 0) {
          await client.query(
            `UPDATE product_barcodes
             SET product_id = $1,
                 variant_id = $2,
                 variant_item_id = $3,
                 barcode_type = $4,
                 is_primary = $5,
                 is_active = $6
             WHERE id = $7`,
            [productId, variantId, variantItemId, b.barcode_type, b.is_primary, b.is_active, existingBcRes.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO product_barcodes (
               company_id, product_id, variant_id, variant_item_id, barcode, barcode_type, is_primary, is_active, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)`,
            [cId, productId, variantId, variantItemId, b.barcode, b.barcode_type, b.is_primary, b.is_active]
          );
        }
        totalBarcodesSeeded++;
      }

      // ----------------------------------------------------
      // 4. Seed Product Images
      // ----------------------------------------------------
      for (const img of SAMPLE_IMAGES) {
        const productId = productIdMap.get(img.product_code);
        if (!productId) continue;

        const variantId = img.variant_sku ? variantIdMap.get(img.variant_sku) : null;

        if (img.is_primary) {
          if (variantId) {
            await client.query(
              `UPDATE product_images SET is_primary = FALSE WHERE variant_id = $1 AND image_url <> $2`,
              [variantId, img.image_url]
            );
          } else {
            await client.query(
              `UPDATE product_images SET is_primary = FALSE WHERE product_id = $1 AND variant_id IS NULL AND image_url <> $2`,
              [productId, img.image_url]
            );
          }
        }

        const existingImgRes = await client.query(
          `SELECT id FROM product_images 
           WHERE company_id = $1 
             AND product_id = $2 
             AND ((variant_id = $3) OR (variant_id IS NULL AND $3 IS NULL))
             AND image_url = $4
           LIMIT 1`,
          [cId, productId, variantId, img.image_url]
        );

        if (existingImgRes.rows.length > 0) {
          await client.query(
            `UPDATE product_images
             SET alt_text = $1,
                 display_order = $2,
                 is_primary = $3,
                 is_active = $4
             WHERE id = $5`,
            [img.alt_text, img.display_order, img.is_primary, img.is_active, existingImgRes.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO product_images (
               company_id, product_id, variant_id, image_url, alt_text, display_order, is_primary, is_active, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)`,
            [
              cId,
              productId,
              variantId,
              img.image_url,
              img.alt_text,
              img.display_order,
              img.is_primary,
              img.is_active,
            ]
          );
        }
        totalImagesSeeded++;
      }

      // ----------------------------------------------------
      // 5. Seed Product Prices
      // ----------------------------------------------------
      for (const pr of SAMPLE_PRICES) {
        const productId = productIdMap.get(pr.product_code);
        const variantId = variantIdMap.get(pr.variant_sku);
        const variantItemId = variantItemIdMap.get(pr.variant_sku);
        if (!productId || !variantId || !variantItemId) continue;

        const existingPrRes = await client.query(
          `SELECT id FROM product_prices 
           WHERE company_id = $1 
             AND product_id = $2 
             AND variant_id = $3
             AND variant_item_id = $4
             AND price_type = $5
           LIMIT 1`,
          [cId, productId, variantId, variantItemId, pr.price_type]
        );

        if (existingPrRes.rows.length > 0) {
          await client.query(
            `UPDATE product_prices
             SET purchase_price = $1,
                 cost_price = $2,
                 mrp = $3,
                 selling_price = $4,
                 min_selling_price = $5,
                 currency_code = $6,
                 is_active = $7,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $8`,
            [
              pr.purchase_price,
              pr.cost_price,
              pr.mrp,
              pr.selling_price,
              pr.min_selling_price,
              pr.currency_code,
              pr.is_active,
              existingPrRes.rows[0].id,
            ]
          );
        } else {
          await client.query(
            `INSERT INTO product_prices (
               company_id, product_id, variant_id, variant_item_id, price_type, purchase_price,
               cost_price, mrp, selling_price, min_selling_price, currency_code,
               is_active, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 1)`,
            [
              cId,
              productId,
              variantId,
              variantItemId,
              pr.price_type,
              pr.purchase_price,
              pr.cost_price,
              pr.mrp,
              pr.selling_price,
              pr.min_selling_price,
              pr.currency_code,
              pr.is_active,
            ]
          );
        }
        totalPricesSeeded++;
      }

      // ----------------------------------------------------
      // 6. Seed Product Taxes
      // ----------------------------------------------------
      for (const tx of SAMPLE_TAXES) {
        const productId = productIdMap.get(tx.product_code);
        if (!productId) continue;

        const variantId = tx.variant_sku ? variantIdMap.get(tx.variant_sku) : null;

        // Resolve Tax ID
        const taxRes = await client.query(
          `SELECT id FROM taxes 
           WHERE company_id = $1 
             AND (LOWER(tax_code) = LOWER($2) OR rate = $3)
           LIMIT 1`,
          [cId, tx.tax_code, tx.rate]
        );
        const taxId = taxRes.rows[0]?.id;
        if (!taxId) {
          console.warn(`⚠️ Tax slab '${tx.tax_code}' not found for company ${cId}, skipping tax mapping for ${tx.product_code}`);
          continue;
        }

        if (tx.is_primary && variantId) {
          await client.query(
            `UPDATE product_taxes SET is_primary = FALSE WHERE variant_id = $1 AND tax_id <> $2`,
            [variantId, taxId]
          );
        }

        const existingTxRes = await client.query(
          `SELECT id FROM product_taxes 
           WHERE company_id = $1 
             AND product_id = $2 
             AND ((variant_id = $3) OR (variant_id IS NULL AND $3 IS NULL))
             AND tax_id = $4
           LIMIT 1`,
          [cId, productId, variantId, taxId]
        );

        if (existingTxRes.rows.length > 0) {
          await client.query(
            `UPDATE product_taxes
             SET is_primary = $1,
                 is_active = $2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3`,
            [tx.is_primary, tx.is_active, existingTxRes.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO product_taxes (
               company_id, product_id, variant_id, tax_id, is_primary, is_active, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, 1)`,
            [cId, productId, variantId, taxId, tx.is_primary, tx.is_active]
          );
        }
        totalTaxesSeeded++;
      }

      console.log(
        `  ✓ Company ${cId}: ${productIdMap.size} products, ${variantIdMap.size} variants, barcodes, images, prices & taxes seeded.`
      );
    }

    await client.query('COMMIT');

    return {
      totalCompanies: targetCompanies.length,
      totalProductsSeeded,
      totalVariantsSeeded,
      totalBarcodesSeeded,
      totalImagesSeeded,
      totalPricesSeeded,
      totalTaxesSeeded,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding products module:', error.message);
    throw error;
  } finally {
    client.release();
  }
};

// Standalone execution support
if (process.argv[1] && process.argv[1].endsWith('product.seeder.js')) {
  import('dotenv').then((dotenv) => {
    dotenv.default.config();
    import('../connection.js').then(async ({ connectDatabase }) => {
      try {
        await connectDatabase();
        const stats = await seedProducts();
        console.log('\n✅ [SEEDER:PRODUCTS] Standalone product seeding complete:');
        console.log(`   - Products : ${stats.totalProductsSeeded}`);
        console.log(`   - Variants : ${stats.totalVariantsSeeded}`);
        console.log(`   - Barcodes : ${stats.totalBarcodesSeeded}`);
        console.log(`   - Images   : ${stats.totalImagesSeeded}`);
        console.log(`   - Prices   : ${stats.totalPricesSeeded}`);
        console.log(`   - Taxes    : ${stats.totalTaxesSeeded}`);
        process.exit(0);
      } catch (err) {
        console.error('❌ [SEEDER:PRODUCTS] Standalone seeding failed:', err.message);
        process.exit(1);
      }
    });
  });
}

export default {
  SAMPLE_PRODUCTS,
  SAMPLE_VARIANTS,
  SAMPLE_BARCODES,
  SAMPLE_IMAGES,
  SAMPLE_PRICES,
  SAMPLE_TAXES,
  seedProducts,
};

