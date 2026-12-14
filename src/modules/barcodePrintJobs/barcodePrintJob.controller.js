import { sendSuccess, sendCreated } from '../../shared/utils/response.js';
import * as service from './barcodePrintJob.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { jobs, meta } = await service.getPrintJobs(req.query, req.user);
    return sendSuccess(res, jobs, 'Print history retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getPrintJobStats(req.query, req.user);
    return sendSuccess(res, stats, 'Print job statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const job = await service.getPrintJobById(req.params.id, req.user);
    return sendSuccess(res, job, 'Print job details retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createPrintJob(req.body, req.user);
    return sendCreated(res, created, 'Print job recorded in history');
  } catch (err) {
    return next(err);
  }
};

export const reprint = async (req, res, next) => {
  try {
    const cloned = await service.reprintPrintJob(req.params.id, req.user);
    return sendCreated(res, cloned, 'Print job reprinted and logged cleanly');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updatePrintJobStatus(
      req.params.id,
      req.body.status,
      req.user
    );
    return sendSuccess(res, updated, 'Print job status updated');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    const deleted = await service.deletePrintJob(req.params.id, req.user);
    return sendSuccess(res, deleted, 'Print job deleted successfully');
  } catch (err) {
    return next(err);
  }
};
