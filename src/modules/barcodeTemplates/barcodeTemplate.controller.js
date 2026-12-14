import { sendSuccess, sendCreated } from '../../shared/utils/response.js';
import * as service from './barcodeTemplate.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { templates, meta } = await service.getBarcodeTemplates(req.query, req.user);
    return sendSuccess(res, templates, 'Barcode templates retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const template = await service.getBarcodeTemplateById(req.params.id, req.user);
    return sendSuccess(res, template, 'Barcode template retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createBarcodeTemplate(req.body, req.user);
    return sendCreated(res, created, 'Barcode template created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateBarcodeTemplate(req.params.id, req.body, req.user);
    return sendSuccess(res, updated, 'Barcode template updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefault = async (req, res, next) => {
  try {
    const updated = await service.setDefaultBarcodeTemplate(req.params.id, req.user);
    return sendSuccess(res, updated, 'Default barcode template updated');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateBarcodeTemplateStatus(
      req.params.id,
      req.body.is_active,
      req.user
    );
    return sendSuccess(res, updated, 'Barcode template status updated');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const templates = await service.seedDefaultBarcodeTemplates(req.body, req.user);
    return sendCreated(res, templates, 'Default barcode templates seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    const deleted = await service.deleteBarcodeTemplate(req.params.id, req.user);
    return sendSuccess(res, deleted, 'Barcode template deleted successfully');
  } catch (err) {
    return next(err);
  }
};
