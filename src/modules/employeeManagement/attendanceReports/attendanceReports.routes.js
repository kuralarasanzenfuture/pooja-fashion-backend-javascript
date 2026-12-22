import { Router } from 'express';
import {
  getSummary,
  getEmployeeSummary,
  getDailyRegister,
  getLateOvertime,
  getDepartmentSummary,
  getMonthlySheet,
  getPunchExceptions,
} from './attendanceReports.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  reportSummaryQuerySchema,
  employeeSummaryReportQuerySchema,
  dailyRegisterReportQuerySchema,
  lateOvertimeReportQuerySchema,
  departmentBranchReportQuerySchema,
  monthlySheetReportQuerySchema,
  punchExceptionsReportQuerySchema,
} from './attendanceReports.validation.js';

const router = Router();

router.get(
  '/summary',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'ATTENDANCE REPORT SUMMARY',
    controller: 'attendanceReportsController.getSummary',
    service: 'attendanceReportsService.getAttendanceReportSummary',
    operation: 'Fetch aggregate KPI totals for filtered employee attendance report period',
  }),
  verifyToken,
  validate(reportSummaryQuerySchema, 'query'),
  getSummary
);

router.get(
  '/employee-summary',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'EMPLOYEE SUMMARY ATTENDANCE REPORT',
    controller: 'attendanceReportsController.getEmployeeSummary',
    service: 'attendanceReportsService.getEmployeeSummaryReport',
    operation: 'Fetch per-employee attendance, late, overtime, work duration, and rate report',
  }),
  verifyToken,
  validate(employeeSummaryReportQuerySchema, 'query'),
  getEmployeeSummary
);

router.get(
  '/daily-register',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DAILY REGISTER ATTENDANCE REPORT',
    controller: 'attendanceReportsController.getDailyRegister',
    service: 'attendanceReportsService.getDailyRegisterReport',
    operation: 'Fetch day-by-day employee attendance register with check-in/out and source details',
  }),
  verifyToken,
  validate(dailyRegisterReportQuerySchema, 'query'),
  getDailyRegister
);

router.get(
  '/late-overtime',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LATE & OVERTIME ATTENDANCE REPORT',
    controller: 'attendanceReportsController.getLateOvertime',
    service: 'attendanceReportsService.getLateOvertimeReport',
    operation: 'Fetch late arrivals, early departures, and overtime exception entries',
  }),
  verifyToken,
  validate(lateOvertimeReportQuerySchema, 'query'),
  getLateOvertime
);

router.get(
  '/department-summary',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DEPARTMENT & BRANCH ATTENDANCE REPORT',
    controller: 'attendanceReportsController.getDepartmentSummary',
    service: 'attendanceReportsService.getDepartmentAndBranchReport',
    operation: 'Fetch consolidated attendance metrics grouped by department and branch',
  }),
  verifyToken,
  validate(departmentBranchReportQuerySchema, 'query'),
  getDepartmentSummary
);

router.get(
  '/monthly-sheet',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MONTHLY MUSTER ROLL REPORT',
    controller: 'attendanceReportsController.getMonthlySheet',
    service: 'attendanceReportsService.getMonthlyMusterSheetReport',
    operation: 'Fetch full monthly day-by-day muster roll status grid and employee totals',
  }),
  verifyToken,
  validate(monthlySheetReportQuerySchema, 'query'),
  getMonthlySheet
);

router.get(
  '/punch-exceptions',
  setApiContext({
    module: 'ATTENDANCE_REPORTS',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'MISSING CHECKOUT & SOURCE AUDIT REPORT',
    controller: 'attendanceReportsController.getPunchExceptions',
    service: 'attendanceReportsService.getPunchExceptionsReport',
    operation: 'Fetch pending/missing check-outs and manual vs device punch source breakdown',
  }),
  verifyToken,
  validate(punchExceptionsReportQuerySchema, 'query'),
  getPunchExceptions
);

export default router;
