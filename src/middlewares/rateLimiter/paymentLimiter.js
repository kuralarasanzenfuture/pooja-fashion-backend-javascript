import { createRateLimiter, isProduction } from './rateLimitHandler.js';

/**
 * Payment, POS checkout, receipts & disbursement mutation rate limiter:
 * Protects high-value financial write endpoints from rapid duplicate / abuse bursts.
 * GET/HEAD read requests are skipped so billing lookup UIs are not throttled.
 */
export const paymentLimiter = createRateLimiter({
  name: 'payment',
  windowMs: 5 * 60 * 1000,
  limit: isProduction ? 60 : 300,
  keyMode: 'user_or_ip',
  message: 'Too many payment requests. Please wait a moment before trying again.',
  skip: (req) => req.method === 'GET' || req.method === 'HEAD',
});

export default paymentLimiter;
