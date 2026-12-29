/**
 * Build normalized rate-limit attempt metadata from express-rate-limit's `req.rateLimit`.
 *
 * @param {object} info - `req.rateLimit` object
 * @param {object} [options]
 * @param {string} [options.name] - Logical limiter identifier (e.g. 'auth-login')
 * @param {boolean} [options.includeRequestAttempt] - Include raw attempt counter (`used`) on 429 responses
 * @returns {object|null}
 */
export const buildRateLimitInfo = (
  info,
  { name = 'auth-login', includeRequestAttempt = false } = {}
) => {
  if (!info || typeof info !== 'object') {
    return null;
  }

  const maxAttempts = Number(info.limit || 0);
  const rawUsed = Math.max(0, Number(info.used || 0));
  const attemptsUsed = Math.min(rawUsed, maxAttempts);
  const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);

  const resetDate = info.resetTime ? new Date(info.resetTime) : null;
  const hasValidReset = Boolean(resetDate && !Number.isNaN(resetDate.getTime()));
  const resetAt = hasValidReset ? resetDate.toISOString() : null;
  const retryAfterSeconds = hasValidReset
    ? Math.max(0, Math.ceil((resetDate.getTime() - Date.now()) / 1000))
    : null;

  return {
    name,
    maxAttempts,
    attemptsUsed,
    ...(includeRequestAttempt ? { requestAttempt: rawUsed } : {}),
    remainingAttempts,
    isLimitReached: remainingAttempts === 0,
    resetAt,
    retryAfterSeconds,
  };
};

/**
 * Store metadata on `res.locals.rateLimitInfo` and expose frontend headers.
 */
export const applyRateLimitHeaders = (
  res,
  metadata,
  headerPrefix = 'X-Auth-Attempts'
) => {
  if (!res || !metadata) return;

  res.locals = res.locals || {};
  res.locals.rateLimitInfo = metadata;

  if (typeof res.setHeader === 'function') {
    res.setHeader(`${headerPrefix}-Limit`, metadata.maxAttempts);
    res.setHeader(`${headerPrefix}-Used`, metadata.attemptsUsed);
    res.setHeader(`${headerPrefix}-Remaining`, metadata.remainingAttempts);

    if (metadata.resetAt) {
      res.setHeader(`${headerPrefix}-Reset`, metadata.resetAt);
    }

    if (
      metadata.retryAfterSeconds !== undefined &&
      metadata.retryAfterSeconds !== null
    ) {
      res.setHeader(`${headerPrefix}-Retry-After`, metadata.retryAfterSeconds);
    }
  }
};

/**
 * Middleware factory that exposes `req.rateLimit` attempt metadata
 * via `res.locals.rateLimitInfo` and HTTP response headers.
 */
export const createRateLimitInfoMiddleware = ({
  name = 'auth-login',
  headerPrefix = 'X-Auth-Attempts',
} = {}) => {
  return (req, res, next) => {
    const info = req.rateLimit;

    if (!info) {
      return next();
    }

    const metadata = buildRateLimitInfo(info, {
      name,
      includeRequestAttempt: false,
    });

    applyRateLimitHeaders(res, metadata, headerPrefix);
    return next();
  };
};

export const authRateLimitInfo = createRateLimitInfoMiddleware({
  name: 'auth-login',
  headerPrefix: 'X-Auth-Attempts',
});

export const sensitiveRateLimitInfo = createRateLimitInfoMiddleware({
  name: 'sensitive',
  headerPrefix: 'X-Sensitive-Attempts',
});

const HEADER_PREFIX_LIMITERS = [
  { prefix: 'x-auth-attempts', name: 'auth-login' },
  { prefix: 'x-auth-refresh-attempts', name: 'auth-refresh' },
  { prefix: 'x-auth-session-attempts', name: 'auth-session' },
  { prefix: 'x-sensitive-attempts', name: 'sensitive' },
];

const readResponseHeader = (res, headerName) => {
  if (!res || !headerName) return undefined;
  const lower = String(headerName).toLowerCase();

  if (typeof res.getHeader === 'function') {
    const val = res.getHeader(headerName) ?? res.getHeader(lower);
    if (val !== undefined && val !== null && val !== '') return val;
  }

  if (typeof res.get === 'function') {
    const val = res.get(headerName) ?? res.get(lower);
    if (val !== undefined && val !== null && val !== '') return val;
  }

  const map = res._headers || res.headers;
  if (map && typeof map === 'object') {
    if (map[lower] !== undefined) return map[lower];
    const matchedKey = Object.keys(map).find((k) => k.toLowerCase() === lower);
    if (matchedKey) return map[matchedKey];
  }

  return undefined;
};

const toFiniteNumberOrNull = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const parseDraft8RateLimitHeader = (headerValue) => {
  if (!headerValue || typeof headerValue !== 'string') return null;

  const limitMatch = headerValue.match(/limit\s*=\s*(\d+)/i);
  const remainingMatch = headerValue.match(/remaining\s*=\s*(\d+)/i);
  const resetMatch = headerValue.match(/reset\s*=\s*(\d+)/i);

  if (!limitMatch && !remainingMatch && !resetMatch) return null;

  const nameMatch = headerValue.match(/^\s*"([^"]+)"/);
  const maxAttempts = limitMatch ? Number(limitMatch[1]) : null;
  const remainingAttempts = remainingMatch ? Number(remainingMatch[1]) : null;
  const resetSeconds = resetMatch ? Number(resetMatch[1]) : null;

  return {
    name: nameMatch ? nameMatch[1] : null,
    maxAttempts: Number.isFinite(maxAttempts) ? maxAttempts : null,
    remainingAttempts: Number.isFinite(remainingAttempts) ? remainingAttempts : null,
    resetSeconds: Number.isFinite(resetSeconds) ? resetSeconds : null,
  };
};

/**
 * Extract normalized rate-limit telemetry from request/response/body/headers
 * for both terminal console logs and the API debug dashboard.
 *
 * Returns `null` when no rate-limiter telemetry is attached and status !== 429.
 */
export const extractRateLimitMetadata = ({
  req = null,
  res = null,
  responseBody = null,
  status = null,
} = {}) => {
  const effectiveStatus = toFiniteNumberOrNull(status ?? res?.statusCode);
  const isBlocked = effectiveStatus === 429;

  const bodyRateLimit =
    responseBody && typeof responseBody === 'object' && responseBody.rateLimit && typeof responseBody.rateLimit === 'object'
      ? responseBody.rateLimit
      : null;

  const localsRateLimit =
    res?.locals?.rateLimitInfo && typeof res.locals.rateLimitInfo === 'object'
      ? res.locals.rateLimitInfo
      : res?.locals?._rateLimitDebug && typeof res.locals._rateLimitDebug === 'object'
      ? res.locals._rateLimitDebug
      : null;

  const explicit = bodyRateLimit || localsRateLimit;

  let headerLimiter = null;
  for (const entry of HEADER_PREFIX_LIMITERS) {
    const hLimit = toFiniteNumberOrNull(readResponseHeader(res, `${entry.prefix}-limit`));
    const hUsed = toFiniteNumberOrNull(readResponseHeader(res, `${entry.prefix}-used`));
    const hRemaining = toFiniteNumberOrNull(readResponseHeader(res, `${entry.prefix}-remaining`));
    const hReset = readResponseHeader(res, `${entry.prefix}-reset`);

    if (hLimit !== null || hUsed !== null || hRemaining !== null || hReset) {
      headerLimiter = {
        name: entry.name,
        maxAttempts: hLimit,
        attemptsUsed: hUsed,
        remainingAttempts: hRemaining,
        resetAt: hReset ? String(hReset) : null,
      };
      break;
    }
  }

  const reqRateLimit = req?.rateLimit && typeof req.rateLimit === 'object' ? req.rateLimit : null;
  const draft8 = parseDraft8RateLimitHeader(readResponseHeader(res, 'ratelimit'));
  const retryAfterHeader = toFiniteNumberOrNull(
    readResponseHeader(res, 'retry-after') ?? responseBody?.retryAfter
  );

  if (!explicit && !headerLimiter && !reqRateLimit && !draft8 && !isBlocked) {
    return null;
  }

  const name =
    explicit?.name ||
    headerLimiter?.name ||
    draft8?.name ||
    reqRateLimit?.name ||
    (isBlocked && responseBody?.code === 'AUTH_RATE_LIMIT_EXCEEDED' ? 'auth' : null) ||
    (reqRateLimit ? 'api-rate-limit' : 'rate-limiter');

  const maxAttempts =
    toFiniteNumberOrNull(explicit?.maxAttempts) ??
    headerLimiter?.maxAttempts ??
    toFiniteNumberOrNull(reqRateLimit?.limit) ??
    draft8?.maxAttempts ??
    null;

  const rawUsed =
    toFiniteNumberOrNull(reqRateLimit?.used) ??
    toFiniteNumberOrNull(explicit?.requestAttempt) ??
    toFiniteNumberOrNull(explicit?.attemptsUsed) ??
    headerLimiter?.attemptsUsed ??
    null;

  let attemptsUsed =
    toFiniteNumberOrNull(explicit?.attemptsUsed) ??
    headerLimiter?.attemptsUsed ??
    (rawUsed !== null && maxAttempts !== null
      ? Math.min(Math.max(0, rawUsed), maxAttempts)
      : rawUsed);

  let remainingAttempts =
    isBlocked
      ? 0
      : toFiniteNumberOrNull(explicit?.remainingAttempts) ??
        headerLimiter?.remainingAttempts ??
        toFiniteNumberOrNull(reqRateLimit?.remaining) ??
        draft8?.remainingAttempts ??
        (maxAttempts !== null && attemptsUsed !== null
          ? Math.max(0, maxAttempts - attemptsUsed)
          : null);

  if (attemptsUsed === null && maxAttempts !== null && remainingAttempts !== null) {
    attemptsUsed = Math.max(0, maxAttempts - remainingAttempts);
  }

  if (isBlocked && maxAttempts !== null && attemptsUsed === null) {
    attemptsUsed = maxAttempts;
  }

  const explicitRequestAttempt = toFiniteNumberOrNull(explicit?.requestAttempt);
  const requestAttempt =
    explicitRequestAttempt ??
    (isBlocked && rawUsed !== null && maxAttempts !== null && rawUsed > maxAttempts
      ? rawUsed
      : isBlocked && attemptsUsed !== null
      ? attemptsUsed + 1
      : null);

  const resetAt =
    explicit?.resetAt ||
    headerLimiter?.resetAt ||
    (reqRateLimit?.resetTime ? new Date(reqRateLimit.resetTime).toISOString() : null) ||
    (draft8?.resetSeconds !== null
      ? new Date(Date.now() + draft8.resetSeconds * 1000).toISOString()
      : null);

  let retryAfterSeconds = retryAfterHeader ?? draft8?.resetSeconds ?? null;
  if (retryAfterSeconds === null && resetAt) {
    const msLeft = new Date(resetAt).getTime() - Date.now();
    if (Number.isFinite(msLeft)) {
      retryAfterSeconds = Math.max(0, Math.ceil(msLeft / 1000));
    }
  }

  const isLimitReached = Boolean(
    isBlocked ||
      explicit?.isLimitReached ||
      (remainingAttempts !== null && remainingAttempts <= 0)
  );

  let usedPercent = null;
  if (maxAttempts !== null && maxAttempts > 0 && attemptsUsed !== null) {
    usedPercent = Math.min(100, Math.max(0, Math.round((attemptsUsed / maxAttempts) * 100)));
  } else if (isBlocked) {
    usedPercent = 100;
  }

  return {
    name,
    maxAttempts,
    attemptsUsed,
    ...(requestAttempt !== null ? { requestAttempt } : {}),
    remainingAttempts,
    usedPercent,
    isLimitReached,
    isBlocked,
    resetAt,
    retryAfterSeconds,
    code: responseBody?.code || (isBlocked ? 'RATE_LIMIT_EXCEEDED' : null),
  };
};

export default {
  buildRateLimitInfo,
  applyRateLimitHeaders,
  createRateLimitInfoMiddleware,
  authRateLimitInfo,
  sensitiveRateLimitInfo,
  extractRateLimitMetadata,
};
