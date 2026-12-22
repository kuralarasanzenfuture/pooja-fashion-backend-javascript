import fs from 'fs';
import path from 'path';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';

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

const { default: env } = await import('../../src/config/env.js');
const { verifyToken } = await import('../../src/middlewares/auth.middleware.js');
const { errorHandler } = await import('../../src/middlewares/error.middleware.js');
const { detectApiContext } = await import('../../src/shared/utils/logger/apiDetector.js');
const { default: ConflictError } = await import('../../src/shared/errors/ConflictError.js');
const { default: ForbiddenError } = await import('../../src/shared/errors/ForbiddenError.js');
const { default: NotFoundError } = await import('../../src/shared/errors/NotFoundError.js');

const {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  verifyDepartmentInCompany,
  encryptSensitiveValue,
  decryptSensitiveValue,
  extractLast4Digits,
  maskSensitiveNumber,
  combineDateAndTimeInZone,
  computeAttendanceMetrics,
} = await import('../../src/modules/employeeManagement/shared/employeeManagement.utils.js');

const { DEFAULT_DEPARTMENTS } = await import(
  '../../src/modules/employeeManagement/departments/department.types.js'
);
const { toDepartmentDTO } = await import(
  '../../src/modules/employeeManagement/departments/department.mapper.js'
);
const {
  createDepartmentSchema,
  updateDepartmentSchema,
  updateDepartmentStatusSchema,
  getDepartmentsQuerySchema,
} = await import('../../src/modules/employeeManagement/departments/department.validation.js');
const departmentService = await import(
  '../../src/modules/employeeManagement/departments/department.service.js'
);
const departmentController = await import(
  '../../src/modules/employeeManagement/departments/department.controller.js'
);
const { default: departmentRoutes } = await import(
  '../../src/modules/employeeManagement/departments/department.routes.js'
);

const { DEFAULT_DESIGNATIONS } = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.types.js'
);
const { toEmployeeDesignationDTO } = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.mapper.js'
);
const {
  createDesignationSchema,
  updateDesignationSchema,
  updateDesignationStatusSchema,
  getDesignationsQuerySchema,
} = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.validation.js'
);
const designationService = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.service.js'
);
const designationController = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.controller.js'
);
const { default: employeeDesignationRoutes } = await import(
  '../../src/modules/employeeManagement/employeeDesignations/employeeDesignation.routes.js'
);
const {
  default: employeeManagementRoutes,
  employeeRoutes,
  employeeBranchAssignmentRoutes,
  employeeEmergencyContactRoutes,
  employeeBankAccountRoutes,
  employeeDocumentRoutes,
  employeeShiftRoutes,
  employeeSalaryHistoryRoutes,
  employeeShiftAssignmentRoutes,
  employeeAttendanceRoutes,
  employeeAttendanceLogRoutes,
} = await import('../../src/modules/employeeManagement/employeeManagement.routes.js');
const { seedEmployeeManagement } = await import(
  '../../src/database/seeders/employeeManagement.seeder.js'
);

const { toEmployeeDTO } = await import(
  '../../src/modules/employeeManagement/employees/employee.mapper.js'
);
const {
  createEmployeeSchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} = await import('../../src/modules/employeeManagement/employees/employee.validation.js');
const employeeService = await import(
  '../../src/modules/employeeManagement/employees/employee.service.js'
);

const { toBranchAssignmentDTO } = await import(
  '../../src/modules/employeeManagement/employeeBranchAssignments/employeeBranchAssignment.mapper.js'
);
const { createBranchAssignmentSchema } = await import(
  '../../src/modules/employeeManagement/employeeBranchAssignments/employeeBranchAssignment.validation.js'
);
const branchAssignmentService = await import(
  '../../src/modules/employeeManagement/employeeBranchAssignments/employeeBranchAssignment.service.js'
);

const { toEmergencyContactDTO } = await import(
  '../../src/modules/employeeManagement/employeeEmergencyContacts/employeeEmergencyContact.mapper.js'
);
const { createEmergencyContactSchema } = await import(
  '../../src/modules/employeeManagement/employeeEmergencyContacts/employeeEmergencyContact.validation.js'
);

const { toEmployeeBankAccountDTO } = await import(
  '../../src/modules/employeeManagement/employeeBankAccounts/employeeBankAccount.mapper.js'
);
const { createEmployeeBankAccountSchema } = await import(
  '../../src/modules/employeeManagement/employeeBankAccounts/employeeBankAccount.validation.js'
);
const employeeBankService = await import(
  '../../src/modules/employeeManagement/employeeBankAccounts/employeeBankAccount.service.js'
);

const {
  EMPLOYEE_DOCUMENT_TYPES,
  EMPLOYEE_DOCUMENT_TYPE_CATALOG,
} = await import(
  '../../src/modules/employeeManagement/employeeDocuments/employeeDocument.types.js'
);
const { toEmployeeDocumentDTO } = await import(
  '../../src/modules/employeeManagement/employeeDocuments/employeeDocument.mapper.js'
);
const {
  createEmployeeDocumentSchema,
  verifyEmployeeDocumentSchema,
} = await import(
  '../../src/modules/employeeManagement/employeeDocuments/employeeDocument.validation.js'
);
const employeeDocumentService = await import(
  '../../src/modules/employeeManagement/employeeDocuments/employeeDocument.service.js'
);

const { DEFAULT_SHIFTS } = await import(
  '../../src/modules/employeeManagement/employeeShifts/employeeShift.types.js'
);
const { toEmployeeShiftDTO } = await import(
  '../../src/modules/employeeManagement/employeeShifts/employeeShift.mapper.js'
);
const { createShiftSchema } = await import(
  '../../src/modules/employeeManagement/employeeShifts/employeeShift.validation.js'
);
const shiftService = await import(
  '../../src/modules/employeeManagement/employeeShifts/employeeShift.service.js'
);

const { toSalaryHistoryDTO } = await import(
  '../../src/modules/employeeManagement/employeeSalaryHistory/employeeSalaryHistory.mapper.js'
);
const { createSalaryHistorySchema } = await import(
  '../../src/modules/employeeManagement/employeeSalaryHistory/employeeSalaryHistory.validation.js'
);
const salaryHistoryService = await import(
  '../../src/modules/employeeManagement/employeeSalaryHistory/employeeSalaryHistory.service.js'
);

const { toShiftAssignmentDTO } = await import(
  '../../src/modules/employeeManagement/employeeShiftAssignments/employeeShiftAssignment.mapper.js'
);
const { createShiftAssignmentSchema } = await import(
  '../../src/modules/employeeManagement/employeeShiftAssignments/employeeShiftAssignment.validation.js'
);
const shiftAssignmentService = await import(
  '../../src/modules/employeeManagement/employeeShiftAssignments/employeeShiftAssignment.service.js'
);

const { toAttendanceDTO } = await import(
  '../../src/modules/employeeManagement/employeeAttendance/employeeAttendance.mapper.js'
);
const {
  createAttendanceSchema,
  manualLeaveHolidaySchema,
} = await import(
  '../../src/modules/employeeManagement/employeeAttendance/employeeAttendance.validation.js'
);
const attendanceService = await import(
  '../../src/modules/employeeManagement/employeeAttendance/employeeAttendance.service.js'
);

const { toAttendanceLogDTO } = await import(
  '../../src/modules/employeeManagement/employeeAttendanceLogs/employeeAttendanceLog.mapper.js'
);
const {
  createAttendanceLogSchema,
} = await import(
  '../../src/modules/employeeManagement/employeeAttendanceLogs/employeeAttendanceLog.validation.js'
);
const attendanceLogService = await import(
  '../../src/modules/employeeManagement/employeeAttendanceLogs/employeeAttendanceLog.service.js'
);

const buildMockPool = (handler) => {
  const client = {
    query: jest.fn(handler),
    release: jest.fn(),
  };
  return {
    client,
    pool: {
      connect: jest.fn(async () => client),
      query: jest.fn(handler),
    },
  };
};

describe('Employee Management (Departments & Employee Designations) Module Tests', () => {
  beforeEach(() => {
    activeMockPool = null;
    recordAuditLogMock.mockClear();
  });

  describe('Default Seed Definitions & Multi-Tenancy Utilities', () => {
    it('should define the exact 5 default departments matching the master specification', () => {
      expect(DEFAULT_DEPARTMENTS).toHaveLength(5);
      expect(
        DEFAULT_DEPARTMENTS.map((d) => ({
          code: d.department_code,
          name: d.department_name,
          is_active: d.is_active,
        }))
      ).toEqual([
        { code: 'SALES', name: 'Sales', is_active: true },
        { code: 'BILLING', name: 'Billing', is_active: true },
        { code: 'INVENTORY', name: 'Inventory', is_active: true },
        { code: 'ACCOUNTS', name: 'Accounts', is_active: true },
        { code: 'ADMIN', name: 'Administration', is_active: true },
      ]);
    });

    it('should define the exact 6 default designations mapped to their departments', () => {
      expect(DEFAULT_DESIGNATIONS).toHaveLength(6);
      expect(
        DEFAULT_DESIGNATIONS.map((d) => ({
          code: d.designation_code,
          name: d.designation_name,
          department_code: d.department_code,
          is_active: d.is_active,
        }))
      ).toEqual([
        { code: 'MANAGER', name: 'Store Manager', department_code: 'ADMIN', is_active: true },
        { code: 'CASHIER', name: 'Cashier', department_code: 'BILLING', is_active: true },
        { code: 'SALES-EXEC', name: 'Sales Executive', department_code: 'SALES', is_active: true },
        { code: 'STORE-KEEPER', name: 'Store Keeper', department_code: 'INVENTORY', is_active: true },
        { code: 'ACCOUNTANT', name: 'Accountant', department_code: 'ACCOUNTS', is_active: true },
        { code: 'SUPERVISOR', name: 'Sales Supervisor', department_code: 'SALES', is_active: true },
      ]);
    });

    it('should enforce company tenant isolation via resolveEffectiveCompanyId and assertTenantAccess', () => {
      const companyAdmin = { id: 2, role: 'ADMIN', company_id: 1 };
      const superAdmin = { id: 1, role: 'SUPERADMIN', company_id: null };

      expect(resolveEffectiveCompanyId(companyAdmin, null)).toBe(1);
      expect(resolveEffectiveCompanyId(companyAdmin, 1)).toBe(1);
      expect(() => resolveEffectiveCompanyId(companyAdmin, 99)).toThrow(ForbiddenError);
      expect(resolveEffectiveCompanyId(superAdmin, 7)).toBe(7);

      expect(() => assertTenantAccess(companyAdmin, 1)).not.toThrow();
      expect(() => assertTenantAccess(companyAdmin, 99)).toThrow(ForbiddenError);
      expect(() => assertTenantAccess(superAdmin, 99)).not.toThrow();
    });

    it('should verify department ownership within company via verifyDepartmentInCompany', async () => {
      const db = {
        query: jest.fn(async (_sql, [deptId]) => {
          if (Number(deptId) === 999) return { rows: [], rowCount: 0 };
          if (Number(deptId) === 2) {
            return {
              rows: [
                {
                  id: 2,
                  company_id: 2,
                  department_code: 'BILLING',
                  department_name: 'Billing',
                  is_active: true,
                },
              ],
              rowCount: 1,
            };
          }
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                department_code: 'SALES',
                department_name: 'Sales',
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }),
      };

      const validDept = await verifyDepartmentInCompany(db, 1, 1);
      expect(validDept.department_code).toBe('SALES');

      await expect(verifyDepartmentInCompany(db, 999, 1)).rejects.toThrow(NotFoundError);
      await expect(verifyDepartmentInCompany(db, 2, 1)).rejects.toThrow();
    });
  });

  describe('DTO Mappers & Zod Validation Schemas', () => {
    it('should format department DTO rows with string IDs, Active/Inactive status, and counts', () => {
      const activeDto = toDepartmentDTO({
        id: 1,
        company_id: 1,
        company_name: 'Pooja Fashion',
        department_code: 'SALES',
        department_name: 'Sales',
        description: 'Retail floor sales',
        is_active: true,
        designations_count: 2,
        employees_count: 5,
        created_at: new Date('2026-12-01T10:00:00Z'),
        updated_at: new Date('2026-12-01T10:00:00Z'),
      });

      expect(activeDto).toMatchObject({
        id: '1',
        company_id: '1',
        department_code: 'SALES',
        department_name: 'Sales',
        status: 'Active',
        is_active: true,
        designations_count: 2,
        employees_count: 5,
      });

      const inactiveDto = toDepartmentDTO({
        id: 2,
        company_id: 1,
        department_code: 'TEMP',
        department_name: 'Temporary',
        is_active: false,
      });
      expect(inactiveDto.status).toBe('Inactive');
      expect(toDepartmentDTO(null)).toBeNull();
    });

    it('should format employee designation DTO rows with linked department info', () => {
      const dto = toEmployeeDesignationDTO({
        id: 3,
        company_id: 1,
        company_name: 'Pooja Fashion',
        department_id: 1,
        department_code: 'SALES',
        department_name: 'Sales',
        designation_code: 'SALES-EXEC',
        designation_name: 'Sales Executive',
        description: 'Assists shoppers',
        is_active: true,
        employees_count: 4,
        created_at: new Date('2026-12-01T10:00:00Z'),
        updated_at: new Date('2026-12-01T10:00:00Z'),
      });

      expect(dto).toMatchObject({
        id: '3',
        company_id: '1',
        department_id: '1',
        department_code: 'SALES',
        department_name: 'Sales',
        designation_code: 'SALES-EXEC',
        designation_name: 'Sales Executive',
        status: 'Active',
        is_active: true,
        employees_count: 4,
      });

      const unlinked = toEmployeeDesignationDTO({
        id: 4,
        company_id: 1,
        department_id: null,
        designation_code: 'TRAINEE',
        designation_name: 'Trainee',
        is_active: false,
      });
      expect(unlinked.department_id).toBeNull();
      expect(unlinked.status).toBe('Inactive');
      expect(toEmployeeDesignationDTO(null)).toBeNull();
    });

    it('should validate department & designation schemas and reject invalid inputs', () => {
      expect(
        createDepartmentSchema.safeParse({
          department_code: 'TAILORING',
          department_name: 'Tailoring & Alterations',
        }).success
      ).toBe(true);
      expect(createDepartmentSchema.safeParse({ department_name: '' }).success).toBe(false);
      expect(updateDepartmentSchema.safeParse({}).success).toBe(false);
      expect(updateDepartmentStatusSchema.safeParse({ is_active: true }).success).toBe(true);
      expect(getDepartmentsQuerySchema.safeParse({ page: '1', limit: '20', search: '' }).success).toBe(true);

      expect(
        createDesignationSchema.safeParse({
          designation_code: 'TAILOR',
          designation_name: 'Master Tailor',
          department_id: 1,
        }).success
      ).toBe(true);
      expect(
        createDesignationSchema.safeParse({
          designation_name: 'Freelance Stylist',
          department_id: null,
        }).success
      ).toBe(true);
      expect(createDesignationSchema.safeParse({ designation_name: '' }).success).toBe(false);
      expect(updateDesignationSchema.safeParse({}).success).toBe(false);
      expect(updateDesignationStatusSchema.safeParse({ is_active: false }).success).toBe(true);
      expect(
        getDesignationsQuerySchema.safeParse({ page: '1', limit: '25', department_id: '1' }).success
      ).toBe(true);
    });
  });

  describe('Service Transactions, Cross-Company Rejection & Conflict Guards', () => {
    it('should create department cleanly with auto-generated code and audit log', async () => {
      const queries = [];
      const { client, pool } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('INSERT INTO departments')) return { rows: [{ id: 6 }], rowCount: 1 };
        if (s.includes('FROM departments d')) {
          return {
            rows: [
              {
                id: 6,
                company_id: 1,
                company_name: 'Pooja Fashion',
                department_code: 'DEPT-001',
                department_name: params ? 'Logistics' : 'Logistics',
                description: 'Delivery team',
                is_active: true,
                designations_count: 0,
                employees_count: 0,
                created_at: new Date(),
                updated_at: new Date(),
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      const created = await departmentService.createDepartment(
        { department_name: 'Logistics', description: 'Delivery team' },
        { id: 2, userId: 2, company_id: 1, role: 'ADMIN' }
      );

      expect(created.id).toBe('6');
      expect(created.department_code).toBe('DEPT-001');
      expect(queries).toContain('BEGIN');
      expect(queries).toContain('COMMIT');
      expect(recordAuditLogMock).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('should reject cross-company department_id when creating designation and rollback', async () => {
      const queries = [];
      const { client, pool } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('FROM departments WHERE id = $1')) {
          return {
            rows: [{ id: 99, company_id: 2, department_code: 'SALES', department_name: 'Sales', is_active: true }],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      await expect(
        designationService.createDesignation(
          { designation_code: 'TESTER', designation_name: 'Tester', department_id: 99 },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow();

      expect(queries).toContain('ROLLBACK');
      expect(queries).not.toContain('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('should throw ConflictError on deleteDepartment when referenced and delete when unreferenced', async () => {
      let isReferenced = true;
      const queries = [];
      const { client, pool } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM departments d')) {
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                company_name: 'Pooja Fashion',
                department_code: 'SALES',
                department_name: 'Sales',
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('AS referenced')) return { rows: [{ referenced: isReferenced }], rowCount: 1 };
        if (s.startsWith('DELETE FROM departments')) return { rows: [{ id: 1 }], rowCount: 1 };
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      await expect(
        departmentService.deleteDepartment(1, { id: 2, company_id: 1, role: 'ADMIN' })
      ).rejects.toThrow(ConflictError);
      expect(queries).toContain('ROLLBACK');

      isReferenced = false;
      queries.length = 0;
      const deleted = await departmentService.deleteDepartment(1, { id: 2, company_id: 1, role: 'ADMIN' });
      expect(deleted).toBe(true);
      expect(queries).toContain('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(2);
    });

    it('should throw ConflictError on deleteDesignation when assigned to employees', async () => {
      let isReferenced = true;
      const queries = [];
      const { client, pool } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM employee_designations ed')) {
          return {
            rows: [
              {
                id: 2,
                company_id: 1,
                company_name: 'Pooja Fashion',
                department_id: 2,
                department_code: 'BILLING',
                department_name: 'Billing',
                designation_code: 'CASHIER',
                designation_name: 'Cashier',
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('AS referenced')) return { rows: [{ referenced: isReferenced }], rowCount: 1 };
        if (s.startsWith('DELETE FROM employee_designations')) return { rows: [{ id: 2 }], rowCount: 1 };
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      await expect(
        designationService.deleteDesignation(2, { id: 2, company_id: 1, role: 'ADMIN' })
      ).rejects.toThrow(ConflictError);
      expect(queries).toContain('ROLLBACK');

      isReferenced = false;
      queries.length = 0;
      const deleted = await designationService.deleteDesignation(2, { id: 2, company_id: 1, role: 'ADMIN' });
      expect(deleted).toBe(true);
      expect(queries).toContain('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(2);
    });
  });

  describe('Auth Guard, Route Ordering, API Detector, Postman Parity & Seeder', () => {
    it('should enforce 401 unauthenticated and 403 cross-company access on controllers', async () => {
      const createMockRes = () => {
        const res = {
          statusCode: 200,
          body: null,
          status: jest.fn((code) => {
            res.statusCode = code;
            return res;
          }),
          json: jest.fn((payload) => {
            res.body = payload;
            return res;
          }),
        };
        return res;
      };

      const unauthReq = { headers: {}, cookies: {}, method: 'GET', originalUrl: '/api/departments' };
      const unauthRes = createMockRes();
      await verifyToken(unauthReq, unauthRes, (err) => {
        if (err) errorHandler(err, unauthReq, unauthRes, () => {});
      });
      expect(unauthRes.statusCode).toBe(401);

      const secret = env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET || 'local-dev-access-secret';
      const token = jwt.sign({ id: 2, userId: 2, company_id: 1, role: 'ADMIN' }, secret);

      const crossReq = {
        headers: { authorization: `Bearer ${token}` },
        cookies: {},
        method: 'GET',
        originalUrl: '/api/employee-designations?company_id=99',
        query: { company_id: '99' },
      };
      const crossRes = createMockRes();
      await verifyToken(crossReq, crossRes, () => {});
      await designationController.getAll(crossReq, crossRes, (err) => {
        if (err) errorHandler(err, crossReq, crossRes, () => {});
      });
      expect(crossRes.statusCode).toBe(403);
      expect(typeof departmentController.getAll).toBe('function');
    });

    it('should register static routes before parameterized :id routes across all 12 routers', () => {
      const checkOrder = (router, expectedStatic) => {
        const paths = router.stack.filter((l) => l.route).map((l) => l.route.path);
        const idIdx = paths.indexOf('/:id');
        expect(idIdx).toBeGreaterThan(-1);
        for (const p of expectedStatic) {
          expect(paths.indexOf(p)).toBeGreaterThan(-1);
          expect(paths.indexOf(p)).toBeLessThan(idIdx);
        }
      };

      checkOrder(departmentRoutes, ['/all', '/stats', '/seed-defaults']);
      checkOrder(employeeDesignationRoutes, [
        '/all',
        '/stats',
        '/seed-defaults',
        '/department/:departmentId',
      ]);
      checkOrder(employeeRoutes, [
        '/all',
        '/stats',
        '/check-code',
        '/code/:companyId/:employeeCode',
      ]);
      checkOrder(employeeBranchAssignmentRoutes, ['/all', '/employee/:employeeId']);
      checkOrder(employeeEmergencyContactRoutes, ['/all', '/employee/:employeeId']);
      checkOrder(employeeBankAccountRoutes, ['/all', '/employee/:employeeId']);
      checkOrder(employeeDocumentRoutes, ['/types', '/all', '/employee/:employeeId']);
      checkOrder(employeeShiftRoutes, ['/all', '/stats', '/seed-defaults']);
      checkOrder(employeeSalaryHistoryRoutes, [
        '/all',
        '/stats',
        '/employee/:employeeId/current',
        '/employee/:employeeId',
      ]);
      checkOrder(employeeShiftAssignmentRoutes, [
        '/all',
        '/stats',
        '/employee/:employeeId',
        '/shift/:shiftId',
      ]);
      checkOrder(employeeAttendanceRoutes, [
        '/all',
        '/stats',
        '/daily',
        '/employee/:employeeId',
        '/bulk',
        '/manual-entry',
      ]);
      checkOrder(employeeAttendanceLogRoutes, [
        '/all',
        '/stats',
        '/employee/:employeeId',
        '/punch',
        '/sync',
      ]);
      expect(employeeManagementRoutes).toBeDefined();
    });

    it('should detect all 12 employee management module URLs and maintain 1:1 Postman route parity', () => {
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/departments' }).module).toBe('DEPARTMENT');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/employee-designations' }).module).toBe(
        'EMPLOYEE_DESIGNATION'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/designations' }).module).toBe(
        'EMPLOYEE_DESIGNATION'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/employees' }).module).toBe('EMPLOYEE');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-branch-assignments' }).module
      ).toBe('EMPLOYEE_BRANCH_ASSIGNMENT');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-emergency-contacts' }).module
      ).toBe('EMPLOYEE_EMERGENCY_CONTACT');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-bank-accounts' }).module
      ).toBe('EMPLOYEE_BANK_ACCOUNT');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/employee-documents' }).module).toBe(
        'EMPLOYEE_DOCUMENT'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/employee-shifts' }).module).toBe(
        'EMPLOYEE_SHIFT'
      );
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/shifts' }).module).toBe(
        'EMPLOYEE_SHIFT'
      );
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-salary-history' }).module
      ).toBe('EMPLOYEE_SALARY_HISTORY');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-shift-assignments' }).module
      ).toBe('EMPLOYEE_SHIFT_ASSIGNMENT');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-attendance' }).module
      ).toBe('EMPLOYEE_ATTENDANCE');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/attendance' }).module
      ).toBe('EMPLOYEE_ATTENDANCE');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/employee-attendance-logs' }).module
      ).toBe('EMPLOYEE_ATTENDANCE_LOG');
      expect(
        detectApiContext({ method: 'GET', originalUrl: '/api/attendance-logs' }).module
      ).toBe('EMPLOYEE_ATTENDANCE_LOG');
      expect(detectApiContext({ method: 'GET', originalUrl: '/api/employee-management/departments' }).module).toBe(
        'EMPLOYEE_MANAGEMENT'
      );

      const postmanPath = path.resolve(
        'src/modules/employeeManagement/postman/employee-management.postman_collection.json'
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
        ['/api/departments', departmentRoutes],
        ['/api/employee-designations', employeeDesignationRoutes],
        ['/api/employees', employeeRoutes],
        ['/api/employee-branch-assignments', employeeBranchAssignmentRoutes],
        ['/api/employee-emergency-contacts', employeeEmergencyContactRoutes],
        ['/api/employee-bank-accounts', employeeBankAccountRoutes],
        ['/api/employee-documents', employeeDocumentRoutes],
        ['/api/employee-shifts', employeeShiftRoutes],
        ['/api/employee-salary-history', employeeSalaryHistoryRoutes],
        ['/api/employee-shift-assignments', employeeShiftAssignmentRoutes],
        ['/api/employee-attendance', employeeAttendanceRoutes],
        ['/api/employee-attendance-logs', employeeAttendanceLogRoutes],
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

    it('should seed departments, designations, employees, child records, shifts, salary history and shift assignments transactionally', async () => {
      let deptIdSeq = 0;
      let desigIdSeq = 0;
      let empIdSeq = 2;
      let shiftIdSeq = 0;
      const queryMock = jest.fn(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) {
          return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        }
        if (s.includes('FROM users')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM branches')) return { rows: [{ id: 1, is_main_branch: true }], rowCount: 1 };
        if (s.includes('INSERT INTO departments')) {
          deptIdSeq += 1;
          return { rows: [{ id: deptIdSeq }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO employee_designations')) {
          desigIdSeq += 1;
          return { rows: [{ id: desigIdSeq }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO employees')) {
          empIdSeq += 1;
          return { rows: [{ id: empIdSeq }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO employee_shifts')) {
          shiftIdSeq += 1;
          return { rows: [{ id: shiftIdSeq }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      const releaseMock = jest.fn();

      const stats = await seedEmployeeManagement({
        companyId: 1,
        pool: { connect: async () => ({ query: queryMock, release: releaseMock }) },
      });

      expect(stats).toEqual({
        totalCompanies: 1,
        totalDepartmentsSeeded: 5,
        totalDesignationsSeeded: 6,
        totalEmployeesSeeded: 6,
        totalBranchAssignmentsSeeded: 6,
        totalEmergencyContactsSeeded: 6,
        totalBankAccountsSeeded: 6,
        totalDocumentsSeeded: 10,
        totalShiftsSeeded: 3,
        totalSalaryHistorySeeded: 5,
        totalShiftAssignmentsSeeded: 5,
        totalAttendanceSeeded: 5,
        totalAttendanceLogsSeeded: 5,
      });
      expect(releaseMock).toHaveBeenCalledTimes(1);

      const failQueries = [];
      const failRelease = jest.fn();
      const failQuery = jest.fn(async (sql) => {
        const s = String(sql).trim();
        failQueries.push(s);
        if (s === 'BEGIN' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) {
          return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        }
        if (s.includes('FROM users')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('INSERT INTO departments')) {
          throw new Error('simulated DB failure');
        }
        return { rows: [], rowCount: 0 };
      });

      await expect(
        seedEmployeeManagement({
          companyId: 1,
          pool: { connect: async () => ({ query: failQuery, release: failRelease }) },
        })
      ).rejects.toThrow('simulated DB failure');
      expect(failQueries).toContain('ROLLBACK');
      expect(failRelease).toHaveBeenCalledTimes(1);
    });
  });

  describe('Employees, Encryption, Child Tables, Document Types & Workflows', () => {
    it('should encrypt/decrypt bank & document numbers cleanly with AES-256-GCM and mask sensitive digits', () => {
      const encrypted = encryptSensitiveValue('309145882101');
      expect(encrypted).toMatch(/^enc:v1:/);
      expect(encryptSensitiveValue(encrypted)).toBe(encrypted);
      expect(decryptSensitiveValue(encrypted)).toBe('309145882101');
      expect(extractLast4Digits('3091 4588 2101')).toBe('2101');
      expect(maskSensitiveNumber('309145882101')).toBe('********2101');

      const maskedBank = toEmployeeBankAccountDTO({
        id: 1,
        company_id: 1,
        employee_id: 3,
        bank_name: 'State Bank of India',
        account_holder_name: 'Karthik R',
        account_number_encrypted: encrypted,
        account_number_last4: '2101',
        account_type: 'salary',
        ifsc_code: 'SBIN0000849',
        is_primary: true,
        is_active: true,
      });
      expect(maskedBank.account_number_masked).toBe('********2101');
      expect(maskedBank.account_number).toBeUndefined();

      const revealedBank = toEmployeeBankAccountDTO(
        {
          id: 1,
          company_id: 1,
          employee_id: 3,
          bank_name: 'State Bank of India',
          account_holder_name: 'Karthik R',
          account_number_encrypted: encrypted,
          account_number_last4: '2101',
          is_primary: true,
          is_active: true,
        },
        { revealSensitive: true }
      );
      expect(revealedBank.account_number).toBe('309145882101');
    });

    it('should expose all 10 suggested document types and map document DTOs accurately', () => {
      expect(EMPLOYEE_DOCUMENT_TYPES).toEqual([
        'aadhaar',
        'pan',
        'photo',
        'signature',
        'education_certificate',
        'experience_certificate',
        'address_proof',
        'offer_letter',
        'appointment_letter',
        'other',
      ]);
      expect(EMPLOYEE_DOCUMENT_TYPE_CATALOG).toHaveLength(10);

      const encDoc = encryptSensitiveValue('412398765432');
      const dto = toEmployeeDocumentDTO({
        id: 5,
        company_id: 1,
        employee_id: 3,
        document_type: 'aadhaar',
        document_number_encrypted: encDoc,
        file_name: 'aadhaar.pdf',
        file_url: '/uploads/employees/aadhaar.pdf',
        file_size_bytes: 12040,
        issue_date: '2020-01-01',
        expiry_date: '2021-01-01',
        verification_status: 'verified',
        verified_by: 1,
      });

      expect(dto.document_type_label).toBe('Aadhaar Card');
      expect(dto.document_number_masked).toBe('********5432');
      expect(dto.is_expired).toBe(true);
      expect(dto.verification_status).toBe('verified');
    });

    it('should validate employee, branch assignment, emergency contact, bank account, and document schemas', () => {
      const validEmp = createEmployeeSchema.safeParse({
        first_name: 'Kavya',
        mobile: '9876543991',
        joining_date: '2026-12-01',
        permanent_address_same_as_current: true,
        employment_type: 'probation',
        branch_assignments: [{ branch_id: 1, is_primary: true, effective_from: '2026-12-01' }],
        emergency_contacts: [
          { contact_name: 'Rajan M', relationship: 'father', mobile: '9876543992', is_primary: true },
        ],
        bank_accounts: [
          {
            bank_name: 'SBI',
            account_holder_name: 'Kavya',
            account_number: '1234567890',
            account_type: 'salary',
            ifsc_code: 'SBIN0000849',
            is_primary: true,
          },
        ],
      });
      expect(validEmp.success).toBe(true);

      // Reversed leaving_date or two active primary branch assignments should fail
      expect(
        createEmployeeSchema.safeParse({
          first_name: 'Test',
          mobile: '9876500000',
          joining_date: '2026-12-10',
          leaving_date: '2026-12-01',
        }).success
      ).toBe(false);

      expect(
        createBranchAssignmentSchema.safeParse({
          employee_id: 1,
          branch_id: 1,
          effective_from: '2026-12-10',
          effective_to: '2026-12-01',
        }).success
      ).toBe(false);

      expect(
        createEmergencyContactSchema.safeParse({
          employee_id: 1,
          contact_name: 'John',
          relationship: 'invalid_relation',
          mobile: '9876543210',
        }).success
      ).toBe(false);

      expect(
        createEmployeeBankAccountSchema.safeParse({
          employee_id: 1,
          bank_name: 'HDFC',
          account_holder_name: 'John',
          account_number: '1234567890',
          ifsc_code: 'BAD_IFSC',
        }).success
      ).toBe(false);

      expect(
        createEmployeeDocumentSchema.safeParse({
          employee_id: 1,
          document_type: 'pan',
          file_name: 'pan.pdf',
          issue_date: '2026-12-10',
          expiry_date: '2026-01-01',
        }).success
      ).toBe(false);

      expect(
        verifyEmployeeDocumentSchema.safeParse({ verification_status: 'verified' }).success
      ).toBe(true);
      expect(updateEmployeeSchema.safeParse({}).success).toBe(false);
      expect(updateEmployeeStatusSchema.safeParse({ employment_status: 'retired' }).success).toBe(true);
    });

    it('should map DTOs and execute createEmployee, createBranchAssignment, createEmployeeBankAccount, verifyEmployeeDocument, and deleteEmployee conflict guard', async () => {
      const empDto = toEmployeeDTO({
        id: 10,
        company_id: 1,
        employee_code: 'EMP-0010',
        first_name: 'Anitha',
        last_name: 'Murugan',
        mobile: '9876511004',
        joining_date: '2026-12-01',
        employment_type: 'permanent',
        employment_status: 'active',
        primary_branch_id: 1,
        primary_branch_name: 'Main Branch',
      });
      expect(empDto.employment_type).toBe('permanent');
      expect(empDto.full_name).toBe('Anitha Murugan');
      expect(empDto.primary_branch_id).toBe('1');
      expect(
        createEmployeeSchema.safeParse({
          first_name: 'Legacy',
          mobile: '9876500001',
          joining_date: '2026-12-01',
          employment_type: 'full_time',
        }).success
      ).toBe(false);
      expect(toBranchAssignmentDTO(null)).toBeNull();
      expect(toEmergencyContactDTO(null)).toBeNull();

      const queries = [];
      const { client, pool } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        queries.push(s);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1, company_name: 'Pooja Fashion' }], rowCount: 1 };
        if (s.includes('FROM departments WHERE id = $1')) {
          return { rows: [{ id: 1, company_id: 1, department_name: 'Sales', is_active: true }], rowCount: 1 };
        }
        if (s.includes('FROM employee_designations WHERE id = $1')) {
          return {
            rows: [{ id: 3, company_id: 1, department_id: 1, designation_name: 'Sales Executive', is_active: true }],
            rowCount: 1,
          };
        }
        if (s.includes('FROM branches WHERE id = $1')) {
          return { rows: [{ id: 1, company_id: 1, branch_code: 'HO', branch_name: 'Head Office' }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO employees')) return { rows: [{ id: 10 }], rowCount: 1 };
        if (s.includes('FROM employees e')) {
          return {
            rows: [
              {
                id: 10,
                company_id: 1,
                company_name: 'Pooja Fashion',
                employee_code: 'EMP-0001',
                first_name: 'Anitha',
                mobile: '9876511004',
                joining_date: '2026-12-01',
                current_city: 'Hosur',
                permanent_city: 'Hosur',
                permanent_address_same_as_current: true,
                employment_type: 'probation',
                employment_status: 'active',
                department_id: 1,
                designation_id: 3,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM employees WHERE id = $1')) {
          return { rows: [{ id: 10, company_id: 1, employee_code: 'EMP-0001' }], rowCount: 1 };
        }
        if (s.includes('INSERT INTO employee_branch_assignments')) return { rows: [{ id: 21 }], rowCount: 1 };
        if (s.includes('FROM employee_branch_assignments eba')) {
          return {
            rows: [
              {
                id: 21,
                company_id: 1,
                employee_id: 10,
                branch_id: 1,
                is_primary: true,
                effective_from: '2026-12-01',
                assignment_status: 'active',
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('INSERT INTO employee_bank_accounts')) return { rows: [{ id: 31 }], rowCount: 1 };
        if (s.includes('FROM employee_bank_accounts eba')) {
          return {
            rows: [
              {
                id: 31,
                company_id: 1,
                employee_id: 10,
                bank_name: 'SBI',
                account_holder_name: 'Anitha',
                account_number_encrypted: encryptSensitiveValue('309100001234'),
                account_number_last4: '1234',
                account_type: 'salary',
                is_primary: true,
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM employee_documents ed')) {
          return {
            rows: [
              {
                id: 41,
                company_id: 1,
                employee_id: 10,
                document_type: 'aadhaar',
                file_name: 'aadhaar.pdf',
                verification_status: 'verified',
                verified_by: 2,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('AS referenced')) return { rows: [{ referenced: true }], rowCount: 1 };
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      const createdEmp = await employeeService.createEmployee(
        {
          first_name: 'Anitha',
          mobile: '9876511004',
          joining_date: '2026-12-01',
          current_city: 'Hosur',
          permanent_address_same_as_current: true,
          department_id: 1,
          designation_id: 3,
          employment_type: 'probation',
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(createdEmp.employee_code).toBe('EMP-0001');
      expect(createdEmp.permanent_city).toBe('Hosur');

      // Prevent self-reporting manager on update
      await expect(
        employeeService.updateEmployee(
          10,
          { reporting_manager_id: 10 },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow();

      // Prevent deleting referenced employee
      await expect(
        employeeService.deleteEmployee(10, { id: 2, company_id: 1, role: 'ADMIN' })
      ).rejects.toThrow(ConflictError);

      const branchRes = await branchAssignmentService.createBranchAssignment(
        {
          employee_id: 10,
          branch_id: 1,
          is_primary: true,
          effective_from: '2026-12-01',
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(branchRes.is_primary).toBe(true);

      const bankRes = await employeeBankService.createEmployeeBankAccount(
        {
          employee_id: 10,
          bank_name: 'SBI',
          account_holder_name: 'Anitha',
          account_number: '309100001234',
          is_primary: true,
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(bankRes.account_number_last4).toBe('1234');
      expect(bankRes.account_number_masked).toBe('********1234');

      const docRes = await employeeDocumentService.verifyEmployeeDocument(
        41,
        { verification_status: 'verified', remarks: 'Verified' },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(docRes.verification_status).toBe('verified');
      expect(queries).toContain('COMMIT');
      expect(client.release).toHaveBeenCalled();
    });
  });

  describe('Employee Shifts, Salary History & Shift Assignments', () => {
    it('should define exact MORNING, EVENING, and GENERAL default shifts matching specification', () => {
      expect(DEFAULT_SHIFTS).toHaveLength(3);
      expect(
        DEFAULT_SHIFTS.map((s) => ({
          code: s.shift_code,
          name: s.shift_name,
          start: s.start_time,
          end: s.end_time,
          break: s.break_minutes,
          grace: s.grace_minutes,
        }))
      ).toEqual([
        { code: 'MORNING', name: 'Morning Shift', start: '09:00', end: '17:00', break: 30, grace: 10 },
        { code: 'EVENING', name: 'Evening Shift', start: '13:00', end: '21:00', break: 30, grace: 10 },
        { code: 'GENERAL', name: 'General Shift', start: '09:30', end: '18:30', break: 60, grace: 10 },
      ]);
    });

    it('should calculate gross/net salary components accurately and map shift, salary, and assignment DTOs', () => {
      expect(
        salaryHistoryService.computeSalaryComponents({
          basic_salary: 18000,
          allowances: 2000,
          deductions: 500,
        })
      ).toEqual({
        basic_salary: 18000,
        allowances: 2000,
        deductions: 500,
        gross_salary: 20000,
        net_salary: 19500,
      });

      expect(() =>
        salaryHistoryService.computeSalaryComponents({
          basic_salary: 5000,
          allowances: 0,
          deductions: 6000,
        })
      ).toThrow();

      const shiftDto = toEmployeeShiftDTO({
        id: 1,
        company_id: 1,
        shift_code: 'MORNING',
        shift_name: 'Morning Shift',
        start_time: '09:00:00',
        end_time: '17:00:00',
        break_minutes: 30,
        grace_minutes: 10,
        is_active: true,
        active_assignments_count: 2,
      });
      expect(shiftDto).toMatchObject({
        id: '1',
        shift_code: 'MORNING',
        start_time: '09:00',
        end_time: '17:00',
        break_label: '30 min',
        grace_label: '10 min',
        status: 'Active',
        active_assignments_count: 2,
      });

      const salaryDto = toSalaryHistoryDTO({
        id: 1,
        company_id: 1,
        employee_id: 3,
        employee_code: 'EMP-0003',
        salary_type: 'monthly',
        basic_salary: '18000.00',
        allowances: '2000.00',
        deductions: '500.00',
        gross_salary: '20000.00',
        net_salary: '19500.00',
        effective_from: '2026-01-01',
        effective_to: null,
      });
      expect(salaryDto.net_salary).toBe(19500);
      expect(salaryDto.gross_salary).toBe(20000);
      expect(salaryDto.is_current).toBe(true);

      const assignDto = toShiftAssignmentDTO({
        id: 1,
        company_id: 1,
        employee_id: 3,
        employee_code: 'EMP-0003',
        branch_id: 1,
        branch_name: 'Main Branch',
        shift_id: 3,
        shift_code: 'GENERAL',
        shift_name: 'General Shift',
        start_time: '09:30:00',
        end_time: '18:30:00',
        effective_from: '2026-01-01',
        assignment_status: 'active',
      });
      expect(assignDto.status).toBe('Active');
      expect(assignDto.start_time).toBe('09:30');
    });

    it('should validate shift, salary history, and shift assignment schemas', () => {
      expect(
        createShiftSchema.safeParse({
          shift_code: 'MORNING',
          shift_name: 'Morning Shift',
          start_time: '09:00',
          end_time: '17:00',
          break_minutes: 30,
          grace_minutes: 10,
        }).success
      ).toBe(true);
      expect(
        createShiftSchema.safeParse({
          shift_name: 'Bad Time',
          start_time: '25:99',
          end_time: '17:00',
        }).success
      ).toBe(false);

      expect(
        createSalaryHistorySchema.safeParse({
          employee_id: 1,
          salary_type: 'monthly',
          basic_salary: 18000,
          allowances: 2000,
          deductions: 500,
          effective_from: '2026-01-01',
        }).success
      ).toBe(true);
      expect(
        createSalaryHistorySchema.safeParse({
          employee_id: 1,
          basic_salary: -100,
          effective_from: '2026-01-01',
        }).success
      ).toBe(false);
      expect(
        createSalaryHistorySchema.safeParse({
          employee_id: 1,
          basic_salary: 12000,
          effective_from: '2026-05-01',
          effective_to: '2026-01-01',
        }).success
      ).toBe(false);

      expect(
        createShiftAssignmentSchema.safeParse({
          employee_id: 1,
          branch_id: 1,
          shift_id: 1,
          effective_from: '2026-01-01',
          assignment_status: 'active',
        }).success
      ).toBe(true);
      expect(
        createShiftAssignmentSchema.safeParse({
          employee_id: 1,
          branch_id: 1,
          shift_id: 1,
          effective_from: '2026-05-01',
          effective_to: '2026-01-01',
        }).success
      ).toBe(false);
    });

    it('should execute shift conflict guard, salary revision closure, and inactive shift rejection', async () => {
      let shiftActive = true;
      const queries = [];
      const { client, pool } = buildMockPool(async (sql, params) => {
        const s = String(sql).trim();
        queries.push({ s, params });
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM companies')) return { rows: [{ id: 1 }], rowCount: 1 };
        if (s.includes('FROM employees WHERE id = $1')) {
          return { rows: [{ id: 3, company_id: 1, employee_code: 'EMP-0003' }], rowCount: 1 };
        }
        if (s.includes('FROM branches WHERE id = $1')) {
          return { rows: [{ id: 1, company_id: 1, branch_name: 'Main Branch' }], rowCount: 1 };
        }
        if (s.includes('FROM employee_shifts WHERE id = $1')) {
          return {
            rows: [
              {
                id: 2,
                company_id: 1,
                shift_code: 'EVENING',
                shift_name: 'Evening Shift',
                start_time: '13:00:00',
                end_time: '21:00:00',
                break_minutes: 30,
                grace_minutes: 10,
                is_active: shiftActive,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM employee_shifts es')) {
          return {
            rows: [
              {
                id: 2,
                company_id: 1,
                shift_code: 'EVENING',
                shift_name: 'Evening Shift',
                start_time: '13:00:00',
                end_time: '21:00:00',
                break_minutes: 30,
                grace_minutes: 10,
                is_active: shiftActive,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('AS referenced')) return { rows: [{ referenced: true }], rowCount: 1 };
        if (s.includes('INSERT INTO employee_salary_history')) return { rows: [{ id: 10 }], rowCount: 1 };
        if (s.includes('FROM employee_salary_history esh')) {
          return {
            rows: [
              {
                id: 10,
                company_id: 1,
                employee_id: 3,
                employee_code: 'EMP-0003',
                salary_type: 'monthly',
                basic_salary: '18000.00',
                allowances: '2000.00',
                deductions: '500.00',
                gross_salary: '20000.00',
                net_salary: '19500.00',
                effective_from: '2026-06-01',
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('INSERT INTO employee_shift_assignments')) return { rows: [{ id: 15 }], rowCount: 1 };
        if (s.includes('FROM employee_shift_assignments esa')) {
          return {
            rows: [
              {
                id: 15,
                company_id: 1,
                employee_id: 3,
                employee_code: 'EMP-0003',
                branch_id: 1,
                branch_code: 'PFS-HO',
                branch_name: 'Main Branch',
                shift_id: 2,
                shift_code: 'EVENING',
                shift_name: 'Evening Shift',
                start_time: '13:00:00',
                end_time: '21:00:00',
                effective_from: '2026-06-01',
                assignment_status: 'active',
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      // Referenced shift cannot be deleted
      await expect(
        shiftService.deleteShift(2, { id: 2, company_id: 1, role: 'ADMIN' })
      ).rejects.toThrow(ConflictError);

      // Creating salary revision closes previous open record (2026-05-31) and computes gross/net
      const salRes = await salaryHistoryService.createSalaryHistory(
        {
          employee_id: 3,
          salary_type: 'monthly',
          basic_salary: 18000,
          allowances: 2000,
          deductions: 500,
          effective_from: '2026-06-01',
          close_previous: true,
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(salRes.gross_salary).toBe(20000);
      expect(salRes.net_salary).toBe(19500);
      const closeQuery = queries.find((q) =>
        q.s.startsWith('UPDATE employee_salary_history')
      );
      expect(closeQuery).toBeDefined();
      expect(closeQuery.params[0]).toBe('2026-05-31');

      // Active assignment to active shift succeeds
      const assignRes = await shiftAssignmentService.createShiftAssignment(
        {
          employee_id: 3,
          branch_id: 1,
          shift_id: 2,
          effective_from: '2026-06-01',
          close_previous: true,
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(assignRes.shift_code).toBe('EVENING');

      // Active assignment to inactive shift is rejected
      shiftActive = false;
      await expect(
        shiftAssignmentService.createShiftAssignment(
          {
            employee_id: 3,
            branch_id: 1,
            shift_id: 2,
            effective_from: '2026-07-01',
            assignment_status: 'active',
          },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow();

      expect(client.release).toHaveBeenCalled();
    });
  });

  describe('Employee Attendance & Attendance Logs Modules', () => {
    it('should calculate shift work, late, early departure, and overtime minutes accurately', () => {
      const generalShift = {
        id: 3,
        shift_code: 'GENERAL',
        start_time: '09:30:00',
        end_time: '18:30:00',
        break_minutes: 60,
        grace_minutes: 10,
      };
      const morningShift = {
        id: 1,
        shift_code: 'MORNING',
        start_time: '09:00:00',
        end_time: '17:00:00',
        break_minutes: 30,
        grace_minutes: 10,
      };
      const eveningShift = {
        id: 2,
        shift_code: 'EVENING',
        start_time: '13:00:00',
        end_time: '21:00:00',
        break_minutes: 30,
        grace_minutes: 10,
      };

      // Row 1: General 09:25 -> 18:30 => 485 min, 0 late
      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-17',
          firstCheckIn: combineDateAndTimeInZone('2026-12-17', '09:25'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-17', '18:30'),
          shift: generalShift,
        })
      ).toEqual({
        attendance_status: 'present',
        total_work_minutes: 485,
        late_minutes: 0,
        overtime_minutes: 0,
        early_departure_minutes: 0,
      });

      // Row 2: Morning 09:20 -> 17:00 => 430 min, 10 min late (beyond 10m grace)
      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-17',
          firstCheckIn: combineDateAndTimeInZone('2026-12-17', '09:20'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-17', '17:00'),
          shift: morningShift,
        })
      ).toEqual({
        attendance_status: 'late',
        total_work_minutes: 430,
        late_minutes: 10,
        overtime_minutes: 0,
        early_departure_minutes: 0,
      });

      // Row 3: Evening 12:55 -> 21:00 => 455 min, 0 late
      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-17',
          firstCheckIn: combineDateAndTimeInZone('2026-12-17', '12:55'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-17', '21:00'),
          shift: eveningShift,
        })
      ).toEqual({
        attendance_status: 'present',
        total_work_minutes: 455,
        late_minutes: 0,
        overtime_minutes: 0,
        early_departure_minutes: 0,
      });

      // Row 4: Morning 08:55 -> 17:00 without break deduction => 485 min
      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-17',
          firstCheckIn: combineDateAndTimeInZone('2026-12-17', '08:55'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-17', '17:00'),
          shift: morningShift,
          deductBreak: false,
        })
      ).toEqual({
        attendance_status: 'present',
        total_work_minutes: 485,
        late_minutes: 0,
        overtime_minutes: 0,
        early_departure_minutes: 0,
      });

      // Early departure & Overtime scenarios on Morning shift (09:00-17:00, break 30)
      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-18',
          firstCheckIn: combineDateAndTimeInZone('2026-12-18', '09:00'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-18', '16:40'),
          shift: morningShift,
        })
      ).toMatchObject({
        attendance_status: 'present',
        total_work_minutes: 430,
        early_departure_minutes: 20,
        overtime_minutes: 0,
      });

      expect(
        computeAttendanceMetrics({
          attendanceDate: '2026-12-18',
          firstCheckIn: combineDateAndTimeInZone('2026-12-18', '08:55'),
          lastCheckOut: combineDateAndTimeInZone('2026-12-18', '18:00'),
          shift: morningShift,
        })
      ).toMatchObject({
        attendance_status: 'present',
        total_work_minutes: 515,
        overtime_minutes: 60,
        early_departure_minutes: 0,
      });
    });

    it('should validate attendance schemas, normalize RFID source case, and map DTOs in Asia/Kolkata', () => {
      const logParsed = createAttendanceLogSchema.safeParse({
        employee_id: 3,
        attendance_event: 'check_in',
        event_time: '2026-12-17T12:55:00+05:30',
        attendance_source: 'RFID',
        device_name: 'Attendance Device 1',
      });
      expect(logParsed.success).toBe(true);
      expect(logParsed.data.attendance_source).toBe('rfid');

      expect(
        createAttendanceLogSchema.safeParse({
          employee_id: 3,
          attendance_event: 'check_in',
          latitude: 120,
        }).success
      ).toBe(false);

      expect(
        createAttendanceSchema.safeParse({
          employee_id: 3,
          attendance_date: '2026-12-17',
          first_check_in: '2026-12-17T18:00:00+05:30',
          last_check_out: '2026-12-17T09:00:00+05:30',
        }).success
      ).toBe(false);

      expect(
        manualLeaveHolidaySchema.safeParse({
          employee_id: 3,
          from_date: '2026-12-20',
          to_date: '2026-12-18',
          attendance_status: 'leave',
        }).success
      ).toBe(false);

      const attDto = toAttendanceDTO({
        id: '1',
        company_id: '1',
        branch_id: '1',
        branch_code: 'PFS-HO',
        branch_name: 'Main Branch',
        employee_id: '3',
        employee_code: 'EMP-0003',
        employee_name: 'Karthikeyan R Subramanian',
        attendance_date: '2026-12-17',
        shift_id: '3',
        shift_code: 'GENERAL',
        shift_name: 'General Shift',
        shift_start_time: '09:30:00',
        shift_end_time: '18:30:00',
        attendance_status: 'present',
        first_check_in: '2026-12-17T09:25:00+05:30',
        last_check_out: '2026-12-17T18:30:00+05:30',
        total_work_minutes: 485,
        overtime_minutes: 0,
        late_minutes: 0,
        early_departure_minutes: 0,
      });
      expect(attDto.check_in_time).toBe('09:25');
      expect(attDto.check_out_time).toBe('18:30');
      expect(attDto.total_work_minutes).toBe(485);

      const logDto = toAttendanceLogDTO({
        id: '5',
        company_id: '1',
        branch_id: '1',
        employee_id: '4',
        employee_code: 'EMP-0004',
        attendance_event: 'check_in',
        event_time: '2026-12-17T12:55:00+05:30',
        attendance_source: 'rfid',
        device_name: 'Attendance Device 1',
      });
      expect(logDto.event_date).toBe('2026-12-17');
      expect(logDto.event_time_local).toBe('12:55');
      expect(logDto.attendance_source).toBe('rfid');
    });

    it('should mark attendance with auto branch/shift resolution and sync punch logs transactionally', async () => {
      let existingDaily = null;
      const punchedLogs = [];

      const { pool, client } = buildMockPool(async (sql) => {
        const s = String(sql).trim();
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (s.includes('FROM employees') && !s.includes('JOIN')) {
          return {
            rows: [
              {
                id: 4,
                company_id: 1,
                employee_code: 'EMP-0004',
                first_name: 'Divya',
                last_name: 'Natarajan',
                employment_status: 'active',
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM branches')) {
          return { rows: [{ id: 1, company_id: 1, branch_code: 'PFS-HO', branch_name: 'Main Branch' }], rowCount: 1 };
        }
        if (s.includes('FROM employee_branch_assignments')) {
          return { rows: [{ branch_id: 1 }], rowCount: 1 };
        }
        if (s.includes('FROM employee_shift_assignments esa')) {
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                shift_code: 'MORNING',
                shift_name: 'Morning Shift',
                start_time: '09:00:00',
                end_time: '17:00:00',
                break_minutes: 30,
                grace_minutes: 10,
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM employee_shifts')) {
          return {
            rows: [
              {
                id: 1,
                company_id: 1,
                shift_code: 'MORNING',
                shift_name: 'Morning Shift',
                start_time: '09:00:00',
                end_time: '17:00:00',
                break_minutes: 30,
                grace_minutes: 10,
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('FROM employee_attendance_logs eal') && s.includes('eal.external_event_id')) {
          return { rows: [], rowCount: 0 };
        }
        if (s.includes('MIN(event_time)')) {
          return {
            rows: [
              {
                first_check_in: '2026-12-17T09:20:00+05:30',
                last_check_out: '2026-12-17T17:00:00+05:30',
                log_count: 2,
              },
            ],
            rowCount: 1,
          };
        }
        if (s.includes('INSERT INTO employee_attendance_logs')) {
          const insertedLog = {
            id: punchedLogs.length + 10,
            company_id: 1,
            branch_id: 1,
            branch_code: 'PFS-HO',
            branch_name: 'Main Branch',
            employee_id: 4,
            employee_code: 'EMP-0004',
            employee_name: 'Divya Natarajan',
            attendance_event: 'check_out',
            event_time: '2026-12-17T17:00:00+05:30',
            attendance_source: 'biometric',
            device_name: 'Attendance Device 1',
          };
          punchedLogs.push(insertedLog);
          return { rows: [{ id: insertedLog.id }], rowCount: 1 };
        }
        if (s.includes('FROM employee_attendance_logs eal') && s.includes('WHERE eal.id = $1')) {
          return { rows: [punchedLogs[punchedLogs.length - 1]], rowCount: 1 };
        }
        if (s.includes('FROM employee_attendance ea') && s.includes('ea.attendance_date =')) {
          return existingDaily ? { rows: [existingDaily], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        if (
          s.includes('INSERT INTO employee_attendance') ||
          s.includes('ON CONFLICT (company_id, employee_id, attendance_date)')
        ) {
          existingDaily = {
            id: 55,
            company_id: 1,
            branch_id: 1,
            branch_code: 'PFS-HO',
            branch_name: 'Main Branch',
            employee_id: 4,
            employee_code: 'EMP-0004',
            employee_name: 'Divya Natarajan',
            attendance_date: '2026-12-17',
            shift_id: 1,
            shift_code: 'MORNING',
            shift_name: 'Morning Shift',
            shift_start_time: '09:00:00',
            shift_end_time: '17:00:00',
            attendance_status: 'late',
            first_check_in: '2026-12-17T09:20:00+05:30',
            last_check_out: '2026-12-17T17:00:00+05:30',
            total_work_minutes: 430,
            overtime_minutes: 0,
            late_minutes: 10,
            early_departure_minutes: 0,
          };
          return { rows: [existingDaily], rowCount: 1 };
        }
        if (s.includes('FROM employee_attendance ea') && s.includes('WHERE ea.id = $1')) {
          return existingDaily ? { rows: [existingDaily], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      });
      activeMockPool = pool;

      const createdAttendance = await attendanceService.createAttendance(
        {
          employee_id: 4,
          attendance_date: '2026-12-17',
          check_in_time: '09:20',
          check_out_time: '17:00',
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(createdAttendance.attendance_status).toBe('late');
      expect(createdAttendance.total_work_minutes).toBe(430);
      expect(createdAttendance.late_minutes).toBe(10);

      // Duplicate insert without upsert flag raises ConflictError
      await expect(
        attendanceService.createAttendance(
          {
            employee_id: 4,
            attendance_date: '2026-12-17',
            check_in_time: '09:20',
            check_out_time: '17:00',
            upsert: false,
          },
          { id: 2, company_id: 1, role: 'ADMIN' }
        )
      ).rejects.toThrow(ConflictError);

      // Punch log creation automatically recalculates and returns daily_attendance rollup
      const punchResult = await attendanceLogService.recordPunchLog(
        {
          employee_id: 4,
          attendance_event: 'check_out',
          event_time: '2026-12-17T17:00:00+05:30',
          attendance_source: 'Biometric',
          device_name: 'Attendance Device 1',
        },
        { id: 2, company_id: 1, role: 'ADMIN' }
      );
      expect(punchResult.attendance_source).toBe('biometric');
      expect(punchResult.daily_attendance.total_work_minutes).toBe(430);
      expect(punchResult.daily_attendance.late_minutes).toBe(10);

      expect(client.release).toHaveBeenCalled();
    });
  });
});
