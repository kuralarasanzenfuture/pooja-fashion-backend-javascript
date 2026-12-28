import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase } from './connection.js';
import { seedRoles } from './seeders/role.seeder.js';
import { seedCompanies } from './seeders/company.seeder.js';
import { seedBanks } from './seeders/bank.seeder.js';
import { seedUsers } from './seeders/user.seeder.js';
import { seedCategories } from './seeders/category.seeder.js';
import { seedBrands } from './seeders/brand.seeder.js';
import { seedSizes } from './seeders/size.seeder.js';
import { seedColors } from './seeders/color.seeder.js';
import { seedMaterials } from './seeders/material.seeder.js';
import { seedUnits } from './seeders/unit.seeder.js';
import { seedProductTypes } from './seeders/productType.seeder.js';
import { seedTaxes } from './seeders/tax.seeder.js';
import { seedDiscounts } from './seeders/discount.seeder.js';
import { seedProducts } from './seeders/product.seeder.js';
import { seedCustomers } from './seeders/customer.seeder.js';
import { seedSuppliers } from './seeders/supplier.seeder.js';
import { seedStock } from './seeders/stock.seeder.js';
import { seedPurchases } from './seeders/purchase.seeder.js';
import { seedPOS } from './seeders/pos.seeder.js';
import { seedBarcodeModule } from './seeders/barcode.seeder.js';
import { seedEmployeeManagement } from './seeders/employeeManagement.seeder.js';
import { seedPermissions } from './seeders/permission.seeder.js';

const runSeeders = async () => {
  console.log('🌱 [SEEDER] Starting database seeding process...');
  const startTime = Date.now();

  let pool;
  try {
    pool = await connectDatabase();
    if (!pool) {
      console.error('❌ [SEEDER] Failed to initialize database connection.');
      process.exit(1);
    }

    // Step 1: System Roles (SUPERADMIN, ADMIN)
    console.log('\n--- 1. Seeding System Roles (SUPERADMIN & ADMIN) ---');
    const roleStats = await seedRoles();
    console.log(
      `✅ [SEEDER:ROLES] Created: ${roleStats.rolesCreated}, Existing/Skipped: ${roleStats.rolesSkipped}`
    );

    // Step 2: Company Details (Company, Address, Contact, Tax, Settings, Branches)
    console.log('\n--- 2. Seeding Company & Branch Details ---');
    const companyStats = await seedCompanies();
    console.log(
      `✅ [SEEDER:COMPANY] Company '${companyStats.company.company_name}' with ${companyStats.branches.length} branch(es) ready.`
    );

    // Step 3: Banks, Bank Identifiers & Company Accounts (All Indian Banks & Logos)
    console.log('\n--- 3. Seeding All Indian Banks, Bank Identifiers & Company Banks ---');
    const bankStats = await seedBanks({ companyId: companyStats.company.id });
    console.log(
      `✅ [SEEDER:BANKS] ${bankStats.banksTotal} banks verified/seeded, ${bankStats.imagesGenerated} SVG assets on disk, and company accounts ready.`
    );

    // Step 4: Employees & User Accounts (Admin & SuperAdmin)
    console.log('\n--- 4. Seeding Admin & Superadmin Users & Employees ---');
    const userStats = await seedUsers({
      companyId: companyStats.company.id,
      branchId: companyStats.branches[0]?.id,
    });
    console.log(
      `✅ [SEEDER:USERS] ${userStats.users.length} user(s) and ${userStats.employees.length} employee(s) ready.`
    );

    // Step 5: Product Master Categories & Subcategories (All Existing Companies)
    console.log('\n--- 5. Seeding Product Master Categories & Subcategories for All Companies ---');
    const categoryStats = await seedCategories();
    console.log(
      `✅ [SEEDER:CATEGORIES] ${categoryStats.totalCategoriesSeeded} categories and ${categoryStats.totalSubcategoriesSeeded} subcategories seeded across ${categoryStats.totalCompanies} company/companies.`
    );

    // Step 6: Product Master Brands (All Existing Companies)
    console.log('\n--- 6. Seeding Product Master Brands for All Companies ---');
    const brandStats = await seedBrands();
    console.log(
      `✅ [SEEDER:BRANDS] ${brandStats.totalBrandsSeeded} brands seeded across ${brandStats.totalCompanies} company/companies.`
    );

    // Step 7: Product Master Size Groups & Child Sizes (All Existing Companies)
    console.log('\n--- 7. Seeding Product Master Size Groups & Sizes for All Companies ---');
    const sizeStats = await seedSizes();
    console.log(
      `✅ [SEEDER:SIZES] ${sizeStats.totalSizeGroupsSeeded} size groups and ${sizeStats.totalSizesSeeded} sizes seeded across ${sizeStats.totalCompanies} company/companies.`
    );

    // Step 8: Product Master Colors (All Existing Companies)
    console.log('\n--- 8. Seeding Product Master Colors for All Companies ---');
    const colorStats = await seedColors();
    console.log(
      `✅ [SEEDER:COLORS] ${colorStats.totalColorsSeeded} colors seeded across ${colorStats.totalCompanies} company/companies.`
    );

    // Step 9: Product Master Materials (All Existing Companies)
    console.log('\n--- 9. Seeding Product Master Materials for All Companies ---');
    const materialStats = await seedMaterials();
    console.log(
      `✅ [SEEDER:MATERIALS] ${materialStats.totalMaterialsSeeded} materials seeded across ${materialStats.totalCompanies} company/companies.`
    );

    // Step 10: Product Master Units (All Existing Companies)
    console.log('\n--- 10. Seeding Product Master Units for All Companies ---');
    const unitStats = await seedUnits();
    console.log(
      `✅ [SEEDER:UNITS] ${unitStats.totalUnitsSeeded} units seeded across ${unitStats.totalCompanies} company/companies.`
    );

    // Step 11: Product Master Product Types (All Existing Companies)
    console.log('\n--- 11. Seeding Product Master Product Types for All Companies ---');
    const productTypeStats = await seedProductTypes();
    console.log(
      `✅ [SEEDER:PRODUCT_TYPES] ${productTypeStats.totalProductTypesSeeded} product types seeded across ${productTypeStats.totalCompanies} company/companies.`
    );

    // Step 12: Product Master Taxes (All Existing Companies)
    console.log('\n--- 12. Seeding Product Master Taxes for All Companies ---');
    const taxStats = await seedTaxes();
    console.log(
      `✅ [SEEDER:TAXES] ${taxStats.totalTaxesSeeded} taxes seeded across ${taxStats.totalCompanies} company/companies.`
    );

    // Step 13: Product Master Discounts (All Existing Companies)
    console.log('\n--- 13. Seeding Product Master Discounts for All Companies ---');
    const discountStats = await seedDiscounts();
    console.log(
      `✅ [SEEDER:DISCOUNTS] ${discountStats.totalDiscountsSeeded} discounts seeded across ${discountStats.totalCompanies} company/companies.`
    );

    // Step 14: Product Master Products & Linked Sub-tables (All Existing Companies)
    console.log('\n--- 14. Seeding Product Master Products, Variants, Barcodes, Images, Prices & Taxes ---');
    const productStats = await seedProducts();
    console.log(
      `✅ [SEEDER:PRODUCTS] ${productStats.totalProductsSeeded} products, ${productStats.totalVariantsSeeded} variants, ${productStats.totalBarcodesSeeded} barcodes, ${productStats.totalImagesSeeded} images, ${productStats.totalPricesSeeded} prices, and ${productStats.totalTaxesSeeded} taxes seeded across ${productStats.totalCompanies} company/companies.`
    );

    // Step 15: Customer Management (Groups, Customers, Addresses, Contacts, Documents, Ledger, Receipts & Allocations)
    console.log('\n--- 15. Seeding Customer Management Data for All Companies ---');
    const customerStats = await seedCustomers();
    console.log(
      `✅ [SEEDER:CUSTOMERS] ${customerStats.totalGroupsSeeded} groups, ${customerStats.totalCustomersSeeded} customers, ${customerStats.totalAddressesSeeded} addresses, ${customerStats.totalContactsSeeded} contacts, ${customerStats.totalDocumentsSeeded} documents, ${customerStats.totalTransactionsSeeded} ledger txns, and ${customerStats.totalReceiptsSeeded} receipts seeded across ${customerStats.totalCompanies} company/companies.`
    );

    // Step 16: Supplier Management (Groups, Suppliers, Addresses, Contacts, Bank Accounts, Documents & Payable Ledger)
    console.log('\n--- 16. Seeding Supplier Management Data for All Companies ---');
    const supplierStats = await seedSuppliers();
    console.log(
      `✅ [SEEDER:SUPPLIERS] ${supplierStats.totalGroupsSeeded} groups, ${supplierStats.totalSuppliersSeeded} suppliers, ${supplierStats.totalAddressesSeeded} addresses, ${supplierStats.totalContactsSeeded} contacts, ${supplierStats.totalBankAccountsSeeded} bank accounts, ${supplierStats.totalDocumentsSeeded} documents, and ${supplierStats.totalTransactionsSeeded} ledger txns seeded across ${supplierStats.totalCompanies} company/companies.`
    );

    // Step 17: Stock Management (Locations, Opening Stock, Transfers, Adjustments, Counts & Reservations)
    console.log('\n--- 17. Seeding Stock Management Data for All Companies ---');
    const stockStats = await seedStock();
    console.log(
      `✅ [SEEDER:STOCK] ${stockStats.totalLocationsSeeded} locations and ${stockStats.totalMovementsSeeded} opening movements seeded across ${stockStats.totalCompanies} company/companies.`
    );

    // Step 18: Purchase Management (Orders, GRNs, Invoices, Payments, Allocations & Returns)
    console.log('\n--- 18. Seeding Purchase Management Data for All Companies ---');
    const purchaseStats = await seedPurchases();
    console.log(
      `✅ [SEEDER:PURCHASE] ${purchaseStats.totalOrdersSeeded} POs, ${purchaseStats.totalReceiptsSeeded} GRNs, ${purchaseStats.totalInvoicesSeeded} invoices, ${purchaseStats.totalPaymentsSeeded} payments, and ${purchaseStats.totalReturnsSeeded} returns seeded across ${purchaseStats.totalCompanies} company/companies.`
    );

    // Step 19: POS, Billing, Sales Returns & Exchanges
    console.log('\n--- 19. Seeding POS, Billing, Returns & Exchanges Data for All Companies ---');
    const posStats = await seedPOS();
    console.log(
      `✅ [SEEDER:POS] ${posStats.totalRegistersSeeded} registers, ${posStats.totalSessionsSeeded} sessions, ${posStats.totalPaymentMethodsSeeded} payment methods, ${posStats.totalSalesSeeded} sales, ${posStats.totalReturnsSeeded} returns, and ${posStats.totalExchangesSeeded} exchanges seeded across ${posStats.totalCompanies} company/companies.`
    );

    // Step 20: Barcode & Label Templates, Settings & Print History
    console.log('\n--- 20. Seeding Barcode Templates, Label Templates, Settings & Print History ---');
    const barcodeStats = await seedBarcodeModule();
    console.log(
      `✅ [SEEDER:BARCODE] ${barcodeStats.totalBarcodeTemplatesSeeded} barcode templates, ${barcodeStats.totalLabelTemplatesSeeded} label templates, ${barcodeStats.totalSettingsSeeded} settings, and ${barcodeStats.totalPrintJobsSeeded} print jobs seeded across ${barcodeStats.totalCompanies} company/companies.`
    );

    // Step 21: Employee Management (Departments & Designations)
    console.log('\n--- 21. Seeding Employee Management Departments & Designations ---');
    const empMgmtStats = await seedEmployeeManagement();
    console.log(
      `✅ [SEEDER:EMPLOYEE_MANAGEMENT] ${empMgmtStats.totalDepartmentsSeeded} departments and ${empMgmtStats.totalDesignationsSeeded} designations seeded across ${empMgmtStats.totalCompanies} company/companies.`
    );

    // Step 22: Modules, Actions & Role Permissions
    console.log('\n--- 22. Seeding Modules, Module Actions & Role Permissions ---');
    const permStats = await seedPermissions();
    console.log(
      `✅ [SEEDER:PERMISSIONS] ${permStats.totalModulesSeeded} modules, ${permStats.totalActionsSeeded} actions, ${permStats.totalCompanyRolesSeeded} company roles, and ${permStats.totalRolePermissionsSeeded} role permissions ready.`
    );

    const elapsedMs = Date.now() - startTime;
    console.log(`\n🎉 [SEEDER] All seeding completed successfully in ${elapsedMs}ms.`);
    console.log('\n📋 [CREDENTIALS SUMMARY]');
    console.log('  ─────────────────────────────────────────────────────────────');
    console.log('  • SuperAdmin : username="superadmin" | password="SuperAdmin@123"');
    console.log('                 email="superadmin@poojafashion.com"');
    console.log('  • Admin      : username="admin"      | password="Admin@123"');
    console.log('                 email="admin@poojafashion.com"');
    console.log('  ─────────────────────────────────────────────────────────────\n');

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ [SEEDER] Seeding failed with error:', error.message);
    if (pool) {
      await pool.end().catch(() => {});
    }
    process.exit(1);
  }
};

runSeeders();
