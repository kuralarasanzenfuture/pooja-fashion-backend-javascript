import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as sessionService from './posSession.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { sessions, meta } = await sessionService.getPosSessions(req.query, req.user);
    return sendSuccess(res, sessions, 'POS register sessions retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getOpen = async (req, res, next) => {
  try {
    const sessions = await sessionService.getOpenPosSessions(req.query, req.user);
    return sendSuccess(res, sessions, 'Open POS register sessions retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await sessionService.getPosSessionStats(req.query, req.user);
    return sendSuccess(res, stats, 'POS session statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getActiveByRegister = async (req, res, next) => {
  try {
    const session = await sessionService.getActiveSessionForRegister(req.params.registerId, req.user);
    return sendSuccess(res, session, 'Active POS register session retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const session = await sessionService.getPosSessionById(req.params.id, req.user);
    return sendSuccess(res, session, 'POS session retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const data = await sessionService.getPosSessionSummary(req.params.id, req.user);
    return sendSuccess(res, data, 'POS session cash reconciliation summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const open = async (req, res, next) => {
  try {
    const created = await sessionService.openPosSession(req.body, req.user, req);
    return sendCreated(res, created, 'POS register session opened successfully');
  } catch (err) {
    return next(err);
  }
};

export const close = async (req, res, next) => {
  try {
    const result = await sessionService.closePosSession(req.params.id, req.body, req.user, req);
    return sendSuccess(res, result, 'POS register session closed successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await sessionService.cancelPosSession(req.params.id, req.body, req.user, req);
    return sendSuccess(res, cancelled, 'POS register session cancelled successfully');
  } catch (err) {
    return next(err);
  }
};
