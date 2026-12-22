import { Router } from 'express';
import {
  getOverview,
  getSummary,
  getAttendanceTrend,
  getDepartmentsBreakdown,
  getBranchesBreakdown,
  getShiftsBreakdown,
  getAlerts,
} from './employeeDashboard.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  employeeDashboardOverviewQuerySchema,
  employeeDashboardSummaryQuerySchema,
  employeeDashboardListQuerySchema,
} from './employeeDashboard.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE DASHBOARD OVERVIEW',
    controller: 'employeeDashboardController.getOverview',
    service: 'employeeDashboardService.getEmployeeDashboardOverview',
    operation: 'Fetch complete employee workforce, attendance, payroll, and HR analytics',
  }),
  verifyToken,
  validate(employeeDashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/overview',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE DASHBOARD OVERVIEW',
    controller: 'employeeDashboardController.getOverview',
    service: 'employeeDashboardService.getEmployeeDashboardOverview',
    operation: 'Fetch complete employee workforce, attendance, payroll, and HR analytics',
  }),
  verifyToken,
  validate(employeeDashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/summary',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE DASHBOARD SUMMARY',
    controller: 'employeeDashboardController.getSummary',
    service: 'employeeDashboardService.getEmployeeDashboardSummary',
    operation: 'Fetch workforce headcount, today attendance pulse, payroll, and document compliance KPIs',
  }),
  verifyToken,
  validate(employeeDashboardSummaryQuerySchema, 'query'),
  getSummary
);

router.get(
  '/charts/attendance-trend',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'ATTENDANCE TREND CHART',
    controller: 'employeeDashboardController.getAttendanceTrend',
    service: 'employeeDashboardService.getAttendanceTrendChart',
    operation: 'Fetch daily attendance trend series with present, late, absent, and work duration metrics',
  }),
  verifyToken,
  validate(employeeDashboardListQuerySchema, 'query'),
  getAttendanceTrend
);

router.get(
  '/departments-breakdown',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DEPARTMENT WORKFORCE BREAKDOWN',
    controller: 'employeeDashboardController.getDepartmentsBreakdown',
    service: 'employeeDashboardService.getDepartmentsBreakdown',
    operation: 'Fetch department-wise active headcount, today attendance, and monthly net payroll breakdown',
  }),
  verifyToken,
  validate(employeeDashboardSummaryQuerySchema, 'query'),
  getDepartmentsBreakdown
);

router.get(
  '/branches-breakdown',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'BRANCH WORKFORCE BREAKDOWN',
    controller: 'employeeDashboardController.getBranchesBreakdown',
    service: 'employeeDashboardService.getBranchesBreakdown',
    operation: 'Fetch branch-wise staff allocation, today attendance, and work duration breakdown',
  }),
  verifyToken,
  validate(employeeDashboardSummaryQuerySchema, 'query'),
  getBranchesBreakdown
);

router.get(
  '/shifts-breakdown',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SHIFT COVERAGE BREAKDOWN',
    controller: 'employeeDashboardController.getShiftsBreakdown',
    service: 'employeeDashboardService.getShiftsBreakdown',
    operation: 'Fetch shift-wise assigned staff and today punctuality breakdown',
  }),
  verifyToken,
  validate(employeeDashboardSummaryQuerySchema, 'query'),
  getShiftsBreakdown
);

router.get(
  '/alerts',
  setApiContext({
    module: 'EMPLOYEE_DASHBOARD',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'HR ALERTS & LIVE PULSE',
    controller: 'employeeDashboardController.getAlerts',
    service: 'employeeDashboardService.getHrAlertsAndPulse',
    operation: 'Fetch expiring documents, pending verifications, unassigned staff, and today late/open punches',
  }),
  verifyToken,
  validate(employeeDashboardListQuerySchema, 'query'),
  getAlerts
);

export default router;
