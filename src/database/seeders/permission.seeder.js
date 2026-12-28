import { getDatabasePool } from '../connection.js';
import {
  DEFAULT_MODULE_CATALOG,
  ROLE_PERMISSION_PRESETS,
} from '../../modules/permissions/shared/permission.catalog.js';

const DEFAULT_COMPANY_ROLES = [
  {
    role_code: 'STORE_MANAGER',
    role_name: 'Store Manager',
    description: 'Branch manager with POS, inventory, purchase, and attendance oversight',
  },
  {
    role_code: 'CASHIER',
    role_name: 'Cashier',
    description: 'POS billing counter operator handling sales, receipts, and returns',
  },
  {
    role_code: 'SALES_EXECUTIVE',
    role_name: 'Sales Executive',
    description: 'Floor sales associate with customer lookup, stock view, and bill assist',
  },
  {
    role_code: 'STORE_KEEPER',
    role_name: 'Store Keeper',
    description: 'Inventory and GRN supervisor managing stock transfers, counts, and barcodes',
  },
  {
    role_code: 'ACCOUNTANT',
    role_name: 'Accountant',
    description: 'Accounts, GST compliance, payables/receivables, and payroll reports',
  },
];

/**
 * Seed system modules, module actions, baseline operational company roles,
 * and default role_permissions matrix idempotently.
 */
export const seedPermissions = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for permissions seeding');
  }

  const client = await pool.connect();

  let totalModulesSeeded = 0;
  let totalActionsSeeded = 0;
  let totalCompanyRolesSeeded = 0;
  let totalRolePermissionsSeeded = 0;

  try {
    await client.query('BEGIN');

    // 1. Seed Modules Hierarchy & Leaf Actions
    const actionKeyToId = new Map();

    const seedModuleNode = async (modDef, parentId = null) => {
      const modRes = await client.query(
        `
          INSERT INTO modules (name, code, description, parent_id, sort_order, is_active)
          VALUES ($1, $2, $3, $4, $5, TRUE)
          ON CONFLICT (code)
          DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            parent_id = EXCLUDED.parent_id,
            sort_order = EXCLUDED.sort_order,
            is_active = TRUE,
            updated_at = NOW()
          RETURNING id
        `,
        [
          modDef.name,
          modDef.code,
          modDef.description ?? null,
          parentId,
          modDef.sort_order ?? 0,
        ]
      );
      const moduleId = Number(modRes.rows[0].id);
      totalModulesSeeded++;

      if (Array.isArray(modDef.actions)) {
        for (const act of modDef.actions) {
          const actRes = await client.query(
            `
              INSERT INTO module_actions (module_id, action_code, action_name, description, is_active)
              VALUES ($1, $2, $3, $4, TRUE)
              ON CONFLICT (module_id, action_code)
              DO UPDATE SET
                action_name = EXCLUDED.action_name,
                description = COALESCE(EXCLUDED.description, module_actions.description),
                is_active = TRUE,
                updated_at = NOW()
              RETURNING id
            `,
            [moduleId, act.action_code, act.action_name, act.description ?? null]
          );
          const actionId = Number(actRes.rows[0].id);
          actionKeyToId.set(`${modDef.code}:${act.action_code}`, actionId);
          totalActionsSeeded++;
        }
      }

      if (Array.isArray(modDef.children)) {
        for (const childDef of modDef.children) {
          await seedModuleNode(childDef, moduleId);
        }
      }
    };

    for (const modDef of DEFAULT_MODULE_CATALOG) {
      await seedModuleNode(modDef, null);
    }

    // 2. Resolve target companies and ensure standard company operational roles exist
    const companiesRes = companyId
      ? await client.query(`SELECT id FROM companies WHERE id = $1`, [companyId])
      : await client.query(`SELECT id FROM companies ORDER BY id ASC`);

    for (const comp of companiesRes.rows) {
      const cId = Number(comp.id);
      for (const roleDef of DEFAULT_COMPANY_ROLES) {
        const insRoleRes = await client.query(
          `
            INSERT INTO roles (
              company_id, role_code, role_name, description, is_system_role, is_active
            )
            VALUES ($1, $2, $3, $4, FALSE, TRUE)
            ON CONFLICT (company_id, LOWER(role_code))
            WHERE company_id IS NOT NULL
            DO NOTHING
            RETURNING id
          `,
          [cId, roleDef.role_code, roleDef.role_name, roleDef.description]
        );
        if (insRoleRes.rowCount > 0) {
          totalCompanyRolesSeeded++;
        }
      }
    }

    // 3. Seed role_permissions for System Roles and Company Operational Roles
    const rolesRes = companyId
      ? await client.query(
          `
            SELECT id, company_id, role_code, is_system_role
            FROM roles
            WHERE (company_id = $1 OR company_id IS NULL)
              AND is_active = TRUE
            ORDER BY id ASC
          `,
          [companyId]
        )
      : await client.query(
          `
            SELECT id, company_id, role_code, is_system_role
            FROM roles
            WHERE is_active = TRUE
            ORDER BY id ASC
          `
        );

    const allActionIds = Array.from(actionKeyToId.values());

    for (const role of rolesRes.rows) {
      const roleId = Number(role.id);
      const codeUpper = String(role.role_code || '').trim().toUpperCase();
      const isSystem = Boolean(role.is_system_role) || ['SUPERADMIN', 'ADMIN'].includes(codeUpper);

      let targetActionIds = [];
      if (isSystem) {
        targetActionIds = allActionIds;
      } else if (ROLE_PERMISSION_PRESETS[codeUpper]) {
        const preset = ROLE_PERMISSION_PRESETS[codeUpper];
        for (const [modCode, actList] of Object.entries(preset)) {
          for (const actCode of actList) {
            const actionId = actionKeyToId.get(`${modCode}:${actCode}`);
            if (actionId) targetActionIds.push(actionId);
          }
        }
      }

      if (targetActionIds.length > 0) {
        const flags = targetActionIds.map(() => true);
        const rpRes = await client.query(
          isSystem
            ? `
                INSERT INTO role_permissions (role_id, action_id, is_allowed)
                SELECT $1, u.action_id, u.is_allowed
                FROM UNNEST($2::bigint[], $3::boolean[]) AS u(action_id, is_allowed)
                ON CONFLICT (role_id, action_id)
                DO UPDATE SET is_allowed = TRUE, updated_at = NOW()
                RETURNING id
              `
            : `
                INSERT INTO role_permissions (role_id, action_id, is_allowed)
                SELECT $1, u.action_id, u.is_allowed
                FROM UNNEST($2::bigint[], $3::boolean[]) AS u(action_id, is_allowed)
                ON CONFLICT (role_id, action_id)
                DO NOTHING
                RETURNING id
              `,
          [roleId, targetActionIds, flags]
        );
        totalRolePermissionsSeeded += rpRes.rowCount ?? 0;
      }
    }

    await client.query('COMMIT');
    console.log(
      `\n🎉 [SEEDER:PERMISSIONS] Completed (${totalModulesSeeded} modules, ${totalActionsSeeded} actions, ${totalCompanyRolesSeeded} company roles, ${totalRolePermissionsSeeded} role permissions)`
    );

    return {
      totalModulesSeeded,
      totalActionsSeeded,
      totalCompanyRolesSeeded,
      totalRolePermissionsSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding permissions:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

export default seedPermissions;
