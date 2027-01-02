import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  handleSandboxDeskTool,
  handleSandboxMcp,
  handleSandboxPair,
  handleSandboxPublicProof,
  handleSandboxScenario,
  handleSandboxVault,
} from './handler'
import {
  SANDBOX_API_KEY,
  SANDBOX_DONE_PROOF_ID,
  SANDBOX_DONE_REFERENCE,
  SANDBOX_PAYMENT_REFERENCE,
  SANDBOX_PROOF_ID,
  sandboxProofLookup,
} from './fixtures'
import { sandboxRoutingScenario } from './scenario'
import { sandboxWideScenario } from './wideScenario'
import { resetSandboxRateLimitForTests, SANDBOX_RATE_LIMIT_PER_MINUTE } from './rateLimit'

describe('sandbox handler', () => {
  beforeEach(() => {
    resetSandboxRateLimitForTests()
  })

  it('pairs with the public sandbox code and rejects a live-looking code', () => {
    const paired = handleSandboxPair({ code: 'SANDBOX', name: 'Cursor' }, 'test-ip')
    assert.equal(paired.status, 200)
    assert.equal(paired.json.api_key, SANDBOX_API_KEY)
    const rejected = handleSandboxPair({ code: 'ABCD-EFGH' }, 'test-ip')
    assert.equal(rejected.status, 400)
  })

  it('keeps journey slots, proof lookup and the public proof on the same part counts', () => {
    const payments = handleSandboxDeskTool({
      tool: 'get_payments',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(payments.status, 200)
    const journeys = payments.json.journeys as Array<{
      paymentReference: string
      slots: Array<{ status: string; amountZar: number }>
    }>
    const partial = journeys.find((journey) => journey.paymentReference === SANDBOX_PAYMENT_REFERENCE)
    assert.ok(partial)
    assert.deepEqual(
      partial?.slots.map((slot) => slot.status),
      ['paid', 'moved', 'planned'],
    )
    assert.equal('routingDecision' in (partial || {}), false)

    const proof = handleSandboxDeskTool({
      tool: 'get_proof',
      body: { paymentReference: SANDBOX_PAYMENT_REFERENCE },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(proof.status, 200)
    assert.equal(proof.json.status, 'partial')
    const parts = proof.json.parts as Array<{
      partNo: number
      partTotal: number
      amountZar: number
      proofStatus: string
      proof: { id: string; partNo: number; partTotal: number; payoutAmountZar: number } | null
    }>
    assert.equal(parts.length, partial?.slots.length)
    assert.deepEqual(
      parts.map((part) => part.partTotal),
      [3, 3, 3],
    )
    assert.deepEqual(
      parts.map((part) => part.amountZar),
      partial?.slots.map((slot) => slot.amountZar),
    )
    assert.equal(parts[0]?.proofStatus, 'published')
    assert.equal(parts[1]?.proofStatus, 'delayed')
    assert.equal(parts[2]?.proofStatus, 'not_paid')
    assert.equal(parts[0]?.proof?.partTotal, 3)
    assert.equal(parts[0]?.proof?.payoutAmountZar, 10000)

    const publicProof = handleSandboxPublicProof(SANDBOX_PROOF_ID, 'test-ip')
    assert.equal(publicProof.status, 200)
    assert.equal(publicProof.json.id, SANDBOX_PROOF_ID)
    assert.equal(publicProof.json.partNo, 1)
    assert.equal(publicProof.json.partTotal, 3)
    assert.equal(publicProof.json.paymentReference, SANDBOX_PAYMENT_REFERENCE)
    assert.equal(publicProof.json.payoutAmountZar, parts[0]?.amountZar)
    assert.equal('userId' in publicProof.json, false)

    const doneProof = handleSandboxPublicProof(SANDBOX_DONE_PROOF_ID, 'test-ip')
    assert.equal(doneProof.json.partTotal, 1)
    assert.equal(doneProof.json.paymentReference, SANDBOX_DONE_REFERENCE)
  })

  it('matches production proof statuses for moved and planned part queries', () => {
    const moved = handleSandboxDeskTool({
      tool: 'get_proof',
      body: { paymentReference: SANDBOX_PAYMENT_REFERENCE, partNo: 2 },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const planned = handleSandboxDeskTool({
      tool: 'get_proof',
      body: { paymentReference: SANDBOX_PAYMENT_REFERENCE, partNo: 3 },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(moved.json.status, 'delayed')
    assert.equal(planned.json.status, 'not_paid')
    assert.equal(sandboxProofLookup(SANDBOX_PAYMENT_REFERENCE, null).status, 'partial')
    assert.equal(sandboxProofLookup(SANDBOX_DONE_REFERENCE, null).status, 'published')
  })

  it('returns unassessed sandbox cycle-risk and production-shaped capacity', () => {
    const denied = handleSandboxVault({
      method: 'GET',
      segments: ['cycle-risk'],
      body: {},
      authorization: null,
      ip: 'test-ip',
    })
    assert.equal(denied.status, 401)
    const risk = handleSandboxVault({
      method: 'GET',
      segments: ['cycle-risk'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(risk.status, 200)
    assert.equal(risk.json.risk, null)
    assert.equal(risk.json.level, 'unassessed')
    assert.equal((risk.json.assessment as { empirical: boolean }).empirical, false)
    assert.ok(risk.json.indicators)

    const capacity = handleSandboxVault({
      method: 'GET',
      segments: ['capacity'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const current = capacity.json.current as { remainingDemandUsdc: number; demandUsdc: number }
    const indicators = risk.json.indicators as { remainingDemandUsdc: { value: number } }
    assert.equal(capacity.status, 200)
    assert.equal(current.remainingDemandUsdc, 500)
    assert.equal(indicators.remainingDemandUsdc.value, current.remainingDemandUsdc)
  })

  it('returns a provider cycle statement instead of cycle history', () => {
    const statement = handleSandboxVault({
      method: 'GET',
      segments: ['cycles', '2026-12-21', 'statement'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const proof = handleSandboxVault({
      method: 'GET',
      segments: ['cycles', '2026-12-21', 'proof'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const commitments = handleSandboxVault({
      method: 'GET',
      segments: ['cycles', '2026-12-21', 'commitments'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(statement.status, 200)
    assert.equal(statement.json.cycleDay, '2026-12-21')
    assert.equal((statement.json.statement as { closingCapitalUnits: string }).closingCapitalUnits, '8017142857')
    assert.equal(proof.status, 200)
    assert.equal((proof.json.bundle as { schema: string }).schema, 'paga.cycle.statement.bundle.v1')
    assert.equal(commitments.status, 200)
    assert.equal(Array.isArray(commitments.json.revisions), true)
  })

  it('returns the recorded routing replay without live execution fields', () => {
    const scenario = handleSandboxScenario('test-ip')
    assert.equal(scenario.status, 200)
    assert.equal(scenario.json.kind, 'simulated_replay')
    assert.equal(scenario.json.liveExecution, false)
    assert.equal(scenario.json.paymentReference, SANDBOX_PAYMENT_REFERENCE)
    assert.deepEqual(scenario.json, sandboxRoutingScenario)
    const reallocation = (scenario.json.stages as unknown as Array<Record<string, unknown>>).find(
      (stage) => stage.id === 'reallocation',
    )
    assert.deepEqual(reallocation?.allocationWithoutNewEvidence, [{ route: 'ROUTE_NORTH', amountZar: 12000 }])
    const wide = handleSandboxScenario('test-ip', 'SANDBOX-WIDE')
    assert.equal(wide.status, 200)
    assert.deepEqual(wide.json, sandboxWideScenario)
    const unknown = handleSandboxScenario('test-ip', 'NOT-A-PAYMENT')
    assert.equal(unknown.status, 400)
    assert.equal(unknown.json.error, 'unknown payment')
  })

  it('lists sandbox MCP tools by scope and keeps REST and MCP payment payloads aligned', () => {
    const unpaired = handleSandboxMcp({
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
      authorization: null,
      ip: 'test-ip',
    })
    const unpairedTools = ((unpaired.json.result as { tools: Array<{ name: string }> }).tools || []).map(
      (tool) => tool.name,
    )
    assert.ok(unpairedTools.includes('get_payments'))
    assert.ok(unpairedTools.includes('get_calendar'))
    assert.ok(unpairedTools.includes('get_events'))
    assert.equal(unpairedTools.includes('get_capacity'), false)

    const paired = handleSandboxMcp({
      body: { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const pairedTools = ((paired.json.result as { tools: Array<{ name: string }> }).tools || []).map(
      (tool) => tool.name,
    )
    assert.ok(pairedTools.includes('get_capacity'))
    assert.ok(pairedTools.includes('get_cycle_risk'))

    const rest = handleSandboxDeskTool({
      tool: 'get_payments',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const mcp = handleSandboxMcp({
      body: {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'get_payments', arguments: {} },
      },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    const structured = (mcp.json.result as { structuredContent: unknown }).structuredContent
    assert.deepEqual(structured, rest.json)

    const mcpCapacity = handleSandboxMcp({
      body: {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'get_capacity', arguments: {} },
      },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal((mcpCapacity.json.result as { isError: boolean }).isError, false)
    assert.ok((mcpCapacity.json.result as { structuredContent: { current: unknown } }).structuredContent.current)
  })

  it('returns the published operating calendar and rejects an unpublished year', () => {
    const calendar = handleSandboxDeskTool({
      tool: 'get_calendar',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(calendar.status, 200)
    assert.equal(calendar.json.timezone, 'Africa/Johannesburg')
    assert.deepEqual(calendar.json.releaseTimesSast, ['09:00', '11:00', '13:00', '15:00', '17:00'])
    assert.deepEqual(calendar.json.years, ['2026'])
    assert.match(String(calendar.json.note), /does not skip a date/)

    const unpublished = handleSandboxDeskTool({
      tool: 'get_calendar',
      body: { year: 2027 },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(unpublished.status, 400)
    assert.equal(unpublished.json.error, 'year is not published')
  })

  it('returns sandbox settlement events that match the recorded journey snapshot', () => {
    const feed = handleSandboxDeskTool({
      tool: 'get_events',
      body: { paymentReference: SANDBOX_PAYMENT_REFERENCE },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(feed.status, 200)
    const events = feed.json.events as Array<{ type: string; paymentReference: string | null; partNo: number | null }>
    assert.deepEqual(
      events.map((event) => event.type),
      ['journey.accepted', 'slot.paid', 'slot.moved'],
    )
    assert.equal(events.every((event) => event.paymentReference === SANDBOX_PAYMENT_REFERENCE), true)
    assert.equal(events[1]?.partNo, 1)
    assert.equal(events[2]?.partNo, 2)

    const done = handleSandboxDeskTool({
      tool: 'get_events',
      body: { paymentReference: SANDBOX_DONE_REFERENCE },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.deepEqual(
      (done.json.events as Array<{ type: string }>).map((event) => event.type),
      ['journey.accepted', 'slot.paid', 'journey.completed'],
    )

    const paged = handleSandboxDeskTool({
      tool: 'get_events',
      body: { limit: 2 },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal((paged.json.events as unknown[]).length, 2)
    assert.equal(paged.json.hasMore, true)
    const next = handleSandboxDeskTool({
      tool: 'get_events',
      body: { cursor: paged.json.nextCursor, limit: 2 },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(next.status, 200)
    assert.ok((next.json.events as unknown[]).length >= 1)
  })

  it('returns 429 after the sandbox per-IP cap and does not share that cap across clients', () => {
    for (let i = 0; i < SANDBOX_RATE_LIMIT_PER_MINUTE; i += 1) {
      const ok = handleSandboxDeskTool({
        tool: 'get_rates',
        body: {},
        authorization: `Bearer ${SANDBOX_API_KEY}`,
        ip: 'client-a',
      })
      assert.equal(ok.status, 200)
    }
    const limited = handleSandboxDeskTool({
      tool: 'get_rates',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'client-a',
    })
    assert.equal(limited.status, 429)
    const otherClient = handleSandboxDeskTool({
      tool: 'get_rates',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'client-b',
    })
    assert.equal(otherClient.status, 200)
  })
})
