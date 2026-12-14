import { Router } from 'express';
import purchaseOrderRoutes from './purchaseOrders/purchaseOrder.routes.js';
import goodsReceiptRoutes from './goodsReceipts/goodsReceipt.routes.js';
import purchaseInvoiceRoutes from './purchaseInvoices/purchaseInvoice.routes.js';
import purchasePaymentRoutes from './purchasePayments/purchasePayment.routes.js';
import purchasePaymentAllocationRoutes from './purchasePaymentAllocations/purchasePaymentAllocation.routes.js';
import purchaseReturnRoutes from './purchaseReturns/purchaseReturn.routes.js';
import purchaseDashboardRoutes from './purchaseDashboard/purchaseDashboard.routes.js';

const router = Router();

router.use('/purchase-dashboard', purchaseDashboardRoutes);
router.use('/purchase_dashboard', purchaseDashboardRoutes);
router.use('/purchase-orders', purchaseOrderRoutes);
router.use('/purchase_orders', purchaseOrderRoutes);
router.use('/goods-receipts', goodsReceiptRoutes);
router.use('/goods_receipts', goodsReceiptRoutes);
router.use('/purchase-invoices', purchaseInvoiceRoutes);
router.use('/purchase_invoices', purchaseInvoiceRoutes);
router.use('/purchase-payments', purchasePaymentRoutes);
router.use('/purchase_payments', purchasePaymentRoutes);
router.use('/purchase-payment-allocations', purchasePaymentAllocationRoutes);
router.use('/purchase_payment_allocations', purchasePaymentAllocationRoutes);
router.use('/purchase-returns', purchaseReturnRoutes);
router.use('/purchase_returns', purchaseReturnRoutes);

export {
  purchaseDashboardRoutes,
  purchaseOrderRoutes,
  goodsReceiptRoutes,
  purchaseInvoiceRoutes,
  purchasePaymentRoutes,
  purchasePaymentAllocationRoutes,
  purchaseReturnRoutes,
};

export default router;
