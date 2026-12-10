import { getDatabasePool } from '../../../database/connection.js';
import * as balanceRepo from './stockBalance.repository.js';
import { toStockBalanceDTO, toStockBalancesDTO } from './stockBalance.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  verifyStockLocationBelongsToCompany,
  toNumber,
  roundQty,
  roundMoney,
} from '../shared/stockManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getStockBalances = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await balanceRepo.findStockBalances({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    balances: toStockBalancesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getLowStockReport = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const threshold = query.threshold !== undefined ? Number(query.threshold) : 5;
  const { rows, total, page, limit } = await balanceRepo.findStockBalances({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
    max_available: threshold,
    sort_by: 'available_quantity',
    sort_order: 'asc',
  });
  return {
    balances: toStockBalancesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getStockBalanceSummary = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const raw = await balanceRepo.findStockBalanceSummary({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    total_balance_rows: Number(raw.total_balance_rows || 0),
    in_stock_rows: Number(raw.in_stock_rows || 0),
    out_of_stock_rows: Number(raw.out_of_stock_rows || 0),
    total_quantity_on_hand: roundQty(toNumber(raw.total_quantity_on_hand, 0)),
    total_quantity_reserved: roundQty(toNumber(raw.total_quantity_reserved, 0)),
    total_available_quantity: roundQty(toNumber(raw.total_available_quantity, 0)),
    total_valuation: roundMoney(toNumber(raw.total_valuation, 0)),
  };
};

export const getStockBalancesByLocation = async (locationId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const location = await verifyStockLocationBelongsToCompany(pool, locationId, effectiveCompanyId);
  assertTenantAccess(user, location.company_id);

  const rows = await balanceRepo.findBalancesByLocationId(location.company_id, location.id);
  return toStockBalancesDTO(rows);
};

export const getStockBalancesByVariant = async (variantId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const vRes = await pool.query('SELECT id, company_id FROM product_variants WHERE id = $1', [variantId]);
  if (vRes.rowCount === 0) {
    throw new NotFoundError(`Product variant with ID ${variantId} not found`);
  }
  const variantCompanyId = Number(vRes.rows[0].company_id);
  assertTenantAccess(user, variantCompanyId);

  const targetCompanyId = effectiveCompanyId ?? variantCompanyId;
  if (Number(targetCompanyId) !== variantCompanyId) {
    throw new NotFoundError(`Product variant with ID ${variantId} not found in company ${targetCompanyId}`);
  }

  const rows = await balanceRepo.findBalancesByVariantId(variantCompanyId, Number(variantId));
  return toStockBalancesDTO(rows);
};

export const getStockBalanceById = async (id, user = null) => {
  const row = await balanceRepo.findStockBalanceById(id);
  if (!row) {
    throw new NotFoundError(`Stock balance with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockBalanceDTO(row);
};
