import { createRateLimiter, isProduction } from './rateLimitHandler.js';

/**
 * Reports, Analytics & Dashboard aggregation rate limiter:
 * 60 requests per minute per user/IP in production; 300 in non-production.
 */
export const reportLimiter = createRateLimiter({
  name: 'report',
  windowMs: 60 * 1000,
  limit: isProduction ? 60 : 300,
  keyMode: 'user_or_ip',
  message: 'Too many report or analytics requests. Please try again shortly.',
});

export default reportLimiter;
