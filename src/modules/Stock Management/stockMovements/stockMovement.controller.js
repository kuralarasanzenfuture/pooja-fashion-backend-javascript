import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as movementService from './stockMovement.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { movements, meta } = await movementService.getStockMovements(req.query, req.user);
    return sendSuccess(res, movements, 'Stock movements retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getVariantCard = async (req, res, next) => {
  try {
    const card = await movementService.getVariantStockCard(
      req.params.variantId,
      req.query,
      req.user
    );
    return sendSuccess(res, card, 'Variant stock card retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const movement = await movementService.getStockMovementById(req.params.id, req.user);
    return sendSuccess(res, movement, 'Stock movement retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await movementService.createStockMovement(req.body, req.user, req);
    return sendCreated(res, created, 'Stock movement posted successfully');
  } catch (err) {
    return next(err);
  }
};
