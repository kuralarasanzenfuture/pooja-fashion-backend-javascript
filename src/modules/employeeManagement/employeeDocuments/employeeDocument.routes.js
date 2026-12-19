import { Router } from 'express';
import {
  getDocumentTypes,
  getAll,
  getAllUnpaginated,
  getByEmployee,
  getById,
  create,
  update,
  verify,
  remove,
} from './employeeDocument.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleEmployeeDocumentUpload } from '../../../middlewares/employeeUpload.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  employeeDocumentIdParamSchema,
  createEmployeeDocumentSchema,
  updateEmployeeDocumentSchema,
  verifyEmployeeDocumentSchema,
  getEmployeeDocumentsQuerySchema,
} from './employeeDocument.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST EMPLOYEE DOCUMENTS',
    controller: 'employeeDocumentController.getAll',
    service: 'employeeDocumentService.getEmployeeDocuments',
    operation: 'List employee documents with verification status, type, and expiry filters',
  }),
  verifyToken,
  validate(getEmployeeDocumentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/types',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE DOCUMENT TYPES',
    controller: 'employeeDocumentController.getDocumentTypes',
    service: 'employeeDocumentService.getDocumentTypesCatalog',
    operation: 'List suggested employee document type codes and labels',
  }),
  verifyToken,
  getDocumentTypes
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL EMPLOYEE DOCUMENTS',
    controller: 'employeeDocumentController.getAllUnpaginated',
    service: 'employeeDocumentService.getAllEmployeeDocuments',
    operation: 'Fetch all employee documents without pagination',
  }),
  verifyToken,
  validate(getEmployeeDocumentsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DOCUMENTS BY EMPLOYEE',
    controller: 'employeeDocumentController.getByEmployee',
    service: 'employeeDocumentService.getEmployeeDocumentsByEmployee',
    operation: 'Fetch all documents uploaded for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE DOCUMENT',
    controller: 'employeeDocumentController.getById',
    service: 'employeeDocumentService.getEmployeeDocumentById',
    operation: 'Fetch employee document details by ID',
  }),
  verifyToken,
  validate(employeeDocumentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPLOAD EMPLOYEE DOCUMENT',
    controller: 'employeeDocumentController.create',
    service: 'employeeDocumentService.createEmployeeDocument',
    operation: 'Upload employee document file or save metadata reference',
  }),
  verifyToken,
  handleEmployeeDocumentUpload,
  validate(createEmployeeDocumentSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMPLOYEE DOCUMENT',
    controller: 'employeeDocumentController.update',
    service: 'employeeDocumentService.updateEmployeeDocument',
    operation: 'Update employee document metadata or replace uploaded file',
  }),
  verifyToken,
  handleEmployeeDocumentUpload,
  validate(employeeDocumentIdParamSchema, 'params'),
  validate(updateEmployeeDocumentSchema),
  update
);

router.patch(
  '/:id/verify',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'VERIFY EMPLOYEE DOCUMENT',
    controller: 'employeeDocumentController.verify',
    service: 'employeeDocumentService.verifyEmployeeDocument',
    operation: 'Verify or reject an uploaded employee document',
  }),
  verifyToken,
  validate(employeeDocumentIdParamSchema, 'params'),
  validate(verifyEmployeeDocumentSchema),
  verify
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DOCUMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE EMPLOYEE DOCUMENT',
    controller: 'employeeDocumentController.remove',
    service: 'employeeDocumentService.deleteEmployeeDocument',
    operation: 'Delete an employee document and remove uploaded file',
  }),
  verifyToken,
  validate(employeeDocumentIdParamSchema, 'params'),
  remove
);

export default router;
