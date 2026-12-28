import { describe, it, expect, jest, beforeAll, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const mockFindById = jest.fn();
const mockUpdatePassword = jest.fn();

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

await jest.unstable_mockModule('../../src/modules/users/user.repository.js', () => ({
  __esModule: true,
  findById: mockFindById,
  updatePassword: mockUpdatePassword,
  default: {
    findById: mockFindById,
    updatePassword: mockUpdatePassword,
  },
}));

const { default: app } = await import('../../src/app.js');
const { default: env } = await import('../../src/config/env.js');
const { hashPassword } = await import('../../src/modules/users/user.utils.js');

const SECRET = env.JWT_ACCESS_SECRET || 'local-dev-access-secret';

describe('Users Password Reset & Change Endpoints', () => {
  const adminToken = jwt.sign(
    { id: 1, role: 'admin', role_code: 'ADMIN', company_id: 1 },
    SECRET,
    { expiresIn: '1h' }
  );

  const cashierToken = jwt.sign(
    { id: 2, role: 'cashier', role_code: 'CASHIER', company_id: 1 },
    SECRET,
    { expiresIn: '1h' }
  );

  const selfUserToken = jwt.sign(
    { id: 3, role: 'cashier', role_code: 'CASHIER', company_id: 1 },
    SECRET,
    { expiresIn: '1h' }
  );

  let oldHash = '';

  beforeAll(async () => {
    oldHash = await hashPassword('OldPass@123');
  }, 15000);

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindById.mockResolvedValue({
      id: 3,
      company_id: 1,
      username: 'kural',
      role_code: 'CASHIER',
      password_hash: oldHash,
    });
    mockUpdatePassword.mockResolvedValue({ id: 3, username: 'kural' });
  });

  it('allows admin to reset another user password without current_password', async () => {
    const res = await request(app)
      .patch('/api/users/3/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/password changed successfully/i);
    expect(mockUpdatePassword).toHaveBeenCalledTimes(1);
    expect(mockUpdatePassword).toHaveBeenCalledWith(3, expect.any(String));
  }, 15000);

  it('rejects non-admin attempting to reset another user password with 403', async () => {
    const res = await request(app)
      .patch('/api/users/3/password')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('requires current_password when changing own password via /:id/password', async () => {
    const res = await request(app)
      .patch('/api/users/3/password')
      .set('Authorization', `Bearer ${selfUserToken}`)
      .send({ new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/current password is required/i);
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('rejects mismatched current_password when changing own password via /:id/password', async () => {
    const res = await request(app)
      .patch('/api/users/3/password')
      .set('Authorization', `Bearer ${selfUserToken}`)
      .send({ current_password: 'WrongPass@123', new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/current password does not match/i);
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  }, 15000);

  it('allows changing own password via /:id/password when current_password matches', async () => {
    const res = await request(app)
      .patch('/api/users/3/password')
      .set('Authorization', `Bearer ${selfUserToken}`)
      .send({ current_password: 'OldPass@123', new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockUpdatePassword).toHaveBeenCalledTimes(1);
  }, 15000);

  it('still requires current_password on PATCH /api/users/me/password', async () => {
    const res = await request(app)
      .patch('/api/users/me/password')
      .set('Authorization', `Bearer ${selfUserToken}`)
      .send({ new_password: 'NewStrongPass@123' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation Error');
  });
});
