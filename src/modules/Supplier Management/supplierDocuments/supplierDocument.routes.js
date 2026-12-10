import { Router } from 'express';
import {
  getAll,
  getBySupplierId,
  getById,
  create,
  update,
  remove,
} from './supplierDocument.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleSupplierDocumentUpload } from '../../../middlewares/supplierDocumentUpload.middleware.js';
import { supplierIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierDocumentIdParamSchema,
  createSupplierDocumentSchema,
  updateSupplierDocumentSchema,
  getSupplierDocumentsQuerySchema,
} from './supplierDocument.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER DOCUMENTS',
    controller: 'supplierDocumentController.getAll',
    service: 'supplierDocumentService.getSupplierDocuments',
    operation: 'List supplier document metadata with expiry/type filters and pagination',
  }),
  verifyToken,
  validate(getSupplierDocumentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET DOCUMENTS BY SUPPLIER',
    controller: 'supplierDocumentController.getBySupplierId',
    service: 'supplierDocumentService.getSupplierDocumentsBySupplierId',
    operation: 'Fetch all documents uploaded for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplierId
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER DOCUMENT BY ID',
    controller: 'supplierDocumentController.getById',
    service: 'supplierDocumentService.getSupplierDocumentById',
    operation: 'Fetch single supplier document metadata by ID',
  }),
  verifyToken,
  validate(supplierDocumentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPLOAD SUPPLIER DOCUMENT',
    controller: 'supplierDocumentController.create',
    service: 'supplierDocumentService.createSupplierDocument',
    operation: 'Upload supplier document file or save storage metadata reference',
  }),
  verifyToken,
  handleSupplierDocumentUpload,
  validate(createSupplierDocumentSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER DOCUMENT',
    controller: 'supplierDocumentController.update',
    service: 'supplierDocumentService.updateSupplierDocument',
    operation: 'Update supplier document metadata',
  }),
  verifyToken,
  validate(supplierDocumentIdParamSchema, 'params'),
  validate(updateSupplierDocumentSchema, 'body'),
  update
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_DOCUMENT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER DOCUMENT',
    controller: 'supplierDocumentController.remove',
    service: 'supplierDocumentService.deleteSupplierDocument',
    operation: 'Delete supplier document metadata and cleanup uploaded file',
  }),
  verifyToken,
  validate(supplierDocumentIdParamSchema, 'params'),
  remove
);

export default router;

