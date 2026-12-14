import { sendSuccess } from '../../shared/utils/response.js';
import * as service from './barcodeSetting.service.js';

export const get = async (req, res, next) => {
  try {
    const settings = await service.getBarcodeSettings(req.query, req.user);
    return sendSuccess(res, settings, 'Barcode settings retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const upsert = async (req, res, next) => {
  try {
    const updated = await service.saveBarcodeSettings(req.body, req.user);
    return sendSuccess(res, updated, 'Barcode settings saved successfully');
  } catch (err) {
    return next(err);
  }
};

export const reset = async (req, res, next) => {
  try {
    const resetDoc = await service.resetBarcodeSettings(req.body, req.user);
    return sendSuccess(res, resetDoc, 'Barcode settings restored to defaults');
  } catch (err) {
    return next(err);
  }
};
