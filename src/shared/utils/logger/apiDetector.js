/**
 * Centralized API Debugging & Logging System
 * API Detector
 *
 * Automatically associates incoming HTTP requests with:
 * - Module
 * - Category
 * - Subcategory
 * - Controller
 * - Service
 * - Operation / Database action
 *
 * Honors explicit route metadata (req.apiContext) when present, and dynamically
 * infers metadata across all existing and future backend endpoints.
 */

const MODULE_DEFINITIONS = [
  {
    prefix: '/api/categories',
    module: 'CATEGORY',
    category: 'CATEGORY MANAGEMENT',
    service: 'CategoryService',
    controllerBase: 'categoryController',
  },
  {
    prefix: '/api/product-master/categories',
    module: 'CATEGORY',
    category: 'CATEGORY MANAGEMENT',
    service: 'CategoryService',
    controllerBase: 'categoryController',
  },
  {
    prefix: '/api/subcategories',
    module: 'SUBCATEGORY',
    category: 'SUBCATEGORY MANAGEMENT',
    service: 'SubCategoryService',
    controllerBase: 'subCategoryController',
  },
  {
    prefix: '/api/sub-categories',
    module: 'SUBCATEGORY',
    category: 'SUBCATEGORY MANAGEMENT',
    service: 'SubCategoryService',
    controllerBase: 'subCategoryController',
  },
  {
    prefix: '/api/product-master/subcategories',
    module: 'SUBCATEGORY',
    category: 'SUBCATEGORY MANAGEMENT',
    service: 'SubCategoryService',
    controllerBase: 'subCategoryController',
  },
  {
    prefix: '/api/product-master/sub-categories',
    module: 'SUBCATEGORY',
    category: 'SUBCATEGORY MANAGEMENT',
    service: 'SubCategoryService',
    controllerBase: 'subCategoryController',
  },
  {
    prefix: '/api/auth',
    module: 'AUTH',
    category: 'AUTHENTICATION',
    service: 'AuthService',
    controllerBase: 'authController',
  },
  {
    prefix: '/api/users',
    module: 'USER',
    category: 'USER MANAGEMENT',
    service: 'UserService',
    controllerBase: 'userController',
  },
  {
    prefix: '/api/roles',
    module: 'ROLE',
    category: 'ROLE & PERMISSION MANAGEMENT',
    service: 'RoleService',
    controllerBase: 'roleController',
  },
  {
    prefix: '/api/companies',
    module: 'COMPANY',
    category: 'COMPANY MANAGEMENT',
    service: 'CompanyService',
    controllerBase: 'companyController',
  },
  {
    prefix: '/api/company-addresses',
    module: 'COMPANY_ADDRESS',
    category: 'COMPANY MANAGEMENT',
    service: 'CompanyAddressService',
    controllerBase: 'companyAddressController',
  },
  {
    prefix: '/api/company-contacts',
    module: 'COMPANY_CONTACT',
    category: 'COMPANY MANAGEMENT',
    service: 'CompanyContactService',
    controllerBase: 'companyContactController',
  },
  {
    prefix: '/api/company-tax-details',
    module: 'COMPANY_TAX',
    category: 'COMPANY MANAGEMENT',
    service: 'CompanyTaxService',
    controllerBase: 'companyTaxController',
  },
  {
    prefix: '/api/branches',
    module: 'BRANCH',
    category: 'BRANCH MANAGEMENT',
    service: 'BranchService',
    controllerBase: 'branchController',
  },
  {
    prefix: '/api/branch-addresses',
    module: 'BRANCH_ADDRESS',
    category: 'BRANCH MANAGEMENT',
    service: 'BranchAddressService',
    controllerBase: 'branchAddressController',
  },
  {
    prefix: '/api/branch-contacts',
    module: 'BRANCH_CONTACT',
    category: 'BRANCH MANAGEMENT',
    service: 'BranchContactService',
    controllerBase: 'branchContactController',
  },
  {
    prefix: '/api/employees',
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeService',
    controllerBase: 'employeeController',
  },
  {
    prefix: '/api/products',
    module: 'PRODUCT',
    category: 'PRODUCT CATALOG',
    service: 'ProductService',
    controllerBase: 'productController',
  },
  {
    prefix: '/api/product-variants',
    module: 'PRODUCT_VARIANT',
    category: 'PRODUCT CATALOG',
    service: 'ProductVariantService',
    controllerBase: 'productVariantController',
  },
  {
    prefix: '/api/product-barcodes',
    module: 'PRODUCT_BARCODE',
    category: 'PRODUCT CATALOG',
    service: 'ProductBarcodeService',
    controllerBase: 'productBarcodeController',
  },
  {
    prefix: '/api/product-images',
    module: 'PRODUCT_IMAGE',
    category: 'PRODUCT CATALOG',
    service: 'ProductImageService',
    controllerBase: 'productImageController',
  },
  {
    prefix: '/api/brands',
    module: 'BRAND',
    category: 'PRODUCT MASTER',
    service: 'BrandService',
    controllerBase: 'brandController',
  },
  {
    prefix: '/api/size-groups',
    module: 'SIZE_GROUP',
    category: 'PRODUCT MASTER',
    service: 'SizeGroupService',
    controllerBase: 'sizeGroupController',
  },
  {
    prefix: '/api/sizes',
    module: 'SIZE',
    category: 'PRODUCT MASTER',
    service: 'SizeService',
    controllerBase: 'sizeController',
  },
  {
    prefix: '/api/colors',
    module: 'COLOR',
    category: 'PRODUCT MASTER',
    service: 'ColorService',
    controllerBase: 'colorController',
  },
  {
    prefix: '/api/materials',
    module: 'MATERIAL',
    category: 'PRODUCT MASTER',
    service: 'MaterialService',
    controllerBase: 'materialController',
  },
  {
    prefix: '/api/units',
    module: 'UNIT',
    category: 'PRODUCT MASTER',
    service: 'UnitService',
    controllerBase: 'unitController',
  },
  {
    prefix: '/api/product-types',
    module: 'PRODUCT_TYPE',
    category: 'PRODUCT MASTER',
    service: 'ProductTypeService',
    controllerBase: 'productTypeController',
  },
  {
    prefix: '/api/taxes',
    module: 'TAX',
    category: 'TAX MANAGEMENT',
    service: 'TaxService',
    controllerBase: 'taxController',
  },
  {
    prefix: '/api/product-taxes',
    module: 'PRODUCT_TAX',
    category: 'TAX MANAGEMENT',
    service: 'ProductTaxService',
    controllerBase: 'productTaxController',
  },
  {
    prefix: '/api/product-discounts',
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    service: 'ProductDiscountService',
    controllerBase: 'productDiscountController',
  },
  {
    prefix: '/api/discounts',
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    service: 'DiscountService',
    controllerBase: 'discountController',
  },
  {
    prefix: '/api/banks',
    module: 'BANK',
    category: 'BANK MANAGEMENT',
    service: 'BankService',
    controllerBase: 'bankController',
  },
  {
    prefix: '/api/bank-identifiers',
    module: 'BANK_IDENTIFIER',
    category: 'BANK MANAGEMENT',
    service: 'BankIdentifierService',
    controllerBase: 'bankIdentifierController',
  },
  {
    prefix: '/api/company-banks',
    module: 'COMPANY_BANK',
    category: 'BANK MANAGEMENT',
    service: 'CompanyBankService',
    controllerBase: 'companyBankController',
  },
  {
    prefix: '/api/customer-groups',
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerGroupService',
    controllerBase: 'customerGroupController',
  },
  {
    prefix: '/api/customer-addresses',
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerAddressService',
    controllerBase: 'customerAddressController',
  },
  {
    prefix: '/api/customer-contacts',
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerContactService',
    controllerBase: 'customerContactController',
  },
  {
    prefix: '/api/customer-documents',
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerDocumentService',
    controllerBase: 'customerDocumentController',
  },
  {
    prefix: '/api/customer-transactions',
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerTransactionService',
    controllerBase: 'customerTransactionController',
  },
  {
    prefix: '/api/customer-receipt-allocations',
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerReceiptAllocationService',
    controllerBase: 'customerReceiptAllocationController',
  },
  {
    prefix: '/api/customer-receipts',
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerReceiptService',
    controllerBase: 'customerReceiptController',
  },
  {
    prefix: '/api/customers',
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerService',
    controllerBase: 'customerController',
  },
  {
    prefix: '/api/customer-management',
    module: 'CUSTOMER_MANAGEMENT',
    category: 'CUSTOMER MANAGEMENT',
    service: 'CustomerManagementService',
    controllerBase: 'customerManagementController',
  },
  {
    prefix: '/api/supplier-groups',
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierGroupService',
    controllerBase: 'supplierGroupController',
  },
  {
    prefix: '/api/supplier-addresses',
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierAddressService',
    controllerBase: 'supplierAddressController',
  },
  {
    prefix: '/api/supplier-contacts',
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierContactService',
    controllerBase: 'supplierContactController',
  },
  {
    prefix: '/api/supplier-bank-accounts',
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierBankAccountService',
    controllerBase: 'supplierBankAccountController',
  },
  {
    prefix: '/api/supplier-documents',
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierDocumentService',
    controllerBase: 'supplierDocumentController',
  },
  {
    prefix: '/api/supplier-transactions',
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierTransactionService',
    controllerBase: 'supplierTransactionController',
  },
  {
    prefix: '/api/suppliers',
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierService',
    controllerBase: 'supplierController',
  },
  {
    prefix: '/api/supplier-management',
    module: 'SUPPLIER_MANAGEMENT',
    category: 'SUPPLIER MANAGEMENT',
    service: 'SupplierManagementService',
    controllerBase: 'supplierManagementController',
  },
  {
    prefix: '/api/stock-locations',
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    service: 'StockLocationService',
    controllerBase: 'stockLocationController',
  },
  {
    prefix: '/api/stock-balances',
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    service: 'StockBalanceService',
    controllerBase: 'stockBalanceController',
  },
  {
    prefix: '/api/stock-movements',
    module: 'STOCK_MOVEMENT',
    category: 'STOCK MANAGEMENT',
    service: 'StockMovementService',
    controllerBase: 'stockMovementController',
  },
  {
    prefix: '/api/stock-transfers',
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    service: 'StockTransferService',
    controllerBase: 'stockTransferController',
  },
  {
    prefix: '/api/stock-adjustments',
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    service: 'StockAdjustmentService',
    controllerBase: 'stockAdjustmentController',
  },
  {
    prefix: '/api/stock-counts',
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    service: 'StockCountService',
    controllerBase: 'stockCountController',
  },
  {
    prefix: '/api/stock-reservations',
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    service: 'StockReservationService',
    controllerBase: 'stockReservationController',
  },
  {
    prefix: '/api/stock-management',
    module: 'STOCK_MANAGEMENT',
    category: 'STOCK MANAGEMENT',
    service: 'StockManagementService',
    controllerBase: 'stockManagementController',
  },
  {
    prefix: '/api/purchase-orders',
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchaseOrderService',
    controllerBase: 'purchaseOrderController',
  },
  {
    prefix: '/api/goods-receipts',
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    service: 'GoodsReceiptService',
    controllerBase: 'goodsReceiptController',
  },
  {
    prefix: '/api/purchase-invoices',
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchaseInvoiceService',
    controllerBase: 'purchaseInvoiceController',
  },
  {
    prefix: '/api/purchase-payment-allocations',
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchasePaymentAllocationService',
    controllerBase: 'purchasePaymentAllocationController',
  },
  {
    prefix: '/api/purchase-payments',
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchasePaymentService',
    controllerBase: 'purchasePaymentController',
  },
  {
    prefix: '/api/purchase-returns',
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchaseReturnService',
    controllerBase: 'purchaseReturnController',
  },
  {
    prefix: '/api/purchase-management',
    module: 'PURCHASE_MANAGEMENT',
    category: 'PURCHASE MANAGEMENT',
    service: 'PurchaseManagementService',
    controllerBase: 'purchaseManagementController',
  },
  {
    prefix: '/api/pos-registers',
    module: 'POS_REGISTER',
    category: 'POS',
    service: 'PosRegisterService',
    controllerBase: 'posRegisterController',
  },
  {
    prefix: '/api/pos-register-sessions',
    module: 'POS_SESSION',
    category: 'POS',
    service: 'PosSessionService',
    controllerBase: 'posSessionController',
  },
  {
    prefix: '/api/pos-sessions',
    module: 'POS_SESSION',
    category: 'POS',
    service: 'PosSessionService',
    controllerBase: 'posSessionController',
  },
  {
    prefix: '/api/payment-methods',
    module: 'PAYMENT_METHOD',
    category: 'POS',
    service: 'PaymentMethodService',
    controllerBase: 'paymentMethodController',
  },
  {
    prefix: '/api/sales-returns',
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    service: 'SalesReturnService',
    controllerBase: 'salesReturnController',
  },
  {
    prefix: '/api/sales-exchanges',
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    service: 'SalesExchangeService',
    controllerBase: 'salesExchangeController',
  },
  {
    prefix: '/api/sales',
    module: 'SALES',
    category: 'POS BILLING',
    service: 'SaleService',
    controllerBase: 'saleController',
  },
  {
    prefix: '/api/pos',
    module: 'POS',
    category: 'POS',
    service: 'PosService',
    controllerBase: 'posController',
  },
  {
    prefix: '/api/dashboard',
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    service: 'DashboardService',
    controllerBase: 'dashboardController',
  },
  {
    prefix: '/api/departments',
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'DepartmentService',
    controllerBase: 'departmentController',
  },
  {
    prefix: '/api/employee-designations',
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeDesignationService',
    controllerBase: 'employeeDesignationController',
  },
  {
    prefix: '/api/designations',
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeDesignationService',
    controllerBase: 'employeeDesignationController',
  },
  {
    prefix: '/api/employee-branch-assignments',
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeBranchAssignmentService',
    controllerBase: 'employeeBranchAssignmentController',
  },
  {
    prefix: '/api/employee-emergency-contacts',
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeEmergencyContactService',
    controllerBase: 'employeeEmergencyContactController',
  },
  {
    prefix: '/api/employee-bank-accounts',
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeBankAccountService',
    controllerBase: 'employeeBankAccountController',
  },
  {
    prefix: '/api/employee-documents',
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeDocumentService',
    controllerBase: 'employeeDocumentController',
  },
  {
    prefix: '/api/employee-shifts',
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeShiftService',
    controllerBase: 'employeeShiftController',
  },
  {
    prefix: '/api/shifts',
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeShiftService',
    controllerBase: 'employeeShiftController',
  },
  {
    prefix: '/api/employee-salary-history',
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeSalaryHistoryService',
    controllerBase: 'employeeSalaryHistoryController',
  },
  {
    prefix: '/api/employee-shift-assignments',
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeShiftAssignmentService',
    controllerBase: 'employeeShiftAssignmentController',
  },
  {
    prefix: '/api/employee-attendance-logs',
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeAttendanceLogService',
    controllerBase: 'employeeAttendanceLogController',
  },
  {
    prefix: '/api/attendance-logs',
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeAttendanceLogService',
    controllerBase: 'employeeAttendanceLogController',
  },
  {
    prefix: '/api/employee-attendance',
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeAttendanceService',
    controllerBase: 'employeeAttendanceController',
  },
  {
    prefix: '/api/attendance',
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeAttendanceService',
    controllerBase: 'employeeAttendanceController',
  },
  {
    prefix: '/api/employee-management',
    module: 'EMPLOYEE_MANAGEMENT',
    category: 'EMPLOYEE MANAGEMENT',
    service: 'EmployeeManagementService',
    controllerBase: 'employeeManagementController',
  },
  {
    prefix: '/api/modules-actions',
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    service: 'ModuleActionService',
    controllerBase: 'moduleActionController',
  },
  {
    prefix: '/api/module-actions',
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    service: 'ModuleActionService',
    controllerBase: 'moduleActionController',
  },
  {
    prefix: '/api/modules',
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    service: 'ModuleService',
    controllerBase: 'moduleController',
  },
  {
    prefix: '/api/role-permissions',
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    service: 'RolePermissionService',
    controllerBase: 'rolePermissionController',
  },
  {
    prefix: '/api/user-permissions',
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    service: 'UserPermissionService',
    controllerBase: 'userPermissionController',
  },
  {
    prefix: '/api/permissions',
    module: 'PERMISSIONS',
    category: 'ACCESS CONTROL',
    service: 'PermissionService',
    controllerBase: 'permissionController',
  },
  {
    prefix: '/api/reports/sales',
    module: 'REPORTS',
    category: 'SALES REPORTS',
    service: 'salesReportService',
    controllerBase: 'salesReportController',
  },
  {
    prefix: '/api/reports/purchases',
    module: 'REPORTS',
    category: 'PURCHASE REPORTS',
    service: 'purchaseReportService',
    controllerBase: 'purchaseReportController',
  },
  {
    prefix: '/api/reports/inventory',
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    service: 'inventoryReportService',
    controllerBase: 'inventoryReportController',
  },
  {
    prefix: '/api/reports/customers',
    module: 'REPORTS',
    category: 'CUSTOMER REPORTS',
    service: 'customerReportService',
    controllerBase: 'customerReportController',
  },
  {
    prefix: '/api/reports/suppliers',
    module: 'REPORTS',
    category: 'SUPPLIER REPORTS',
    service: 'supplierReportService',
    controllerBase: 'supplierReportController',
  },
  {
    prefix: '/api/reports/finance',
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    service: 'financeReportService',
    controllerBase: 'financeReportController',
  },
  {
    prefix: '/api/reports/tax',
    module: 'REPORTS',
    category: 'TAX REPORTS',
    service: 'taxReportService',
    controllerBase: 'taxReportController',
  },
  {
    prefix: '/api/reports',
    module: 'REPORTS',
    category: 'REPORTS HUB',
    service: 'reportsService',
    controllerBase: 'reportsController',
  },
  {
    prefix: '/api/analysis/sales',
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    service: 'salesAnalyticsService',
    controllerBase: 'salesAnalyticsController',
  },
  {
    prefix: '/api/analytics/sales',
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    service: 'salesAnalyticsService',
    controllerBase: 'salesAnalyticsController',
  },
  {
    prefix: '/api/analysis/products',
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    service: 'productAnalyticsService',
    controllerBase: 'productAnalyticsController',
  },
  {
    prefix: '/api/analytics/products',
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    service: 'productAnalyticsService',
    controllerBase: 'productAnalyticsController',
  },
  {
    prefix: '/api/analysis/inventory',
    module: 'ANALYSIS',
    category: 'INVENTORY ANALYTICS',
    service: 'inventoryAnalyticsService',
    controllerBase: 'inventoryAnalyticsController',
  },
  {
    prefix: '/api/analytics/inventory',
    module: 'ANALYSIS',
    category: 'INVENTORY ANALYTICS',
    service: 'inventoryAnalyticsService',
    controllerBase: 'inventoryAnalyticsController',
  },
  {
    prefix: '/api/analysis/customers',
    module: 'ANALYSIS',
    category: 'CUSTOMER ANALYTICS',
    service: 'customerAnalyticsService',
    controllerBase: 'customerAnalyticsController',
  },
  {
    prefix: '/api/analytics/customers',
    module: 'ANALYSIS',
    category: 'CUSTOMER ANALYTICS',
    service: 'customerAnalyticsService',
    controllerBase: 'customerAnalyticsController',
  },
  {
    prefix: '/api/analysis/suppliers',
    module: 'ANALYSIS',
    category: 'SUPPLIER ANALYTICS',
    service: 'supplierAnalyticsService',
    controllerBase: 'supplierAnalyticsController',
  },
  {
    prefix: '/api/analytics/suppliers',
    module: 'ANALYSIS',
    category: 'SUPPLIER ANALYTICS',
    service: 'supplierAnalyticsService',
    controllerBase: 'supplierAnalyticsController',
  },
  {
    prefix: '/api/analysis/profit',
    module: 'ANALYSIS',
    category: 'PROFIT ANALYTICS',
    service: 'profitAnalyticsService',
    controllerBase: 'profitAnalyticsController',
  },
  {
    prefix: '/api/analytics/profit',
    module: 'ANALYSIS',
    category: 'PROFIT ANALYTICS',
    service: 'profitAnalyticsService',
    controllerBase: 'profitAnalyticsController',
  },
  {
    prefix: '/api/analysis',
    module: 'ANALYSIS',
    category: 'ANALYTICS HUB',
    service: 'analysisService',
    controllerBase: 'analysisController',
  },
  {
    prefix: '/api/analytics',
    module: 'ANALYSIS',
    category: 'ANALYTICS HUB',
    service: 'analysisService',
    controllerBase: 'analysisController',
  },
  {
    prefix: '/api/audit-logs',
    module: 'AUDIT_LOG',
    category: 'AUDIT MANAGEMENT',
    service: 'AuditLogService',
    controllerBase: 'auditLogController',
  },
  {
    prefix: '/health',
    module: 'SYSTEM',
    category: 'SYSTEM HEALTH',
    service: 'HealthService',
    controllerBase: 'healthController',
  },
  {
    prefix: '/api/health',
    module: 'SYSTEM',
    category: 'SYSTEM HEALTH',
    service: 'HealthService',
    controllerBase: 'healthController',
  },
];

/**
 * Clean path by removing query strings and trailing slashes
 */
const cleanPath = (url = '/') => {
  return (url || '/').split('?')[0].replace(/\/+$/, '') || '/';
};

/**
 * Detect or merge API context from HTTP request
 * @param {import('express').Request} req
 * @returns {Object} Complete API metadata context
 */
export const detectApiContext = (req) => {
  const explicit = req.apiContext || {};
  const method = (req.method || 'GET').toUpperCase();
  const url = req.originalUrl || req.url || '/';
  const path = cleanPath(url);

  // 1. Identify matched module definition (supports both /api/* and /api/v1/* prefixes)
  let matchedDef = MODULE_DEFINITIONS.find((def) => path.startsWith(def.prefix));
  if (!matchedDef && path.startsWith('/api/v1/')) {
    const normalizedV1Path = path.replace(/^\/api\/v1(\/|$)/, '/api$1');
    matchedDef = MODULE_DEFINITIONS.find((def) => normalizedV1Path.startsWith(def.prefix));
  }

  if (!matchedDef) {
    // Dynamic fallback for any unmatched module
    const segments = path.replace(/^\/api\//, '').split('/');
    const rootSegment = segments[0] || 'GENERAL';
    const formatted = rootSegment.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();

    matchedDef = {
      prefix: `/api/${rootSegment}`,
      module: formatted,
      category: `${formatted} MANAGEMENT`,
      service: `${formatted.charAt(0) + formatted.slice(1).toLowerCase()}Service`,
      controllerBase: `${formatted.toLowerCase()}Controller`,
    };
  }

  const moduleName = explicit.module || matchedDef.module;
  const categoryName = explicit.category || matchedDef.category;

  // 2. Derive Subcategory / Action if not explicitly specified
  let subcategory = explicit.subcategory;
  let controller = explicit.controller;
  let service = explicit.service || matchedDef.service;
  let operation = explicit.operation;
  let database = explicit.database;

  const targetId = req.params?.id || req.params?.companyId || null;
  const isImageEndpoint = path.endsWith('/image');
  const isStatusEndpoint = path.endsWith('/status');
  const isReorderEndpoint = path.endsWith('/reorder');
  const isAllEndpoint = path.endsWith('/all');
  const isTreeEndpoint = path.endsWith('/tree');
  const isStatsEndpoint = path.endsWith('/stats');
  const isCheckName = path.endsWith('/check-name');
  const isCheckCode = path.endsWith('/check-code');
  const isSubcategories = path.endsWith('/subcategories');

  if (!subcategory) {
    switch (method) {
      case 'GET':
        if (isAllEndpoint) {
          subcategory = `GET ALL ${moduleName}S (UNPAGINATED)`;
          operation = `Fetch all ${moduleName.toLowerCase()}s unpaginated`;
          controller = `${matchedDef.controllerBase}.getAllUnpaginated`;
        } else if (isTreeEndpoint) {
          subcategory = `GET ${moduleName} TREE`;
          operation = `Fetch ${moduleName.toLowerCase()} hierarchy tree`;
          controller = `${matchedDef.controllerBase}.getTree`;
        } else if (isStatsEndpoint) {
          subcategory = `GET ${moduleName} STATS`;
          operation = `Fetch ${moduleName.toLowerCase()} statistics`;
          controller = `${matchedDef.controllerBase}.getStats`;
        } else if (isCheckName) {
          subcategory = `CHECK ${moduleName} NAME`;
          operation = `Check if ${moduleName.toLowerCase()} name exists`;
          controller = `${matchedDef.controllerBase}.checkName`;
        } else if (isCheckCode) {
          subcategory = `CHECK ${moduleName} CODE`;
          operation = `Check if ${moduleName.toLowerCase()} code exists`;
          controller = `${matchedDef.controllerBase}.checkCode`;
        } else if (isSubcategories) {
          subcategory = `GET ${moduleName} SUBCATEGORIES`;
          operation = `Fetch subcategories under ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.getSubcategories`;
        } else if (targetId || /\/\d+$/.test(path)) {
          subcategory = `GET ${moduleName} BY ID`;
          operation = `Fetch ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.getById`;
        } else {
          subcategory = `GET ALL ${moduleName}S`;
          operation = `Fetch ${moduleName.toLowerCase()}s with pagination`;
          controller = `${matchedDef.controllerBase}.getAll`;
        }
        break;

      case 'POST':
        if (isImageEndpoint) {
          subcategory = `UPLOAD ${moduleName} IMAGE`;
          operation = `Upload image for ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.uploadImage`;
          database = `UPDATE ${moduleName.toLowerCase()} (image)`;
        } else if (path.includes('/login')) {
          subcategory = 'LOGIN';
          operation = 'Authenticate user and generate JWT token';
          controller = 'authController.login';
        } else if (path.includes('/register')) {
          subcategory = 'REGISTER';
          operation = 'Register new user account';
          controller = 'authController.register';
        } else if (path.includes('/logout')) {
          subcategory = 'LOGOUT';
          operation = 'Revoke refresh token and logout';
          controller = 'authController.logout';
        } else if (path.includes('/refresh')) {
          subcategory = 'REFRESH TOKEN';
          operation = 'Refresh access token';
          controller = 'authController.refreshToken';
        } else {
          subcategory = `CREATE ${moduleName}`;
          operation = `Create new ${moduleName.toLowerCase()}`;
          controller = `${matchedDef.controllerBase}.create`;
          database = `INSERT ${moduleName.toLowerCase()}`;
        }
        break;

      case 'PUT':
        subcategory = `UPDATE ${moduleName}`;
        operation = `UPDATE ${moduleName.toLowerCase()} ID ${targetId || ''}`;
        controller = `${matchedDef.controllerBase}.update`;
        database = `UPDATE ${moduleName.toLowerCase()}`;
        break;

      case 'PATCH':
        if (isStatusEndpoint) {
          subcategory = `UPDATE ${moduleName} STATUS`;
          operation = `UPDATE STATUS ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.updateStatus`;
          database = `UPDATE ${moduleName.toLowerCase()} (is_active)`;
        } else if (isReorderEndpoint) {
          subcategory = `REORDER ${moduleName}S`;
          operation = `Bulk reorder ${moduleName.toLowerCase()} display sequence`;
          controller = `${matchedDef.controllerBase}.reorder`;
          database = `UPDATE ${moduleName.toLowerCase()} (display_order)`;
        } else {
          subcategory = `PARTIAL UPDATE ${moduleName}`;
          operation = `UPDATE ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.update`;
          database = `UPDATE ${moduleName.toLowerCase()}`;
        }
        break;

      case 'DELETE':
        if (isImageEndpoint) {
          subcategory = `DELETE ${moduleName} IMAGE`;
          operation = `DELETE image for ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.deleteImage`;
          database = `UPDATE ${moduleName.toLowerCase()} (clear image)`;
        } else {
          subcategory = `DELETE ${moduleName}`;
          operation = `DELETE ${moduleName.toLowerCase()} ID ${targetId || ''}`;
          controller = `${matchedDef.controllerBase}.delete`;
          database = `DELETE FROM ${moduleName.toLowerCase()}`;
        }
        break;

      default:
        subcategory = `${method} ${moduleName}`;
        operation = `Process ${method} on ${path}`;
        controller = `${matchedDef.controllerBase}.${method.toLowerCase()}`;
        break;
    }
  }

  return {
    module: moduleName,
    category: categoryName,
    subcategory,
    controller: controller || explicit.controller || `${matchedDef.controllerBase}.${method.toLowerCase()}`,
    service,
    operation: operation || explicit.operation,
    database: database || explicit.database,
  };
};

export default {
  MODULE_DEFINITIONS,
  detectApiContext,
};

