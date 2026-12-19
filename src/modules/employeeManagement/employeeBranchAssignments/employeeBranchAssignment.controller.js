import * as service from './employeeBranchAssignment.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getBranchAssignments(req.query, req.user);
    return sendSuccess(
      res,
      result.branch_assignments,
      'Employee branch assignments fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllBranchAssignments(req.query, req.user);
    return sendSuccess(res, data, 'All employee branch assignments fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getBranchAssignmentsByEmployee(req.params.employeeId, req.user);
    return sendSuccess(res, data, 'Employee branch assignments fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getBranchAssignmentById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee branch assignment fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createBranchAssignment(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee branch assignment created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateBranchAssignment(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee branch assignment updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await service.setPrimaryBranchAssignment(
      req.params.id,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Primary branch assignment updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateBranchAssignmentStatus(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Branch assignment status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteBranchAssignment(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee branch assignment deleted successfully');
  } catch (error) {
    return next(error);
  }
};
