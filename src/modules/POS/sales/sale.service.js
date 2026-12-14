import { getDatabasePool } from '../../../database/connection.js';
import * as saleRepo from './sale.repository.js';
import { SALE_STATUSES, SALE_TYPES, SALE_PAYMENT_STATUSES } from './sale.types.js';
import { toSaleDTO, toSalesDTO, toSalePaymentDTO } from './sale.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import { postStockMovementInTransaction } from '../../Stock Management/shared/stockPosting.engine.js';
import { postLedgerEntryInTransaction } from '../../Customer management/customerTransactions/customerTransaction.service.js';
import { CUSTOMER_TRANSACTION_TYPES } from '../../Customer management/customerTransactions/customerTransaction.types.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyPosRegisterInCompany,
  verifyPosSessionInCompany,
  verifyCustomerInCompanyIfPresent,
  verifyPaymentMethodInCompany,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  computeSaleLineAndTotals,
  normalizeUpperCode,
  buildYearPrefix,
  generateNextPrefixedCode,
  roundMoney,
  roundQty,
  toNumber,
} from '../shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const hydrateSaleDTO = async (companyId, saleRow, db = null) => {
  if (!saleRow) return null;
  const [items, payments] = await Promise.all([
    saleRepo.findSaleItems(companyId, saleRow.id, db),
    saleRepo.findSalePayments(companyId, saleRow.id, db),
  ]);
  return toSaleDTO({ ...saleRow, items, payments });
};

export const lookupCatalog = async (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!companyId) throw new BadRequestError('company_id is required for catalog lookup');

  const pool = getPool();
  let stockLocationId = query.stock_location_id ? Number(query.stock_location_id) : null;
  if (!stockLocationId) {
    try {
      const defLoc = await resolveDefaultStockLocation(
        pool,
        companyId,
        query.branch_id || query.branchId || null
      );
      stockLocationId = defLoc.id;
    } catch {
      stockLocationId = null;
    }
  } else {
    await verifyStockLocationBelongsToCompany(pool, stockLocationId, companyId);
  }

  const rows = await saleRepo.lookupCatalogForPos(
    {
      company_id: companyId,
      stock_location_id: stockLocationId,
      q: query.q,
      price_type: query.price_type || 'RETAIL',
      limit: query.limit || 20,
    },
    pool
  );

  return rows.map((r) => ({
    product_id: String(r.product_id),
    variant_id: String(r.variant_id),
    unit_id: String(r.unit_id),
    unit_code: r.unit_code || null,
    unit_name: r.unit_name || null,
    product_code: r.product_code,
    product_name: r.product_name,
    variant_code: r.variant_code || null,
    variant_name: r.variant_name || null,
    sku: r.sku || null,
    barcode: r.barcode || null,
    selling_price: r.selling_price !== null ? toNumber(r.selling_price, 0) : null,
    mrp: r.mrp !== null ? toNumber(r.mrp, 0) : null,
    cost_price: r.cost_price !== null ? toNumber(r.cost_price, 0) : null,
    tax_rate: toNumber(r.tax_rate, 0),
    cgst_rate: toNumber(r.cgst_rate, 0),
    sgst_rate: toNumber(r.sgst_rate, 0),
    igst_rate: toNumber(r.igst_rate, 0),
    tax_inclusive: Boolean(r.tax_inclusive),
    stock_location_id: stockLocationId ? String(stockLocationId) : null,
    quantity_on_hand: toNumber(r.quantity_on_hand, 0),
    quantity_reserved: toNumber(r.quantity_reserved, 0),
    available_quantity: toNumber(r.available_quantity, 0),
    average_cost: toNumber(r.average_cost, 0),
    track_stock: Boolean(r.track_stock),
    allow_negative_stock: Boolean(r.allow_negative_stock),
  }));
};

export const getSales = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await saleRepo.findSales({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    sales: toSalesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getHeldSales = async (query = {}, user = null) => {
  return getSales({ ...query, status: SALE_STATUSES.HELD }, user);
};

export const getSaleStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  const raw = await saleRepo.getSaleStats(effectiveCompanyId, branchId);
  return {
    total_sales: Number(raw.total_sales || 0),
    draft_count: Number(raw.draft_count || 0),
    held_count: Number(raw.held_count || 0),
    posted_count: Number(raw.posted_count || 0),
    partially_returned_count: Number(raw.partially_returned_count || 0),
    returned_count: Number(raw.returned_count || 0),
    cancelled_count: Number(raw.cancelled_count || 0),
    total_billed_amount: roundMoney(raw.total_billed_amount),
    total_collected_amount: roundMoney(raw.total_collected_amount),
    total_due_amount: roundMoney(raw.total_due_amount),
  };
};

export const getSaleById = async (id, user = null) => {
  const row = await saleRepo.findSaleById(id);
  if (!row) throw new NotFoundError(`Sale with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return hydrateSaleDTO(row.company_id, row);
};

export const getSaleByNumber = async (numberValue, query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!companyId) throw new BadRequestError('company_id is required to look up a sale by number');

  const row = await saleRepo.findSaleByNumber(companyId, numberValue);
  if (!row) throw new NotFoundError(`Sale or invoice '${numberValue}' not found`);
  assertTenantAccess(user, row.company_id);
  return hydrateSaleDTO(row.company_id, row);
};

const resolveSaleItemsInTransaction = async (client, companyId, stockLocationId, rawItems = []) => {
  const prepared = [];

  for (const item of rawItems) {
    let catalogMeta = await saleRepo.resolveCatalogLineForVariant(client, {
      companyId,
      stockLocationId,
      variantId: item.variant_id || null,
      barcode: item.barcode || null,
      sku: item.sku || null,
    });

    if (!catalogMeta && item.variant_id) {
      catalogMeta = await verifyProductVariantInCompany(
        client,
        item.product_id ?? null,
        item.variant_id,
        companyId
      );
    }

    if (!catalogMeta) {
      throw new NotFoundError(
        `Product variant not found for ${item.barcode ? `barcode '${item.barcode}'` : item.sku ? `SKU '${item.sku}'` : `variant #${item.variant_id}`}`
      );
    }

    if (item.product_id && Number(item.product_id) !== Number(catalogMeta.product_id)) {
      throw new BadRequestError(
        `Variant #${catalogMeta.variant_id} does not belong to product #${item.product_id}`
      );
    }

    const unitId = item.unit_id || catalogMeta.default_unit_id;
    await verifyUnitInCompany(client, unitId, companyId);

    const hasExplicitRates =
      item.cgst_rate !== undefined ||
      item.sgst_rate !== undefined ||
      item.igst_rate !== undefined ||
      item.cgst_amount !== undefined ||
      item.sgst_amount !== undefined ||
      item.igst_amount !== undefined;

    const unitPrice =
      item.unit_price !== undefined
        ? item.unit_price
        : catalogMeta.retail_selling_price !== null && catalogMeta.retail_selling_price !== undefined
          ? Number(catalogMeta.retail_selling_price)
          : 0;

    const unitCost =
      item.unit_cost !== undefined
        ? item.unit_cost
        : Number(catalogMeta.location_avg_cost || catalogMeta.retail_cost_price || 0);

    prepared.push({
      product_id: Number(catalogMeta.product_id),
      variant_id: Number(catalogMeta.variant_id),
      unit_id: Number(unitId),
      track_stock: catalogMeta.track_stock !== false,
      sku_snapshot: item.sku_snapshot ?? item.sku ?? catalogMeta.default_sku ?? catalogMeta.variant_code ?? null,
      barcode_snapshot: item.barcode_snapshot ?? item.barcode ?? catalogMeta.default_barcode ?? null,
      product_name_snapshot:
        item.product_name_snapshot || catalogMeta.product_name || `Product #${catalogMeta.product_id}`,
      variant_name_snapshot: item.variant_name_snapshot ?? catalogMeta.variant_name ?? null,
      quantity: roundQty(item.quantity),
      unit_price: unitPrice,
      unit_cost: unitCost,
      discount_amount: item.discount_amount ?? 0,
      cgst_rate: hasExplicitRates ? (item.cgst_rate ?? 0) : Number(catalogMeta.default_cgst_rate || 0),
      cgst_amount: item.cgst_amount,
      sgst_rate: hasExplicitRates ? (item.sgst_rate ?? 0) : Number(catalogMeta.default_sgst_rate || 0),
      sgst_amount: item.sgst_amount,
      igst_rate: hasExplicitRates ? (item.igst_rate ?? 0) : Number(catalogMeta.default_igst_rate || 0),
      igst_amount: item.igst_amount,
    });
  }

  return prepared;
};

const insertSplitPaymentsInTransaction = async (
  client,
  lockedSale,
  payments = [],
  { sessionId = null, userId = null, existingPaidAmount = 0, exchangeCreditOffset = 0 } = {}
) => {
  const companyId = Number(lockedSale.company_id);
  const branchId = Number(lockedSale.branch_id);
  const insertedPayments = [];
  let addedCollected = 0;

  for (const p of payments) {
    const method = await verifyPaymentMethodInCompany(client, p.payment_method_id, companyId, {
      requireActive: true,
    });
    if (method.requires_reference && (!p.reference_number || !String(p.reference_number).trim())) {
      throw new BadRequestError(
        `Reference number is required for payment method "${method.method_name}"`
      );
    }

    const amount = roundMoney(p.amount);
    if (method.method_type === 'customer_credit') {
      if (!lockedSale.customer_id) {
        throw new BadRequestError('Customer Credit payment requires a registered customer on the sale');
      }
    } else {
      addedCollected = roundMoney(addedCollected + amount);
    }

    const paymentNumber = p.payment_number
      ? normalizeUpperCode(p.payment_number)
      : await generateNextPrefixedCode(
          client,
          'sales_payments',
          'payment_number',
          companyId,
          buildYearPrefix('SPAY-', p.payment_date),
          4
        );

    const dupPay = await saleRepo.existsByPaymentNumber(companyId, paymentNumber, client);
    if (dupPay) {
      throw new ConflictError(`Sales payment number '${paymentNumber}' already exists in this company`);
    }

    const inserted = await saleRepo.insertSalePayment(
      {
        company_id: companyId,
        branch_id: branchId,
        sale_id: lockedSale.id,
        pos_session_id: sessionId ?? lockedSale.pos_session_id ?? null,
        payment_method_id: method.id,
        payment_number: paymentNumber,
        payment_date: p.payment_date ?? null,
        amount,
        reference_number: p.reference_number ? String(p.reference_number).trim() : null,
        status: SALE_PAYMENT_STATUSES.POSTED,
        notes: p.notes ?? null,
        created_by: userId,
      },
      client
    );
    insertedPayments.push({ ...inserted, method_type: method.method_type, method_name: method.method_name });
  }

  const grandTotal = roundMoney(lockedSale.grand_total);
  const newPaidAmount = roundMoney(existingPaidAmount + addedCollected);
  const netPayableCap = roundMoney(Math.max(0, grandTotal - exchangeCreditOffset));

  if (newPaidAmount > netPayableCap + 0.01) {
    throw new BadRequestError(
      `Total collected payment (₹${newPaidAmount}) exceeds net payable amount (₹${netPayableCap})`
    );
  }

  const dueAmount = roundMoney(Math.max(0, grandTotal - newPaidAmount - exchangeCreditOffset));
  if (!lockedSale.customer_id && dueAmount > 0.01) {
    throw new BadRequestError(
      `Walk-in customer sales must be paid in full at billing (grand_total=₹${grandTotal}, paid=₹${newPaidAmount}, remaining_due=₹${dueAmount})`
    );
  }

  return {
    insertedPayments,
    addedCollected,
    newPaidAmount,
    dueAmount,
  };
};

/**
 * Atomically posts a locked `draft` or `held` sale inside a transaction.
 * Exported so both `sales` and `salesExchanges` share one ledger & inventory posting pipeline.
 */
export const postLockedSaleInTransaction = async (
  client,
  lockedSale,
  options = {},
  userOrId = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  if (lockedSale.status !== SALE_STATUSES.DRAFT && lockedSale.status !== SALE_STATUSES.HELD) {
    throw new BadRequestError(
      `Only 'draft' or 'held' sales can be posted (current status: '${lockedSale.status}')`
    );
  }

  const companyId = Number(lockedSale.company_id);
  const branchId = Number(lockedSale.branch_id);
  const effectiveSessionId = options.pos_session_id !== undefined
    ? options.pos_session_id
    : lockedSale.pos_session_id;

  if (effectiveSessionId) {
    const session = await verifyPosSessionInCompany(client, effectiveSessionId, companyId, {
      requireOpen: true,
    });
    if (Number(session.branch_id) !== branchId) {
      throw new BadRequestError(`POS session #${effectiveSessionId} belongs to another branch`);
    }
  }

  const items = await saleRepo.findSaleItems(companyId, lockedSale.id, client);
  if (items.length === 0) {
    throw new BadRequestError(`Sale ${lockedSale.sale_number} has no line items and cannot be posted`);
  }

  let invoiceNumber = lockedSale.invoice_number;
  if (options.invoice_number) {
    invoiceNumber = normalizeUpperCode(options.invoice_number);
  } else if (!invoiceNumber) {
    invoiceNumber = await generateNextPrefixedCode(
      client,
      'sales',
      'invoice_number',
      companyId,
      buildYearPrefix('INV-', lockedSale.sale_date),
      4
    );
  }

  const dupInv = await saleRepo.existsByInvoiceNumber(
    companyId,
    branchId,
    invoiceNumber,
    lockedSale.id,
    client
  );
  if (dupInv) {
    throw new ConflictError(`Invoice number '${invoiceNumber}' already exists in this branch`);
  }

  let paymentsToProcess = options.payments;
  if (!paymentsToProcess) {
    // If draft/held had staged payments or none, use empty array unless explicitly given
    paymentsToProcess = [];
  }

  const exchangeCreditOffset = roundMoney(options.exchangeCreditOffset || 0);

  const { newPaidAmount, dueAmount } = await insertSplitPaymentsInTransaction(
    client,
    { ...lockedSale, pos_session_id: effectiveSessionId },
    paymentsToProcess,
    {
      sessionId: effectiveSessionId,
      userId,
      existingPaidAmount: 0,
      exchangeCreditOffset,
    }
  );

  for (const item of items) {
    const variantMeta = await verifyProductVariantInCompany(
      client,
      item.product_id,
      item.variant_id,
      companyId
    );
    if (variantMeta.track_stock !== false) {
      await postStockMovementInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          stock_location_id: lockedSale.stock_location_id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          movement_type: 'sale',
          source_type: options.source_type || 'sale',
          source_id: lockedSale.id,
          source_item_id: item.id,
          quantity_out: item.quantity,
          unit_cost: item.unit_cost,
          remarks: `Sale ${lockedSale.sale_number} / ${invoiceNumber}`,
        },
        user,
        userId
      );
    }
  }

  if (lockedSale.customer_id && !options.skipCustomerLedger) {
    await postLedgerEntryInTransaction(
      client,
      {
        company_id: companyId,
        branch_id: branchId,
        customer_id: lockedSale.customer_id,
        transaction_date: lockedSale.sale_date,
        transaction_type: CUSTOMER_TRANSACTION_TYPES.SALE,
        reference_type: 'sale',
        reference_id: lockedSale.id,
        reference_no: invoiceNumber,
        debit_amount: roundMoney(lockedSale.grand_total),
        credit_amount: 0,
        description: `Sales invoice ${invoiceNumber} (${lockedSale.sale_number})`,
      },
      userId
    );

    if (newPaidAmount > 0) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          customer_id: lockedSale.customer_id,
          transaction_date: lockedSale.sale_date,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.SALE_PAYMENT,
          reference_type: 'sale',
          reference_id: lockedSale.id,
          reference_no: invoiceNumber,
          debit_amount: 0,
          credit_amount: newPaidAmount,
          description: `Payment at billing for ${invoiceNumber}`,
        },
        userId
      );
    }
  }

  await saleRepo.updateSaleHeader(
    lockedSale.id,
    {
      pos_session_id: effectiveSessionId ?? null,
      invoice_number: invoiceNumber,
      status: SALE_STATUSES.POSTED,
      paid_amount: newPaidAmount,
      due_amount: dueAmount,
      posted_by: userId,
      posted_at: new Date(),
      ...(options.notes !== undefined ? { notes: options.notes } : {}),
    },
    client
  );

  return saleRepo.findSaleById(lockedSale.id, client);
};

/**
 * Shared transactional sale builder used by POST /sales and by Sales Exchanges replacement sale creation.
 */
export const createSaleInTransaction = async (client, data, userOrId = null, internalOptions = {}) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  await verifyCompanyExists(client, companyId);

  let branchId = data.branch_id ? await resolveBranchForCompany(client, companyId, data.branch_id, user) : null;
  let posRegisterId = data.pos_register_id ? Number(data.pos_register_id) : null;
  let posSessionId = data.pos_session_id ? Number(data.pos_session_id) : null;
  let stockLocationId = data.stock_location_id ? Number(data.stock_location_id) : null;

  if (posSessionId) {
    const session = await verifyPosSessionInCompany(client, posSessionId, companyId, {
      requireOpen: data.status === SALE_STATUSES.POSTED,
    });
    if (!branchId) branchId = Number(session.branch_id);
    if (!posRegisterId) posRegisterId = Number(session.pos_register_id);
  }

  if (posRegisterId) {
    const reg = await verifyPosRegisterInCompany(client, posRegisterId, companyId, {
      requireActive: true,
    });
    if (!branchId) branchId = Number(reg.branch_id);
    if (!stockLocationId) stockLocationId = Number(reg.stock_location_id);
  }

  if (!branchId) {
    branchId = await resolveBranchForCompany(client, companyId, null, user);
  }

  if (stockLocationId) {
    const loc = await verifyStockLocationBelongsToCompany(client, stockLocationId, companyId);
    if (Number(loc.branch_id) !== Number(branchId)) {
      throw new BadRequestError('Stock location must belong to the same branch as the sale');
    }
  } else {
    const defaultLoc = await resolveDefaultStockLocation(client, companyId, branchId);
    stockLocationId = Number(defaultLoc.id);
  }

  const customer = await verifyCustomerInCompanyIfPresent(client, data.customer_id, companyId, {
    requireActive: true,
  });

  const targetStatus = data.status || SALE_STATUSES.POSTED;
  if (targetStatus === SALE_STATUSES.HELD && Array.isArray(data.payments) && data.payments.length > 0) {
    throw new BadRequestError('Held bills cannot have posted payments attached yet');
  }

  const resolvedLines = await resolveSaleItemsInTransaction(client, companyId, stockLocationId, data.items);
  const { items: computedItems, totals } = computeSaleLineAndTotals(resolvedLines, {
    bill_discount_amount: data.bill_discount_amount ?? 0,
    cess_amount: data.cess_amount ?? 0,
    round_off: data.round_off ?? 0,
  });

  const saleNumber = data.sale_number
    ? normalizeUpperCode(data.sale_number)
    : await generateNextPrefixedCode(
        client,
        'sales',
        'sale_number',
        companyId,
        buildYearPrefix('SALE-', data.sale_date),
        4
      );

  const dupSaleNo = await saleRepo.existsBySaleNumber(companyId, branchId, saleNumber, null, client);
  if (dupSaleNo) {
    throw new ConflictError(`Sale number '${saleNumber}' already exists in this branch`);
  }

  const saleId = await saleRepo.createSaleHeader(
    {
      company_id: companyId,
      branch_id: branchId,
      pos_register_id: posRegisterId,
      pos_session_id: posSessionId,
      stock_location_id: stockLocationId,
      customer_id: customer ? Number(customer.id) : null,
      sale_number: saleNumber,
      invoice_number: targetStatus === SALE_STATUSES.POSTED && data.invoice_number
        ? normalizeUpperCode(data.invoice_number)
        : null,
      sale_type: data.sale_type || SALE_TYPES.POS,
      sale_date: data.sale_date ?? null,
      status: targetStatus === SALE_STATUSES.HELD ? SALE_STATUSES.HELD : SALE_STATUSES.DRAFT,
      customer_name_snapshot: data.customer_name_snapshot || customer?.display_name || 'Walk-in Customer',
      customer_phone_snapshot: data.customer_phone_snapshot || customer?.phone || null,
      ...totals,
      paid_amount: 0,
      due_amount: targetStatus === SALE_STATUSES.HELD ? 0 : totals.grand_total,
      notes: data.notes ?? null,
      created_by: userId,
    },
    client
  );

  await saleRepo.replaceSaleItems(companyId, saleId, computedItems, client);

  if (targetStatus === SALE_STATUSES.POSTED) {
    const locked = await saleRepo.lockSaleById(saleId, client);
    return postLockedSaleInTransaction(
      client,
      locked,
      {
        invoice_number: data.invoice_number,
        pos_session_id: posSessionId,
        payments: data.payments || [],
        exchangeCreditOffset: internalOptions.exchangeCreditOffset || 0,
        source_type: internalOptions.source_type || 'sale',
        skipCustomerLedger: internalOptions.skipCustomerLedger || false,
      },
      userOrId
    );
  }

  return saleRepo.findSaleById(saleId, client);
};

export const createSale = async (data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const createdRow = await createSaleInTransaction(client, data, userOrId);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'sales',
      entityType: 'Sale',
      entityId: createdRow.id,
      entityName: `${createdRow.sale_number}${createdRow.invoice_number ? ` / ${createdRow.invoice_number}` : ''}`,
      companyId: createdRow.company_id,
      userId,
      description: `Created ${createdRow.status} ${createdRow.sale_type} bill ${createdRow.sale_number}`,
      oldData: null,
      newData: createdRow,
      requestContext,
    });

    return hydrateSaleDTO(createdRow.company_id, createdRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSale = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALE_STATUSES.DRAFT && locked.status !== SALE_STATUSES.HELD) {
      throw new BadRequestError(
        `Cannot edit sale ${locked.sale_number} once status is '${locked.status}'`
      );
    }

    const companyId = Number(locked.company_id);
    const branchId = Number(locked.branch_id);
    const stockLocationId = data.stock_location_id ? Number(data.stock_location_id) : Number(locked.stock_location_id);

    if (data.stock_location_id !== undefined) {
      const loc = await verifyStockLocationBelongsToCompany(client, stockLocationId, companyId);
      if (Number(loc.branch_id) !== branchId) {
        throw new BadRequestError('Stock location must belong to the same branch as the sale');
      }
    }

    let customerId = locked.customer_id;
    let customerName = locked.customer_name_snapshot;
    let customerPhone = locked.customer_phone_snapshot;

    if (data.customer_id !== undefined) {
      const customer = await verifyCustomerInCompanyIfPresent(client, data.customer_id, companyId, {
        requireActive: true,
      });
      customerId = customer ? Number(customer.id) : null;
      customerName = data.customer_name_snapshot ?? customer?.display_name ?? 'Walk-in Customer';
      customerPhone = data.customer_phone_snapshot ?? customer?.phone ?? null;
    } else {
      if (data.customer_name_snapshot !== undefined) customerName = data.customer_name_snapshot;
      if (data.customer_phone_snapshot !== undefined) customerPhone = data.customer_phone_snapshot;
    }

    let headerUpdates = {
      pos_register_id: data.pos_register_id !== undefined ? data.pos_register_id : locked.pos_register_id,
      pos_session_id: data.pos_session_id !== undefined ? data.pos_session_id : locked.pos_session_id,
      stock_location_id: stockLocationId,
      customer_id: customerId,
      customer_name_snapshot: customerName,
      customer_phone_snapshot: customerPhone,
      sale_type: data.sale_type ?? locked.sale_type,
      sale_date: data.sale_date ?? locked.sale_date,
      notes: data.notes !== undefined ? data.notes : locked.notes,
    };

    if (data.items) {
      const resolvedLines = await resolveSaleItemsInTransaction(client, companyId, stockLocationId, data.items);
      const { items: computedItems, totals } = computeSaleLineAndTotals(resolvedLines, {
        bill_discount_amount: data.bill_discount_amount ?? locked.bill_discount_amount,
        cess_amount: data.cess_amount ?? locked.cess_amount,
        round_off: data.round_off ?? locked.round_off,
      });
      await saleRepo.replaceSaleItems(companyId, locked.id, computedItems, client);
      headerUpdates = {
        ...headerUpdates,
        ...totals,
        due_amount: locked.status === SALE_STATUSES.HELD ? 0 : totals.grand_total,
      };
    } else if (
      data.bill_discount_amount !== undefined ||
      data.cess_amount !== undefined ||
      data.round_off !== undefined
    ) {
      const existingItems = await saleRepo.findSaleItems(companyId, locked.id, client);
      const { totals } = computeSaleLineAndTotals(existingItems, {
        bill_discount_amount: data.bill_discount_amount ?? locked.bill_discount_amount,
        cess_amount: data.cess_amount ?? locked.cess_amount,
        round_off: data.round_off ?? locked.round_off,
      });
      headerUpdates = {
        ...headerUpdates,
        ...totals,
        due_amount: locked.status === SALE_STATUSES.HELD ? 0 : totals.grand_total,
      };
    }

    await saleRepo.updateSaleHeader(locked.id, headerUpdates, client);
    const updatedRow = await saleRepo.findSaleById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'sales',
      entityType: 'Sale',
      entityId: updatedRow.id,
      entityName: updatedRow.sale_number,
      companyId: updatedRow.company_id,
      userId,
      description: `Updated ${updatedRow.status} sale ${updatedRow.sale_number}`,
      oldData: locked,
      newData: updatedRow,
      requestContext,
    });

    return hydrateSaleDTO(updatedRow.company_id, updatedRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const holdSale = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALE_STATUSES.DRAFT && locked.status !== SALE_STATUSES.HELD) {
      throw new BadRequestError(`Only draft bills can be placed on hold (status: '${locked.status}')`);
    }

    await saleRepo.updateSaleHeader(
      locked.id,
      { status: SALE_STATUSES.HELD, paid_amount: 0, due_amount: 0 },
      client
    );
    const heldRow = await saleRepo.findSaleById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'HOLD',
      module: 'sales',
      entityType: 'Sale',
      entityId: heldRow.id,
      entityName: heldRow.sale_number,
      companyId: heldRow.company_id,
      userId,
      description: `Placed bill ${heldRow.sale_number} on hold`,
      oldData: locked,
      newData: heldRow,
      requestContext,
    });

    return hydrateSaleDTO(heldRow.company_id, heldRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const resumeHeldSale = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== SALE_STATUSES.HELD) {
      throw new BadRequestError(`Only held bills can be resumed (current status: '${locked.status}')`);
    }

    await saleRepo.updateSaleHeader(
      locked.id,
      { status: SALE_STATUSES.DRAFT, due_amount: roundMoney(locked.grand_total) },
      client
    );
    const resumedRow = await saleRepo.findSaleById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'RESUME',
      module: 'sales',
      entityType: 'Sale',
      entityId: resumedRow.id,
      entityName: resumedRow.sale_number,
      companyId: resumedRow.company_id,
      userId,
      description: `Resumed held bill ${resumedRow.sale_number} to draft`,
      oldData: locked,
      newData: resumedRow,
      requestContext,
    });

    return hydrateSaleDTO(resumedRow.company_id, resumedRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postSale = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    const postedRow = await postLockedSaleInTransaction(client, locked, data, userOrId);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'sales',
      entityType: 'Sale',
      entityId: postedRow.id,
      entityName: `${postedRow.sale_number} / ${postedRow.invoice_number}`,
      companyId: postedRow.company_id,
      userId,
      description: `Posted sale ${postedRow.sale_number} as invoice ${postedRow.invoice_number}`,
      oldData: locked,
      newData: postedRow,
      requestContext,
    });

    return hydrateSaleDTO(postedRow.company_id, postedRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const addSalePayments = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (
      locked.status !== SALE_STATUSES.POSTED &&
      locked.status !== SALE_STATUSES.PARTIALLY_RETURNED
    ) {
      throw new BadRequestError(
        `Payments can only be added to posted bills (current status: '${locked.status}')`
      );
    }

    const effectiveSessionId = data.pos_session_id ?? locked.pos_session_id ?? null;
    if (effectiveSessionId) {
      await verifyPosSessionInCompany(client, effectiveSessionId, locked.company_id, {
        requireOpen: true,
      });
    }

    const { insertedPayments, addedCollected, newPaidAmount, dueAmount } =
      await insertSplitPaymentsInTransaction(client, locked, data.payments, {
        sessionId: effectiveSessionId,
        userId,
        existingPaidAmount: roundMoney(locked.paid_amount),
      });

    await saleRepo.updateSaleHeader(
      locked.id,
      { paid_amount: newPaidAmount, due_amount: dueAmount },
      client
    );

    if (locked.customer_id && addedCollected > 0) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          customer_id: locked.customer_id,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.SALE_PAYMENT,
          reference_type: 'sale',
          reference_id: locked.id,
          reference_no: locked.invoice_number || locked.sale_number,
          debit_amount: 0,
          credit_amount: addedCollected,
          description: `Additional payment for ${locked.invoice_number || locked.sale_number}`,
        },
        userId
      );
    }

    const updatedSale = await saleRepo.findSaleById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'PAYMENT',
      module: 'sales',
      entityType: 'Sale',
      entityId: updatedSale.id,
      entityName: updatedSale.invoice_number || updatedSale.sale_number,
      companyId: updatedSale.company_id,
      userId,
      description: `Added split payments totaling ₹${addedCollected} on ${updatedSale.sale_number}`,
      oldData: locked,
      newData: insertedPayments,
      requestContext,
    });

    const dto = await hydrateSaleDTO(updatedSale.company_id, updatedSale);
    return {
      sale: dto,
      added_payments: insertedPayments.map(toSalePaymentDTO),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelSale = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await saleRepo.lockSaleById(id, client);
    if (!locked) throw new NotFoundError(`Sale with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status === SALE_STATUSES.CANCELLED) {
      throw new BadRequestError(`Sale ${locked.sale_number} is already cancelled`);
    }
    if (locked.status === SALE_STATUSES.RETURNED || locked.status === SALE_STATUSES.PARTIALLY_RETURNED) {
      throw new ConflictError(
        `Sale ${locked.sale_number} has processed returns and cannot be cancelled directly`
      );
    }

    const companyId = Number(locked.company_id);
    if (locked.status === SALE_STATUSES.POSTED) {
      const blocked = await saleRepo.hasActiveReturnsOrAllocations(companyId, locked.id, client);
      if (blocked) {
        throw new ConflictError(
          `Sale ${locked.sale_number} has linked returns or receipt allocations and cannot be cancelled`
        );
      }

      const items = await saleRepo.findSaleItems(companyId, locked.id, client);
      for (const item of items) {
        const variantMeta = await verifyProductVariantInCompany(
          client,
          item.product_id,
          item.variant_id,
          companyId
        );
        if (variantMeta.track_stock !== false) {
          await postStockMovementInTransaction(
            client,
            {
              company_id: companyId,
              branch_id: locked.branch_id,
              stock_location_id: locked.stock_location_id,
              product_id: item.product_id,
              variant_id: item.variant_id,
              movement_type: 'adjustment_in',
              source_type: 'sale_cancellation',
              source_id: locked.id,
              source_item_id: item.id,
              quantity_in: item.quantity,
              unit_cost: item.unit_cost,
              remarks: `Reversal for cancelled sale ${locked.sale_number}`,
            },
            user,
            userId
          );
        }
      }

      await saleRepo.cancelSalePaymentsBySale(companyId, locked.id, client);

      if (locked.customer_id) {
        const grandTotal = roundMoney(locked.grand_total);
        const paidAmt = roundMoney(locked.paid_amount);
        if (grandTotal > 0) {
          await postLedgerEntryInTransaction(
            client,
            {
              company_id: companyId,
              branch_id: locked.branch_id,
              customer_id: locked.customer_id,
              transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
              reference_type: 'sale_cancellation',
              reference_id: locked.id,
              reference_no: locked.invoice_number || locked.sale_number,
              debit_amount: 0,
              credit_amount: grandTotal,
              description: `Reversal of cancelled sale ${locked.invoice_number || locked.sale_number}`,
            },
            userId
          );
        }
        if (paidAmt > 0) {
          await postLedgerEntryInTransaction(
            client,
            {
              company_id: companyId,
              branch_id: locked.branch_id,
              customer_id: locked.customer_id,
              transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
              reference_type: 'sale_payment_cancellation',
              reference_id: locked.id,
              reference_no: locked.invoice_number || locked.sale_number,
              debit_amount: paidAmt,
              credit_amount: 0,
              description: `Reversal of payment on cancelled sale ${locked.invoice_number || locked.sale_number}`,
            },
            userId
          );
        }
      }
    }

    await saleRepo.updateSaleHeader(
      locked.id,
      {
        status: SALE_STATUSES.CANCELLED,
        cancelled_by: userId,
        cancelled_at: new Date(),
        cancellation_reason: data.cancellation_reason ?? null,
      },
      client
    );

    const cancelledRow = await saleRepo.findSaleById(locked.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'sales',
      entityType: 'Sale',
      entityId: cancelledRow.id,
      entityName: cancelledRow.sale_number,
      companyId: cancelledRow.company_id,
      userId,
      description: `Cancelled sale ${cancelledRow.sale_number}`,
      oldData: locked,
      newData: cancelledRow,
      requestContext,
    });

    return hydrateSaleDTO(cancelledRow.company_id, cancelledRow);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
