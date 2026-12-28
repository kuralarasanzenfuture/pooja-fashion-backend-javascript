import { toNumber, toIsoString } from '../shared/permission.utils.js';

export const toModuleDTO = (row) => {
  if (!row) return null;

  const dto = {
    id: toNumber(row.id),
    name: row.name,
    code: row.code,
    description: row.description ?? null,
    parent_id:
      row.parent_id !== null && row.parent_id !== undefined ? toNumber(row.parent_id) : null,
    parent_name: row.parent_name ?? null,
    parent_code: row.parent_code ?? null,
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    actions_count:
      row.actions_count !== undefined && row.actions_count !== null
        ? Number(row.actions_count)
        : undefined,
    children_count:
      row.children_count !== undefined && row.children_count !== null
        ? Number(row.children_count)
        : undefined,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };

  if (Array.isArray(row.actions)) {
    dto.actions = row.actions.map((a) => ({
      id: toNumber(a.id),
      module_id: toNumber(a.module_id),
      code: a.action_code,
      action_code: a.action_code,
      name: a.action_name,
      action_name: a.action_name,
      description: a.description ?? null,
      is_active: Boolean(a.is_active),
    }));
  }

  if (Array.isArray(row.children)) {
    dto.children = row.children.map(toModuleDTO);
  }

  return dto;
};

export const toModulesDTO = (rows = []) => rows.map(toModuleDTO).filter(Boolean);
