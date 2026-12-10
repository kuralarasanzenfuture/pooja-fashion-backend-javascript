import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierAddressService from './supplierAddress.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { addresses, meta } = await supplierAddressService.getSupplierAddresses(req.query, req.user);
    return sendSuccess(res, addresses, 'Supplier addresses retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getBySupplierId = async (req, res, next) => {
  try {
    const addresses = await supplierAddressService.getSupplierAddressesBySupplierId(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, addresses, 'Supplier addresses retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const address = await supplierAddressService.getSupplierAddressById(req.params.id, req.user);
    return sendSuccess(res, address, 'Supplier address retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierAddressService.createSupplierAddress(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier address created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierAddressService.updateSupplierAddress(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier address updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefaultBilling = async (req, res, next) => {
  try {
    const updated = await supplierAddressService.setDefaultBillingAddress(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Default billing address updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefaultShipping = async (req, res, next) => {
  try {
    const updated = await supplierAddressService.setDefaultShippingAddress(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Default shipping address updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await supplierAddressService.updateSupplierAddressStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier address status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierAddressService.deleteSupplierAddress(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier address deleted successfully');
  } catch (err) {
    return next(err);
  }
};

