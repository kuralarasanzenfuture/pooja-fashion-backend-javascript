import { sendSuccess } from '../../../shared/utils/response.js';
import * as attendanceReportsService from './attendanceReports.service.js';

export const getSummary = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getAttendanceReportSummary(req.query, req.user);
    return sendSuccess(res, data, 'Attendance report summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getEmployeeSummary = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getEmployeeSummaryReport(req.query, req.user);
    return sendSuccess(res, data, 'Employee attendance summary report retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getDailyRegister = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getDailyRegisterReport(req.query, req.user);
    return sendSuccess(res, data, 'Daily attendance register report retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getLateOvertime = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getLateOvertimeReport(req.query, req.user);
    return sendSuccess(res, data, 'Late & overtime report retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getDepartmentSummary = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getDepartmentAndBranchReport(req.query, req.user);
    return sendSuccess(res, data, 'Department & branch attendance report retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getMonthlySheet = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getMonthlyMusterSheetReport(req.query, req.user);
    return sendSuccess(res, data, 'Monthly attendance muster sheet retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getPunchExceptions = async (req, res, next) => {
  try {
    const data = await attendanceReportsService.getPunchExceptionsReport(req.query, req.user);
    return sendSuccess(res, data, 'Attendance punch exceptions report retrieved successfully');
  } catch (err) {
    return next(err);
  }
};
