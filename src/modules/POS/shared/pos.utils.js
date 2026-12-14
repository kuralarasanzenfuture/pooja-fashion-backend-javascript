/**
 * POS, Billing, Sales Returns & Sales Exchanges:
 * Shared Utilities, Multi-Tenancy, Verification Helpers & Tax/Total Calculators
 */
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  canUserSelectCompany,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
} from '../../Supplier Management/shared/supplierManagement.utils.js';
import {
  formatDateOnly,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
} from '../../Stock Management/shared/stockManagement.utils.js';

export {
  canUserSelectCompany,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  formatDateOnly,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
};

const roundWithDecimals = (val, decimals) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num === 0) return 0;
  const factor = 10 ** decimals;
  return Math.sign(num) * (Math.round(Math.abs(num) * factor + 1e-9) / factor);
};

export const roundQty = (val) => roundWithDecimals(val, 3);
export const roundMoney = (val) => roundWithDecimals(val, 2);
export const roundRate = (val) => roundWithDecimals(val, 4);

export const buildYearPrefix = (prefix, dateValue = null) => {
  const dt = dateValue ? new Date(dateValue) : new Date();
  const year = Number.isNaN(dt.getTime()) ? new Date().getUTCFullYear() : dt.getUTCFullYear();
  return `${prefix}${year}-`;
};

/**
 * Enforces multi-tenant isolation for POS & Billing requests.
 */
export const resolveEffectiveCompanyId = (user, requestedCompanyId = null) => {
  const userCompId = user?.companyId || user?.company_id || null;
  const normalizedRequested =
    requestedCompanyId !== null && requestedCompanyId !== undefined && requestedCompanyId !== ''
      ? Number(requestedCompanyId)
      : null;

  if (canUserSelectCompany(user)) {
    if (normalizedRequested !== null && Number.isFinite(normalizedRequested)) {
      return normalizedRequested;
    }
    return userCompId ? Number(userCompId) : null;
  }

  if (userCompId) {
    if (
      normalizedRequested !== null &&
      Number.isFinite(normalizedRequested) &&
      normalizedRequested !== Number(userCompId)
    ) {
      throw new ForbiddenError('You do not have permission to access POS/billing data for another company');
    }
    return Number(userCompId);
  }

  return normalizedRequested !== null && Number.isFinite(normalizedRequested)
    ? normalizedRequested
    : null;
};

/**
 * Asserts tenant access against a fetched entity's company_id.
 */
export const assertTenantAccess = (user, entityCompanyId) => {
  if (!user || typeof user !== 'object') return;
  if (canUserSelectCompany(user)) return;

  const userCompId = user.companyId || user.company_id || null;
  if (
    userCompId &&
    entityCompanyId !== null &&
    entityCompanyId !== undefined &&
    Number(entityCompanyId) !== Number(userCompId)
  ) {
    throw new ForbiddenError('You do not have permission to access POS/billing records for another company');
  }
};

/**
 * Verifies a POS register exists, belongs to companyId, and optionally is active.
 */
export const verifyPosRegisterInCompany = async (
  db,
  registerId,
  companyId = null,
  { requireActive = false, lock = false } = {}
) => {
  const lockClause = lock ? 'FOR UPDATE' : '';
  const res = await db.query(
    `SELECT * FROM pos_registers WHERE id = $1 ${lockClause}`,
    [registerId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`POS register with ID ${registerId} not found`);
  }
  const register = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(register.company_id) !== Number(companyId)) {
    throw new BadRequestError(`POS register #${registerId} does not belong to company ${companyId}`);
  }
  if (requireActive && !register.is_active) {
    throw new BadRequestError(`POS register "${register.register_name}" is inactive`);
  }
  return register;
};

/**
 * Verifies a POS register session exists, belongs to companyId, and optionally is open.
 */
export const verifyPosSessionInCompany = async (
  db,
  sessionId,
  companyId = null,
  { requireOpen = false, lock = false } = {}
) => {
  const lockClause = lock ? 'FOR UPDATE' : '';
  const res = await db.query(
    `SELECT * FROM pos_register_sessions WHERE id = $1 ${lockClause}`,
    [sessionId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`POS register session with ID ${sessionId} not found`);
  }
  const session = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(session.company_id) !== Number(companyId)) {
    throw new BadRequestError(`POS session #${sessionId} does not belong to company ${companyId}`);
  }
  if (requireOpen && session.status !== 'open') {
    throw new BadRequestError(
      `POS session ${session.session_number} is '${session.status}', expected 'open'`
    );
  }
  return session;
};

/**
 * Verifies a payment method exists and belongs to companyId.
 */
export const verifyPaymentMethodInCompany = async (
  db,
  paymentMethodId,
  companyId = null,
  { requireActive = true } = {}
) => {
  const res = await db.query(`SELECT * FROM payment_methods WHERE id = $1`, [paymentMethodId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Payment method with ID ${paymentMethodId} not found`);
  }
  const method = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(method.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Payment method #${paymentMethodId} does not belong to company ${companyId}`);
  }
  if (requireActive && !method.is_active) {
    throw new BadRequestError(`Payment method "${method.method_name}" is inactive`);
  }
  return method;
};

/**
 * Verifies optional customer_id (null = Walk-in Customer). Active check on billing.
 */
export const verifyCustomerInCompanyIfPresent = async (
  db,
  customerId,
  companyId,
  { requireActive = true } = {}
) => {
  if (customerId === null || customerId === undefined || customerId === '') {
    return null;
  }
  const res = await db.query(
    `
      SELECT id, company_id, customer_code, display_name, phone, credit_limit, credit_days, status
      FROM customers
      WHERE id = $1
    `,
    [customerId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Customer with ID ${customerId} not found`);
  }
  const customer = res.rows[0];
  if (Number(customer.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Customer #${customerId} does not belong to company ${companyId}`);
  }
  if (requireActive && customer.status !== 'active') {
    throw new BadRequestError(
      `Customer "${customer.display_name}" cannot be billed (status: '${customer.status}')`
    );
  }
  return customer;
};

/**
 * Verifies cashier user exists in `users` (allowing either same company or global superadmin).
 */
export const verifyCashierUserExists = async (db, cashierUserId, companyId) => {
  const res = await db.query(
    `SELECT id, company_id, username, status FROM users WHERE id = $1 LIMIT 1`,
    [cashierUserId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Cashier user with ID ${cashierUserId} not found`);
  }
  const cashier = res.rows[0];
  if (cashier.company_id !== null && Number(cashier.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Cashier user #${cashierUserId} belongs to another company`);
  }
  if (cashier.status && cashier.status !== 'active') {
    throw new BadRequestError(`Cashier user #${cashierUserId} is not active (status: ${cashier.status})`);
  }
  return cashier;
};

/**
 * Deterministic line-item & header GST calculator for sales bills & replacement sales.
 */
export const computeSaleLineAndTotals = (
  resolvedItems = [],
  { bill_discount_amount = 0, cess_amount = 0, round_off = 0 } = {}
) => {
  let totalQuantity = 0;
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let linesSum = 0;

  const normalizedItems = resolvedItems.map((item) => {
    const qty = roundQty(item.quantity);
    const unitPrice = roundMoney(item.unit_price);
    const unitCost = roundMoney(item.unit_cost ?? 0);
    const grossAmount = roundMoney(qty * unitPrice);
    const discountAmount = roundMoney(item.discount_amount ?? 0);

    if (discountAmount > grossAmount) {
      throw new BadRequestError(
        `Item discount (${discountAmount}) cannot exceed gross amount (${grossAmount}) for variant #${item.variant_id}`
      );
    }

    const taxableAmount = roundMoney(grossAmount - discountAmount);
    const cgstRate = roundRate(item.cgst_rate ?? 0);
    const sgstRate = roundRate(item.sgst_rate ?? 0);
    const igstRate = roundRate(item.igst_rate ?? 0);

    const cgstAmount =
      item.cgst_amount !== undefined && item.cgst_amount !== null
        ? roundMoney(item.cgst_amount)
        : roundMoney((taxableAmount * cgstRate) / 100);
    const sgstAmount =
      item.sgst_amount !== undefined && item.sgst_amount !== null
        ? roundMoney(item.sgst_amount)
        : roundMoney((taxableAmount * sgstRate) / 100);
    const igstAmount =
      item.igst_amount !== undefined && item.igst_amount !== null
        ? roundMoney(item.igst_amount)
        : roundMoney((taxableAmount * igstRate) / 100);

    const lineTotal = roundMoney(taxableAmount + cgstAmount + sgstAmount + igstAmount);

    totalQuantity = roundQty(totalQuantity + qty);
    subtotal = roundMoney(subtotal + grossAmount);
    itemDiscountTotal = roundMoney(itemDiscountTotal + discountAmount);
    taxableTotal = roundMoney(taxableTotal + taxableAmount);
    cgstTotal = roundMoney(cgstTotal + cgstAmount);
    sgstTotal = roundMoney(sgstTotal + sgstAmount);
    igstTotal = roundMoney(igstTotal + igstAmount);
    linesSum = roundMoney(linesSum + lineTotal);

    return {
      ...item,
      quantity: qty,
      unit_price: unitPrice,
      unit_cost: unitCost,
      gross_amount: grossAmount,
      discount_amount: discountAmount,
      taxable_amount: taxableAmount,
      cgst_rate: cgstRate,
      cgst_amount: cgstAmount,
      sgst_rate: sgstRate,
      sgst_amount: sgstAmount,
      igst_rate: igstRate,
      igst_amount: igstAmount,
      line_total: lineTotal,
    };
  });

  const billDiscountAmount = roundMoney(bill_discount_amount);
  const cessAmount = roundMoney(cess_amount);
  const roundOff = roundMoney(round_off);

  if (billDiscountAmount > linesSum) {
    throw new BadRequestError(
      `Bill discount (${billDiscountAmount}) cannot exceed item lines total (${linesSum})`
    );
  }

  const grandTotal = roundMoney(Math.max(0, linesSum - billDiscountAmount + cessAmount + roundOff));

  return {
    items: normalizedItems,
    totals: {
      item_count: normalizedItems.length,
      total_quantity: totalQuantity,
      subtotal,
      item_discount_amount: itemDiscountTotal,
      bill_discount_amount: billDiscountAmount,
      taxable_amount: taxableTotal,
      cgst_amount: cgstTotal,
      sgst_amount: sgstTotal,
      igst_amount: igstTotal,
      cess_amount: cessAmount,
      round_off: roundOff,
      grand_total: grandTotal,
    },
  };
};
