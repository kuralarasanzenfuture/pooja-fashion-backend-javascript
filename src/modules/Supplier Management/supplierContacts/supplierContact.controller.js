import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierContactService from './supplierContact.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { contacts, meta } = await supplierContactService.getSupplierContacts(req.query, req.user);
    return sendSuccess(res, contacts, 'Supplier contacts retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getBySupplierId = async (req, res, next) => {
  try {
    const contacts = await supplierContactService.getSupplierContactsBySupplierId(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, contacts, 'Supplier contacts retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const contact = await supplierContactService.getSupplierContactById(req.params.id, req.user);
    return sendSuccess(res, contact, 'Supplier contact retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierContactService.createSupplierContact(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier contact created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierContactService.updateSupplierContact(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier contact updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await supplierContactService.setPrimarySupplierContact(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Primary supplier contact updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await supplierContactService.updateSupplierContactStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier contact status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierContactService.deleteSupplierContact(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier contact deleted successfully');
  } catch (err) {
    return next(err);
  }
};

