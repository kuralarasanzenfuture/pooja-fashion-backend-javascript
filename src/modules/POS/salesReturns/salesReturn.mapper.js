import { toIsoString, toNumber } from '../shared/pos.utils.js';

export const toSalesReturnItemDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    sales_return_id: String(row.sales_return_id),
    original_sale_item_id: String(row.original_sale_item_id),
    product_id: String(row.product_id),
    variant_id: String(row.variant_id),
    sku_snapshot: row.sku_snapshot || null,
    product_name_snapshot: row.product_name_snapshot || null,
    return_quantity: toNumber(row.return_quantity, 0),
    unit_price: toNumber(row.unit_price, 0),
    discount_amount: toNumber(row.discount_amount, 0),
    taxable_amount: toNumber(row.taxable_amount, 0),
    tax_amount: toNumber(row.tax_amount, 0),
    line_total: toNumber(row.line_total, 0),
    stock_disposition: row.stock_disposition,
    remarks: row.remarks || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toSalesReturnRefundDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    sales_return_id: String(row.sales_return_id),
    payment_method_id: String(row.payment_method_id),
    method_code: row.method_code || null,
    method_name: row.method_name || null,
    method_type: row.method_type || null,
    refund_number: row.refund_number,
    refund_date: toIsoString(row.refund_date),
    refund_amount: toNumber(row.refund_amount, 0),
    reference_number: row.reference_number || null,
    status: row.status,
    notes: row.notes || null,
    created_by: row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toSalesReturnDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    original_sale_id: String(row.original_sale_id),
    original_sale_number: row.original_sale_number || null,
    original_invoice_number: row.original_invoice_number || null,
    customer_id: row.customer_id ? String(row.customer_id) : null,
    customer_name: row.customer_name || row.original_customer_name || 'Walk-in Customer',
    stock_location_id: String(row.stock_location_id),
    location_code: row.location_code || null,
    location_name: row.location_name || null,
    return_number: row.return_number,
    return_date: toIsoString(row.return_date),
    return_reason: row.return_reason,
    settlement_type: row.settlement_type,
    status: row.status,
    subtotal: toNumber(row.subtotal, 0),
    discount_amount: toNumber(row.discount_amount, 0),
    tax_amount: toNumber(row.tax_amount, 0),
    grand_total: toNumber(row.grand_total, 0),
    notes: row.notes || null,
    created_by: row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    posted_by: row.posted_by !== null && row.posted_by !== undefined ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
    ...(Array.isArray(row.items) ? { items: row.items.map(toSalesReturnItemDTO) } : {}),
    ...(Array.isArray(row.refunds) ? { refunds: row.refunds.map(toSalesReturnRefundDTO) } : {}),
  };
};

export const toSalesReturnsDTO = (rows = []) => rows.map(toSalesReturnDTO).filter(Boolean);
