import { toIsoString, toNumber } from '../shared/pos.utils.js';

export const toSalesExchangeItemDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    sales_exchange_id: String(row.sales_exchange_id),
    sales_return_item_id: String(row.sales_return_item_id),
    replacement_sale_item_id: row.replacement_sale_item_id ? String(row.replacement_sale_item_id) : null,
    returned_product_name: row.returned_product_name || null,
    replacement_product_name: row.replacement_product_name || null,
    returned_quantity: toNumber(row.returned_quantity, 0),
    replacement_quantity: toNumber(row.replacement_quantity, 0),
    created_at: toIsoString(row.created_at),
  };
};

export const toSalesExchangeDTO = (row) => {
  if (!row) return null;
  const returnedAmount = toNumber(row.returned_amount, 0);
  const replacementAmount = toNumber(row.replacement_amount, 0);
  const diff =
    row.customer_difference !== undefined && row.customer_difference !== null
      ? toNumber(row.customer_difference, 0)
      : Number((replacementAmount - returnedAmount).toFixed(2));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    exchange_number: row.exchange_number,
    sales_return_id: String(row.sales_return_id),
    return_number: row.return_number || null,
    original_sale_id: row.original_sale_id ? String(row.original_sale_id) : null,
    original_sale_number: row.original_sale_number || null,
    replacement_sale_id: row.replacement_sale_id ? String(row.replacement_sale_id) : null,
    replacement_sale_number: row.replacement_sale_number || null,
    replacement_invoice_number: row.replacement_invoice_number || null,
    customer_id: row.customer_id ? String(row.customer_id) : null,
    customer_name: row.customer_name || 'Walk-in Customer',
    exchange_date: toIsoString(row.exchange_date),
    returned_amount: returnedAmount,
    replacement_amount: replacementAmount,
    customer_difference: diff,
    difference_direction:
      diff > 0 ? 'customer_pays' : diff < 0 ? 'customer_receives' : 'even_exchange',
    status: row.status,
    notes: row.notes || null,
    created_by: row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    posted_by: row.posted_by !== null && row.posted_by !== undefined ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
    ...(Array.isArray(row.items) ? { items: row.items.map(toSalesExchangeItemDTO) } : {}),
  };
};

export const toSalesExchangesDTO = (rows = []) => rows.map(toSalesExchangeDTO).filter(Boolean);
