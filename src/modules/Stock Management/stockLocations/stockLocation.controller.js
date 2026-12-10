import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as locationService from './stockLocation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { locations, meta } = await locationService.getStockLocations(req.query, req.user);
    return sendSuccess(res, locations, 'Stock locations retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const locations = await locationService.getAllStockLocations(req.query, req.user);
    return sendSuccess(res, locations, 'All stock locations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByBranchId = async (req, res, next) => {
  try {
    const locations = await locationService.getStockLocationsByBranch(
      req.params.branchId,
      req.query,
      req.user
    );
    return sendSuccess(res, locations, 'Branch stock locations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await locationService.getStockLocationStats(req.query, req.user);
    return sendSuccess(res, stats, 'Stock location statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const location = await locationService.getStockLocationById(req.params.id, req.user);
    return sendSuccess(res, location, 'Stock location retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await locationService.createStockLocation(req.body, req.user, req);
    return sendCreated(res, created, 'Stock location created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const result = await locationService.seedDefaultStockLocations(req.body, req.user, req);
    return sendCreated(res, result, 'Default stock locations seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await locationService.updateStockLocation(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Stock location updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefault = async (req, res, next) => {
  try {
    const updated = await locationService.setDefaultStockLocation(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Default stock location updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await locationService.updateStockLocationStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Stock location status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await locationService.deleteStockLocation(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Stock location deleted successfully');
  } catch (err) {
    return next(err);
  }
};
