import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerAddressService from './customerAddress.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { addresses, meta } = await customerAddressService.getCustomerAddresses(req.query, req.user);
    return sendSuccess(res, addresses, 'Customer addresses retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByCustomerId = async (req, res, next) => {
  try {
    const addresses = await customerAddressService.getCustomerAddressesByCustomerId(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, addresses, 'Customer addresses retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const address = await customerAddressService.getCustomerAddressById(req.params.id, req.user);
    return sendSuccess(res, address, 'Customer address retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerAddressService.createCustomerAddress(req.body, req.user, req);
    return sendCreated(res, created, 'Customer address created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await customerAddressService.updateCustomerAddress(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer address updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setDefaultBilling = async (req, res, next) => {
  try {
    const updated = await customerAddressService.setDefaultBillingAddress(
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
    const updated = await customerAddressService.setDefaultShippingAddress(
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
    const updated = await customerAddressService.updateCustomerAddressStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Customer address status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerAddressService.deleteCustomerAddress(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Customer address deleted successfully');
  } catch (err) {
    return next(err);
  }
};

