const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_TRACKED_KEYS = 10_000;

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const failedLoginStore = new Map<string, RateLimitRecord>();

function pruneExpired(now: number): void {
  for (const [key, record] of failedLoginStore.entries()) {
    if (record.resetAt <= now) {
      failedLoginStore.delete(key);
    }
  }
}

export function getClientIp(request: Request, clientAddress?: string): string {
  const trustProxy =
    process.env.TRUST_PROXY?.trim().toLowerCase() === 'true' ||
    process.env.VERCEL === '1';

  if (trustProxy) {
    const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
    if (vercelIp) return vercelIp;

    const cfIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;

    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
      const firstIp = forwardedFor.split(',')[0]?.trim();
      if (firstIp) return firstIp;
    }
  }

  return clientAddress?.trim() || 'unknown';
}

export function checkLoginRateLimit(ip: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const record = failedLoginStore.get(ip);

  if (!record || record.resetAt <= now) {
    if (record) {
      failedLoginStore.delete(ip);
    }
    return {
      allowed: true,
      remaining: MAX_FAILED_ATTEMPTS,
      retryAfterSeconds: 0,
    };
  }

  if (record.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: MAX_FAILED_ATTEMPTS - record.count,
    retryAfterSeconds: 0,
  };
}

export function recordFailedLogin(ip: string): {
  locked: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();

  if (failedLoginStore.size >= MAX_TRACKED_KEYS) {
    pruneExpired(now);
    if (failedLoginStore.size >= MAX_TRACKED_KEYS) {
      const oldestKey = failedLoginStore.keys().next().value;
      if (oldestKey) {
        failedLoginStore.delete(oldestKey);
      }
    }
  }

  const existing = failedLoginStore.get(ip);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + WINDOW_MS;
    failedLoginStore.set(ip, { count: 1, resetAt });
    return {
      locked: false,
      remaining: MAX_FAILED_ATTEMPTS - 1,
      retryAfterSeconds: 0,
    };
  }

  existing.count += 1;
  const locked = existing.count >= MAX_FAILED_ATTEMPTS;
  return {
    locked,
    remaining: Math.max(0, MAX_FAILED_ATTEMPTS - existing.count),
    retryAfterSeconds: locked
      ? Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
      : 0,
  };
}

export function resetLoginRateLimit(ip: string): void {
  failedLoginStore.delete(ip);
}
