import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getDailySummary,
  getDailyQueues,
  manualCheckIn,
  manualCheckOut,
  getByEmployee,
  getById,
  create,
  bulkMark,
  markLeaveOrHoliday,
  update,
  remove,
} from './employeeAttendance.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  attendanceIdParamSchema,
  createAttendanceSchema,
  updateAttendanceSchema,
  manualLeaveHolidaySchema,
  bulkAttendanceSchema,
  getAttendanceQuerySchema,
  dailyAttendanceQuerySchema,
  dailyQueuesQuerySchema,
  manualCheckInSchema,
  manualCheckOutSchema,
} from './employeeAttendance.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST ATTENDANCE',
    controller: 'employeeAttendanceController.getAll',
    service: 'employeeAttendanceService.getAttendance',
    operation: 'List daily employee attendance records with pagination',
  }),
  verifyToken,
  validate(getAttendanceQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL ATTENDANCE',
    controller: 'employeeAttendanceController.getAllUnpaginated',
    service: 'employeeAttendanceService.getAllAttendance',
    operation: 'Fetch all employee attendance records without pagination',
  }),
  verifyToken,
  validate(getAttendanceQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ATTENDANCE STATS',
    controller: 'employeeAttendanceController.getStats',
    service: 'employeeAttendanceService.getAttendanceStats',
    operation: 'Fetch employee attendance statistics and minute totals',
  }),
  verifyToken,
  validate(getAttendanceQuerySchema, 'query'),
  getStats
);

router.get(
  '/daily',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DAILY ATTENDANCE SUMMARY',
    controller: 'employeeAttendanceController.getDailySummary',
    service: 'employeeAttendanceService.getDailyAttendanceSummary',
    operation: 'Fetch daily attendance register and summary for a date/branch',
  }),
  verifyToken,
  validate(dailyAttendanceQuerySchema, 'query'),
  getDailySummary
);

router.get(
  '/daily-queues',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DAILY CHECK-IN AND CHECK-OUT QUEUES',
    controller: 'employeeAttendanceController.getDailyQueues',
    service: 'employeeAttendanceService.getDailyAttendanceQueues',
    operation: 'Fetch daily roster with not-checked-in, pending-check-out, and checked-out statuses',
  }),
  verifyToken,
  validate(dailyQueuesQuerySchema, 'query'),
  getDailyQueues
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE ATTENDANCE',
    controller: 'employeeAttendanceController.getByEmployee',
    service: 'employeeAttendanceService.getAttendanceByEmployee',
    operation: 'Fetch daily attendance history for a specific employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MARK ATTENDANCE',
    controller: 'employeeAttendanceController.create',
    service: 'employeeAttendanceService.createAttendance',
    operation: 'Mark or record daily employee attendance with auto shift calculations',
  }),
  verifyToken,
  validate(createAttendanceSchema),
  create
);

router.post(
  '/bulk',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'BULK MARK ATTENDANCE',
    controller: 'employeeAttendanceController.bulkMark',
    service: 'employeeAttendanceService.bulkMarkAttendance',
    operation: 'Bulk mark or upsert daily employee attendance records',
  }),
  verifyToken,
  validate(bulkAttendanceSchema),
  bulkMark
);

router.post(
  '/manual-entry',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MANUAL LEAVE OR HOLIDAY ENTRY',
    controller: 'employeeAttendanceController.markLeaveOrHoliday',
    service: 'employeeAttendanceService.markManualLeaveOrHoliday',
    operation: 'Manually mark leave, holiday, week-off, or absence for employees or a branch',
  }),
  verifyToken,
  validate(manualLeaveHolidaySchema),
  markLeaveOrHoliday
);

router.post(
  '/check-in',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MANUAL DAILY CHECK-IN',
    controller: 'employeeAttendanceController.manualCheckIn',
    service: 'employeeAttendanceService.manualCheckInAttendance',
    operation: 'Record separate manual daily check-in (attendance_source = manual) and log event',
  }),
  verifyToken,
  validate(manualCheckInSchema),
  manualCheckIn
);

router.post(
  '/check-out',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MANUAL DAILY CHECK-OUT',
    controller: 'employeeAttendanceController.manualCheckOut',
    service: 'employeeAttendanceService.manualCheckOutAttendance',
    operation: 'Record separate manual daily check-out (attendance_source = manual) and recalculate metrics',
  }),
  verifyToken,
  validate(manualCheckOutSchema),
  manualCheckOut
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ATTENDANCE BY ID',
    controller: 'employeeAttendanceController.getById',
    service: 'employeeAttendanceService.getAttendanceById',
    operation: 'Fetch employee attendance record by ID',
  }),
  verifyToken,
  validate(attendanceIdParamSchema, 'params'),
  getById
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE ATTENDANCE',
    controller: 'employeeAttendanceController.update',
    service: 'employeeAttendanceService.updateAttendance',
    operation: 'Update daily employee attendance and recalculate metrics',
  }),
  verifyToken,
  validate(attendanceIdParamSchema, 'params'),
  validate(updateAttendanceSchema),
  update
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_ATTENDANCE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE ATTENDANCE',
    controller: 'employeeAttendanceController.remove',
    service: 'employeeAttendanceService.deleteAttendance',
    operation: 'Delete employee attendance record',
  }),
  verifyToken,
  validate(attendanceIdParamSchema, 'params'),
  remove
);

export default router;
