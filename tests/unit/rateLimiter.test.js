import express from 'express';
import request from 'supertest';
import { describe, it, expect } from '@jest/globals';

import app from '../../src/app.js';
import {
  isProduction,
  buildClientKeyGenerator,
  rateLimitHandler,
  createRateLimiter,
  buildRateLimitInfo,
  authRateLimitInfo,
  sensitiveRateLimitInfo,
  globalLimiter,
  apiRateLimiter,
  publicRateLimiter,
  authRateLimiter,
  loginLimiter,
  refreshTokenLimiter,
  authSessionLimiter,
  sensitiveRateLimiter,
  passwordResetLimiter,
  paymentLimiter,
  reportLimiter,
  uploadLimiter,
} from '../../src/middlewares/rateLimiter/index.js';
import { errorHandler } from '../../src/middlewares/error.middleware.js';
import UnauthorizedError from '../../src/shared/errors/UnauthorizedError.js';
import authRoutes from '../../src/modules/auth/auth.routes.js';
import userRoutes from '../../src/modules/users/user.routes.js';

describe('Modular Rate Limiter Middleware & Auth Protection', () => {
  describe('Module Exports & Key/Handler Utilities', () => {
    it('exports all domain rate limiters and aliases cleanly', () => {
      expect(typeof globalLimiter).toBe('function');
      expect(apiRateLimiter).toBe(globalLimiter);
      expect(typeof publicRateLimiter).toBe('function');

      expect(typeof authRateLimiter).toBe('function');
      expect(loginLimiter).toBe(authRateLimiter);
      expect(typeof refreshTokenLimiter).toBe('function');
      expect(typeof authSessionLimiter).toBe('function');

      expect(typeof sensitiveRateLimiter).toBe('function');
      expect(passwordResetLimiter).toBe(sensitiveRateLimiter);
      expect(typeof paymentLimiter).toBe('function');
      expect(typeof reportLimiter).toBe('function');
      expect(typeof uploadLimiter).toBe('function');
      expect(typeof createRateLimiter).toBe('function');
      expect(typeof rateLimitHandler).toBe('function');
      expect(typeof isProduction).toBe('boolean');
    });

    it('generates distinct keys by IP, user_or_ip, and ip_and_identifier (with IPv6 safety)', () => {
      const ipKey = buildClientKeyGenerator('global', 'ip');
      expect(ipKey({ ip: '127.0.0.1' })).toBe('global:127.0.0.1');
      expect(ipKey({ ip: '2001:db8:85a3::8a2e:370:7334' })).toMatch(/^global:2001:db8:85a3:/);

      const userKey = buildClientKeyGenerator('report', 'user_or_ip');
      expect(userKey({ ip: '127.0.0.1', user: { id: 42 } })).toBe('report:user:42');
      expect(userKey({ ip: '127.0.0.1' })).toBe('report:127.0.0.1');

      const loginIdKey = buildClientKeyGenerator('login', 'ip_and_identifier');
      expect(
        loginIdKey({ ip: '127.0.0.1', body: { identifier: 'Admin@Pooja.in' } })
      ).toBe('login:127.0.0.1:admin@pooja.in');
    });

    it('attaches limiters cleanly to auth and user security routes', () => {
      const findRouteLayers = (router, routePath, method) => {
        const layer = router.stack.find(
          (l) => l.route && l.route.path === routePath && l.route.methods[method]
        );
        return layer ? layer.route.stack.map((s) => s.handle) : [];
      };

      expect(findRouteLayers(authRoutes, '/login', 'post')).toContain(authRateLimiter);
      expect(findRouteLayers(authRoutes, '/login', 'post')).toContain(authRateLimitInfo);
      expect(findRouteLayers(authRoutes, '/refresh-token', 'post')).toContain(refreshTokenLimiter);
      expect(findRouteLayers(authRoutes, '/change-password', 'post')).toContain(sensitiveRateLimiter);
      expect(findRouteLayers(authRoutes, '/change-password', 'post')).toContain(sensitiveRateLimitInfo);
      expect(findRouteLayers(authRoutes, '/logout-all', 'post')).toContain(authSessionLimiter);
      expect(findRouteLayers(authRoutes, '/sessions/:id', 'delete')).toContain(authSessionLimiter);

      expect(findRouteLayers(userRoutes, '/me', 'patch')).toContain(uploadLimiter);
      expect(findRouteLayers(userRoutes, '/me/password', 'patch')).toContain(sensitiveRateLimiter);
      expect(findRouteLayers(userRoutes, '/me/password', 'patch')).toContain(sensitiveRateLimitInfo);
      expect(findRouteLayers(userRoutes, '/:id/password', 'patch')).toContain(sensitiveRateLimiter);
      expect(findRouteLayers(userRoutes, '/:id/password', 'patch')).toContain(sensitiveRateLimitInfo);
    });
  });

  describe('Express-Rate-Limit draft-8 Enforcement, Skip Rules & 429 Format', () => {
    it('returns draft-8 headers and structured 429 payload once limit is exceeded', async () => {
      const testApp = express();
      const strictLimiter = createRateLimiter({
        name: 'test-strict',
        windowMs: 60 * 1000,
        limit: 2,
        message: 'Custom limit hit.',
      });

      testApp.get('/ping', strictLimiter, (req, res) => res.json({ ok: true }));

      const r1 = await request(testApp).get('/ping');
      expect(r1.status).toBe(200);
      expect(r1.headers['ratelimit']).toBeDefined();
      expect(r1.headers['ratelimit-policy']).toBeDefined();
      expect(r1.headers['x-ratelimit-limit']).toBeUndefined();

      const r2 = await request(testApp).get('/ping');
      expect(r2.status).toBe(200);

      const r3 = await request(testApp).get('/ping');
      expect(r3.status).toBe(429);
      expect(r3.headers['retry-after']).toBeDefined();
      expect(r3.body).toEqual({
        success: false,
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Custom limit hit.',
        retryAfter: expect.any(Number),
        timestamp: expect.any(String),
      });
    });

    it('skips successful requests when skipSuccessfulRequests is true while blocking repeated failures', async () => {
      const testApp = express();
      testApp.use(express.json());
      const failOnlyLimiter = createRateLimiter({
        name: 'auth-login',
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        headerPrefix: 'X-Auth-Attempts',
        includeRateLimitInfo: true,
        windowMs: 60 * 1000,
        limit: 2,
        skipSuccessfulRequests: true,
        message: 'Too many login attempts. Please wait before trying again.',
      });

      testApp.post('/login', failOnlyLimiter, authRateLimitInfo, (req, res, next) => {
        if (req.body.valid) return res.status(200).json({ success: true });
        return next(new UnauthorizedError('Invalid username or password'));
      });
      testApp.use(errorHandler);

      // Successful logins must NOT consume quota
      for (let i = 0; i < 4; i++) {
        const okRes = await request(testApp).post('/login').send({ valid: true });
        expect(okRes.status).toBe(200);
      }

      // 1st failed attempt: 401 with attemptsUsed=1, remainingAttempts=1 + X-Auth-Attempts-* headers
      const fail1 = await request(testApp).post('/login').send({ valid: false });
      expect(fail1.status).toBe(401);
      expect(fail1.headers['x-auth-attempts-limit']).toBe('2');
      expect(fail1.headers['x-auth-attempts-used']).toBe('1');
      expect(fail1.headers['x-auth-attempts-remaining']).toBe('1');
      expect(fail1.headers['x-auth-attempts-reset']).toBeDefined();
      expect(fail1.body).toEqual({
        success: false,
        message: 'Invalid username or password',
        rateLimit: {
          name: 'auth-login',
          maxAttempts: 2,
          attemptsUsed: 1,
          remainingAttempts: 1,
          isLimitReached: false,
          resetAt: expect.any(String),
        },
      });

      // 2nd failed attempt: last allowed attempt -> remainingAttempts=0, isLimitReached=true
      const fail2 = await request(testApp).post('/login').send({ valid: false });
      expect(fail2.status).toBe(401);
      expect(fail2.body.rateLimit).toMatchObject({
        name: 'auth-login',
        maxAttempts: 2,
        attemptsUsed: 2,
        remainingAttempts: 0,
        isLimitReached: true,
      });

      // 3rd failed attempt triggers 429 AUTH_RATE_LIMIT_EXCEEDED with requestAttempt=3
      const blocked = await request(testApp).post('/login').send({ valid: false });
      expect(blocked.status).toBe(429);
      expect(blocked.headers['x-auth-attempts-remaining']).toBe('0');
      expect(blocked.body).toEqual({
        success: false,
        status: 429,
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many login attempts. Please wait before trying again.',
        rateLimit: {
          name: 'auth-login',
          maxAttempts: 2,
          attemptsUsed: 2,
          requestAttempt: 3,
          remainingAttempts: 0,
          isLimitReached: true,
          resetAt: expect.any(String),
        },
      });

      expect(buildRateLimitInfo(null)).toBeNull();
    });

    it('skips GET/HEAD reads on paymentLimiter and uploadLimiter while counting write mutations', async () => {
      const testApp = express();
      testApp.get('/pay', paymentLimiter, (req, res) => res.json({ ok: true }));
      testApp.post('/pay', paymentLimiter, (req, res) => res.status(201).json({ ok: true }));
      testApp.get('/upload', uploadLimiter, (req, res) => res.json({ ok: true }));

      const payGet = await request(testApp).get('/pay');
      expect(payGet.status).toBe(200);
      expect(payGet.headers['ratelimit']).toBeUndefined();

      const payPost = await request(testApp).post('/pay');
      expect(payPost.status).toBe(201);
      expect(payPost.headers['ratelimit']).toBeDefined();

      const uploadGet = await request(testApp).get('/upload');
      expect(uploadGet.status).toBe(200);
      expect(uploadGet.headers['ratelimit']).toBeUndefined();

      await paymentLimiter.resetKey('payment:127.0.0.1');
      await paymentLimiter.resetKey('payment:::ffff:127.0.0.1');
    });
  });

  describe('Live Express App Integration (/api/auth/login & /health)', () => {
    it('enforces authRateLimiter on /api/auth/login without throttling /health', async () => {
      const testIp = '203.0.113.77';

      const healthRes = await request(app).get('/health').set('X-Forwarded-For', testIp);
      expect(healthRes.status).toBe(200);

      // 30 failed login validation attempts succeed with 400 (not 429) with remaining-attempts metadata
      for (let i = 0; i < 30; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', testIp)
          .send({});
        expect(res.status).toBe(400);
        expect(res.headers['ratelimit']).toBeDefined();
        expect(res.headers['x-auth-attempts-limit']).toBe('30');
        expect(res.headers['x-auth-attempts-used']).toBe(String(i + 1));
        expect(res.headers['x-auth-attempts-remaining']).toBe(String(30 - (i + 1)));
        expect(res.body.rateLimit).toEqual({
          name: 'auth-login',
          maxAttempts: 30,
          attemptsUsed: i + 1,
          remainingAttempts: 30 - (i + 1),
          isLimitReached: i + 1 === 30,
          resetAt: expect.any(String),
        });
      }

      const throttled = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', testIp)
        .send({});
      expect(throttled.status).toBe(429);
      expect(throttled.headers['x-auth-attempts-remaining']).toBe('0');
      expect(throttled.body).toEqual({
        success: false,
        status: 429,
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many login attempts. Please wait before trying again.',
        rateLimit: {
          name: 'auth-login',
          maxAttempts: 30,
          attemptsUsed: 30,
          requestAttempt: 31,
          remainingAttempts: 0,
          isLimitReached: true,
          resetAt: expect.any(String),
        },
      });

      await authRateLimiter.resetKey(`auth-login:${testIp}`);
      await globalLimiter.resetKey(`global:${testIp}`);
    });
  });
});
