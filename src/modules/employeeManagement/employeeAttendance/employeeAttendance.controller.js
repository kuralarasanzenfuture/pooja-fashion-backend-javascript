import * as service from './employeeAttendance.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getAttendance(req.query, req.user);
    return sendSuccess(
      res,
      result.attendance,
      'Employee attendance fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllAttendance(req.query, req.user);
    return sendSuccess(res, data, 'All employee attendance records fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getAttendanceStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee attendance statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getDailySummary = async (req, res, next) => {
  try {
    const data = await service.getDailyAttendanceSummary(req.query, req.user);
    return sendSuccess(res, data, 'Daily employee attendance summary fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getDailyQueues = async (req, res, next) => {
  try {
    const data = await service.getDailyAttendanceQueues(req.query, req.user);
    return sendSuccess(res, data, 'Daily employee attendance queues fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const manualCheckIn = async (req, res, next) => {
  try {
    const data = await service.manualCheckInAttendance(req.body, req.user, buildContext(req));
    return sendCreated(res, data, 'Employee manual check-in recorded successfully');
  } catch (error) {
    return next(error);
  }
};

export const manualCheckOut = async (req, res, next) => {
  try {
    const data = await service.manualCheckOutAttendance(req.body, req.user, buildContext(req));
    return sendSuccess(res, data, 'Employee manual check-out recorded successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getAttendanceByEmployee(req.params.employeeId, req.query, req.user);
    return sendSuccess(res, data, 'Employee attendance history fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getAttendanceById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee attendance record fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createAttendance(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee attendance saved successfully');
  } catch (error) {
    return next(error);
  }
};

export const bulkMark = async (req, res, next) => {
  try {
    const saved = await service.bulkMarkAttendance(req.body, req.user, buildContext(req));
    return sendCreated(res, saved, 'Bulk employee attendance saved successfully');
  } catch (error) {
    return next(error);
  }
};

export const markLeaveOrHoliday = async (req, res, next) => {
  try {
    const saved = await service.markManualLeaveOrHoliday(req.body, req.user, buildContext(req));
    return sendCreated(res, saved, 'Manual leave/holiday attendance saved successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateAttendance(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee attendance updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const result = await service.deleteAttendance(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, result, 'Employee attendance deleted successfully');
  } catch (error) {
    return next(error);
  }
};
