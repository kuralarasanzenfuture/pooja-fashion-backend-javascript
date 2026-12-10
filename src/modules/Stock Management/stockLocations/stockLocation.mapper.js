import { toIsoString } from '../shared/stockManagement.utils.js';

export const toStockLocationDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    location_code: row.location_code,
    location_name: row.location_name,
    location_type: row.location_type,
    description: row.description || null,
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
    sku_count:
      row.sku_count !== undefined && row.sku_count !== null ? parseInt(row.sku_count, 10) : undefined,
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toStockLocationsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockLocationDTO).filter(Boolean);
};
