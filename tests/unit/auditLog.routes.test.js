import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const mockFindAll = jest.fn();
const mockFindById = jest.fn();
const mockFindChangesByAuditLogId = jest.fn();
const mockFindByEntity = jest.fn();

await jest.unstable_mockModule('../../src/database/connection.js', () => ({
  __esModule: true,
  ensureDatabaseExists: jest.fn(async () => {}),
  connectDatabase: jest.fn(async () => null),
  getDatabasePool: () => null,
  default: {
    ensureDatabaseExists: jest.fn(async () => {}),
    connectDatabase: jest.fn(async () => null),
    getDatabasePool: () => null,
  },
}));

await jest.unstable_mockModule('../../src/modules/auditLogs/auditLog.repository.js', () => ({
  __esModule: true,
  insertAuditLog: jest.fn(),
  insertAuditLogChanges: jest.fn(),
  findAll: mockFindAll,
  findById: mockFindById,
  findChangesByAuditLogId: mockFindChangesByAuditLogId,
  findByEntity: mockFindByEntity,
  default: {
    findAll: mockFindAll,
    findById: mockFindById,
    findChangesByAuditLogId: mockFindChangesByAuditLogId,
    findByEntity: mockFindByEntity,
  },
}));

const { default: app } = await import('../../src/app.js');
const { default: env } = await import('../../src/config/env.js');

const SECRET = env.JWT_ACCESS_SECRET || 'local-dev-access-secret';

describe('Audit Logs API Routes & Tenant Security', () => {
  const superAdminToken = jwt.sign(
    { id: 1, role: 'superadmin', role_code: 'SUPERADMIN', company_id: null },
    SECRET,
    { expiresIn: '1h' }
  );

  const companyAdminToken = jwt.sign(
    { id: 2, role: 'admin', role_code: 'ADMIN', company_id: 5 },
    SECRET,
    { expiresIn: '1h' }
  );

  const cashierToken = jwt.sign(
    { id: 3, role: 'cashier', role_code: 'CASHIER', company_id: 5 },
    SECRET,
    { expiresIn: '1h' }
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects unauthenticated GET /api/audit-logs with 401', async () => {
    const res = await request(app).get('/api/audit-logs');
    expect(res.status).toBe(401);
  });

  it('rejects non-admin users on GET /api/audit-logs with 403', async () => {
    const res = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(res.status).toBe(403);
  });

  it('lists company-scoped audit logs with summary and facets while tolerating empty params', async () => {
    mockFindAll.mockResolvedValue({
      rows: [
        {
          id: 101,
          company_id: 5,
          user_id: 2,
          username: 'admin5',
          actor_name: 'Kural Admin',
          role_code: 'ADMIN',
          role_name: 'Admin',
          action: 'UPDATE',
          module: 'employees',
          entity_type: 'Employee',
          entity_id: 12,
          entity_name: 'EMP-0012',
          description: 'Updated employee salary',
          status: 'success',
          changes_count: 2,
          created_at: '2026-12-28T04:00:00.000Z',
        },
      ],
      total: 1,
      summary: { total_logs: 1, success_count: 1, failed_count: 0, create_count: 0, update_count: 1, delete_count: 0 },
      facets: { modules: ['employees'], entity_types: ['Employee'], actions: ['UPDATE'] },
    });

    const res = await request(app)
      .get('/api/audit-logs?action=&module=&status=&company_id=99&start_date=&end_date=&category=mutations')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(mockFindAll).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 5,
        category: 'mutations',
      })
    );
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].actorName).toBe('Kural Admin');
    expect(res.body.data[0].changesCount).toBe(2);
    expect(res.body.meta.summary.update_count).toBe(1);
    expect(res.body.meta.facets.modules).toEqual(['employees']);
  });

  it('allows SUPERADMIN to filter across companies on GET /api/audit-logs', async () => {
    mockFindAll.mockResolvedValue({
      rows: [],
      total: 0,
      summary: { total_logs: 0 },
      facets: { modules: [], entity_types: [], actions: [] },
    });

    const res = await request(app)
      .get('/api/audit-logs?company_id=9')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(mockFindAll).toHaveBeenCalledWith(expect.objectContaining({ companyId: 9 }));
  });

  it('returns detailed field changes on GET /api/audit-logs/:id', async () => {
    mockFindById.mockResolvedValue({
      id: 101,
      company_id: 5,
      action: 'UPDATE',
      module: 'categories',
      entity_type: 'Category',
      entity_id: 7,
      created_at: '2026-12-28T04:00:00.000Z',
    });
    mockFindChangesByAuditLogId.mockResolvedValue([
      {
        id: 1,
        audit_log_id: 101,
        field_name: 'category_name',
        field_label: 'Category Name',
        data_type: 'string',
        old_value: 'Old',
        new_value: 'New',
        created_at: '2026-12-28T04:00:00.000Z',
      },
    ]);

    const res = await request(app)
      .get('/api/audit-logs/101')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.changes).toHaveLength(1);
    expect(res.body.data.changes[0].fieldName).toBe('category_name');
  });

  it('blocks accessing another company audit log entry with 403', async () => {
    mockFindById.mockResolvedValue({
      id: 202,
      company_id: 99,
      action: 'DELETE',
      module: 'products',
      entity_type: 'Product',
    });

    const res = await request(app)
      .get('/api/audit-logs/202')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(403);
  });

  it('filters cross-company rows on GET /api/audit-logs/entity/:entityType/:entityId', async () => {
    mockFindByEntity.mockResolvedValue({
      rows: [
        { id: 1, company_id: 5, action: 'CREATE', module: 'products', entity_type: 'Product', entity_id: 4 },
        { id: 2, company_id: 99, action: 'UPDATE', module: 'products', entity_type: 'Product', entity_id: 4 },
      ],
      total: 2,
    });

    const res = await request(app)
      .get('/api/audit-logs/entity/Product/4')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].company_id).toBe(5);
  });
});
