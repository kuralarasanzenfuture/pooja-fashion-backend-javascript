import { createRateLimiter, isProduction } from './rateLimitHandler.js';

const INFRA_EXEMPT_PREFIXES = ['/health', '/__dev', '/uploads', '/assets', '/favicon.ico'];

/**
 * General API rate limiter:
 * 300 requests per 15 minutes per IP in production; 1000 in non-production.
 */
export const globalLimiter = createRateLimiter({
  name: 'global',
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 300 : 1000,
  message: 'Too many API requests. Please try again later.',
  skip: (req) => {
    const url = req?.originalUrl || req?.url || '';
    return INFRA_EXEMPT_PREFIXES.some((prefix) => url.startsWith(prefix));
  },
});

/**
 * Public API rate limiter:
 * 60 requests per minute per IP in production; 300 in non-production.
 */
export const publicRateLimiter = createRateLimiter({
  name: 'public',
  windowMs: 60 * 1000,
  limit: isProduction ? 60 : 300,
  message: 'Too many requests. Please wait before trying again.',
});

export const apiRateLimiter = globalLimiter;
export default globalLimiter;
