import * as service from './employeeShiftAssignment.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getShiftAssignments(req.query, req.user);
    return sendSuccess(
      res,
      result.shift_assignments,
      'Employee shift assignments fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllShiftAssignments(req.query, req.user);
    return sendSuccess(res, data, 'All employee shift assignments fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getShiftAssignmentStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee shift assignment statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getShiftAssignmentsByEmployee(req.params.employeeId, req.user);
    return sendSuccess(res, data, 'Employee shift assignments fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByShift = async (req, res, next) => {
  try {
    const data = await service.getShiftAssignmentsByShift(req.params.shiftId, req.user);
    return sendSuccess(res, data, 'Shift assignments fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getShiftAssignmentById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee shift assignment fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createShiftAssignment(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee shift assignment created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateShiftAssignment(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee shift assignment updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateShiftAssignmentStatus(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee shift assignment status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteShiftAssignment(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee shift assignment deleted successfully');
  } catch (error) {
    return next(error);
  }
};
