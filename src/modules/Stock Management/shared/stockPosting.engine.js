import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import {
  generateNextPrefixedCode,
  normalizeUpperCode,
  verifyStockLocationBelongsToCompany,
  verifyProductVariantInCompany,
  resolveBranchForCompany,
  roundQty,
  roundMoney,
} from './stockManagement.utils.js';

/**
 * Ensures a locked row exists in `stock_balances` for `(company_id, stock_location_id, variant_id)`.
 */
export const lockOrCreateStockBalance = async (
  client,
  { companyId, stockLocationId, productId, variantId }
) => {
  let res = await client.query(
    `
      SELECT *
      FROM stock_balances
      WHERE company_id = $1 AND stock_location_id = $2 AND variant_id = $3
      FOR UPDATE
    `,
    [companyId, stockLocationId, variantId]
  );

  if (res.rowCount === 0) {
    await client.query(
      `
        INSERT INTO stock_balances (
          company_id, stock_location_id, product_id, variant_id,
          quantity_on_hand, quantity_reserved, average_cost
        )
        VALUES ($1, $2, $3, $4, 0, 0, 0)
        ON CONFLICT (company_id, stock_location_id, variant_id) DO NOTHING
      `,
      [companyId, stockLocationId, productId, variantId]
    );

    res = await client.query(
      `
        SELECT *
        FROM stock_balances
        WHERE company_id = $1 AND stock_location_id = $2 AND variant_id = $3
        FOR UPDATE
      `,
      [companyId, stockLocationId, variantId]
    );
  }

  return res.rows[0];
};

/**
 * Atomically records a single inventory movement and updates `stock_balances` inside an existing DB transaction.
 * Used by Goods Receipts, Purchase Returns, Stock Transfers, Adjustments, Counts, and Sales conversions.
 */
export const postStockMovementInTransaction = async (client, params, user = null, userId = null) => {
  const {
    company_id: companyId,
    branch_id: requestedBranchId = null,
    stock_location_id: stockLocationId,
    product_id: productId,
    variant_id: variantId,
    movement_number: requestedMovementNumber = null,
    movement_date: movementDate = null,
    movement_type: movementType,
    source_type: sourceType = null,
    source_id: sourceId = null,
    source_item_id: sourceItemId = null,
    quantity_in: rawQtyIn = 0,
    quantity_out: rawQtyOut = 0,
    unit_cost: rawUnitCost = 0,
    remarks = null,
    bypassReservedCheck = false,
  } = params;

  const qtyIn = roundQty(rawQtyIn);
  const qtyOut = roundQty(rawQtyOut);
  const unitCost = roundMoney(rawUnitCost);

  const hasInOnly = qtyIn > 0 && qtyOut === 0;
  const hasOutOnly = qtyOut > 0 && qtyIn === 0;
  if (!hasInOnly && !hasOutOnly) {
    throw new BadRequestError(
      'Exactly one of quantity_in or quantity_out must be positive while the other is 0'
    );
  }

  const branchId = await resolveBranchForCompany(client, companyId, requestedBranchId, user);
  const location = await verifyStockLocationBelongsToCompany(client, stockLocationId, companyId);
  const variant = await verifyProductVariantInCompany(client, productId, variantId, companyId);

  const lockedBalance = await lockOrCreateStockBalance(client, {
    companyId,
    stockLocationId: location.id,
    productId: variant.product_id,
    variantId: variant.variant_id,
  });

  const oldOnHand = roundQty(lockedBalance.quantity_on_hand);
  const oldReserved = roundQty(lockedBalance.quantity_reserved);
  const oldAvailable = roundQty(oldOnHand - oldReserved);
  const oldAvgCost = roundMoney(lockedBalance.average_cost);

  const delta = qtyIn > 0 ? qtyIn : -qtyOut;
  const newOnHand = roundQty(oldOnHand + delta);

  if (qtyOut > 0 && !variant.allow_negative_stock) {
    const checkBasis = bypassReservedCheck ? newOnHand : roundQty(oldAvailable - qtyOut);
    if (checkBasis < 0) {
      throw new BadRequestError(
        `Insufficient available stock at "${location.location_name}" for variant #${variant.variant_id} (on_hand=${oldOnHand}, reserved=${oldReserved}, available=${oldAvailable}, requested=${qtyOut})`
      );
    }
  }

  let newAvgCost = oldAvgCost;
  if (qtyIn > 0 && unitCost > 0) {
    const basePositiveQty = Math.max(0, oldOnHand);
    const totalQty = basePositiveQty + qtyIn;
    newAvgCost =
      totalQty > 0
        ? roundMoney(((basePositiveQty * oldAvgCost) + (qtyIn * unitCost)) / totalQty)
        : unitCost;
  }

  const updatedBalanceRes = await client.query(
    `
      UPDATE stock_balances
      SET quantity_on_hand = $1,
          average_cost = $2,
          updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `,
    [newOnHand, newAvgCost, lockedBalance.id]
  );

  let movementNumber;
  if (requestedMovementNumber) {
    movementNumber = normalizeUpperCode(requestedMovementNumber);
    const dupRes = await client.query(
      `SELECT id FROM stock_movements WHERE company_id = $1 AND LOWER(movement_number) = LOWER($2)`,
      [companyId, movementNumber]
    );
    if (dupRes.rowCount > 0) {
      throw new ConflictError(`Movement number '${movementNumber}' already exists in this company`);
    }
  } else {
    movementNumber = await generateNextPrefixedCode(
      client,
      'stock_movements',
      'movement_number',
      companyId,
      'STK-',
      5
    );
  }

  const movementRes = await client.query(
    `
      INSERT INTO stock_movements (
        company_id, branch_id, stock_location_id, product_id, variant_id,
        movement_number, movement_date, movement_type,
        source_type, source_id, source_item_id,
        quantity_in, quantity_out, unit_cost, balance_after,
        remarks, created_by
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, COALESCE($7::TIMESTAMPTZ, NOW()), $8,
        $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17
      )
      RETURNING *
    `,
    [
      companyId,
      branchId,
      location.id,
      variant.product_id,
      variant.variant_id,
      movementNumber,
      movementDate,
      movementType,
      sourceType,
      sourceId,
      sourceItemId,
      qtyIn,
      qtyOut,
      unitCost,
      newOnHand,
      remarks,
      userId,
    ]
  );

  return {
    movement: movementRes.rows[0],
    balance: updatedBalanceRes.rows[0],
  };
};

/**
 * Reserves stock for an order/cart atomically while checking available_quantity = on_hand - reserved.
 */
export const reserveStockBalanceInTransaction = async (
  client,
  { companyId, stockLocationId, productId, variantId, reservedQuantity }
) => {
  const qty = roundQty(reservedQuantity);
  if (qty <= 0) {
    throw new BadRequestError('Reserved quantity must be greater than 0');
  }

  const variant = await verifyProductVariantInCompany(client, productId, variantId, companyId);
  const location = await verifyStockLocationBelongsToCompany(client, stockLocationId, companyId);

  const lockedBalance = await lockOrCreateStockBalance(client, {
    companyId,
    stockLocationId: location.id,
    productId: variant.product_id,
    variantId: variant.variant_id,
  });

  const onHand = roundQty(lockedBalance.quantity_on_hand);
  const reserved = roundQty(lockedBalance.quantity_reserved);
  const available = roundQty(onHand - reserved);

  if (available < qty) {
    throw new BadRequestError(
      `Insufficient available stock to reserve at "${location.location_name}" for variant #${variant.variant_id} (available=${available}, requested=${qty})`
    );
  }

  const newReserved = roundQty(reserved + qty);
  const res = await client.query(
    `
      UPDATE stock_balances
      SET quantity_reserved = $1,
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `,
    [newReserved, lockedBalance.id]
  );

  return res.rows[0];
};

/**
 * Releases reserved stock quantity cleanly inside an active transaction.
 */
export const releaseReservedBalanceInTransaction = async (
  client,
  { companyId, stockLocationId, productId, variantId, quantityToRelease }
) => {
  const qty = roundQty(quantityToRelease);
  const lockedBalance = await lockOrCreateStockBalance(client, {
    companyId,
    stockLocationId,
    productId,
    variantId,
  });

  const currentReserved = roundQty(lockedBalance.quantity_reserved);
  const newReserved = roundQty(Math.max(0, currentReserved - qty));

  const res = await client.query(
    `
      UPDATE stock_balances
      SET quantity_reserved = $1,
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `,
    [newReserved, lockedBalance.id]
  );

  return res.rows[0];
};
