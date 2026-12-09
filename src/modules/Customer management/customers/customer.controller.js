import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerService from './customer.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { customers, meta } = await customerService.getCustomers(req.query, req.user);
    return sendSuccess(res, customers, 'Customers retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const customers = await customerService.getAllCustomers(req.query, req.user);
    return sendSuccess(res, customers, 'All customers retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByCompanyId = async (req, res, next) => {
  try {
    const customers = await customerService.getCustomersByCompanyId(
      req.params.companyId,
      req.query,
      req.user
    );
    return sendSuccess(res, customers, 'Company customers retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await customerService.getCustomerStats(req.query, req.user);
    return sendSuccess(res, stats, 'Customer statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getOutstandingReport = async (req, res, next) => {
  try {
    const { customers, meta } = await customerService.getCustomerOutstandingReport(
      req.query,
      req.user
    );
    return sendSuccess(
      res,
      customers,
      'Customer outstanding balance report retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const result = await customerService.checkCustomerCode(req.query, req.user);
    return sendSuccess(res, result, 'Customer code check completed');
  } catch (err) {
    return next(err);
  }
};

export const getByCode = async (req, res, next) => {
  try {
    const customer = await customerService.getCustomerByCode(
      req.params.customerCode,
      req.query.company_id || req.query.companyId,
      req.user
    );
    return sendSuccess(res, customer, 'Customer retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const customer = await customerService.getCustomerById(req.params.id, req.user);
    return sendSuccess(res, customer, 'Customer retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummaryById = async (req, res, next) => {
  try {
    const summary = await customerService.getCustomerSummaryById(req.params.id, req.user);
    return sendSuccess(res, summary, 'Customer profile summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerService.createCustomer(req.body, req.user, req);
    return sendCreated(res, created, 'Customer created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await customerService.updateCustomer(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Customer updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await customerService.updateCustomerStatus(
      req.params.id,
      req.body.status,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerService.deleteCustomer(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Customer deleted successfully');
  } catch (err) {
    return next(err);
  }
};

