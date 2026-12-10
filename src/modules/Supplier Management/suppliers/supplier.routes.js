import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByCompanyId,
  getStats,
  getOutstandingReport,
  checkCode,
  getByCode,
  getById,
  getSummaryById,
  create,
  update,
  updateStatus,
  remove,
} from './supplier.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { companyIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierIdParamSchema,
  supplierCodeParamSchema,
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
  getSuppliersQuerySchema,
  getAllSuppliersQuerySchema,
  getSupplierStatsQuerySchema,
  checkSupplierCodeQuerySchema,
} from './supplier.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIERS',
    controller: 'supplierController.getAll',
    service: 'supplierService.getSuppliers',
    operation: 'List suppliers with search, filters, pagination, and real-time payable balance',
  }),
  verifyToken,
  validate(getSuppliersQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET ALL SUPPLIERS',
    controller: 'supplierController.getAllUnpaginated',
    service: 'supplierService.getAllSuppliers',
    operation: 'Fetch all suppliers without pagination',
  }),
  verifyToken,
  validate(getAllSuppliersQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER STATS',
    controller: 'supplierController.getStats',
    service: 'supplierService.getSupplierStats',
    operation: 'Fetch supplier aggregate statistics and payable totals',
  }),
  verifyToken,
  validate(getSupplierStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/outstanding',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER PAYABLES REPORT',
    controller: 'supplierController.getOutstandingReport',
    service: 'supplierService.getSupplierOutstandingReport',
    operation: 'Fetch real-time supplier outstanding payable report',
  }),
  verifyToken,
  getOutstandingReport
);

router.get(
  '/payables',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER PAYABLES REPORT',
    controller: 'supplierController.getOutstandingReport',
    service: 'supplierService.getSupplierOutstandingReport',
    operation: 'Fetch real-time supplier payable summary report',
  }),
  verifyToken,
  getOutstandingReport
);

router.get(
  '/check-code',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CHECK SUPPLIER CODE',
    controller: 'supplierController.checkCode',
    service: 'supplierService.checkSupplierCode',
    operation: 'Check availability of supplier code',
  }),
  verifyToken,
  validate(checkSupplierCodeQuerySchema, 'query'),
  checkCode
);

router.get(
  '/company/:companyId',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIERS BY COMPANY',
    controller: 'supplierController.getByCompanyId',
    service: 'supplierService.getSuppliersByCompanyId',
    operation: 'Fetch all suppliers belonging to a company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  getByCompanyId
);

router.get(
  '/code/:supplierCode',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER BY CODE',
    controller: 'supplierController.getByCode',
    service: 'supplierService.getSupplierByCode',
    operation: 'Fetch supplier details by supplier code',
  }),
  verifyToken,
  validate(supplierCodeParamSchema, 'params'),
  getByCode
);

router.get(
  '/:id/summary',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER SUMMARY',
    controller: 'supplierController.getSummaryById',
    service: 'supplierService.getSupplierSummaryById',
    operation: 'Fetch supplier with addresses, contacts, bank accounts, documents, and payable balance',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getSummaryById
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER BY ID',
    controller: 'supplierController.getById',
    service: 'supplierService.getSupplierById',
    operation: 'Fetch single supplier details by ID',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CREATE SUPPLIER',
    controller: 'supplierController.create',
    service: 'supplierService.createSupplier',
    operation: 'Create supplier with group terms inheritance, inline sub-resources & opening balance',
  }),
  verifyToken,
  validate(createSupplierSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER',
    controller: 'supplierController.update',
    service: 'supplierService.updateSupplier',
    operation: 'Update existing supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  validate(updateSupplierSchema, 'body'),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER STATUS',
    controller: 'supplierController.updateStatus',
    service: 'supplierService.updateSupplierStatus',
    operation: 'Update supplier status (active, inactive, blocked)',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  validate(updateSupplierStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER',
    controller: 'supplierController.remove',
    service: 'supplierService.deleteSupplier',
    operation: 'Delete supplier record',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  remove
);

export default router;

