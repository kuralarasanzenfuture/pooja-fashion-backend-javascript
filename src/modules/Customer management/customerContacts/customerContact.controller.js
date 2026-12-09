import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerContactService from './customerContact.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { contacts, meta } = await customerContactService.getCustomerContacts(req.query, req.user);
    return sendSuccess(res, contacts, 'Customer contacts retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByCustomerId = async (req, res, next) => {
  try {
    const contacts = await customerContactService.getCustomerContactsByCustomerId(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, contacts, 'Customer contacts retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const contact = await customerContactService.getCustomerContactById(req.params.id, req.user);
    return sendSuccess(res, contact, 'Customer contact retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerContactService.createCustomerContact(req.body, req.user, req);
    return sendCreated(res, created, 'Customer contact created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await customerContactService.updateCustomerContact(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer contact updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await customerContactService.setPrimaryCustomerContact(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Primary customer contact updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await customerContactService.updateCustomerContactStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer contact status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerContactService.deleteCustomerContact(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Customer contact deleted successfully');
  } catch (err) {
    return next(err);
  }
};

