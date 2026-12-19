import * as service from './employeeShift.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getShifts(req.query, req.user);
    return sendSuccess(
      res,
      result.shifts,
      'Employee shifts fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const shifts = await service.getAllShifts(req.query, req.user);
    return sendSuccess(res, shifts, 'All employee shifts fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getShiftStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee shift statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const shift = await service.getShiftById(req.params.id, req.user);
    return sendSuccess(res, shift, 'Employee shift fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createShift(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee shift created successfully');
  } catch (error) {
    return next(error);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const seeded = await service.seedDefaultShifts(req.body, req.user, buildContext(req));
    return sendCreated(res, seeded, 'Default employee shifts seeded successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateShift(req.params.id, req.body, req.user, buildContext(req));
    return sendSuccess(res, updated, 'Employee shift updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateShiftStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee shift status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteShift(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee shift deleted successfully');
  } catch (error) {
    return next(error);
  }
};
