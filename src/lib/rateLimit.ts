const actionBuckets = new Map<string, number[]>();

export function checkRateLimit(actionKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = actionBuckets.get(actionKey) || [];
  const valid = timestamps.filter((ts) => now - ts < windowMs);
  if (valid.length >= maxRequests) {
    actionBuckets.set(actionKey, valid);
    return false;
  }
  valid.push(now);
  actionBuckets.set(actionKey, valid);
  return true;
}
