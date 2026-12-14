import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as saleService from './sale.service.js';

export const lookupCatalog = async (req, res, next) => {
  try {
    const items = await saleService.lookupCatalog(req.query, req.user);
    return sendSuccess(res, items, 'POS catalog items retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getAll = async (req, res, next) => {
  try {
    const { sales, meta } = await saleService.getSales(req.query, req.user);
    return sendSuccess(res, sales, 'Sales retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getHeld = async (req, res, next) => {
  try {
    const { sales, meta } = await saleService.getHeldSales(req.query, req.user);
    return sendSuccess(res, sales, 'Held bills retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await saleService.getSaleStats(req.query, req.user);
    return sendSuccess(res, stats, 'Sales statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByNumber = async (req, res, next) => {
  try {
    const sale = await saleService.getSaleByNumber(req.params.number, req.query, req.user);
    return sendSuccess(res, sale, 'Sale retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const sale = await saleService.getSaleById(req.params.id, req.user);
    return sendSuccess(res, sale, 'Sale retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await saleService.createSale(req.body, req.user, req);
    return sendCreated(res, created, 'Sale created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await saleService.updateSale(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Sale updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const hold = async (req, res, next) => {
  try {
    const held = await saleService.holdSale(req.params.id, req.user, req);
    return sendSuccess(res, held, 'Bill placed on hold successfully');
  } catch (err) {
    return next(err);
  }
};

export const resume = async (req, res, next) => {
  try {
    const resumed = await saleService.resumeHeldSale(req.params.id, req.user, req);
    return sendSuccess(res, resumed, 'Held bill resumed successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await saleService.postSale(req.params.id, req.body, req.user, req);
    return sendSuccess(res, posted, 'Sale posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const addPayments = async (req, res, next) => {
  try {
    const result = await saleService.addSalePayments(req.params.id, req.body, req.user, req);
    return sendCreated(res, result, 'Payments recorded against sale successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await saleService.cancelSale(req.params.id, req.body, req.user, req);
    return sendSuccess(res, cancelled, 'Sale cancelled successfully');
  } catch (err) {
    return next(err);
  }
};
