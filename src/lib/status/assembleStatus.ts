/**
 * Public operational status.
 * A component is operational only when its own check succeeds.
 * Missing or stale evidence is unknown, never healthy.
 * Bank liquidity and settlement windows are not infrastructure health.
 */

async function adminDb() {
  const { getAdminDb } = await import('@/lib/firebaseAdmin')
  return getAdminDb()
}

export type StatusState =
  | 'operational'
  | 'degraded'
  | 'partial_outage'
  | 'major_outage'
  | 'maintenance'
  | 'unknown'

export type StatusComponent = {
  id: string
  name: string
  state: StatusState
  checkedAtMs: number
  evidence: string
}

export type StatusReport = {
  ok: true
  service: 'paga'
  checkedAtMs: number
  overall: StatusState
  components: StatusComponent[]
  history: Array<{ atMs: number; overall: StatusState }>
  notes: string[]
}

const CHECK_TIMEOUT_MS = 6_000
const SETTLEMENT_STALE_MS = 20 * 60_000
const VAULT_FLOAT_STALE_MS = 45 * 60_000
const HISTORY_LIMIT = 48

function worse(a: StatusState, b: StatusState): StatusState {
  const rank: StatusState[] = [
    'operational',
    'unknown',
    'degraded',
    'maintenance',
    'partial_outage',
    'major_outage',
  ]
  return rank.indexOf(a) >= rank.indexOf(b) ? a : b
}

async function timedFetch(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function readHeartbeat(id: string): Promise<number | null> {
  try {
    const snap = await (await adminDb()).collection('opsHeartbeats').doc(id).get()
    const atMs = Number(snap.data()?.atMs)
    return Number.isFinite(atMs) && atMs > 0 ? atMs : null
  } catch {
    return null
  }
}

export async function assembleStatus(origin: string, nowMs = Date.now()): Promise<StatusReport> {
  const components: StatusComponent[] = []

  try {
    await (await adminDb()).collection('opsHeartbeats').limit(1).get()
    components.push({
      id: 'application',
      name: 'PAGA application',
      state: 'operational',
      checkedAtMs: nowMs,
      evidence: 'The status service reached application data storage.',
    })
  } catch {
    components.push({
      id: 'application',
      name: 'PAGA application',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'The status service could not reach application data storage.',
    })
  }

  try {
    const desk = await timedFetch(`${origin}/api/desk/get_calendar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    const deskJson = (await desk.json().catch(() => ({}))) as { error?: string }
    const deskOk = desk.status === 401 && deskJson.error === 'Missing Bearer token'
    components.push({
      id: 'desk',
      name: 'Operator Desk REST API',
      state: deskOk ? 'operational' : desk.status >= 500 ? 'major_outage' : 'degraded',
      checkedAtMs: nowMs,
      evidence: deskOk
        ? 'Unauthenticated get_calendar returned the documented 401 Missing Bearer token response.'
        : `Desk check returned HTTP ${desk.status}.`,
    })
  } catch {
    components.push({
      id: 'desk',
      name: 'Operator Desk REST API',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'Desk REST check did not complete.',
    })
  }

  try {
    const mcp = await timedFetch(`${origin}/api/paga/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    })
    const mcpJson = (await mcp.json().catch(() => ({}))) as { result?: { protocolVersion?: string } }
    const mcpOk = mcp.status === 200 && Boolean(mcpJson.result?.protocolVersion)
    components.push({
      id: 'mcp',
      name: 'MCP connectivity',
      state: mcpOk ? 'operational' : mcp.status >= 500 ? 'major_outage' : 'degraded',
      checkedAtMs: nowMs,
      evidence: mcpOk
        ? 'MCP initialize returned a protocol version.'
        : `MCP check returned HTTP ${mcp.status}.`,
    })
  } catch {
    components.push({
      id: 'mcp',
      name: 'MCP connectivity',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'MCP check did not complete.',
    })
  }

  const settlementAt = await readHeartbeat('payoutJourneyReleaseTick')
  components.push({
    id: 'settlement',
    name: 'Settlement processing engine',
    state:
      settlementAt == null
        ? 'unknown'
        : nowMs - settlementAt > SETTLEMENT_STALE_MS
          ? 'degraded'
          : 'operational',
    checkedAtMs: nowMs,
    evidence:
      settlementAt == null
        ? 'No settlement-engine heartbeat is available yet.'
        : nowMs - settlementAt > SETTLEMENT_STALE_MS
          ? 'The latest settlement-engine heartbeat is stale.'
          : 'A settlement-engine heartbeat was recorded within the expected job window.',
  })

  try {
    const vault = await timedFetch(`${origin}/api/vault/rest/v1/openapi.json`)
    const vaultOk = vault.status === 200
    const floatAt = await readHeartbeat('vaultFloatSnapshot')
    let vaultState: StatusState = vaultOk ? 'operational' : vault.status >= 500 ? 'major_outage' : 'degraded'
    let evidence = vaultOk
      ? 'Vault OpenAPI responded.'
      : `Vault OpenAPI returned HTTP ${vault.status}.`
    if (vaultOk && floatAt == null) {
      vaultState = 'unknown'
      evidence = 'Vault OpenAPI responded. No vault float heartbeat is available yet.'
    } else if (vaultOk && floatAt != null && nowMs - floatAt > VAULT_FLOAT_STALE_MS) {
      vaultState = 'degraded'
      evidence = 'Vault OpenAPI responded. The latest vault float heartbeat is stale.'
    } else if (vaultOk && floatAt != null) {
      evidence = 'Vault OpenAPI responded and a vault float heartbeat is current.'
    }
    components.push({
      id: 'vault',
      name: 'Vault and capital services',
      state: vaultState,
      checkedAtMs: nowMs,
      evidence,
    })
  } catch {
    components.push({
      id: 'vault',
      name: 'Vault and capital services',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'Vault check did not complete.',
    })
  }

  try {
    const proof = await timedFetch(`${origin}/api/public/payout-proof`)
    const proofJson = (await proof.json().catch(() => ({}))) as { error?: string }
    const proofOk = proof.status === 400 && proofJson.error === 'id required'
    components.push({
      id: 'proof',
      name: 'Public proof verification',
      state: proofOk ? 'operational' : proof.status >= 500 ? 'major_outage' : 'degraded',
      checkedAtMs: nowMs,
      evidence: proofOk
        ? 'Public proof lookup returned the documented 400 id required response.'
        : `Public proof check returned HTTP ${proof.status}.`,
    })
  } catch {
    components.push({
      id: 'proof',
      name: 'Public proof verification',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'Public proof check did not complete.',
    })
  }

  try {
    const docs = await timedFetch('https://docs.mozpaga.xyz/errors-and-ops')
    const text = await docs.text()
    const docsOk = docs.status === 200 && /Errors, limits and versioning/i.test(text)
    components.push({
      id: 'docs',
      name: 'Developer documentation',
      state: docsOk ? 'operational' : docs.status >= 500 ? 'major_outage' : 'degraded',
      checkedAtMs: nowMs,
      evidence: docsOk
        ? 'docs.mozpaga.xyz returned the errors, limits and versioning page.'
        : `Documentation check returned HTTP ${docs.status}.`,
    })
  } catch {
    components.push({
      id: 'docs',
      name: 'Developer documentation',
      state: 'major_outage',
      checkedAtMs: nowMs,
      evidence: 'Documentation check did not complete.',
    })
  }

  const overall = components.reduce<StatusState>((state, component) => worse(state, component.state), 'operational')
  const history = await loadHistory()
  if (process.env.VERCEL_ENV === 'production') {
    await persistSnapshot(nowMs, overall, components)
  }

  return {
    ok: true,
    service: 'paga',
    checkedAtMs: nowMs,
    overall,
    components,
    history,
    notes: [
      'This page reports PAGA infrastructure checks. It does not report bank liquidity, settlement windows, holidays, compliance holds or corridor constraints.',
      'A functioning settlement engine can observe constrained bank liquidity. That is not an infrastructure outage.',
      'Historical measurement begins when snapshots are first stored. No earlier uptime figure is published.',
      'The status page is served by the same application. A full application outage can also make this page unavailable.',
    ],
  }
}

async function loadHistory(): Promise<Array<{ atMs: number; overall: StatusState }>> {
  try {
    const snap = await (await adminDb())
      .collection('statusSnapshots')
      .orderBy('atMs', 'desc')
      .limit(HISTORY_LIMIT)
      .get()
    return snap.docs
      .map((doc) => ({
        atMs: Number(doc.data().atMs) || 0,
        overall: (doc.data().overall || 'unknown') as StatusState,
      }))
      .filter((row) => row.atMs > 0)
      .reverse()
  } catch {
    return []
  }
}

async function persistSnapshot(
  atMs: number,
  overall: StatusState,
  components: StatusComponent[],
): Promise<void> {
  try {
    const minute = new Date(atMs).toISOString().slice(0, 16).replace(/[-:T]/g, '')
    await (await adminDb())
      .collection('statusSnapshots')
      .doc(minute)
      .set(
        {
          atMs,
          overall,
          components: components.map((component) => ({
            id: component.id,
            state: component.state,
          })),
        },
        { merge: true },
      )
  } catch {
    // History is best-effort. The live check still returns.
  }
}

export function publicStatusPayload(report: StatusReport) {
  return {
    ok: report.ok,
    service: report.service,
    checkedAtMs: report.checkedAtMs,
    overall: report.overall,
    components: report.components.map((component) => ({
      id: component.id,
      name: component.name,
      state: component.state,
      checkedAtMs: component.checkedAtMs,
      evidence: component.evidence,
    })),
    history: report.history,
    notes: report.notes,
  }
}
