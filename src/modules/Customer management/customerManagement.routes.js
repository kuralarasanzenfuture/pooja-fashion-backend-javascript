import { Router } from 'express';
import customerGroupRoutes from './customerGroups/customerGroup.routes.js';
import customerRoutes from './customers/customer.routes.js';
import customerAddressRoutes from './customerAddresses/customerAddress.routes.js';
import customerContactRoutes from './customerContacts/customerContact.routes.js';
import customerDocumentRoutes from './customerDocuments/customerDocument.routes.js';
import customerTransactionRoutes from './customerTransactions/customerTransaction.routes.js';
import customerReceiptRoutes from './customerReceipts/customerReceipt.routes.js';
import customerReceiptAllocationRoutes from './customerReceiptAllocations/customerReceiptAllocation.routes.js';

const router = Router();

router.use('/customer-groups', customerGroupRoutes);
router.use('/customer_groups', customerGroupRoutes);
router.use('/customers', customerRoutes);
router.use('/customer-addresses', customerAddressRoutes);
router.use('/customer_addresses', customerAddressRoutes);
router.use('/customer-contacts', customerContactRoutes);
router.use('/customer_contacts', customerContactRoutes);
router.use('/customer-documents', customerDocumentRoutes);
router.use('/customer_documents', customerDocumentRoutes);
router.use('/customer-transactions', customerTransactionRoutes);
router.use('/customer_transactions', customerTransactionRoutes);
router.use('/customer-receipts', customerReceiptRoutes);
router.use('/customer_receipts', customerReceiptRoutes);
router.use('/customer-receipt-allocations', customerReceiptAllocationRoutes);
router.use('/customer_receipt_allocations', customerReceiptAllocationRoutes);

export {
  customerGroupRoutes,
  customerRoutes,
  customerAddressRoutes,
  customerContactRoutes,
  customerDocumentRoutes,
  customerTransactionRoutes,
  customerReceiptRoutes,
  customerReceiptAllocationRoutes,
};

export default router;

