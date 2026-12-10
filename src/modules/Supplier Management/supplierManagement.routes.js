import { Router } from 'express';
import supplierGroupRoutes from './supplierGroups/supplierGroup.routes.js';
import supplierRoutes from './suppliers/supplier.routes.js';
import supplierAddressRoutes from './supplierAddresses/supplierAddress.routes.js';
import supplierContactRoutes from './supplierContacts/supplierContact.routes.js';
import supplierBankAccountRoutes from './supplierBankAccounts/supplierBankAccount.routes.js';
import supplierDocumentRoutes from './supplierDocuments/supplierDocument.routes.js';
import supplierTransactionRoutes from './supplierTransactions/supplierTransaction.routes.js';

const router = Router();

router.use('/supplier-groups', supplierGroupRoutes);
router.use('/supplier_groups', supplierGroupRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/supplier-addresses', supplierAddressRoutes);
router.use('/supplier_addresses', supplierAddressRoutes);
router.use('/supplier-contacts', supplierContactRoutes);
router.use('/supplier_contacts', supplierContactRoutes);
router.use('/supplier-bank-accounts', supplierBankAccountRoutes);
router.use('/supplier_bank_accounts', supplierBankAccountRoutes);
router.use('/supplier-documents', supplierDocumentRoutes);
router.use('/supplier_documents', supplierDocumentRoutes);
router.use('/supplier-transactions', supplierTransactionRoutes);
router.use('/supplier_transactions', supplierTransactionRoutes);

export {
  supplierGroupRoutes,
  supplierRoutes,
  supplierAddressRoutes,
  supplierContactRoutes,
  supplierBankAccountRoutes,
  supplierDocumentRoutes,
  supplierTransactionRoutes,
};

export default router;

