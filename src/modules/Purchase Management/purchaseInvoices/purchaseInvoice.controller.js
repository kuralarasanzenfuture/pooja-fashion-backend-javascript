import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as invoiceService from './purchaseInvoice.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { purchase_invoices, meta } = await invoiceService.getPurchaseInvoices(req.query, req.user);
    return sendSuccess(res, purchase_invoices, 'Purchase invoices retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getUnpaid = async (req, res, next) => {
  try {
    const { purchase_invoices, meta } = await invoiceService.getUnpaidPurchaseInvoices(
      req.query,
      req.user
    );
    return sendSuccess(
      res,
      purchase_invoices,
      'Unpaid purchase invoices retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getBySupplier = async (req, res, next) => {
  try {
    const invoices = await invoiceService.getPurchaseInvoicesBySupplier(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, invoices, 'Supplier purchase invoices retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const invoice = await invoiceService.getPurchaseInvoiceById(req.params.id, req.user);
    return sendSuccess(res, invoice, 'Purchase invoice retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await invoiceService.createPurchaseInvoice(req.body, req.user, req);
    return sendCreated(res, created, 'Purchase invoice created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await invoiceService.updatePurchaseInvoice(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Purchase invoice updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await invoiceService.postPurchaseInvoice(req.params.id, req.user, req);
    return sendSuccess(res, posted, 'Purchase invoice posted to supplier ledger successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await invoiceService.cancelPurchaseInvoice(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Purchase invoice cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await invoiceService.deletePurchaseInvoice(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Purchase invoice deleted successfully');
  } catch (err) {
    return next(err);
  }
};
