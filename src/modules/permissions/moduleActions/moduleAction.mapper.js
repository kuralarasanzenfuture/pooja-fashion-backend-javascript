import { toNumber, toIsoString } from '../shared/permission.utils.js';

export const toModuleActionDTO = (row) => {
  if (!row) return null;

  return {
    id: toNumber(row.id),
    module_id: toNumber(row.module_id),
    module_name: row.module_name ?? undefined,
    module_code: row.module_code ?? undefined,
    parent_id:
      row.parent_id !== null && row.parent_id !== undefined ? toNumber(row.parent_id) : undefined,
    action_code: row.action_code,
    code: row.action_code,
    action_name: row.action_name,
    name: row.action_name,
    description: row.description ?? null,
    is_active: Boolean(row.is_active),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toModuleActionsDTO = (rows = []) => rows.map(toModuleActionDTO).filter(Boolean);
