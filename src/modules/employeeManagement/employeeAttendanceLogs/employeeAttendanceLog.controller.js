import * as service from './employeeAttendanceLog.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getAttendanceLogs(req.query, req.user);
    return sendSuccess(
      res,
      result.logs,
      'Employee attendance logs fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllAttendanceLogs(req.query, req.user);
    return sendSuccess(res, data, 'All employee attendance logs fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getAttendanceLogStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee attendance log statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getAttendanceLogsByEmployee(
      req.params.employeeId,
      req.query,
      req.user
    );
    return sendSuccess(res, data, 'Employee attendance logs fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getAttendanceLogById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee attendance log fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.recordPunchLog(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Attendance punch log recorded successfully');
  } catch (error) {
    return next(error);
  }
};

export const syncBatch = async (req, res, next) => {
  try {
    const synced = await service.syncDevicePunchLogs(req.body, req.user, buildContext(req));
    return sendCreated(res, synced, 'Device attendance punch logs synced successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const result = await service.deleteAttendanceLog(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, result, 'Attendance log deleted successfully');
  } catch (error) {
    return next(error);
  }
};
