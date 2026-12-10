import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierService from './supplier.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { suppliers, meta } = await supplierService.getSuppliers(req.query, req.user);
    return sendSuccess(res, suppliers, 'Suppliers retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const suppliers = await supplierService.getAllSuppliers(req.query, req.user);
    return sendSuccess(res, suppliers, 'All suppliers retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByCompanyId = async (req, res, next) => {
  try {
    const suppliers = await supplierService.getSuppliersByCompanyId(
      req.params.companyId,
      req.query,
      req.user
    );
    return sendSuccess(res, suppliers, 'Company suppliers retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await supplierService.getSupplierStats(req.query, req.user);
    return sendSuccess(res, stats, 'Supplier statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getOutstandingReport = async (req, res, next) => {
  try {
    const { suppliers, meta } = await supplierService.getSupplierOutstandingReport(
      req.query,
      req.user
    );
    return sendSuccess(
      res,
      suppliers,
      'Supplier payable outstanding report retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const result = await supplierService.checkSupplierCode(req.query, req.user);
    return sendSuccess(res, result, 'Supplier code check completed');
  } catch (err) {
    return next(err);
  }
};

export const getByCode = async (req, res, next) => {
  try {
    const supplier = await supplierService.getSupplierByCode(
      req.params.supplierCode,
      req.query.company_id || req.query.companyId,
      req.user
    );
    return sendSuccess(res, supplier, 'Supplier retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const supplier = await supplierService.getSupplierById(req.params.id, req.user);
    return sendSuccess(res, supplier, 'Supplier retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummaryById = async (req, res, next) => {
  try {
    const summary = await supplierService.getSupplierSummaryById(req.params.id, req.user);
    return sendSuccess(res, summary, 'Supplier profile summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierService.createSupplier(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierService.updateSupplier(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Supplier updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await supplierService.updateSupplierStatus(
      req.params.id,
      req.body.status,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierService.deleteSupplier(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier deleted successfully');
  } catch (err) {
    return next(err);
  }
};

