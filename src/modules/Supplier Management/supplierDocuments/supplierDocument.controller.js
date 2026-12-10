import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierDocService from './supplierDocument.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { documents, meta } = await supplierDocService.getSupplierDocuments(req.query, req.user);
    return sendSuccess(res, documents, 'Supplier documents retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getBySupplierId = async (req, res, next) => {
  try {
    const documents = await supplierDocService.getSupplierDocumentsBySupplierId(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, documents, 'Supplier documents retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const doc = await supplierDocService.getSupplierDocumentById(req.params.id, req.user);
    return sendSuccess(res, doc, 'Supplier document retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierDocService.createSupplierDocument(
      req.body,
      req.user,
      req,
      req.uploadedSupplierFile || null
    );
    return sendCreated(res, created, 'Supplier document uploaded successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierDocService.updateSupplierDocument(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier document updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierDocService.deleteSupplierDocument(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier document deleted successfully');
  } catch (err) {
    return next(err);
  }
};

