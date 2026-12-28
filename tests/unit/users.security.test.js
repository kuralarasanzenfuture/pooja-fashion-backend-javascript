import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const mockFindSessions = jest.fn();
const mockFindSessionByIdWithUser = jest.fn();
const mockRevokeSessionById = jest.fn();
const mockRevokeAllSessionsByUser = jest.fn();
const mockFindLoginHistory = jest.fn();
const mockFindPasswordHistory = jest.fn();
const mockUpdateMustChangePasswordFlag = jest.fn();
const mockUserFindById = jest.fn();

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

await jest.unstable_mockModule('../../src/modules/users/security/userSecurity.repository.js', () => ({
  __esModule: true,
  findSessions: mockFindSessions,
  findSessionByIdWithUser: mockFindSessionByIdWithUser,
  revokeSessionById: mockRevokeSessionById,
  revokeAllSessionsByUser: mockRevokeAllSessionsByUser,
  findLoginHistory: mockFindLoginHistory,
  findPasswordHistory: mockFindPasswordHistory,
  updateMustChangePasswordFlag: mockUpdateMustChangePasswordFlag,
  default: {
    findSessions: mockFindSessions,
    findSessionByIdWithUser: mockFindSessionByIdWithUser,
    revokeSessionById: mockRevokeSessionById,
    revokeAllSessionsByUser: mockRevokeAllSessionsByUser,
    findLoginHistory: mockFindLoginHistory,
    findPasswordHistory: mockFindPasswordHistory,
    updateMustChangePasswordFlag: mockUpdateMustChangePasswordFlag,
  },
}));

await jest.unstable_mockModule('../../src/modules/users/user.repository.js', () => ({
  __esModule: true,
  findById: mockUserFindById,
  default: {
    findById: mockUserFindById,
  },
}));

const { default: app } = await import('../../src/app.js');
const { default: env } = await import('../../src/config/env.js');

const SECRET = env.JWT_ACCESS_SECRET || 'local-dev-access-secret';

describe('User Sessions, Login History & Password History APIs', () => {
  const sessionUuid = '11111111-1111-4111-8111-111111111111';

  const superAdminToken = jwt.sign(
    { id: 1, role: 'superadmin', role_code: 'SUPERADMIN', company_id: null },
    SECRET,
    { expiresIn: '1h' }
  );

  const companyAdminToken = jwt.sign(
    { id: 2, role: 'admin', role_code: 'ADMIN', company_id: 7, session_id: sessionUuid },
    SECRET,
    { expiresIn: '1h' }
  );

  const cashierToken = jwt.sign(
    { id: 5, role: 'cashier', role_code: 'CASHIER', company_id: 7 },
    SECRET,
    { expiresIn: '1h' }
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects unauthenticated requests to /api/users/sessions with 401', async () => {
    const res = await request(app).get('/api/users/sessions');
    expect(res.status).toBe(401);
  });

  it('rejects non-admin roles on /api/users/login-history with 403', async () => {
    const res = await request(app)
      .get('/api/users/login-history')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(res.status).toBe(403);
  });

  it('lists company-scoped user sessions on /api/users/sessions and marks is_current', async () => {
    mockFindSessions.mockResolvedValue({
      rows: [
        {
          id: sessionUuid,
          user_id: 2,
          company_id: 7,
          username: 'admin7',
          device_name: 'Windows 10/11 (Chrome)',
          device_type: 'Desktop',
          browser: 'Chrome',
          operating_system: 'Windows',
          ip_address: '127.0.0.1',
          is_active: true,
          is_expired: false,
          effective_status: 'active',
        },
      ],
      total: 1,
      summary: { total_sessions: 1, active_sessions: 1, expired_sessions: 0, revoked_sessions: 0, active_users_count: 1 },
    });

    const res = await request(app)
      .get('/api/users/sessions?company_id=99&status=active')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    // Non-superadmin tenant scope must force company_id = 7, ignoring query 99
    expect(mockFindSessions).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 7,
        status: 'active',
      })
    );
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].is_current).toBe(true);
    expect(res.body.meta.summary.active_sessions).toBe(1);
  });

  it('blocks revoking another company session with 403 Forbidden', async () => {
    mockFindSessionByIdWithUser.mockResolvedValue({
      id: sessionUuid,
      user_id: 99,
      company_id: 12,
      username: 'other_user',
    });

    const res = await request(app)
      .delete(`/api/users/sessions/${sessionUuid}`)
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(403);
    expect(mockRevokeSessionById).not.toHaveBeenCalled();
  });

  it('revokes session cleanly for authorized company admin', async () => {
    mockFindSessionByIdWithUser.mockResolvedValue({
      id: sessionUuid,
      user_id: 4,
      company_id: 7,
      username: 'cashier_ho',
    });
    mockRevokeSessionById.mockResolvedValue(true);

    const res = await request(app)
      .delete(`/api/users/sessions/${sessionUuid}`)
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.revoked).toBe(true);
    expect(mockRevokeSessionById).toHaveBeenCalledWith(sessionUuid, expect.any(String));
  });

  it('revokes all active sessions for a specific user via POST /api/users/:id/sessions/revoke-all', async () => {
    mockUserFindById.mockResolvedValue({ id: 3, company_id: 7, username: 'kural' });
    mockRevokeAllSessionsByUser.mockResolvedValue({ revokedCount: 2 });

    const res = await request(app)
      .post('/api/users/3/sessions/revoke-all')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.revoked_count).toBe(2);
    expect(mockRevokeAllSessionsByUser).toHaveBeenCalledWith(3, expect.any(String));
  });

  it('retrieves paginated login history on /api/users/login-history with superadmin company override', async () => {
    mockFindLoginHistory.mockResolvedValue({
      rows: [
        {
          id: 10,
          user_id: 3,
          username: 'kural',
          email: 'kural@pooja.in',
          status: 'success',
          reason: 'Authentication successful',
          ip_address: '192.168.1.5',
          company_id: 1,
        },
      ],
      total: 1,
      summary: { total_events: 1, success_count: 1, failed_count: 0, blocked_count: 0, locked_count: 0, logout_count: 0 },
    });

    const res = await request(app)
      .get('/api/users/login-history?company_id=1&status=success')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(mockFindLoginHistory).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 1, status: 'success' })
    );
    expect(res.body.data[0].username).toBe('kural');
  });

  it('retrieves password history on /api/users/password-history without exposing password hashes', async () => {
    mockFindPasswordHistory.mockResolvedValue({
      rows: [
        {
          id: 15,
          user_id: 3,
          company_id: 7,
          username: 'kural',
          version_number: 2,
          recency_rank: 1,
          user_total_changes: 2,
          is_current_hash: true,
          is_within_reuse_window: true,
          must_change_password: false,
          changed_at: '2026-12-27T10:00:00.000Z',
        },
      ],
      total: 1,
      summary: { total_entries: 1, users_with_history: 1, changes_last_30_days: 1, total_users_count: 3, must_change_count: 0 },
    });

    const res = await request(app)
      .get('/api/users/password-history')
      .set('Authorization', `Bearer ${companyAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data[0].password_hash).toBeUndefined();
    expect(res.body.data[0].is_current_hash).toBe(true);
    expect(res.body.meta.summary.users_with_history).toBe(1);
  });

  it('toggles must_change_password flag cleanly on PATCH /api/users/:id/force-password-change', async () => {
    mockUserFindById.mockResolvedValue({ id: 3, company_id: 7, username: 'kural' });
    mockUpdateMustChangePasswordFlag.mockResolvedValue({
      id: 3,
      username: 'kural',
      must_change_password: true,
    });

    const res = await request(app)
      .patch('/api/users/3/force-password-change')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ must_change_password: true });

    expect(res.status).toBe(200);
    expect(res.body.data.must_change_password).toBe(true);
    expect(mockUpdateMustChangePasswordFlag).toHaveBeenCalledWith(3, true, 2);
  });
});
