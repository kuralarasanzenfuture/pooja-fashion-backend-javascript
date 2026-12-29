import { createRateLimiter, isProduction } from './rateLimitHandler.js';

/**
 * Authentication login rate limiter:
 * 5 failed login attempts per 15 minutes per IP in production (30 in non-production).
 * Successful logins (`2xx`) are not counted against the quota.
 */
export const authRateLimiter = createRateLimiter({
  name: 'auth-login',
  code: 'AUTH_RATE_LIMIT_EXCEEDED',
  headerPrefix: 'X-Auth-Attempts',
  includeRateLimitInfo: true,
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 5 : 30,
  skipSuccessfulRequests: true,
  message: 'Too many login attempts. Please wait before trying again.',
});

/**
 * Refresh token rotation rate limiter:
 * Prevents rapid token refresh flooding without interfering with normal session renewal.
 */
export const refreshTokenLimiter = createRateLimiter({
  name: 'auth-refresh',
  code: 'AUTH_RATE_LIMIT_EXCEEDED',
  headerPrefix: 'X-Auth-Refresh-Attempts',
  includeRateLimitInfo: true,
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 30 : 120,
  skipSuccessfulRequests: false,
  message: 'Too many token refresh requests. Please try again later.',
});

/**
 * Authenticated auth-session actions limiter (session revocation, logout-all):
 * Tracked per authenticated user with IP fallback.
 */
export const authSessionLimiter = createRateLimiter({
  name: 'auth-session',
  code: 'AUTH_RATE_LIMIT_EXCEEDED',
  headerPrefix: 'X-Auth-Session-Attempts',
  includeRateLimitInfo: true,
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 30 : 120,
  keyMode: 'user_or_ip',
  message: 'Too many session management requests. Please slow down.',
});

export const loginLimiter = authRateLimiter;

export default {
  authRateLimiter,
  loginLimiter,
  refreshTokenLimiter,
  authSessionLimiter,
};
