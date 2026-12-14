import { Router } from 'express';
import {
  lookupCatalog,
  getAll,
  getHeld,
  getStats,
  getByNumber,
  getById,
  create,
  update,
  hold,
  resume,
  post,
  addPayments,
  cancel,
} from './sale.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  saleIdParamSchema,
  saleLookupParamSchema,
  catalogLookupQuerySchema,
  getSalesQuerySchema,
  createSaleSchema,
  updateSaleSchema,
  postSaleSchema,
  addSalePaymentsSchema,
  cancelSaleSchema,
} from './sale.validation.js';

const router = Router();

router.get(
  '/catalog/lookup',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'POS BARCODE & VARIANT LOOKUP',
    controller: 'saleController.lookupCatalog',
    service: 'saleService.lookupCatalog',
    operation: 'Scan barcode or search product variant with live price, GST & stock',
  }),
  verifyToken,
  validate(catalogLookupQuerySchema, 'query'),
  lookupCatalog
);

router.get(
  '/held',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'LIST HELD BILLS',
    controller: 'saleController.getHeld',
    service: 'saleService.getHeldSales',
    operation: 'List held POS bills pending completion',
  }),
  verifyToken,
  validate(getSalesQuerySchema, 'query'),
  getHeld
);

router.get(
  '/stats',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'GET SALES STATS',
    controller: 'saleController.getStats',
    service: 'saleService.getSaleStats',
    operation: 'Fetch billing volume, collection, and outstanding due statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/lookup/:number',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'LOOKUP SALE BY NUMBER',
    controller: 'saleController.getByNumber',
    service: 'saleService.getSaleByNumber',
    operation: 'Find sale or invoice by sale_number or invoice_number',
  }),
  verifyToken,
  validate(saleLookupParamSchema, 'params'),
  getByNumber
);

router.get(
  '/',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'LIST SALES',
    controller: 'saleController.getAll',
    service: 'saleService.getSales',
    operation: 'List POS bills and sales invoices with filtering',
  }),
  verifyToken,
  validate(getSalesQuerySchema, 'query'),
  getAll
);

router.get(
  '/:id',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'GET SALE',
    controller: 'saleController.getById',
    service: 'saleService.getSaleById',
    operation: 'Fetch full sale/invoice details with line items and split payments',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'CREATE SALE OR BILL',
    controller: 'saleController.create',
    service: 'saleService.createSale',
    operation: 'Create POS bill or sales invoice (draft, held, or posted with split payments)',
  }),
  verifyToken,
  validate(createSaleSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'UPDATE DRAFT OR HELD SALE',
    controller: 'saleController.update',
    service: 'saleService.updateSale',
    operation: 'Modify items, customer, or discounts on draft or held sale',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  validate(updateSaleSchema),
  update
);

router.post(
  '/:id/hold',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'HOLD BILL',
    controller: 'saleController.hold',
    service: 'saleService.holdSale',
    operation: 'Place a draft POS bill on hold',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  hold
);

router.post(
  '/:id/resume',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'RESUME HELD BILL',
    controller: 'saleController.resume',
    service: 'saleService.resumeHeldSale',
    operation: 'Resume a held bill back to draft for editing or billing',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  resume
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'POST SALE',
    controller: 'saleController.post',
    service: 'saleService.postSale',
    operation: 'Finalize sale, deduct stock balances, record split payments and customer ledger',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  validate(postSaleSchema),
  post
);

router.post(
  '/:id/payments',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'ADD SALE PAYMENTS',
    controller: 'saleController.addPayments',
    service: 'saleService.addSalePayments',
    operation: 'Record additional split payments against a posted sale invoice',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  validate(addSalePaymentsSchema),
  addPayments
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'SALES',
    category: 'POS BILLING',
    subcategory: 'CANCEL SALE',
    controller: 'saleController.cancel',
    service: 'saleService.cancelSale',
    operation: 'Cancel a sale bill (and reverse stock/customer ledger if posted)',
  }),
  verifyToken,
  validate(saleIdParamSchema, 'params'),
  validate(cancelSaleSchema),
  cancel
);

export default router;
