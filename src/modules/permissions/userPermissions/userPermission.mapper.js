import { toNumber, toIsoString } from '../shared/permission.utils.js';

export const toUserPermissionFlatDTO = (row) => {
  if (!row) return null;

  return {
    module_id: toNumber(row.module_id),
    module_name: row.module_name,
    module_code: row.module_code,
    parent_id:
      row.parent_id !== null && row.parent_id !== undefined ? toNumber(row.parent_id) : null,
    sort_order: Number(row.sort_order ?? 0),
    action_id: row.action_id !== null && row.action_id !== undefined ? toNumber(row.action_id) : null,
    action_code: row.action_code ?? null,
    action_name: row.action_name ?? null,
    is_allowed: Boolean(row.is_allowed),
    role_allowed:
      row.role_allowed_raw !== null && row.role_allowed_raw !== undefined
        ? Boolean(row.role_allowed_raw)
        : row.source === 'admin_bypass' && row.action_id
          ? true
          : null,
    user_override:
      row.user_override_raw !== null && row.user_override_raw !== undefined
        ? Boolean(row.user_override_raw)
        : null,
    source: row.source ?? (row.action_id ? 'default' : null),
    updated_at: row.updated_at ? toIsoString(row.updated_at) : null,
  };
};

export const toUserPermissionsFlatDTO = (rows = []) =>
  rows.map(toUserPermissionFlatDTO).filter(Boolean);
