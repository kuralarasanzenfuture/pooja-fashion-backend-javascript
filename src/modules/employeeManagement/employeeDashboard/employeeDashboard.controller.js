import { sendSuccess } from '../../../shared/utils/response.js';
import * as employeeDashboardService from './employeeDashboard.service.js';

export const getOverview = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getEmployeeDashboardOverview(req.query, req.user);
    return sendSuccess(res, data, 'Employee dashboard overview retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getEmployeeDashboardSummary(req.query, req.user);
    return sendSuccess(res, data, 'Employee dashboard summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getAttendanceTrend = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getAttendanceTrendChart(req.query, req.user);
    return sendSuccess(res, data, 'Employee attendance trend retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getDepartmentsBreakdown = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getDepartmentsBreakdown(req.query, req.user);
    return sendSuccess(res, data, 'Department workforce breakdown retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getBranchesBreakdown = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getBranchesBreakdown(req.query, req.user);
    return sendSuccess(res, data, 'Branch workforce breakdown retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getShiftsBreakdown = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getShiftsBreakdown(req.query, req.user);
    return sendSuccess(res, data, 'Shift workforce breakdown retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getAlerts = async (req, res, next) => {
  try {
    const data = await employeeDashboardService.getHrAlertsAndPulse(req.query, req.user);
    return sendSuccess(res, data, 'HR alerts and live pulse retrieved successfully');
  } catch (err) {
    return next(err);
  }
};
