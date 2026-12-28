import { getDatabasePool } from '../database/connection.js';
import UnauthorizedError from '../shared/errors/UnauthorizedError.js';
import ForbiddenError from '../shared/errors/ForbiddenError.js';
import { isAdminUser } from '../modules/permissions/shared/permission.utils.js';

const queryEffectivePermission = async (pool, { roleId, userId, companyId, moduleCode, actionCode }) => {
  const res = await pool.query(
    `
      SELECT
        COALESCE(up.is_allowed, rp.is_allowed, FALSE) AS is_allowed
      FROM modules m
      INNER JOIN module_actions ma
        ON ma.module_id = m.id
       AND ma.is_active = TRUE
      LEFT JOIN role_permissions rp
        ON rp.action_id = ma.id
       AND rp.role_id = $1
      LEFT JOIN user_permissions up
        ON up.action_id = ma.id
       AND up.user_id = $2
       AND ($3::bigint IS NULL OR up.company_id = $3)
      WHERE UPPER(m.code) = UPPER($4)
        AND UPPER(ma.action_code) = UPPER($5)
        AND m.is_active = TRUE
      LIMIT 1
    `,
    [roleId ?? null, userId, companyId ?? null, moduleCode, actionCode]
  );

  return res.rows.length > 0 && Boolean(res.rows[0].is_allowed);
};

/**
 * Granular RBAC + User Override permission guard middleware.
 * Priority: System Admin/SuperAdmin bypass > user_permissions > role_permissions > deny.
 *
 * @param {string} moduleCode - e.g., 'PRODUCTS', 'POS_TERMINAL', 'EMPLOYEE_ATTENDANCE'
 * @param {string} actionCode - e.g., 'VIEW', 'CREATE', 'EDIT', 'DELETE', 'POST'
 */
export const checkPermission = (moduleCode, actionCode) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return next(new UnauthorizedError('Authentication required'));
      }

      if (isAdminUser(req.user)) {
        return next();
      }

      const userId = Number(req.user.id || req.user.userId);
      const roleId = req.user.roleId ?? req.user.role_id ?? null;
      const companyId = req.user.companyId ?? req.user.company_id ?? null;

      if (!userId || !roleId) {
        return next(new ForbiddenError('User session lacks valid role identification'));
      }

      const pool = getDatabasePool();
      if (!pool) {
        return next(new Error('Database pool has not been initialized'));
      }

      const allowed = await queryEffectivePermission(pool, {
        roleId,
        userId,
        companyId,
        moduleCode,
        actionCode,
      });

      if (!allowed) {
        return next(
          new ForbiddenError(
            `Access denied. Missing required permission (${String(moduleCode).toUpperCase()}:${String(actionCode).toUpperCase()}).`
          )
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

/**
 * Allow access if the user holds at least one of the specified [moduleCode, actionCode] pairs.
 */
export const checkAnyPermission = (checks = []) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return next(new UnauthorizedError('Authentication required'));
      }
      if (isAdminUser(req.user) || checks.length === 0) {
        return next();
      }

      const userId = Number(req.user.id || req.user.userId);
      const roleId = req.user.roleId ?? req.user.role_id ?? null;
      const companyId = req.user.companyId ?? req.user.company_id ?? null;

      if (!userId || !roleId) {
        return next(new ForbiddenError('User session lacks valid role identification'));
      }

      const pool = getDatabasePool();
      if (!pool) {
        return next(new Error('Database pool has not been initialized'));
      }

      for (const [moduleCode, actionCode] of checks) {
        const allowed = await queryEffectivePermission(pool, {
          roleId,
          userId,
          companyId,
          moduleCode,
          actionCode,
        });
        if (allowed) return next();
      }

      const labels = checks.map(([m, a]) => `${String(m).toUpperCase()}:${String(a).toUpperCase()}`);
      return next(
        new ForbiddenError(`Access denied. Requires one of: ${labels.join(', ')}.`)
      );
    } catch (error) {
      return next(error);
    }
  };
};

export default {
  checkPermission,
  checkAnyPermission,
};
