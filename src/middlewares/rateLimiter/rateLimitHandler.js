import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import env from '../../config/env.js';
import {
  buildRateLimitInfo,
  applyRateLimitHeaders,
} from './rateLimitInfo.middleware.js';

export const isProduction = Boolean(
  env.IS_PRODUCTION || env.NODE_ENV === 'production'
);

/**
 * Resolve rate-limit bucket key cleanly (supports IP-only or authenticated user + IP fallback).
 * Uses express-rate-limit's `ipKeyGenerator` so IPv6 subnets are normalized without validation errors.
 */
export const buildClientKeyGenerator = (prefix = 'rl', keyMode = 'ip') => {
  return (req) => {
    const rawIp = req?.ip || req?.socket?.remoteAddress || '127.0.0.1';
    const normalizedIp = ipKeyGenerator(rawIp);

    if (keyMode === 'user_or_ip') {
      const userId = req?.user?.id ?? req?.user?.userId ?? null;
      if (userId !== null && userId !== undefined) {
        return `${prefix}:user:${userId}`;
      }
    }

    if (keyMode === 'ip_and_identifier') {
      const identifier = req?.body?.identifier ?? req?.body?.email ?? req?.body?.username;
      if (identifier) {
        return `${prefix}:${normalizedIp}:${String(identifier).trim().toLowerCase()}`;
      }
    }

    return `${prefix}:${normalizedIp}`;
  };
};

/**
 * Standardized 429 Too Many Requests JSON response handler.
 */
export const rateLimitHandler = (
  message = 'Too many requests. Please try again later.',
  code = 'RATE_LIMIT_EXCEEDED',
  options = {}
) => {
  const {
    name = 'rateLimiter',
    headerPrefix = null,
    includeRateLimitInfo = false,
  } = options;

  return (req, res) => {
    const retryAfterHeader = res.getHeader('Retry-After');
    const retryAfterNum =
      retryAfterHeader !== undefined && retryAfterHeader !== null && retryAfterHeader !== ''
        ? Number(retryAfterHeader)
        : null;

    let rateLimitPayload = null;
    if (req?.rateLimit) {
      const builtInfo = buildRateLimitInfo(req.rateLimit, {
        name,
        includeRequestAttempt: true,
      });

      res.locals = res.locals || {};
      if (includeRateLimitInfo) {
        rateLimitPayload = builtInfo;
        if (headerPrefix) {
          applyRateLimitHeaders(res, rateLimitPayload, headerPrefix);
        } else {
          res.locals.rateLimitInfo = rateLimitPayload;
        }
      } else {
        res.locals._rateLimitDebug = builtInfo;
      }
    } else if (name) {
      res.locals = res.locals || {};
      res.locals._rateLimitDebug = {
        name,
        maxAttempts: null,
        attemptsUsed: null,
        remainingAttempts: 0,
        isLimitReached: true,
        resetAt: null,
      };
    }

    const effectiveRetryAfter = Number.isFinite(retryAfterNum)
      ? Math.max(1, retryAfterNum)
      : rateLimitPayload?.retryAfterSeconds ?? null;

    if (rateLimitPayload) {
      const normalizedPayload =
        effectiveRetryAfter !== null && rateLimitPayload.retryAfterSeconds !== effectiveRetryAfter
          ? { ...rateLimitPayload, retryAfterSeconds: effectiveRetryAfter }
          : rateLimitPayload;

      return res.status(429).json({
        success: false,
        status: 429,
        code,
        message,
        retryAfter: effectiveRetryAfter,
        retryAfterSeconds: effectiveRetryAfter,
        rateLimit: normalizedPayload,
      });
    }

    return res.status(429).json({
      success: false,
      status: 429,
      code,
      message,
      retryAfter: effectiveRetryAfter,
      retryAfterSeconds: effectiveRetryAfter,
      timestamp: new Date().toISOString(),
    });
  };
};

/**
 * Shared rate-limiter factory powered by express-rate-limit (draft-8 standard headers).
 */
export const createRateLimiter = ({
  name = 'rateLimiter',
  windowMs,
  limit,
  message = 'Too many requests. Please try again later.',
  code = 'RATE_LIMIT_EXCEEDED',
  headerPrefix = null,
  includeRateLimitInfo = false,
  skipSuccessfulRequests = false,
  skipFailedRequests = false,
  keyMode = 'ip',
  skip = () => false,
} = {}) => {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    skipFailedRequests,
    keyGenerator: buildClientKeyGenerator(name, keyMode),
    handler: rateLimitHandler(message, code, {
      name,
      headerPrefix,
      includeRateLimitInfo,
    }),
    skip,
    passOnStoreError: !isProduction,
    validate: {
      trustProxy: false,
      xForwardedForHeader: false,
      creationStack: false,
    },
  });
};

export default {
  isProduction,
  buildClientKeyGenerator,
  rateLimitHandler,
  createRateLimiter,
};
