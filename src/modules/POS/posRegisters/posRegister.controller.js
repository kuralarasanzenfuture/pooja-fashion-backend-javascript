import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as registerService from './posRegister.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { registers, meta } = await registerService.getPosRegisters(req.query, req.user);
    return sendSuccess(res, registers, 'POS registers retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const registers = await registerService.getAllPosRegisters(req.query, req.user);
    return sendSuccess(res, registers, 'All POS registers retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await registerService.getPosRegisterStats(req.query, req.user);
    return sendSuccess(res, stats, 'POS register statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const register = await registerService.getPosRegisterById(req.params.id, req.user);
    return sendSuccess(res, register, 'POS register retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await registerService.createPosRegister(req.body, req.user, req);
    return sendCreated(res, created, 'POS register created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await registerService.updatePosRegister(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'POS register updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await registerService.updatePosRegisterStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'POS register status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefault = async (req, res, next) => {
  try {
    const updated = await registerService.setDefaultPosRegister(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Default POS register updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await registerService.deletePosRegister(req.params.id, req.user, req);
    return sendSuccess(res, null, 'POS register deleted successfully');
  } catch (err) {
    return next(err);
  }
};
