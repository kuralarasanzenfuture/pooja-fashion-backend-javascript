export const STOCK_LOCATION_TYPES = Object.freeze({
  SHOP: 'shop',
  WAREHOUSE: 'warehouse',
  DAMAGED: 'damaged',
  QUARANTINE: 'quarantine',
  TRANSIT: 'transit',
});

export const STOCK_LOCATION_SORT_FIELDS = Object.freeze({
  ID: 'id',
  LOCATION_CODE: 'location_code',
  LOCATION_NAME: 'location_name',
  LOCATION_TYPE: 'location_type',
  IS_DEFAULT: 'is_default',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

export const DEFAULT_STOCK_LOCATIONS = Object.freeze([
  {
    location_code: 'MAIN-SHOP',
    location_name: 'Main Showroom / POS Floor',
    location_type: 'shop',
    description: 'Primary retail showroom display and POS billing stock location',
    is_default: true,
    is_active: true,
  },
  {
    location_code: 'MAIN-WH',
    location_name: 'Central Warehouse / Godown',
    location_type: 'warehouse',
    description: 'Primary bulk inward and GRN receiving warehouse location',
    is_default: false,
    is_active: true,
  },
  {
    location_code: 'DAMAGED-BIN',
    location_name: 'Damaged & Quarantine Store',
    location_type: 'damaged',
    description: 'Holding area for defective, soiled, or supplier-return pieces',
    is_default: false,
    is_active: true,
  },
]);
