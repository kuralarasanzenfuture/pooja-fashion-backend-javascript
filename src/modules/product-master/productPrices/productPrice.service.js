import { getDatabasePool } from '../../../database/connection.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import * as priceRepo from './productPrice.repository.js';
import * as variantItemRepo from '../productVariantItems/productVariantItem.repository.js';
import {
  toProductPriceDTO,
  toProductPricesDTO,
  toProductPriceHistoryDTO,
  toProductPriceHistoriesDTO,
} from './productPrice.mapper.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

/**
 * Creates a new product price record and automatically records the initial price audit entry
 */
export const createProductPrice = async (data, userId = null) => {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let resolvedCompanyId = data.company_id ? Number(data.company_id) : null;
    let resolvedProductId = data.product_id ? Number(data.product_id) : null;
    let resolvedVariantId = data.variant_id ? Number(data.variant_id) : null;
    let resolvedItemId = data.variant_item_id ? Number(data.variant_item_id) : null;

    if (resolvedItemId) {
      const item = await variantItemRepo.findById(resolvedItemId, client);
      if (!item) {
        throw new NotFoundError(`Product variant item with ID ${resolvedItemId} not found`);
      }
      if (resolvedVariantId && Number(item.variant_id) !== resolvedVariantId) {
        throw new BadRequestError('Variant item does not belong to the specified variant');
      }
      resolvedVariantId = Number(item.variant_id);
      if (!resolvedProductId) resolvedProductId = Number(item.product_id);
      if (!resolvedCompanyId) resolvedCompanyId = Number(item.company_id);
    } else if (resolvedVariantId) {
      const items = await variantItemRepo.findByVariantId(resolvedVariantId, client);
      const defaultItem = items.find((it) => it.is_default) || items[0];
      if (!defaultItem) {
        throw new BadRequestError('Variant has no size/unit SKU item yet. Add a SKU item first.');
      }
      resolvedItemId = Number(defaultItem.id);
      if (!resolvedProductId) resolvedProductId = Number(defaultItem.product_id);
      if (!resolvedCompanyId) resolvedCompanyId = Number(defaultItem.company_id);
    } else {
      throw new BadRequestError('Either variant_id or variant_item_id is required');
    }

    // 1. Verify relational hierarchy: company -> product -> variant -> variant_item
    const isValidHierarchy = await priceRepo.verifyHierarchy(
      resolvedCompanyId,
      resolvedProductId,
      resolvedVariantId,
      resolvedItemId,
      client
    );
    if (!isValidHierarchy) {
      throw new BadRequestError('Variant / SKU item does not belong to the specified product and company');
    }

    const effectiveFrom = data.effective_from || new Date().toISOString();

    // 2. If new price is active, expire previous active prices for this variant item & price_type
    if (data.is_active !== false) {
      await priceRepo.expireOverlappingPrices(
        resolvedVariantId,
        resolvedItemId,
        data.price_type,
        effectiveFrom,
        client
      );
    }

    // 3. Create price record
    const createdPrice = await priceRepo.createPrice(
      {
        ...data,
        company_id: resolvedCompanyId,
        product_id: resolvedProductId,
        variant_id: resolvedVariantId,
        variant_item_id: resolvedItemId,
        effective_from: effectiveFrom,
        created_by: userId,
      },
      client
    );

    // 4. Create initial audit trail entry
    await priceRepo.createPriceHistory(
      {
        company_id: resolvedCompanyId,
        product_id: resolvedProductId,
        variant_id: resolvedVariantId,
        product_price_id: createdPrice.id,
        price_type: data.price_type,
        old_purchase_price: null,
        new_purchase_price: data.purchase_price,
        old_cost_price: null,
        new_cost_price: data.cost_price,
        old_mrp: null,
        new_mrp: data.mrp,
        old_selling_price: null,
        new_selling_price: data.selling_price,
        reason: data.reason || 'Initial price setup',
        changed_by: userId,
      },
      client
    );

    await client.query('COMMIT');
    return toProductPriceDTO(createdPrice);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Gets product prices with filters and pagination
 */
export const getProductPrices = async (filters) => {
  const result = await priceRepo.findPrices(filters);
  return {
    prices: toProductPricesDTO(result.prices),
    pagination: result.pagination,
  };
};

/**
 * Gets a single product price by ID
 */
export const getProductPriceById = async (id) => {
  const price = await priceRepo.findPriceById(id);
  if (!price) {
    throw new NotFoundError('Product price not found');
  }
  return toProductPriceDTO(price);
};

/**
 * Resolves current active price for POS or billing
 */
export const getCurrentActivePrice = async (
  variantId,
  priceType = 'RETAIL',
  asOf = null,
  variantItemId = null
) => {
  const asOfDate = asOf || new Date().toISOString();
  const price = await priceRepo.findActivePrice(variantId, priceType, asOfDate, variantItemId);
  if (!price) {
    return null;
  }
  return toProductPriceDTO(price);
};

/**
 * Updates a product price and records audit history if prices or dates change
 */
export const updateProductPrice = async (id, data, userId = null) => {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await priceRepo.findPriceById(id, client);
    if (!existing) {
      throw new NotFoundError('Product price not found');
    }

    const { reason, ...updateFields } = data;

    // Cross-validate merged values against pricing & date constraints
    const effectiveFrom = updateFields.effective_from !== undefined ? updateFields.effective_from : existing.effective_from;
    const effectiveTo = updateFields.effective_to !== undefined ? updateFields.effective_to : existing.effective_to;
    if (effectiveFrom && effectiveTo && new Date(effectiveTo).getTime() <= new Date(effectiveFrom).getTime()) {
      throw new BadRequestError('effective_to must be after effective_from');
    }

    const nextMrp = updateFields.mrp !== undefined ? updateFields.mrp : (existing.mrp != null ? Number(existing.mrp) : null);
    const nextSelling = updateFields.selling_price !== undefined ? updateFields.selling_price : (existing.selling_price != null ? Number(existing.selling_price) : null);
    const nextMin = updateFields.min_selling_price !== undefined ? updateFields.min_selling_price : (existing.min_selling_price != null ? Number(existing.min_selling_price) : null);
    if (nextMrp !== null && nextSelling !== null && nextSelling > nextMrp) {
      throw new BadRequestError('selling_price cannot exceed mrp');
    }
    if (nextSelling !== null && nextMin !== null && nextMin > nextSelling) {
      throw new BadRequestError('min_selling_price cannot exceed selling_price');
    }

    // Check if new price needs to expire other active prices for the same SKU item
    if (updateFields.effective_from && updateFields.is_active !== false) {
      await priceRepo.expireOverlappingPrices(
        existing.variant_id,
        existing.variant_item_id,
        updateFields.price_type || existing.price_type,
        updateFields.effective_from,
        client,
        id
      );
    }

    const updated = await priceRepo.updatePrice(
      id,
      {
        ...updateFields,
        updated_by: userId,
      },
      client
    );

    // Check if price numbers changed
    const pricesChanged =
      (updateFields.purchase_price !== undefined &&
        Number(updateFields.purchase_price) !== Number(existing.purchase_price)) ||
      (updateFields.cost_price !== undefined &&
        Number(updateFields.cost_price) !== Number(existing.cost_price)) ||
      (updateFields.mrp !== undefined &&
        Number(updateFields.mrp) !== Number(existing.mrp)) ||
      (updateFields.selling_price !== undefined &&
        Number(updateFields.selling_price) !== Number(existing.selling_price));

    if (pricesChanged || reason) {
      await priceRepo.createPriceHistory(
        {
          company_id: existing.company_id,
          product_id: existing.product_id,
          variant_id: existing.variant_id,
          product_price_id: existing.id,
          price_type: updated.price_type,
          old_purchase_price: existing.purchase_price,
          new_purchase_price: updated.purchase_price,
          old_cost_price: existing.cost_price,
          new_cost_price: updated.cost_price,
          old_mrp: existing.mrp,
          new_mrp: updated.mrp,
          old_selling_price: existing.selling_price,
          new_selling_price: updated.selling_price,
          reason: reason || 'Price update',
          changed_by: userId,
        },
        client
      );
    }

    await client.query('COMMIT');
    return toProductPriceDTO(updated);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Toggles active status of a product price and records audit history
 */
export const updateProductPriceStatus = async (id, isActive, reason = null, userId = null) => {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await priceRepo.findPriceById(id, client);
    if (!existing) {
      throw new NotFoundError('Product price not found');
    }

    const updated = await priceRepo.updatePrice(
      id,
      {
        is_active: isActive,
        updated_by: userId,
      },
      client
    );

    await priceRepo.createPriceHistory(
      {
        company_id: existing.company_id,
        product_id: existing.product_id,
        variant_id: existing.variant_id,
        product_price_id: existing.id,
        price_type: existing.price_type,
        old_purchase_price: existing.purchase_price,
        new_purchase_price: existing.purchase_price,
        old_cost_price: existing.cost_price,
        new_cost_price: existing.cost_price,
        old_mrp: existing.mrp,
        new_mrp: existing.mrp,
        old_selling_price: existing.selling_price,
        new_selling_price: existing.selling_price,
        reason: reason || (isActive ? 'Price activated' : 'Price deactivated'),
        changed_by: userId,
      },
      client
    );

    await client.query('COMMIT');
    return toProductPriceDTO(updated);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Deletes a product price
 */
export const deleteProductPrice = async (id) => {
  const existing = await priceRepo.findPriceById(id);
  if (!existing) {
    throw new NotFoundError('Product price not found');
  }

  await priceRepo.deletePrice(id);
  return true;
};

/**
 * Gets product price audit history
 */
export const getProductPriceHistory = async (filters) => {
  const result = await priceRepo.findPriceHistory(filters);
  return {
    history: toProductPriceHistoriesDTO(result.history),
    pagination: result.pagination,
  };
};

/**
 * Gets price history for a specific price ID
 */
export const getPriceHistoryByPriceId = async (priceId, pagination = {}) => {
  const result = await priceRepo.findPriceHistory({
    product_price_id: priceId,
    ...pagination,
  });
  return {
    history: toProductPriceHistoriesDTO(result.history),
    pagination: result.pagination,
  };
};
