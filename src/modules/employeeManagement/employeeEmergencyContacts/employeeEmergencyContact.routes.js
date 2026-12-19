import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByEmployee,
  getById,
  create,
  update,
  setPrimary,
  remove,
} from './employeeEmergencyContact.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  emergencyContactIdParamSchema,
  createEmergencyContactSchema,
  updateEmergencyContactSchema,
  getEmergencyContactsQuerySchema,
} from './employeeEmergencyContact.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST EMERGENCY CONTACTS',
    controller: 'employeeEmergencyContactController.getAll',
    service: 'employeeEmergencyContactService.getEmergencyContacts',
    operation: 'List employee emergency contacts with filters and pagination',
  }),
  verifyToken,
  validate(getEmergencyContactsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL EMERGENCY CONTACTS',
    controller: 'employeeEmergencyContactController.getAllUnpaginated',
    service: 'employeeEmergencyContactService.getAllEmergencyContacts',
    operation: 'Fetch all employee emergency contacts without pagination',
  }),
  verifyToken,
  validate(getEmergencyContactsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMERGENCY CONTACTS BY EMPLOYEE',
    controller: 'employeeEmergencyContactController.getByEmployee',
    service: 'employeeEmergencyContactService.getEmergencyContactsByEmployee',
    operation: 'Fetch all emergency contacts for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMERGENCY CONTACT',
    controller: 'employeeEmergencyContactController.getById',
    service: 'employeeEmergencyContactService.getEmergencyContactById',
    operation: 'Fetch emergency contact by ID',
  }),
  verifyToken,
  validate(emergencyContactIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE EMERGENCY CONTACT',
    controller: 'employeeEmergencyContactController.create',
    service: 'employeeEmergencyContactService.createEmergencyContact',
    operation: 'Add an emergency contact for an employee',
  }),
  verifyToken,
  validate(createEmergencyContactSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMERGENCY CONTACT',
    controller: 'employeeEmergencyContactController.update',
    service: 'employeeEmergencyContactService.updateEmergencyContact',
    operation: 'Update an employee emergency contact',
  }),
  verifyToken,
  validate(emergencyContactIdParamSchema, 'params'),
  validate(updateEmergencyContactSchema),
  update
);

router.patch(
  '/:id/primary',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SET PRIMARY EMERGENCY CONTACT',
    controller: 'employeeEmergencyContactController.setPrimary',
    service: 'employeeEmergencyContactService.setPrimaryEmergencyContact',
    operation: 'Mark an emergency contact as primary',
  }),
  verifyToken,
  validate(emergencyContactIdParamSchema, 'params'),
  setPrimary
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_EMERGENCY_CONTACT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE EMERGENCY CONTACT',
    controller: 'employeeEmergencyContactController.remove',
    service: 'employeeEmergencyContactService.deleteEmergencyContact',
    operation: 'Delete an employee emergency contact',
  }),
  verifyToken,
  validate(emergencyContactIdParamSchema, 'params'),
  remove
);

export default router;
