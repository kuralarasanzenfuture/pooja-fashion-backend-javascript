import { sendSuccess, sendCreated } from '../../shared/utils/response.js';
import * as service from './barcodePrinter.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { printers, meta } = await service.getPrinters(req.query, req.user);
    return sendSuccess(res, printers, 'Barcode printers retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const printer = await service.getPrinterById(req.params.id, req.user);
    return sendSuccess(res, printer, 'Barcode printer retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const printer = await service.createPrinter(req.body, req.user);
    return sendCreated(res, printer, 'Barcode printer registered successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const printer = await service.updatePrinter(req.params.id, req.body, req.user);
    return sendSuccess(res, printer, 'Barcode printer updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const syncDiscovered = async (req, res, next) => {
  try {
    const synced = await service.syncDiscoveredPrinters(req.body, req.user);
    return sendSuccess(res, synced, 'Discovered printers synced cleanly');
  } catch (err) {
    return next(err);
  }
};

export const setDefault = async (req, res, next) => {
  try {
    const printer = await service.setDefaultPrinter(req.params.id, req.user);
    return sendSuccess(res, printer, 'Default barcode printer updated');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const printer = await service.updatePrinterStatus(req.params.id, req.body, req.user);
    return sendSuccess(res, printer, 'Printer status updated');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    const printer = await service.deletePrinter(req.params.id, req.user);
    return sendSuccess(res, printer, 'Barcode printer removed successfully');
  } catch (err) {
    return next(err);
  }
};
