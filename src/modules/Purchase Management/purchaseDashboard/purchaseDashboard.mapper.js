import {
  formatDateOnly,
  roundMoney,
  roundQty,
  toNumber,
} from '../shared/purchaseManagement.utils.js';

export const computeGrowthPercentage = (currentVal, previousVal) => {
  const curr = roundMoney(toNumber(currentVal, 0));
  const prev = roundMoney(toNumber(previousVal, 0));
  if (prev === 0) {
    return curr > 0 ? 100 : 0;
  }
  return roundMoney(((curr - prev) / prev) * 100);
};

export const toHighestOutstandingSupplierDTO = (row) => {
  if (!row) return null;
  return {
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name,
    contact_person: row.contact_person || null,
    phone: row.phone || null,
    status: row.status,
    credit_limit: roundMoney(toNumber(row.credit_limit, 0)),
    credit_days: Number(row.credit_days || 0),
    total_credit: roundMoney(toNumber(row.total_credit, 0)),
    total_debit: roundMoney(toNumber(row.total_debit, 0)),
    outstanding_balance: roundMoney(toNumber(row.outstanding_balance, 0)),
    unpaid_invoice_count: Number(row.unpaid_invoice_count || 0),
    unpaid_invoice_balance: roundMoney(toNumber(row.unpaid_invoice_balance, 0)),
    overdue_invoice_count: Number(row.overdue_invoice_count || 0),
    overdue_amount: roundMoney(toNumber(row.overdue_amount, 0)),
    last_transaction_date: formatDateOnly(row.last_transaction_date),
  };
};

export const toPurchaseDashboardSummaryDTO = ({
  purchaseRow = {},
  poRow = {},
  pendingRow = {},
  ledgerRow = {},
  stockRow = {},
  returnsRow = {},
  supplierCountsRow = {},
  advanceSummaryRow = {},
  paymentSummaryRow = {},
  highestOutstandingSupplier = null,
}) => {
  const todayPurchase = roundMoney(toNumber(purchaseRow.today_purchase, 0));
  const yesterdayPurchase = roundMoney(toNumber(purchaseRow.yesterday_purchase, 0));
  const thisMonthPurchase = roundMoney(toNumber(purchaseRow.this_month_purchase, 0));
  const lastMonthPurchase = roundMoney(toNumber(purchaseRow.last_month_purchase, 0));
  const totalPurchaseAmount = roundMoney(toNumber(purchaseRow.total_purchase_amount, 0));
  const totalReturnedAmount = roundMoney(toNumber(returnsRow.total_returned_amount, 0));

  return {
    today_purchase: todayPurchase,
    yesterday_purchase: yesterdayPurchase,
    today_invoice_count: Number(purchaseRow.today_invoice_count || 0),
    this_week_purchase: roundMoney(toNumber(purchaseRow.this_week_purchase, 0)),
    this_month_purchase: thisMonthPurchase,
    last_month_purchase: lastMonthPurchase,
    this_year_purchase: roundMoney(toNumber(purchaseRow.this_year_purchase, 0)),
    daily_growth_percentage: computeGrowthPercentage(todayPurchase, yesterdayPurchase),
    monthly_growth_percentage: computeGrowthPercentage(thisMonthPurchase, lastMonthPurchase),
    total_invoices: Number(purchaseRow.total_invoices || 0),
    total_purchase_amount: totalPurchaseAmount,
    net_purchase_amount: roundMoney(totalPurchaseAmount - totalReturnedAmount),
    draft_bills_count: Number(purchaseRow.draft_bills_count || 0),

    total_orders: Number(poRow.total_orders || 0),
    draft_orders: Number(poRow.draft_orders || 0),
    open_orders: Number(poRow.open_orders || 0),
    partially_received_orders: Number(poRow.partially_received_orders || 0),
    completed_orders: Number(poRow.completed_orders || 0),
    active_order_value: roundMoney(toNumber(poRow.active_order_value, 0)),

    total_money_owed: roundMoney(toNumber(ledgerRow.total_payable_owed, 0)),
    net_ledger_balance: roundMoney(toNumber(ledgerRow.net_ledger_balance, 0)),
    suppliers_with_outstanding_count: Number(ledgerRow.suppliers_with_outstanding_count || 0),
    highest_outstanding_supplier: toHighestOutstandingSupplierDTO(highestOutstandingSupplier),

    pending_bills_count: Number(pendingRow.pending_bills_count || 0),
    pending_bills_amount: roundMoney(toNumber(pendingRow.pending_bills_amount, 0)),
    overdue_bills_count: Number(pendingRow.overdue_bills_count || 0),
    overdue_bills_amount: roundMoney(toNumber(pendingRow.overdue_bills_amount, 0)),
    due_soon_bills_count: Number(pendingRow.due_soon_bills_count || 0),

    stock_received: {
      total_grn_count: Number(stockRow.total_grn_count || 0),
      draft_grn_count: Number(stockRow.draft_grn_count || 0),
      today_grn_count: Number(stockRow.today_grn_count || 0),
      today_accepted_qty: roundQty(toNumber(stockRow.today_accepted_qty, 0)),
      this_month_accepted_qty: roundQty(toNumber(stockRow.this_month_accepted_qty, 0)),
      this_month_received_value: roundMoney(toNumber(stockRow.this_month_received_value, 0)),
      this_year_accepted_qty: roundQty(toNumber(stockRow.this_year_accepted_qty, 0)),
      total_received_qty: roundQty(toNumber(stockRow.total_received_qty, 0)),
      total_accepted_qty: roundQty(toNumber(stockRow.total_accepted_qty, 0)),
      total_rejected_qty: roundQty(toNumber(stockRow.total_rejected_qty, 0)),
      total_received_value: roundMoney(toNumber(stockRow.total_received_value, 0)),
    },

    vendor_returns: {
      total_returns_count: Number(returnsRow.total_returns_count || 0),
      draft_returns_count: Number(returnsRow.draft_returns_count || 0),
      total_returned_qty: roundQty(toNumber(returnsRow.total_returned_qty, 0)),
      total_returned_amount: totalReturnedAmount,
      today_returned_amount: roundMoney(toNumber(returnsRow.today_returned_amount, 0)),
      this_month_returned_amount: roundMoney(toNumber(returnsRow.this_month_returned_amount, 0)),
      this_year_returned_amount: roundMoney(toNumber(returnsRow.this_year_returned_amount, 0)),
      supplier_credit_amount: roundMoney(toNumber(returnsRow.supplier_credit_amount, 0)),
      refund_amount: roundMoney(toNumber(returnsRow.refund_amount, 0)),
      replacement_amount: roundMoney(toNumber(returnsRow.replacement_amount, 0)),
    },

    suppliers: {
      total_suppliers: Number(supplierCountsRow.total_suppliers || 0),
      active_suppliers: Number(supplierCountsRow.active_suppliers || 0),
      inactive_suppliers: Number(supplierCountsRow.inactive_suppliers || 0),
      blocked_suppliers: Number(supplierCountsRow.blocked_suppliers || 0),
      new_suppliers_this_month: Number(supplierCountsRow.new_suppliers_this_month || 0),
      new_suppliers_today: Number(supplierCountsRow.new_suppliers_today || 0),
    },

    advances: {
      unallocated_payments_total: roundMoney(toNumber(advanceSummaryRow.unallocated_payments_total, 0)),
      unallocated_vouchers_count: Number(advanceSummaryRow.unallocated_vouchers_count || 0),
      suppliers_with_unallocated_count: Number(advanceSummaryRow.suppliers_with_unallocated_count || 0),
      net_advance_suppliers_total: roundMoney(toNumber(ledgerRow.net_advance_suppliers_total, 0)),
      suppliers_with_advance_count: Number(ledgerRow.suppliers_with_advance_count || 0),
    },

    payments: {
      posted_payment_count: Number(paymentSummaryRow.posted_payment_count || 0),
      total_paid_amount: roundMoney(toNumber(paymentSummaryRow.total_paid_amount, 0)),
      today_paid_amount: roundMoney(toNumber(paymentSummaryRow.today_paid_amount, 0)),
      this_month_paid_amount: roundMoney(toNumber(paymentSummaryRow.this_month_paid_amount, 0)),
    },
  };
};

export const toDailyPurchaseTrendDTO = (rows = []) =>
  rows.map((r) => {
    const grossPurchase = roundMoney(toNumber(r.gross_purchase, 0));
    const returnsAmount = roundMoney(toNumber(r.returns_amount, 0));
    return {
      date: formatDateOnly(r.purchase_day),
      invoice_count: Number(r.invoice_count || 0),
      gross_purchase: grossPurchase,
      returns_amount: returnsAmount,
      net_purchase: roundMoney(grossPurchase - returnsAmount),
    };
  });

export const toOverdueInvoicesDTO = (rows = []) =>
  rows.map((r) => ({
    id: String(r.id),
    company_id: String(r.company_id),
    branch_id: String(r.branch_id),
    branch_code: r.branch_code || null,
    branch_name: r.branch_name || null,
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    supplier_phone: r.supplier_phone || null,
    invoice_number: r.invoice_number,
    supplier_invoice_number: r.supplier_invoice_number,
    invoice_date: formatDateOnly(r.invoice_date),
    due_date: formatDateOnly(r.due_date),
    days_overdue: Number(r.days_overdue || 0),
    status: r.status,
    grand_total: roundMoney(toNumber(r.grand_total, 0)),
    paid_amount: roundMoney(toNumber(r.paid_amount, 0)),
    returned_amount: roundMoney(toNumber(r.returned_amount, 0)),
    balance_due: roundMoney(toNumber(r.balance_due, 0)),
  }));

export const toMostPurchasedProductsDTO = (rows = []) =>
  rows.map((r) => ({
    product_id: String(r.product_id),
    variant_id: String(r.variant_id),
    product_code: r.product_code || null,
    product_name: r.product_name,
    variant_code: r.variant_code || null,
    variant_name: r.variant_name || null,
    sku: r.sku || null,
    unit_code: r.unit_code || null,
    purchase_count: Number(r.purchase_count || 0),
    line_count: Number(r.line_count || 0),
    total_quantity: roundQty(toNumber(r.total_quantity, 0)),
    total_spend: roundMoney(toNumber(r.total_spend, 0)),
    avg_unit_cost: roundMoney(toNumber(r.avg_unit_cost, 0)),
    last_purchased_date: formatDateOnly(r.last_purchased_date),
  }));

export const toTopSuppliersDTO = (rows = []) =>
  rows.map((r, idx) => ({
    rank: idx + 1,
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    supplier_type: r.supplier_type || null,
    phone: r.phone || null,
    status: r.status,
    invoice_count: Number(r.invoice_count || 0),
    total_purchase_value: roundMoney(toNumber(r.total_purchase_value, 0)),
    total_tax_amount: roundMoney(toNumber(r.total_tax_amount, 0)),
    outstanding_balance: roundMoney(toNumber(r.outstanding_balance, 0)),
    last_purchase_date: formatDateOnly(r.last_purchase_date),
  }));

export const toSupplierOutstandingListDTO = (rows = []) =>
  rows.map(toHighestOutstandingSupplierDTO);

export const toSupplierAdvancePaymentsDTO = ({
  vouchers = [],
  ledgerAdvances = [],
}) => ({
  unallocated_payments: vouchers.map((r) => ({
    id: String(r.id),
    company_id: String(r.company_id),
    branch_id: String(r.branch_id),
    branch_name: r.branch_name || null,
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    payment_number: r.payment_number,
    payment_date: formatDateOnly(r.payment_date),
    payment_method: r.payment_method,
    reference_number: r.reference_number || null,
    amount: roundMoney(toNumber(r.amount, 0)),
    allocated_amount: roundMoney(toNumber(r.allocated_amount, 0)),
    unallocated_amount: roundMoney(toNumber(r.unallocated_amount, 0)),
    notes: r.notes || null,
  })),
  advance_balance_suppliers: ledgerAdvances.map((r) => ({
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    phone: r.phone || null,
    advance_balance: roundMoney(toNumber(r.advance_balance, 0)),
    last_transaction_date: formatDateOnly(r.last_transaction_date),
  })),
});

export const toSupplierPaymentHistoryDTO = (rows = []) =>
  rows.map((r) => ({
    id: String(r.id),
    company_id: String(r.company_id),
    branch_id: String(r.branch_id),
    branch_code: r.branch_code || null,
    branch_name: r.branch_name || null,
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    payment_number: r.payment_number,
    payment_date: formatDateOnly(r.payment_date),
    payment_method: r.payment_method,
    amount: roundMoney(toNumber(r.amount, 0)),
    allocated_amount: roundMoney(toNumber(r.allocated_amount, 0)),
    unallocated_amount: roundMoney(toNumber(r.unallocated_amount, 0)),
    reference_number: r.reference_number || null,
    status: r.status,
    notes: r.notes || null,
  }));

export const toSupplierWiseReturnsDTO = (rows = []) =>
  rows.map((r) => ({
    supplier_id: String(r.supplier_id),
    supplier_code: r.supplier_code || null,
    supplier_name: r.supplier_name,
    return_count: Number(r.return_count || 0),
    returned_qty: roundQty(toNumber(r.returned_qty, 0)),
    total_return_amount: roundMoney(toNumber(r.total_return_amount, 0)),
    supplier_credit_amount: roundMoney(toNumber(r.supplier_credit_amount, 0)),
    refund_amount: roundMoney(toNumber(r.refund_amount, 0)),
    replacement_amount: roundMoney(toNumber(r.replacement_amount, 0)),
    last_return_date: formatDateOnly(r.last_return_date),
  }));
