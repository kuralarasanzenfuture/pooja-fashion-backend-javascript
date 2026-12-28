/**
 * Roles Utility Module
 * Provides meaningful role code generation, standard system role definitions,
 * and RBAC helper functions.
 */

/**
 * Standard System Roles definitions seeded for every company.
 * System roles are critical for RBAC and protected against deletion.
 */
export const DEFAULT_SYSTEM_ROLES = [
  {
    role_code: 'SUPERADMIN',
    role_name: 'Super Admin',
    description: 'Full system and company access with unrestricted administrative privileges',
    is_system_role: true,
    is_active: true,
  },
  {
    role_code: 'ADMIN',
    role_name: 'Admin',
    description: 'Company administrator with full operational, branch, and staff management access',
    is_system_role: true,
    is_active: true,
  },
];

/**
 * Standard Company Business Roles provisioned idempotently per company.
 */
export const DEFAULT_COMPANY_ROLES = [
  {
    role_code: 'COMPANY_ADMIN',
    role_name: 'Company Admin',
    description: 'Manage company settings, employees, roles and business operations.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'MANAGER',
    role_name: 'Manager',
    description: 'Manage daily business operations and supervise staff.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'ACCOUNTANT',
    role_name: 'Accountant',
    description: 'Manage accounting, financial records, expenses and reports.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'PURCHASE_MANAGER',
    role_name: 'Purchase Manager',
    description: 'Manage suppliers, purchase orders, invoices and returns.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'SALES_MANAGER',
    role_name: 'Sales Manager',
    description: 'Manage sales, billing, sales returns and reports.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'CASHIER',
    role_name: 'Cashier',
    description: 'Create POS bills and accept customer payments.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'INVENTORY_MANAGER',
    role_name: 'Inventory Manager',
    description: 'Manage products, variants, stock and inventory reports.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'STORE_KEEPER',
    role_name: 'Store Keeper',
    description: 'Handle stock receiving, transfers and physical stock counts.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'STAFF',
    role_name: 'Staff',
    description: 'Standard employee access based on assigned permissions.',
    is_system_role: false,
    is_active: true,
  },
  {
    role_code: 'VIEWER',
    role_name: 'Viewer',
    description: 'Read-only access to permitted business information.',
    is_system_role: false,
    is_active: true,
  },
];

/**
 * Semantic alias mapping for common role names to ensure clean, meaningful standard codes.
 */
const COMMON_ROLE_CODE_MAP = {
  'super admin': 'SUPERADMIN',
  superadmin: 'SUPERADMIN',
  'super administrator': 'SUPERADMIN',
  admin: 'ADMIN',
  administrator: 'ADMIN',
  'company admin': 'COMPANY_ADMIN',
  manager: 'MANAGER',
  'store manager': 'STORE_MANAGER',
  'branch manager': 'BRANCH_MANAGER',
  'purchase manager': 'PURCHASE_MANAGER',
  'sales manager': 'SALES_MANAGER',
  cashier: 'CASHIER',
  'sales executive': 'SALES_EXECUTIVE',
  'sales associate': 'SALES_ASSOCIATE',
  'inventory manager': 'INVENTORY_MANAGER',
  'store keeper': 'STORE_KEEPER',
  'stock controller': 'STOCK_CONTROLLER',
  accountant: 'ACCOUNTANT',
  'finance manager': 'FINANCE_MANAGER',
  staff: 'STAFF',
  viewer: 'VIEWER',
};

/**
 * Sanitize and format a role code string
 * Converts to uppercase alphanumeric with single underscores
 *
 * @param {string} code
 * @returns {string}
 */
export const sanitizeRoleCode = (code) => {
  if (!code || typeof code !== 'string') return '';
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 50);
};

/**
 * Generate a meaningful, clean, standardized role code from role name.
 * Handles semantic standard names, slug conversion, and uniqueness checks.
 *
 * Examples:
 * - "Super Admin" -> "SUPERADMIN"
 * - "Admin" -> "ADMIN"
 * - "Store Manager" -> "STORE_MANAGER"
 * - "Senior Cashier" -> "SENIOR_CASHIER"
 * - Duplicate "Cashier" -> "CASHIER_01", "CASHIER_02"
 *
 * @param {Object} params
 * @param {string} params.roleName - Human-friendly name of the role
 * @param {string[]} [params.existingCodes=[]] - Already assigned role codes for the company
 * @returns {string} - Meaningful unique uppercase role code
 */
export const generateRoleCode = ({ roleName, existingCodes = [] }) => {
  if (!roleName || typeof roleName !== 'string') {
    throw new Error('Role name is required to generate a role code');
  }

  const normalizedName = roleName.trim().toLowerCase();
  const existingSet = new Set(existingCodes.map((c) => c.toUpperCase()));

  // 1. Check known semantic mapping
  let baseCode = COMMON_ROLE_CODE_MAP[normalizedName];

  // 2. Otherwise convert role name to SNAKE_CASE
  if (!baseCode) {
    baseCode = sanitizeRoleCode(roleName);
  }

  // Fallback if empty or invalid characters
  if (!baseCode) {
    baseCode = 'ROLE';
  }

  // Guarantee max length with space for suffix
  if (baseCode.length > 44) {
    baseCode = baseCode.slice(0, 44).replace(/_$/, '');
  }

  // If candidate is unique, return immediately
  if (!existingSet.has(baseCode)) {
    return baseCode;
  }

  // 3. Collision resolution: Append sequential numbers (_01, _02, ...)
  let sequence = 1;
  while (sequence < 1000) {
    const suffix = `_${String(sequence).padStart(2, '0')}`;
    const candidate = `${baseCode}${suffix}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
    sequence++;
  }

  return `${baseCode}_${Date.now().toString().slice(-4)}`;
};

/**
 * Check if a role is a protected system role
 *
 * @param {Object} role - Role object
 * @returns {boolean}
 */
export const isSystemRole = (role) => {
  if (!role) return false;
  return Boolean(role.is_system_role || role.isSystemRole);
};

export default {
  DEFAULT_SYSTEM_ROLES,
  DEFAULT_COMPANY_ROLES,
  sanitizeRoleCode,
  generateRoleCode,
  isSystemRole,
};
