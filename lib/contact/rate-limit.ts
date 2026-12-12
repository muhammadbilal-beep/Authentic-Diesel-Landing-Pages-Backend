// Sliding-window limiter held in this process's memory. It resets on restart,
// and each server instance counts separately. If the backend ever runs on more
// than one instance, move the counts to a shared store such as Redis.

const requestTimes = new Map<string, number[]>();
const SWEEP_ABOVE = 5000;

export function checkRateLimit(
  key: string,
  { max, windowMs }: { max: number; windowMs: number },
  now = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const cutoff = now - windowMs;

  if (requestTimes.size > SWEEP_ABOVE) {
    for (const [otherKey, times] of requestTimes) {
      if (times[times.length - 1] <= cutoff) requestTimes.delete(otherKey);
    }
  }

  const recent = (requestTimes.get(key) ?? []).filter((time) => time > cutoff);
  if (recent.length >= max) {
    requestTimes.set(key, recent);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)),
    };
  }

  recent.push(now);
  requestTimes.set(key, recent);
  return { allowed: true };
}

export function resetRateLimits(): void {
  requestTimes.clear();
}

/**
 * Each proxy appends the address it saw to X-Forwarded-For, so only the last
 * `trustedProxies` entries can be believed. Anything before them may have been
 * typed in by the client to dodge the limit.
 */
export function getClientIp(request: Request, trustedProxies: number): string {
  const chain = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return chain[Math.max(0, chain.length - trustedProxies)] ?? "unknown";
}
