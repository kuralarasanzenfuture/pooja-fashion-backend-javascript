import { createRateLimiter, isProduction } from './rateLimitHandler.js';

/**
 * File & media upload rate limiter:
 * Protects multipart upload endpoints from storage exhaustion while allowing normal GET reads.
 */
export const uploadLimiter = createRateLimiter({
  name: 'upload',
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 40 : 200,
  keyMode: 'user_or_ip',
  message: 'Too many file upload requests. Please try again later.',
  skip: (req) => req.method === 'GET' || req.method === 'HEAD',
});

export default uploadLimiter;
