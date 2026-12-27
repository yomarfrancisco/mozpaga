const WINDOW_MS = 60_000
export const SANDBOX_RATE_LIMIT_PER_MINUTE = 60

const hits = new Map<string, number[]>()

export function takeSandboxToken(key: string, nowMs = Date.now()): boolean {
  const windowStart = nowMs - WINDOW_MS
  const recent = (hits.get(key) || []).filter((stamp) => stamp > windowStart)
  if (recent.length >= SANDBOX_RATE_LIMIT_PER_MINUTE) {
    hits.set(key, recent)
    return false
  }
  recent.push(nowMs)
  hits.set(key, recent)
  return true
}

export function resetSandboxRateLimitForTests() {
  hits.clear()
}
