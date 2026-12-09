import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerDocumentService from './customerDocument.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { documents, meta } = await customerDocumentService.getCustomerDocuments(req.query, req.user);
    return sendSuccess(res, documents, 'Customer documents retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByCustomerId = async (req, res, next) => {
  try {
    const documents = await customerDocumentService.getCustomerDocumentsByCustomerId(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, documents, 'Customer documents retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const doc = await customerDocumentService.getCustomerDocumentById(req.params.id, req.user);
    return sendSuccess(res, doc, 'Customer document retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerDocumentService.createCustomerDocument(
      req.body,
      req.user,
      req,
      req.uploadedCustomerFile || null
    );
    return sendCreated(res, created, 'Customer document saved successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await customerDocumentService.updateCustomerDocument(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer document updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerDocumentService.deleteCustomerDocument(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Customer document deleted successfully');
  } catch (err) {
    return next(err);
  }
};

