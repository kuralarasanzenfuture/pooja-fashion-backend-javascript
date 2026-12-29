import { createRateLimiter, isProduction } from './rateLimitHandler.js';

/**
 * Password reset / verification / security-sensitive actions rate limiter:
 * 5 requests per hour in production; 20 in non-production.
 * Keyed by authenticated user when logged in, falling back to client IP.
 */
export const sensitiveRateLimiter = createRateLimiter({
  name: 'sensitive',
  headerPrefix: 'X-Sensitive-Attempts',
  includeRateLimitInfo: true,
  windowMs: 60 * 60 * 1000,
  limit: isProduction ? 5 : 20,
  keyMode: 'user_or_ip',
  message: 'Too many verification requests. Please try again later.',
});

export const passwordResetLimiter = sensitiveRateLimiter;
export default sensitiveRateLimiter;
