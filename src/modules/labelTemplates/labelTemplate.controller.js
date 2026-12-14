import { sendSuccess, sendCreated } from '../../shared/utils/response.js';
import * as service from './labelTemplate.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { templates, meta } = await service.getLabelTemplates(req.query, req.user);
    return sendSuccess(res, templates, 'Label templates retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const template = await service.getLabelTemplateById(req.params.id, req.user);
    return sendSuccess(res, template, 'Label template retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createLabelTemplate(req.body, req.user);
    return sendCreated(res, created, 'Label template created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateLabelTemplate(req.params.id, req.body, req.user);
    return sendSuccess(res, updated, 'Label template updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefault = async (req, res, next) => {
  try {
    const updated = await service.setDefaultLabelTemplate(req.params.id, req.user);
    return sendSuccess(res, updated, 'Default label template updated');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateLabelTemplateStatus(
      req.params.id,
      req.body.is_active,
      req.user
    );
    return sendSuccess(res, updated, 'Label template status updated');
  } catch (err) {
    return next(err);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const templates = await service.seedDefaultLabelTemplates(req.body, req.user);
    return sendCreated(res, templates, 'Default label templates seeded successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    const deleted = await service.deleteLabelTemplate(req.params.id, req.user);
    return sendSuccess(res, deleted, 'Label template deleted successfully');
  } catch (err) {
    return next(err);
  }
};
