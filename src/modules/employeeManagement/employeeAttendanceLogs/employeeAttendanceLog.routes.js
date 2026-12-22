import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getByEmployee,
  getById,
  create,
  syncBatch,
  remove,
} from './employeeAttendanceLog.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  attendanceLogIdParamSchema,
  createAttendanceLogSchema,
  bulkAttendanceLogSyncSchema,
  getAttendanceLogsQuerySchema,
} from './employeeAttendanceLog.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST ATTENDANCE LOGS',
    controller: 'employeeAttendanceLogController.getAll',
    service: 'employeeAttendanceLogService.getAttendanceLogs',
    operation: 'List employee attendance punch logs with pagination',
  }),
  verifyToken,
  validate(getAttendanceLogsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL ATTENDANCE LOGS',
    controller: 'employeeAttendanceLogController.getAllUnpaginated',
    service: 'employeeAttendanceLogService.getAllAttendanceLogs',
    operation: 'Fetch all employee attendance punch logs without pagination',
  }),
  verifyToken,
  validate(getAttendanceLogsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ATTENDANCE LOG STATS',
    controller: 'employeeAttendanceLogController.getStats',
    service: 'employeeAttendanceLogService.getAttendanceLogStats',
    operation: 'Fetch attendance punch log statistics by event and source',
  }),
  verifyToken,
  validate(getAttendanceLogsQuerySchema, 'query'),
  getStats
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE ATTENDANCE LOGS',
    controller: 'employeeAttendanceLogController.getByEmployee',
    service: 'employeeAttendanceLogService.getAttendanceLogsByEmployee',
    operation: 'Fetch attendance punch logs for a specific employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'RECORD ATTENDANCE LOG',
    controller: 'employeeAttendanceLogController.create',
    service: 'employeeAttendanceLogService.recordPunchLog',
    operation: 'Record an attendance punch log event and sync daily attendance',
  }),
  verifyToken,
  validate(createAttendanceLogSchema),
  create
);

router.post(
  '/punch',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'PUNCH ATTENDANCE LOG',
    controller: 'employeeAttendanceLogController.create',
    service: 'employeeAttendanceLogService.recordPunchLog',
    operation: 'Punch check-in, check-out, or break event and sync daily attendance',
  }),
  verifyToken,
  validate(createAttendanceLogSchema),
  create
);

router.post(
  '/sync',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SYNC DEVICE ATTENDANCE LOGS',
    controller: 'employeeAttendanceLogController.syncBatch',
    service: 'employeeAttendanceLogService.syncDevicePunchLogs',
    operation: 'Idempotently sync batch biometric/RFID punch logs and daily attendance',
  }),
  verifyToken,
  validate(bulkAttendanceLogSyncSchema),
  syncBatch
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ATTENDANCE LOG BY ID',
    controller: 'employeeAttendanceLogController.getById',
    service: 'employeeAttendanceLogService.getAttendanceLogById',
    operation: 'Fetch employee attendance punch log by ID',
  }),
  verifyToken,
  validate(attendanceLogIdParamSchema, 'params'),
  getById
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE_LOG',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE ATTENDANCE LOG',
    controller: 'employeeAttendanceLogController.remove',
    service: 'employeeAttendanceLogService.deleteAttendanceLog',
    operation: 'Delete an attendance punch log and recalculate daily attendance',
  }),
  verifyToken,
  validate(attendanceLogIdParamSchema, 'params'),
  remove
);

export default router;
