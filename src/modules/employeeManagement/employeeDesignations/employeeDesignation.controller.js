import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as desigService from './employeeDesignation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { designations, meta } = await desigService.getDesignations(req.query, req.user);
    return sendSuccess(res, designations, 'Employee designations retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const designations = await desigService.getAllDesignations(req.query, req.user);
    return sendSuccess(res, designations, 'All employee designations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByDepartment = async (req, res, next) => {
  try {
    const designations = await desigService.getDesignationsByDepartment(
      req.params.departmentId,
      req.user
    );
    return sendSuccess(res, designations, 'Department designations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await desigService.getDesignationStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee designation statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const designation = await desigService.getDesignationById(req.params.id, req.user);
    return sendSuccess(res, designation, 'Employee designation retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await desigService.createDesignation(req.body, req.user, req);
    return sendCreated(res, created, 'Employee designation created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const designations = await desigService.seedDefaultDesignations(req.body, req.user, req);
    return sendCreated(res, designations, 'Default employee designations seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await desigService.updateDesignation(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Employee designation updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await desigService.updateDesignationStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Employee designation status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await desigService.deleteDesignation(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Employee designation deleted successfully');
  } catch (err) {
    return next(err);
  }
};
