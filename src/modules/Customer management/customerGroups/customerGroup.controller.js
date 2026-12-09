import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerGroupService from './customerGroup.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { customer_groups, meta } = await customerGroupService.getCustomerGroups(req.query, req.user);
    return sendSuccess(res, customer_groups, 'Customer groups retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const groups = await customerGroupService.getAllCustomerGroups(req.query, req.user);
    return sendSuccess(res, groups, 'All customer groups retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByCompanyId = async (req, res, next) => {
  try {
    const groups = await customerGroupService.getCustomerGroupsByCompanyId(
      req.params.companyId,
      req.query,
      req.user
    );
    return sendSuccess(res, groups, 'Company customer groups retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await customerGroupService.getCustomerGroupStats(req.query, req.user);
    return sendSuccess(res, stats, 'Customer group statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const result = await customerGroupService.checkCustomerGroupCode(req.query, req.user);
    return sendSuccess(res, result, 'Customer group code check completed');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const group = await customerGroupService.getCustomerGroupById(req.params.id, req.user);
    return sendSuccess(res, group, 'Customer group retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerGroupService.createCustomerGroup(req.body, req.user, req);
    return sendCreated(res, created, 'Customer group created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const companyId = req.body.company_id || req.body.companyId;
    const result = await customerGroupService.seedDefaultCustomerGroups(companyId, req.user, req);
    return sendCreated(res, result, 'Default customer groups seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await customerGroupService.updateCustomerGroup(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer group updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await customerGroupService.updateCustomerGroupStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer group status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerGroupService.deleteCustomerGroup(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Customer group deleted successfully');
  } catch (err) {
    return next(err);
  }
};

