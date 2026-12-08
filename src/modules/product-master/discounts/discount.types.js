/**
 * @fileoverview Discount Types and Constants Definition (034_discounts.sql)
 */

/**
 * Supported Discount Types matching chk_discounts_type constraint
 * @readonly
 * @enum {string}
 */
export const DISCOUNT_TYPES = Object.freeze({
  PERCENTAGE: 'PERCENTAGE',
  FIXED_AMOUNT: 'FIXED_AMOUNT',
});

/**
 * Campaign Lifecycle Statuses derived from is_active, start_at, and end_at
 * @readonly
 * @enum {string}
 */
export const CAMPAIGN_STATUSES = Object.freeze({
  ACTIVE: 'ACTIVE',
  UPCOMING: 'UPCOMING',
  EXPIRED: 'EXPIRED',
  INACTIVE: 'INACTIVE',
});

/**
 * Standard Promotional Discount Templates for Retail & Apparel
 * @readonly
 */
export const STANDARD_DISCOUNT_TEMPLATES = Object.freeze([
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
]);

/**
 * Valid Sort Fields for Discounts
 * @readonly
 * @enum {string}
 */
export const DISCOUNT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  DISCOUNT_CODE: 'discount_code',
  DISCOUNT_NAME: 'discount_name',
  DISCOUNT_TYPE: 'discount_type',
  DISCOUNT_VALUE: 'discount_value',
  PRIORITY: 'priority',
  START_AT: 'start_at',
  END_AT: 'end_at',
  IS_ACTIVE: 'is_active',
  IS_STACKABLE: 'is_stackable',
  CREATED_AT: 'created_at',
});

/**
 * @typedef {Object} DiscountDTO
 * @property {string} id
 * @property {string} company_id
 * @property {string|null} [company_name]
 * @property {string|null} [company_code]
 * @property {string} discount_code
 * @property {string} discount_name
 * @property {string} discount_type
 * @property {number} discount_value
 * @property {number|null} minimum_quantity
 * @property {number|null} maximum_discount
 * @property {string|null} start_at
 * @property {string|null} end_at
 * @property {number} priority
 * @property {boolean} is_stackable
 * @property {boolean} is_active
 * @property {'ACTIVE'|'UPCOMING'|'EXPIRED'|'INACTIVE'} campaign_status
 * @property {boolean} is_currently_valid
 * @property {string|null} created_by
 * @property {string|null} [created_by_name]
 * @property {string|null} updated_by
 * @property {string|null} [updated_by_name]
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * @typedef {Object} DiscountCalculationResult
 * @property {number} original_amount
 * @property {number} quantity
 * @property {string} discount_type
 * @property {number} discount_value
 * @property {number} raw_discount
 * @property {number} applied_discount
 * @property {number|null} maximum_discount_cap
 * @property {number} final_amount
 * @property {number} savings_percentage
 * @property {boolean} is_applicable
 * @property {string|null} [reason_inapplicable]
 */
