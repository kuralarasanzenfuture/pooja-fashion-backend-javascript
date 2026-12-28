import { Router } from 'express';
import { getAll, getById, getByEntity } from './auditLog.controller.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { verifyToken, requireRoles } from '../../middlewares/auth.middleware.js';
import {
  getAuditLogsQuerySchema,
  auditLogIdParamSchema,
  entityAuditParamsSchema,
} from './auditLog.validation.js';

const router = Router();
const auditAdminGuard = requireRoles('admin', 'superadmin', 'company_admin');

// Prevent HTTP 304/stale browser caching for live audit queries
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// GET /api/audit-logs - List audit logs with pagination and filters
router.get('/', verifyToken, auditAdminGuard, validate(getAuditLogsQuerySchema, 'query'), getAll);

// GET /api/audit-logs/entity/:entityType/:entityId - Get audit trail for a specific entity
router.get(
  '/entity/:entityType/:entityId',
  verifyToken,
  auditAdminGuard,
  validate(entityAuditParamsSchema, 'params'),
  getByEntity
);

// GET /api/audit-logs/:id - Get specific audit log by ID with field-level changes
router.get('/:id', verifyToken, auditAdminGuard, validate(auditLogIdParamSchema, 'params'), getById);

export default router;

