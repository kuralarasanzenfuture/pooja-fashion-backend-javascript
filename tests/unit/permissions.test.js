import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

let activeMockPool = null;

await jest.unstable_mockModule('../../src/database/connection.js', () => ({
  __esModule: true,
  ensureDatabaseExists: jest.fn(async () => {}),
  connectDatabase: jest.fn(async () => activeMockPool),
  getDatabasePool: () => activeMockPool,
  default: {
    ensureDatabaseExists: jest.fn(async () => {}),
    connectDatabase: jest.fn(async () => activeMockPool),
    getDatabasePool: () => activeMockPool,
  },
}));

const recordAuditLogMock = jest.fn(async () => null);
await jest.unstable_mockModule('../../src/modules/auditLogs/auditLog.service.js', () => ({
  __esModule: true,
  recordAuditLog: recordAuditLogMock,
}));

const { default: BadRequestError } = await import('../../src/shared/errors/BadRequestError.js');
const { default: ConflictError } = await import('../../src/shared/errors/ConflictError.js');
const { default: ForbiddenError } = await import('../../src/shared/errors/ForbiddenError.js');
const { default: UnauthorizedError } = await import('../../src/shared/errors/UnauthorizedError.js');
const { detectApiContext } = await import('../../src/shared/utils/logger/apiDetector.js');
const { checkPermission, checkAnyPermission } = await import(
  '../../src/middlewares/permission.middleware.js'
);

const { DEFAULT_MODULE_CATALOG, ROLE_PERMISSION_PRESETS } = await import(
  '../../src/modules/permissions/shared/permission.catalog.js'
);
const { buildModuleTreeWithActions } = await import(
  '../../src/modules/permissions/shared/permission.utils.js'
);

const moduleService = await import('../../src/modules/permissions/modules/module.service.js');
const moduleActionService = await import(
  '../../src/modules/permissions/moduleActions/moduleAction.service.js'
);
const { bulkRolePermissionSchema } = await import(
  '../../src/modules/permissions/rolePermissions/rolePermission.validation.js'
);
const rolePermissionService = await import(
  '../../src/modules/permissions/rolePermissions/rolePermission.service.js'
);
const { bulkUserPermissionSchema } = await import(
  '../../src/modules/permissions/userPermissions/userPermission.validation.js'
);
const userPermissionService = await import(
  '../../src/modules/permissions/userPermissions/userPermission.service.js'
);

const {
  default: permissionsRoutes,
  moduleRoutes,
  moduleActionRoutes,
  rolePermissionRoutes,
  userPermissionRoutes,
} = await import('../../src/modules/permissions/permissions.routes.js');
const { seedPermissions } = await import('../../src/database/seeders/permission.seeder.js');

const buildMockPool = (handler) => {
  const client = {
    query: jest.fn(handler),
    release: jest.fn(),
  };
  return {
    pool: {
      query: jest.fn(handler),
      connect: jest.fn(async () => client),
    },
    client,
  };
};

describe('Permissions System (Modules, Actions, Role & User Access)', () => {
  beforeEach(() => {
    activeMockPool = null;
    jest.clearAllMocks();
  });

  describe('Catalog Consistency, Tree Builder & Middleware Guards', () => {
    it('should define unique module codes, valid container/leaf split, and valid role presets', () => {
      const seenCodes = new Set();
      const catalogActionKeys = new Set();

      const walkCatalog = (nodes) => {
        for (const node of nodes) {
          expect(seenCodes.has(node.code)).toBe(false);
          seenCodes.add(node.code);

          const children = node.children || [];
          const actions = node.actions || [];
          if (children.length > 0) {
            expect(actions).toHaveLength(0);
            walkCatalog(children);
          } else {
            expect(actions.length).toBeGreaterThan(0);
            for (const act of actions) {
              catalogActionKeys.add(`${node.code}:${act.action_code}`);
            }
          }
        }
      };

      walkCatalog(DEFAULT_MODULE_CATALOG);

      for (const [, modMap] of Object.entries(ROLE_PERMISSION_PRESETS)) {
        for (const [modCode, actList] of Object.entries(modMap)) {
          for (const actCode of actList) {
            expect(catalogActionKeys.has(`${modCode}:${actCode}`)).toBe(true);
          }
        }
      }
    });

    it('should roll up has_any_allowed recursively across module trees', () => {
      const modules = [
        { id: 1, name: 'POS', code: 'POS_BILLING', parent_id: null, sort_order: 20, is_active: true },
        { id: 2, name: 'Terminal', code: 'POS_TERMINAL', parent_id: 1, sort_order: 21, is_active: true },
        { id: 3, name: 'Reports', code: 'REPORTS', parent_id: null, sort_order: 30, is_active: true },
      ];
      const actionsByMod = {
        2: [{ id: 10, code: 'CREATE', name: 'Create', is_allowed: true }],
        3: [{ id: 11, code: 'VIEW', name: 'View', is_allowed: false }],
      };

      const tree = buildModuleTreeWithActions(modules, actionsByMod);
      expect(tree).toHaveLength(2);
      expect(tree[0].has_any_allowed).toBe(true);
      expect(tree[0].children[0].has_any_allowed).toBe(true);
      expect(tree[1].has_any_allowed).toBe(false);
    });

    it('should enforce checkPermission and checkAnyPermission correctly', async () => {
      const mw = checkPermission('PRODUCTS', 'CREATE');

      const unauthNext = jest.fn();
      await mw({ headers: {} }, {}, unauthNext);
      expect(unauthNext.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);

      // Admin bypasses DB check
      const adminNext = jest.fn();
      await mw({ user: { id: 1, roleCode: 'ADMIN' } }, {}, adminNext);
      expect(adminNext).toHaveBeenCalledWith();

      // Regular user allowed via DB COALESCE(up, rp, false)
      const { pool: allowPool } = buildMockPool(async () => ({
        rows: [{ is_allowed: true }],
        rowCount: 1,
      }));
      activeMockPool = allowPool;

      const okNext = jest.fn();
      await mw(
        { user: { id: 5, roleId: 3, companyId: 1, roleCode: 'CASHIER' } },
        {},
        okNext
      );
      expect(okNext).toHaveBeenCalledWith();

      // Regular user denied
      const { pool: denyPool } = buildMockPool(async () => ({
        rows: [{ is_allowed: false }],
        rowCount: 1,
      }));
      activeMockPool = denyPool;

      const denyNext = jest.fn();
      await mw(
        { user: { id: 5, roleId: 3, companyId: 1, roleCode: 'CASHIER' } },
        {},
        denyNext
      );
      expect(denyNext.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);

      // checkAnyPermission denies when all checks return false
      const anyMw = checkAnyPermission([
        ['PRODUCTS', 'VIEW'],
        ['POS_TERMINAL', 'VIEW'],
      ]);
      const anyNext = jest.fn();
      await anyMw(
        { user: { id: 5, roleId: 3, companyId: 1, roleCode: 'CASHIER' } },
        {},
        anyNext
      );
      expect(anyNext.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
    });
  });

  describe('Modules & Module Actions Sub-modules', () => {
    it('should reject circular parent links and block actions on parent container modules', async () => {
      const { pool, client } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM modules WHERE id = $1') || s.includes('WHERE m.id = $1')) {
          const id = Number(params[0]);
          if (id === 1) return { rows: [{ id: 1, name: 'Parent', code: 'PARENT', parent_id: null, is_active: true }], rowCount: 1 };
          if (id === 2) return { rows: [{ id: 2, name: 'Child', code: 'CHILD', parent_id: 1, is_active: true }], rowCount: 1 };
        }
        if (s.includes('FROM modules WHERE parent_id = $1')) {
          return { rows: [{ has_children: true }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      // Attempting to make module #1 a child of its own child #2
      await expect(
        moduleService.updateModule(1, { parent_id: 2 }, { id: 1, roleCode: 'SUPERADMIN' })
      ).rejects.toThrow(BadRequestError);

      // Attempting to attach an action to container module #1
      await expect(
        moduleActionService.createModuleAction(
          { module_id: 1, action_code: 'VIEW', action_name: 'View' },
          { id: 1, roleCode: 'SUPERADMIN' }
        )
      ).rejects.toThrow(BadRequestError);

      expect(client.release).toHaveBeenCalled();
    });

    it('should block deleting modules or actions that have dependent references', async () => {
      const { pool, client } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('WHERE m.id = $1')) {
          return { rows: [{ id: 1, name: 'POS', code: 'POS', is_active: true }], rowCount: 1 };
        }
        if (s.includes('FROM module_actions') && s.includes('ma.id = $1')) {
          return { rows: [{ id: 10, module_id: 1, action_code: 'VIEW', action_name: 'View' }], rowCount: 1 };
        }
        if (s.includes('AS referenced')) {
          return { rows: [{ referenced: true }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      await expect(moduleService.deleteModule(1, { id: 1, roleCode: 'ADMIN' })).rejects.toThrow(
        ConflictError
      );
      await expect(
        moduleActionService.deleteModuleAction(10, { id: 1, roleCode: 'ADMIN' })
      ).rejects.toThrow(ConflictError);

      expect(client.release).toHaveBeenCalled();
    });
  });

  describe('Role Permissions & User Permission Overrides', () => {
    it('should validate duplicate action_ids cleanly in Zod schemas', () => {
      const dupRole = bulkRolePermissionSchema.safeParse({
        role_id: 3,
        permissions: [
          { action_id: 10, is_allowed: true },
          { action_id: 10, is_allowed: false },
        ],
      });
      expect(dupRole.success).toBe(false);

      const validUser = bulkUserPermissionSchema.safeParse({
        user_id: 8,
        permissions: [
          { action_id: 10, is_allowed: true },
          { action_id: 11, is_allowed: null },
        ],
      });
      expect(validUser.success).toBe(true);
    });

    it('should protect system roles, enforce company boundaries, and bulk upsert role permissions', async () => {
      let targetRoleRow = {
        id: 2,
        company_id: null,
        role_code: 'ADMIN',
        role_name: 'Admin',
        is_system_role: true,
      };
      const queries = [];

      const { pool, client } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        queries.push({ s, params });
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM roles WHERE id = $1')) {
          return { rows: [targetRoleRow], rowCount: 1 };
        }
        if (s.includes('WHERE ma.id = ANY($1::bigint[])')) {
          return {
            rows: [
              { id: 10, is_active: true, module_is_active: true },
              { id: 11, is_active: true, module_is_active: true },
            ],
            rowCount: 2,
          };
        }
        if (s.includes('INSERT INTO role_permissions')) {
          return { rows: [{ id: 100 }, { id: 101 }], rowCount: 2 };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      // System ADMIN role cannot be modified
      await expect(
        rolePermissionService.bulkUpsertRolePermissions(
          { role_id: 2, permissions: [{ action_id: 10, is_allowed: true }] },
          { id: 1, roleCode: 'SUPERADMIN' }
        )
      ).rejects.toThrow(ForbiddenError);

      // Cross-company role rejected for Company 1 Admin
      targetRoleRow = {
        id: 5,
        company_id: 99,
        role_code: 'CASHIER',
        role_name: 'Cashier',
        is_system_role: false,
      };
      await expect(
        rolePermissionService.bulkUpsertRolePermissions(
          { role_id: 5, permissions: [{ action_id: 10, is_allowed: true }] },
          { id: 2, company_id: 1, roleCode: 'ADMIN' }
        )
      ).rejects.toThrow(ForbiddenError);

      // Own-company role succeeds transactionally
      targetRoleRow = {
        id: 3,
        company_id: 1,
        role_code: 'CASHIER',
        role_name: 'Cashier',
        is_system_role: false,
      };
      const res = await rolePermissionService.bulkUpsertRolePermissions(
        {
          role_id: 3,
          permissions: [
            { action_id: 10, is_allowed: true },
            { action_id: 11, is_allowed: false },
          ],
        },
        { id: 2, company_id: 1, roleCode: 'ADMIN' }
      );
      expect(res).toEqual({ role_id: 3, updated_count: 2 });
      expect(recordAuditLogMock).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalled();
    });

    it('should resolve effective /me permissions & tree and support clearing overrides via null', async () => {
      const queries = [];
      const { pool, client } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        queries.push({ s, params });
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM users u')) {
          const uid = Number(params[0]);
          return {
            rows: [
              {
                id: uid,
                company_id: 1,
                branch_id: 1,
                role_id: 3,
                username: 'cashier1',
                status: 'active',
                role_code: 'CASHIER',
                role_name: 'Cashier',
                is_system_role: false,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM companies')) {
          return { rows: [{ id: 1 }], rowCount: 1 };
        }
        if (s.includes('WHERE ma.id = ANY($1::bigint[])')) {
          return {
            rows: [
              { id: 10, is_active: true, module_is_active: true },
              { id: 11, is_active: true, module_is_active: true },
            ],
            rowCount: 2,
          };
        }
        if (s.includes('DELETE FROM user_permissions')) {
          return { rows: [{ id: 500 }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO user_permissions')) {
          return { rows: [{ id: 501 }], rowCount: 1 };
        }
        if (s.includes('FROM modules m') && s.includes('LEFT JOIN user_permissions up')) {
          return {
            rows: [
              {
                module_id: 1,
                module_name: 'Dashboard',
                module_code: 'DASHBOARD',
                parent_id: null,
                sort_order: 10,
                module_is_active: true,
                action_id: 10,
                action_code: 'VIEW',
                action_name: 'View',
                role_allowed_raw: true,
                user_override_raw: null,
                is_allowed: true,
                source: 'role',
              },
              {
                module_id: 2,
                module_name: 'Products',
                module_code: 'PRODUCTS',
                parent_id: null,
                sort_order: 30,
                module_is_active: true,
                action_id: 11,
                action_code: 'DELETE',
                action_name: 'Delete',
                role_allowed_raw: true,
                user_override_raw: false,
                is_allowed: false,
                source: 'user_override',
              },
            ],
            rowCount: 2,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      // Non-admin can fetch own /me summary & tree
      const meSummary = await userPermissionService.getMyPermissions({
        id: 5,
        company_id: 1,
        roleId: 3,
        roleCode: 'CASHIER',
      });
      expect(meSummary.allowed_codes).toEqual(['DASHBOARD:VIEW']);
      expect(meSummary.permissions_map).toEqual({
        DASHBOARD: { VIEW: true },
        PRODUCTS: { DELETE: false },
      });

      const meTree = await userPermissionService.getMyPermissionsTree({
        id: 5,
        company_id: 1,
        roleId: 3,
        roleCode: 'CASHIER',
      });
      expect(meTree.user.override_count).toBe(1);
      expect(meTree.tree[0].has_any_allowed).toBe(true);
      expect(meTree.tree[1].has_any_allowed).toBe(false);

      // Non-admin cannot read another user's permissions
      await expect(
        userPermissionService.getUserPermissions(99, {}, { id: 5, roleCode: 'CASHIER' })
      ).rejects.toThrow(ForbiddenError);

      // Admin can upsert mixed override + null clear
      const upsertRes = await userPermissionService.bulkUpsertUserPermissions(
        {
          user_id: 5,
          permissions: [
            { action_id: 10, is_allowed: null },
            { action_id: 11, is_allowed: false },
          ],
        },
        { id: 2, company_id: 1, roleCode: 'ADMIN' }
      );
      expect(upsertRes).toEqual({
        user_id: 5,
        company_id: 1,
        upserted_count: 1,
        cleared_overrides_count: 1,
      });
      expect(client.release).toHaveBeenCalled();
    });
  });

  describe('Route Ordering, API Detector, Postman Parity & Seeder', () => {
    it('should register static routes before parameterized routes across all permission routers', () => {
      const checkOrder = (router, expectedStatic, paramRoute = '/:id') => {
        const paths = router.stack.filter((l) => l.route).map((l) => l.route.path);
        const idIdx = paths.indexOf(paramRoute);
        expect(idIdx).toBeGreaterThan(-1);
        for (const p of expectedStatic) {
          expect(paths.indexOf(p)).toBeGreaterThan(-1);
          expect(paths.indexOf(p)).toBeLessThan(idIdx);
        }
      };

      checkOrder(moduleRoutes, ['/all', '/tree', '/stats', '/check-code', '/seed-defaults']);
      checkOrder(moduleActionRoutes, [
        '/all',
        '/tree',
        '/flat',
        '/stats',
        '/module/:moduleId',
        '/bulk',
      ]);
      checkOrder(
        rolePermissionRoutes,
        ['/stats', '/bulk', '/copy', '/role/:roleId/apply-preset', '/role/:roleId/tree'],
        '/role/:roleId'
      );
      checkOrder(
        userPermissionRoutes,
        ['/me', '/me/tree', '/stats', '/bulk', '/user/:userId/tree'],
        '/user/:userId'
      );
      expect(permissionsRoutes).toBeDefined();
    });

    it('should detect all permission module URLs and maintain 1:1 Postman route parity', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/modules' }).module).toBe(
        'MODULES_MASTER'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/module-actions' }).module).toBe(
        'MODULES_MASTER'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/modules-actions' }).module).toBe(
        'MODULES_MASTER'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/role-permissions' }).module
      ).toBe('ROLE_PERMISSIONS');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/user-permissions/me' }).module
      ).toBe('USER_PERMISSIONS');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/permissions/me' }).module).toBe(
        'PERMISSIONS'
      );

      const postmanPath = path.resolve(
        'src/modules/permissions/postman/permissions.postman_collection.json'
      );
      const collection = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));

      const postmanRequests = new Set();
      const walk = (items = []) => {
        for (const entry of items) {
          if (Array.isArray(entry.item)) {
            walk(entry.item);
          } else if (entry.request) {
            const rawUrl = entry.request.url?.raw || '';
            const cleaned = rawUrl
              .replace('{{base_url}}', '')
              .split('?')[0]
              .replace(/\{\{[^}]+\}\}/g, ':param');
            postmanRequests.add(`${entry.request.method.toUpperCase()} ${cleaned}`);
          }
        }
      };
      walk(collection.item);

      const routerMounts = [
        ['/api/modules', moduleRoutes],
        ['/api/module-actions', moduleActionRoutes],
        ['/api/role-permissions', rolePermissionRoutes],
        ['/api/user-permissions', userPermissionRoutes],
      ];

      const missing = [];
      for (const [mountPrefix, router] of routerMounts) {
        for (const layer of router.stack) {
          if (!layer.route) continue;
          const normalizedRoute = `${mountPrefix}${layer.route.path === '/' ? '' : layer.route.path}`
            .replace(/\/:[A-Za-z0-9_]+/g, '/:param');
          for (const method of Object.keys(layer.route.methods)) {
            const key = `${method.toUpperCase()} ${normalizedRoute}`;
            if (!postmanRequests.has(key)) missing.push(key);
          }
        }
      }

      expect(missing).toEqual([]);
    });

    it('should seed full ERP modules, actions, company operational roles, and role permissions transactionally', async () => {
      let modIdSeq = 0;
      let actionIdSeq = 0;
      let roleIdSeq = 10;
      const queries = [];

      const { pool, client } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('INSERT INTO modules')) {
          modIdSeq += 1;
          return { rows: [{ id: modIdSeq }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO module_actions')) {
          actionIdSeq += 1;
          return { rows: [{ id: actionIdSeq }], rowCount: 1 };
        }
        if (s.includes('FROM companies')) {
          return { rows: [{ id: 1 }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO roles')) {
          roleIdSeq += 1;
          return { rows: [{ id: roleIdSeq }], rowCount: 1 };
        }
        if (s.includes('FROM roles')) {
          return {
            rows: [
              { id: 1, company_id: null, role_code: 'SUPERADMIN', is_system_role: true },
              { id: 2, company_id: null, role_code: 'ADMIN', is_system_role: true },
              { id: 12, company_id: 1, role_code: 'CASHIER', is_system_role: false },
            ],
            rowCount: 3,
          };
        }
        if (s.includes('INSERT INTO role_permissions')) {
          const actionCount = Array.isArray(params?.[1]) ? params[1].length : 0;
          return { rows: [], rowCount: actionCount };
        }
        return { rows: [], rowCount: 0 };
      });

      const stats = await seedPermissions({ companyId: 1, pool });
      expect(stats.totalModulesSeeded).toBeGreaterThan(50);
      expect(stats.totalActionsSeeded).toBeGreaterThan(150);
      expect(stats.totalCompanyRolesSeeded).toBe(5);
      expect(stats.totalRolePermissionsSeeded).toBeGreaterThan(200);
      expect(queries).toContain('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(1);

      const failQueries = [];
      const failRelease = jest.fn();
      const failQuery = jest.fn(async (sql) => {
        const s = String(sql).trim();
        failQueries.push(s);
        if (s === 'BEGIN' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('INSERT INTO modules')) throw new Error('simulated seeder failure');
        return { rows: [], rowCount: 0 };
      });

      await expect(
        seedPermissions({
          companyId: 1,
          pool: { connect: async () => ({ query: failQuery, release: failRelease }) },
        })
      ).rejects.toThrow('simulated seeder failure');
      expect(failQueries).toContain('ROLLBACK');
      expect(failRelease).toHaveBeenCalledTimes(1);
    });
  });
});
