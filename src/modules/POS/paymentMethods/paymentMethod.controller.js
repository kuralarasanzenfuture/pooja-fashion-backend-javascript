import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as methodService from './paymentMethod.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { payment_methods, meta } = await methodService.getPaymentMethods(req.query, req.user);
    return sendSuccess(res, payment_methods, 'Payment methods retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const methods = await methodService.getAllPaymentMethods(req.query, req.user);
    return sendSuccess(res, methods, 'All payment methods retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const method = await methodService.getPaymentMethodById(req.params.id, req.user);
    return sendSuccess(res, method, 'Payment method retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await methodService.createPaymentMethod(req.body, req.user, req);
    return sendCreated(res, created, 'Payment method created successfully');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const methods = await methodService.seedDefaultPaymentMethods(req.body, req.user, req);
    return sendCreated(res, methods, 'Default payment methods seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await methodService.updatePaymentMethod(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Payment method updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await methodService.updatePaymentMethodStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Payment method status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await methodService.deletePaymentMethod(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Payment method deleted successfully');
  } catch (err) {
    return next(err);
  }
};
