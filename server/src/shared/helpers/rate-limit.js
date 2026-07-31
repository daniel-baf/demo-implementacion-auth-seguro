/**
 * Minimal fixed-window rate limiter.
 *
 * In-memory on purpose: this demo runs as a single process, so a Map is enough
 * to show the idea. A real deployment would use @fastify/rate-limit backed by
 * Redis, so the counter survives restarts and is shared across instances.
 */

const buckets = new Map();
const MAX_TRACKED_KEYS = 10_000;

function prune(now) {
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
}

/**
 * Records one attempt against `key`.
 * Returns { allowed, retryAfterSec } — retryAfterSec is 0 when allowed.
 */
export function rateLimit({ key, max, windowMs, now = Date.now() }) {
  const bucket = buckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    if (buckets.size >= MAX_TRACKED_KEYS) prune(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  bucket.count += 1;
  if (bucket.count > max) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/** Test seam: drops every counter. */
export function resetRateLimits() {
  buckets.clear();
}
