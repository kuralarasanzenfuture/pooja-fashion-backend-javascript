import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as deptService from './department.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { departments, meta } = await deptService.getDepartments(req.query, req.user);
    return sendSuccess(res, departments, 'Departments retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const departments = await deptService.getAllDepartments(req.query, req.user);
    return sendSuccess(res, departments, 'All departments retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await deptService.getDepartmentStats(req.query, req.user);
    return sendSuccess(res, stats, 'Department statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const department = await deptService.getDepartmentById(req.params.id, req.user);
    return sendSuccess(res, department, 'Department retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await deptService.createDepartment(req.body, req.user, req);
    return sendCreated(res, created, 'Department created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const departments = await deptService.seedDefaultDepartments(req.body, req.user, req);
    return sendCreated(res, departments, 'Default departments seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await deptService.updateDepartment(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Department updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await deptService.updateDepartmentStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Department status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await deptService.deleteDepartment(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Department deleted successfully');
  } catch (err) {
    return next(err);
  }
};
