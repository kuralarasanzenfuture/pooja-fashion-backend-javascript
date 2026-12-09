import { Router } from 'express';
import {
  getAll,
  getByCustomerId,
  getById,
  create,
  update,
  remove,
} from './customerDocument.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleCustomerDocumentUpload } from '../../../middlewares/customerDocumentUpload.middleware.js';
import { customerIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerDocumentIdParamSchema,
  createCustomerDocumentSchema,
  updateCustomerDocumentSchema,
  getCustomerDocumentsQuerySchema,
} from './customerDocument.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER DOCUMENTS',
    controller: 'customerDocumentController.getAll',
    service: 'customerDocumentService.getCustomerDocuments',
    operation: 'List customer document metadata with filters and pagination',
  }),
  verifyToken,
  validate(getCustomerDocumentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/customer/:customerId',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET DOCUMENTS BY CUSTOMER',
    controller: 'customerDocumentController.getByCustomerId',
    service: 'customerDocumentService.getCustomerDocumentsByCustomerId',
    operation: 'Fetch all documents uploaded for a customer',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getByCustomerId
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER DOCUMENT BY ID',
    controller: 'customerDocumentController.getById',
    service: 'customerDocumentService.getCustomerDocumentById',
    operation: 'Fetch single customer document metadata by ID',
  }),
  verifyToken,
  validate(customerDocumentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPLOAD CUSTOMER DOCUMENT',
    controller: 'customerDocumentController.create',
    service: 'customerDocumentService.createCustomerDocument',
    operation: 'Upload customer document file or save storage metadata reference',
  }),
  verifyToken,
  handleCustomerDocumentUpload,
  validate(createCustomerDocumentSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER DOCUMENT',
    controller: 'customerDocumentController.update',
    service: 'customerDocumentService.updateCustomerDocument',
    operation: 'Update customer document metadata',
  }),
  verifyToken,
  validate(customerDocumentIdParamSchema, 'params'),
  validate(updateCustomerDocumentSchema, 'body'),
  update
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_DOCUMENT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE CUSTOMER DOCUMENT',
    controller: 'customerDocumentController.remove',
    service: 'customerDocumentService.deleteCustomerDocument',
    operation: 'Delete customer document record and uploaded file',
  }),
  verifyToken,
  validate(customerDocumentIdParamSchema, 'params'),
  remove
);

export default router;

