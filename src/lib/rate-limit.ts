interface Bucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  rateLimitStore?: Map<string, Bucket>;
};

const store = globalForRateLimit.rateLimitStore ?? new Map<string, Bucket>();
if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.rateLimitStore = store;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneBucket(timestamps: number[], windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter((t) => t > cutoff);
}

/**
 * Checks whether `key` is currently within its sliding window limit WITHOUT recording an attempt.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const bucket = store.get(key);
  const active = bucket ? pruneBucket(bucket.timestamps, windowMs, now) : [];
  if (bucket) {
    bucket.timestamps = active;
  }

  if (active.length >= maxAttempts) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - active.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Records an attempt (or failed attempt) in the sliding window.
 */
export function recordRateLimitHit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const bucket = store.get(key);
  const active = bucket ? pruneBucket(bucket.timestamps, windowMs, now) : [];
  active.push(now);
  store.set(key, { timestamps: active });

  if (active.length > maxAttempts) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - active.length),
    retryAfterSeconds: 0,
  };
}

export function clearRateLimit(key: string): void {
  store.delete(key);
}
