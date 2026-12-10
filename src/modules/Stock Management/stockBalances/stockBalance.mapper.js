import { toNumber, toIsoString, roundQty, roundMoney } from '../shared/stockManagement.utils.js';

export const toStockBalanceDTO = (row) => {
  if (!row) return null;

  const onHand = roundQty(toNumber(row.quantity_on_hand, 0));
  const reserved = roundQty(toNumber(row.quantity_reserved, 0));
  const available =
    row.available_quantity !== undefined && row.available_quantity !== null
      ? roundQty(toNumber(row.available_quantity, 0))
      : roundQty(onHand - reserved);
  const avgCost = roundMoney(toNumber(row.average_cost, 0));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: row.branch_id ? String(row.branch_id) : null,
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    stock_location_id: String(row.stock_location_id),
    location_code: row.location_code || null,
    location_name: row.location_name || null,
    location_type: row.location_type || null,
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    sku: row.sku || row.variant_code || row.product_code || null,
    quantity_on_hand: onHand,
    quantity_reserved: reserved,
    available_quantity: available,
    average_cost: avgCost,
    stock_value: roundMoney(onHand * avgCost),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toStockBalancesDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockBalanceDTO).filter(Boolean);
};
