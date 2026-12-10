import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as resService from './stockReservation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { reservations, meta } = await resService.getStockReservations(req.query, req.user);
    return sendSuccess(res, reservations, 'Stock reservations retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const reservation = await resService.getStockReservationById(req.params.id, req.user);
    return sendSuccess(res, reservation, 'Stock reservation retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await resService.createStockReservation(req.body, req.user, req);
    return sendCreated(res, created, 'Stock reservation created successfully');
  } catch (err) {
    return next(err);
  }
};

export const release = async (req, res, next) => {
  try {
    const updated = await resService.releaseStockReservation(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Stock reservation released successfully');
  } catch (err) {
    return next(err);
  }
};

export const convert = async (req, res, next) => {
  try {
    const updated = await resService.convertStockReservation(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Stock reservation converted successfully');
  } catch (err) {
    return next(err);
  }
};

export const expire = async (req, res, next) => {
  try {
    const updated = await resService.expireStockReservation(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Stock reservation marked expired successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const updated = await resService.cancelStockReservation(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Stock reservation cancelled successfully');
  } catch (err) {
    return next(err);
  }
};
