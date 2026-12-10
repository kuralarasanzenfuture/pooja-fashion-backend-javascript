import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierGroupService from './supplierGroup.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { supplier_groups, meta } = await supplierGroupService.getSupplierGroups(req.query, req.user);
    return sendSuccess(res, supplier_groups, 'Supplier groups retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const groups = await supplierGroupService.getAllSupplierGroups(req.query, req.user);
    return sendSuccess(res, groups, 'All supplier groups retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByCompanyId = async (req, res, next) => {
  try {
    const groups = await supplierGroupService.getSupplierGroupsByCompanyId(
      req.params.companyId,
      req.query,
      req.user
    );
    return sendSuccess(res, groups, 'Company supplier groups retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await supplierGroupService.getSupplierGroupStats(req.query, req.user);
    return sendSuccess(res, stats, 'Supplier group statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const result = await supplierGroupService.checkSupplierGroupCode(req.query, req.user);
    return sendSuccess(res, result, 'Supplier group code check completed');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const group = await supplierGroupService.getSupplierGroupById(req.params.id, req.user);
    return sendSuccess(res, group, 'Supplier group retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierGroupService.createSupplierGroup(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier group created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const companyId = req.body.company_id || req.body.companyId;
    const result = await supplierGroupService.seedDefaultSupplierGroups(companyId, req.user, req);
    return sendCreated(res, result, 'Default supplier groups seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierGroupService.updateSupplierGroup(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier group updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await supplierGroupService.updateSupplierGroupStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier group status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierGroupService.deleteSupplierGroup(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier group deleted successfully');
  } catch (err) {
    return next(err);
  }
};

