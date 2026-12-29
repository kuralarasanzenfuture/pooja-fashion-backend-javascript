import { Router } from 'express';
import companyRoutes from '../modules/companies/company.routes.js';
import companyAddressRoutes from '../modules/companyAddresses/companyAddress.routes.js';
import companyContactRoutes from '../modules/companyContacts/companyContact.routes.js';
import companyTaxDetailRoutes from '../modules/companyTaxDetails/companyTaxDetail.routes.js';
import bankRoutes from '../modules/banks/banks/bank.routes.js';
import bankIdentifierRoutes from '../modules/banks/bankIdentifiers/bankIdentifier.routes.js';
import companyBankRoutes from '../modules/banks/companyBanks/companyBank.routes.js';
import branchRoutes from '../modules/branches/branches/branch.routes.js';
import branchAddressRoutes from '../modules/branches/branchAddresses/branchAddress.routes.js';
import branchContactRoutes from '../modules/branches/branchContacts/branchContact.routes.js';
import roleRoutes from '../modules/roles/role.routes.js';
import userRoutes from '../modules/users/user.routes.js';
import {
  userSessionsRoutes,
  loginHistoryRoutes,
  passwordHistoryRoutes,
} from '../modules/users/security/userSecurity.routes.js';
import productMasterRoutes from '../modules/product-master/productMaster.routes.js';
import brandRoutes from '../modules/product-master/brands/brand.routes.js';
import sizeGroupRoutes from '../modules/product-master/sizeGroups/sizeGroup.routes.js';
import sizeRoutes from '../modules/product-master/sizes/size.routes.js';
import colorRoutes from '../modules/product-master/colors/color.routes.js';
import materialRoutes from '../modules/product-master/materials/material.routes.js';
import unitRoutes from '../modules/product-master/units/unit.routes.js';
import productTypeRoutes from '../modules/product-master/productTypes/productType.routes.js';
import productRoutes from '../modules/product-master/products/product.routes.js';
import addProductRoutes from '../modules/product-master/add-products/addProduct.routes.js';
import productVariantRoutes from '../modules/product-master/productVariants/productVariant.routes.js';
import productVariantItemRoutes from '../modules/product-master/productVariantItems/productVariantItem.routes.js';
import productBarcodeRoutes from '../modules/product-master/productBarcodes/productBarcode.routes.js';
import barcodeTemplateRoutes from '../modules/barcodeTemplates/barcodeTemplate.routes.js';
import labelTemplateRoutes from '../modules/labelTemplates/labelTemplate.routes.js';
import barcodePrintJobRoutes from '../modules/barcodePrintJobs/barcodePrintJob.routes.js';
import barcodeSettingRoutes from '../modules/barcodeSettings/barcodeSetting.routes.js';
import barcodePrinterRoutes from '../modules/barcodePrinters/barcodePrinter.routes.js';
import productImageRoutes from '../modules/product-master/productImages/productImage.routes.js';
import productPriceRoutes from '../modules/product-master/productPrices/productPrice.routes.js';
import taxRoutes from '../modules/product-master/taxes/tax.routes.js';
import productTaxRoutes from '../modules/product-master/productTaxes/productTax.routes.js';
import discountRoutes from '../modules/product-master/discounts/discount.routes.js';
import productDiscountRoutes from '../modules/product-master/productDiscounts/productDiscount.routes.js';
import customerManagementRoutes, {
  customerGroupRoutes,
  customerRoutes,
  customerAddressRoutes,
  customerContactRoutes,
  customerDocumentRoutes,
  customerTransactionRoutes,
  customerReceiptRoutes,
  customerReceiptAllocationRoutes,
} from '../modules/Customer management/customerManagement.routes.js';
import supplierManagementRoutes, {
  supplierGroupRoutes,
  supplierRoutes,
  supplierAddressRoutes,
  supplierContactRoutes,
  supplierBankAccountRoutes,
  supplierDocumentRoutes,
  supplierTransactionRoutes,
} from '../modules/Supplier Management/supplierManagement.routes.js';
import stockManagementRoutes, {
  stockLocationRoutes,
  stockBalanceRoutes,
  stockMovementRoutes,
  stockTransferRoutes,
  stockAdjustmentRoutes,
  stockCountRoutes,
  stockReservationRoutes,
} from '../modules/Stock Management/stockManagement.routes.js';
import purchaseManagementRoutes, {
  purchaseDashboardRoutes,
  purchaseOrderRoutes,
  goodsReceiptRoutes,
  purchaseInvoiceRoutes,
  purchasePaymentRoutes,
  purchasePaymentAllocationRoutes,
  purchaseReturnRoutes,
} from '../modules/Purchase Management/purchaseManagement.routes.js';
import posRoutes, {
  posRegisterRoutes,
  posSessionRoutes,
  paymentMethodRoutes,
  saleRoutes,
  salesReturnRoutes,
  salesExchangeRoutes,
} from '../modules/POS/pos.routes.js';
import dashboardRoutes from '../modules/dashboard/dashboard.routes.js';
import employeeManagementRoutes, {
  departmentRoutes,
  employeeDesignationRoutes,
  employeeRoutes,
  employeeBranchAssignmentRoutes,
  employeeEmergencyContactRoutes,
  employeeBankAccountRoutes,
  employeeDocumentRoutes,
  employeeShiftRoutes,
  employeeSalaryHistoryRoutes,
  employeeShiftAssignmentRoutes,
  employeeAttendanceRoutes,
  employeeAttendanceLogRoutes,
  employeeDashboardRoutes,
  attendanceReportsRoutes,
} from '../modules/employeeManagement/employeeManagement.routes.js';
import permissionsRoutes, {
  moduleRoutes,
  moduleActionRoutes,
  rolePermissionRoutes,
  userPermissionRoutes,
} from '../modules/permissions/permissions.routes.js';
import auditLogRoutes from '../modules/auditLogs/auditLog.routes.js';
import reportsRoutes from '../modules/reports/reports.routes.js';
import analysisRoutes from '../modules/analysis/analysis.routes.js';
import authRoutes from '../modules/auth/auth.routes.js';
import {
  paymentLimiter,
  reportLimiter,
  uploadLimiter,
} from '../middlewares/rateLimiter/index.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Pooja Fashion backend is running',
  });
});

router.use('/auth', authRoutes);
router.use('/companies', companyRoutes);
router.use('/company-addresses', companyAddressRoutes);
router.use('/company-contacts', companyContactRoutes);
router.use('/company-tax-details', companyTaxDetailRoutes);
router.use('/banks', bankRoutes);
router.use('/bank-identifiers', bankIdentifierRoutes);
router.use('/company-banks', companyBankRoutes);
router.use('/branches', branchRoutes);
router.use('/branch-addresses', branchAddressRoutes);
router.use('/branch-contacts', branchContactRoutes);
router.use('/roles', roleRoutes);
router.use('/users', userRoutes);
router.use('/user-sessions', userSessionsRoutes);
router.use('/user_sessions', userSessionsRoutes);
router.use('/login-history', loginHistoryRoutes);
router.use('/login_history', loginHistoryRoutes);
router.use('/password-history', passwordHistoryRoutes);
router.use('/password_history', passwordHistoryRoutes);
router.use('/employees', employeeRoutes);
router.use('/brands', brandRoutes);
router.use('/size-groups', sizeGroupRoutes);
router.use('/sizes', sizeRoutes);
router.use('/colors', colorRoutes);
router.use('/materials', materialRoutes);
router.use('/units', unitRoutes);
router.use('/product-types', productTypeRoutes);
router.use('/products', productRoutes);
router.use('/add-products', uploadLimiter, addProductRoutes);
router.use('/product-variants', productVariantRoutes);
router.use('/product-variant-items', productVariantItemRoutes);
router.use('/product-barcodes', productBarcodeRoutes);
router.use('/barcode-templates', barcodeTemplateRoutes);
router.use('/barcode_templates', barcodeTemplateRoutes);
router.use('/label-templates', labelTemplateRoutes);
router.use('/label_templates', labelTemplateRoutes);
router.use('/barcode-print-jobs', barcodePrintJobRoutes);
router.use('/barcode_print_jobs', barcodePrintJobRoutes);
router.use('/barcode-settings', barcodeSettingRoutes);
router.use('/barcode_settings', barcodeSettingRoutes);
router.use('/barcode-printers', barcodePrinterRoutes);
router.use('/barcode_printers', barcodePrinterRoutes);
router.use('/product-images', uploadLimiter, productImageRoutes);
router.use('/product-prices', productPriceRoutes);
router.use('/taxes', taxRoutes);
router.use('/product-taxes', productTaxRoutes);
router.use('/discounts', discountRoutes);
router.use('/product-discounts', productDiscountRoutes);
router.use('/product-master', productMasterRoutes);
router.use('/customer-groups', customerGroupRoutes);
router.use('/customers', customerRoutes);
router.use('/customer-addresses', customerAddressRoutes);
router.use('/customer-contacts', customerContactRoutes);
router.use('/customer-documents', uploadLimiter, customerDocumentRoutes);
router.use('/customer-transactions', customerTransactionRoutes);
router.use('/customer-receipts', paymentLimiter, customerReceiptRoutes);
router.use('/customer-receipt-allocations', paymentLimiter, customerReceiptAllocationRoutes);
router.use('/customer-management', customerManagementRoutes);
router.use('/supplier-groups', supplierGroupRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/supplier-addresses', supplierAddressRoutes);
router.use('/supplier-contacts', supplierContactRoutes);
router.use('/supplier-bank-accounts', supplierBankAccountRoutes);
router.use('/supplier-documents', uploadLimiter, supplierDocumentRoutes);
router.use('/supplier-transactions', supplierTransactionRoutes);
router.use('/supplier-management', supplierManagementRoutes);
router.use('/stock-locations', stockLocationRoutes);
router.use('/stock-balances', stockBalanceRoutes);
router.use('/stock-movements', stockMovementRoutes);
router.use('/stock-transfers', stockTransferRoutes);
router.use('/stock-adjustments', stockAdjustmentRoutes);
router.use('/stock-counts', stockCountRoutes);
router.use('/stock-reservations', stockReservationRoutes);
router.use('/stock-management', stockManagementRoutes);
router.use('/purchase-dashboard', reportLimiter, purchaseDashboardRoutes);
router.use('/purchase-orders', purchaseOrderRoutes);
router.use('/goods-receipts', goodsReceiptRoutes);
router.use('/purchase-invoices', purchaseInvoiceRoutes);
router.use('/purchase-payments', paymentLimiter, purchasePaymentRoutes);
router.use('/purchase-payment-allocations', paymentLimiter, purchasePaymentAllocationRoutes);
router.use('/purchase-returns', purchaseReturnRoutes);
router.use('/purchase-management', purchaseManagementRoutes);
router.use('/pos-registers', posRegisterRoutes);
router.use('/pos-sessions', posSessionRoutes);
router.use('/pos-register-sessions', posSessionRoutes);
router.use('/payment-methods', paymentMethodRoutes);
router.use('/sales', paymentLimiter, saleRoutes);
router.use('/sales-returns', paymentLimiter, salesReturnRoutes);
router.use('/sales-exchanges', paymentLimiter, salesExchangeRoutes);
router.use('/pos', paymentLimiter, posRoutes);
router.use('/dashboard', reportLimiter, dashboardRoutes);
router.use('/departments', departmentRoutes);
router.use('/employee-designations', employeeDesignationRoutes);
router.use('/designations', employeeDesignationRoutes);
router.use('/employee-branch-assignments', employeeBranchAssignmentRoutes);
router.use('/employee_branch_assignments', employeeBranchAssignmentRoutes);
router.use('/employee-emergency-contacts', employeeEmergencyContactRoutes);
router.use('/employee_emergency_contacts', employeeEmergencyContactRoutes);
router.use('/employee-bank-accounts', employeeBankAccountRoutes);
router.use('/employee_bank_accounts', employeeBankAccountRoutes);
router.use('/employee-documents', uploadLimiter, employeeDocumentRoutes);
router.use('/employee_documents', uploadLimiter, employeeDocumentRoutes);
router.use('/employee-shifts', employeeShiftRoutes);
router.use('/employee_shifts', employeeShiftRoutes);
router.use('/shifts', employeeShiftRoutes);
router.use('/employee-salary-history', employeeSalaryHistoryRoutes);
router.use('/employee_salary_history', employeeSalaryHistoryRoutes);
router.use('/employee-shift-assignments', employeeShiftAssignmentRoutes);
router.use('/employee_shift_assignments', employeeShiftAssignmentRoutes);
router.use('/employee-attendance-logs', employeeAttendanceLogRoutes);
router.use('/employee_attendance_logs', employeeAttendanceLogRoutes);
router.use('/attendance-logs', employeeAttendanceLogRoutes);
router.use('/employee-attendance', employeeAttendanceRoutes);
router.use('/employee_attendance', employeeAttendanceRoutes);
router.use('/attendance', employeeAttendanceRoutes);
router.use('/employee-dashboard', reportLimiter, employeeDashboardRoutes);
router.use('/employee_dashboard', reportLimiter, employeeDashboardRoutes);
router.use('/attendance-reports', reportLimiter, attendanceReportsRoutes);
router.use('/attendance_reports', reportLimiter, attendanceReportsRoutes);
router.use('/employee-attendance-reports', reportLimiter, attendanceReportsRoutes);
router.use('/employee-management', employeeManagementRoutes);
router.use('/modules', moduleRoutes);
router.use('/module-actions', moduleActionRoutes);
router.use('/modules-actions', moduleActionRoutes);
router.use('/module_actions', moduleActionRoutes);
router.use('/role-permissions', rolePermissionRoutes);
router.use('/role_permissions', rolePermissionRoutes);
router.use('/user-permissions', userPermissionRoutes);
router.use('/user_permissions', userPermissionRoutes);
router.use('/permissions', permissionsRoutes);
router.use('/reports', reportLimiter, reportsRoutes);
router.use('/analysis', reportLimiter, analysisRoutes);
router.use('/analytics', reportLimiter, analysisRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/audit_logs', auditLogRoutes);

// v1 API aliases
router.use('/v1/products', productRoutes);
router.use('/v1/add-products', uploadLimiter, addProductRoutes);
router.use('/v1/product-variants', productVariantRoutes);
router.use('/v1/product-variant-items', productVariantItemRoutes);
router.use('/v1/variant-items', productVariantItemRoutes);
router.use('/v1/product-prices', productPriceRoutes);
router.use('/v1/discounts', discountRoutes);
router.use('/v1/product-discounts', productDiscountRoutes);
router.use('/v1/customer-groups', customerGroupRoutes);
router.use('/v1/customers', customerRoutes);
router.use('/v1/customer-addresses', customerAddressRoutes);
router.use('/v1/customer-contacts', customerContactRoutes);
router.use('/v1/customer-documents', uploadLimiter, customerDocumentRoutes);
router.use('/v1/customer-transactions', customerTransactionRoutes);
router.use('/v1/customer-receipts', paymentLimiter, customerReceiptRoutes);
router.use('/v1/customer-receipt-allocations', paymentLimiter, customerReceiptAllocationRoutes);
router.use('/v1/customer-management', customerManagementRoutes);
router.use('/v1/supplier-groups', supplierGroupRoutes);
router.use('/v1/suppliers', supplierRoutes);
router.use('/v1/supplier-addresses', supplierAddressRoutes);
router.use('/v1/supplier-contacts', supplierContactRoutes);
router.use('/v1/supplier-bank-accounts', supplierBankAccountRoutes);
router.use('/v1/supplier-documents', uploadLimiter, supplierDocumentRoutes);
router.use('/v1/supplier-transactions', supplierTransactionRoutes);
router.use('/v1/supplier-management', supplierManagementRoutes);
router.use('/v1/stock-locations', stockLocationRoutes);
router.use('/v1/stock-balances', stockBalanceRoutes);
router.use('/v1/stock-movements', stockMovementRoutes);
router.use('/v1/stock-transfers', stockTransferRoutes);
router.use('/v1/stock-adjustments', stockAdjustmentRoutes);
router.use('/v1/stock-counts', stockCountRoutes);
router.use('/v1/stock-reservations', stockReservationRoutes);
router.use('/v1/stock-management', stockManagementRoutes);
router.use('/v1/purchase-dashboard', reportLimiter, purchaseDashboardRoutes);
router.use('/v1/purchase-orders', purchaseOrderRoutes);
router.use('/v1/goods-receipts', goodsReceiptRoutes);
router.use('/v1/purchase-invoices', purchaseInvoiceRoutes);
router.use('/v1/purchase-payments', paymentLimiter, purchasePaymentRoutes);
router.use('/v1/purchase-payment-allocations', paymentLimiter, purchasePaymentAllocationRoutes);
router.use('/v1/purchase-returns', purchaseReturnRoutes);
router.use('/v1/purchase-management', purchaseManagementRoutes);
router.use('/v1/pos-registers', posRegisterRoutes);
router.use('/v1/pos-sessions', posSessionRoutes);
router.use('/v1/pos-register-sessions', posSessionRoutes);
router.use('/v1/payment-methods', paymentMethodRoutes);
router.use('/v1/sales', paymentLimiter, saleRoutes);
router.use('/v1/sales-returns', paymentLimiter, salesReturnRoutes);
router.use('/v1/sales-exchanges', paymentLimiter, salesExchangeRoutes);
router.use('/v1/pos', paymentLimiter, posRoutes);
router.use('/v1/dashboard', reportLimiter, dashboardRoutes);
router.use('/v1/product-barcodes', productBarcodeRoutes);
router.use('/v1/barcode-templates', barcodeTemplateRoutes);
router.use('/v1/label-templates', labelTemplateRoutes);
router.use('/v1/barcode-print-jobs', barcodePrintJobRoutes);
router.use('/v1/barcode-settings', barcodeSettingRoutes);
router.use('/v1/barcode-printers', barcodePrinterRoutes);
router.use('/v1/employees', employeeRoutes);
router.use('/v1/departments', departmentRoutes);
router.use('/v1/employee-designations', employeeDesignationRoutes);
router.use('/v1/designations', employeeDesignationRoutes);
router.use('/v1/employee-branch-assignments', employeeBranchAssignmentRoutes);
router.use('/v1/employee-emergency-contacts', employeeEmergencyContactRoutes);
router.use('/v1/employee-bank-accounts', employeeBankAccountRoutes);
router.use('/v1/employee-documents', uploadLimiter, employeeDocumentRoutes);
router.use('/v1/employee-shifts', employeeShiftRoutes);
router.use('/v1/shifts', employeeShiftRoutes);
router.use('/v1/employee-salary-history', employeeSalaryHistoryRoutes);
router.use('/v1/employee-shift-assignments', employeeShiftAssignmentRoutes);
router.use('/v1/employee-attendance-logs', employeeAttendanceLogRoutes);
router.use('/v1/attendance-logs', employeeAttendanceLogRoutes);
router.use('/v1/employee-attendance', employeeAttendanceRoutes);
router.use('/v1/attendance', employeeAttendanceRoutes);
router.use('/v1/employee-dashboard', reportLimiter, employeeDashboardRoutes);
router.use('/v1/attendance-reports', reportLimiter, attendanceReportsRoutes);
router.use('/v1/employee-attendance-reports', reportLimiter, attendanceReportsRoutes);
router.use('/v1/employee-management', employeeManagementRoutes);
router.use('/v1/modules', moduleRoutes);
router.use('/v1/module-actions', moduleActionRoutes);
router.use('/v1/modules-actions', moduleActionRoutes);
router.use('/v1/role-permissions', rolePermissionRoutes);
router.use('/v1/user-permissions', userPermissionRoutes);
router.use('/v1/permissions', permissionsRoutes);
router.use('/v1/user-sessions', userSessionsRoutes);
router.use('/v1/login-history', loginHistoryRoutes);
router.use('/v1/password-history', passwordHistoryRoutes);
router.use('/v1/reports', reportLimiter, reportsRoutes);
router.use('/v1/analysis', reportLimiter, analysisRoutes);
router.use('/v1/analytics', reportLimiter, analysisRoutes);
router.use('/v1/audit-logs', auditLogRoutes);

export default router;
