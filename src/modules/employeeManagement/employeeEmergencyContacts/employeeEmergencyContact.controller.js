import * as service from './employeeEmergencyContact.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getEmergencyContacts(req.query, req.user);
    return sendSuccess(
      res,
      result.emergency_contacts,
      'Employee emergency contacts fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllEmergencyContacts(req.query, req.user);
    return sendSuccess(res, data, 'All employee emergency contacts fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getEmergencyContactsByEmployee(req.params.employeeId, req.user);
    return sendSuccess(res, data, 'Employee emergency contacts fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getEmergencyContactById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee emergency contact fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createEmergencyContact(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee emergency contact created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateEmergencyContact(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee emergency contact updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await service.setPrimaryEmergencyContact(
      req.params.id,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Primary emergency contact updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteEmergencyContact(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee emergency contact deleted successfully');
  } catch (error) {
    return next(error);
  }
};
