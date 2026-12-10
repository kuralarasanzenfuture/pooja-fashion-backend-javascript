import { toNumber, toIsoString } from '../shared/supplierManagement.utils.js';

export const toSupplierGroupDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    company_code: row.company_code || null,
    group_code: row.group_code,
    group_name: row.group_name,
    description: row.description || null,
    default_credit_limit: toNumber(row.default_credit_limit, 0),
    default_credit_days: parseInt(row.default_credit_days ?? 0, 10),
    is_active: Boolean(row.is_active),
    supplier_count:
      row.supplier_count !== undefined && row.supplier_count !== null
        ? parseInt(row.supplier_count, 10)
        : undefined,
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toSupplierGroupsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierGroupDTO).filter(Boolean);
};

