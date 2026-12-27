import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { buildDeskOpenApi } from '../src/lib/desk/deskOpenApi'
import {
  CORRIDOR_TOOLS,
  VAULT_ALLOCATE_TOOLS,
  toolsForScopes,
} from '../src/lib/paga/unifiedMcpCatalog'
import {
  buildOpenApiDocument,
  VAULT_REST_OPERATIONS,
} from '../src/lib/vault/vaultAgentTransport'
import {
  deskExamples,
  journeyPartialExample,
  MCP_TOOL_TO_EXAMPLE,
  payoutRulesExample,
  PUBLIC_PROOF_EXAMPLE,
  vaultExamples,
} from '../src/lib/docs/agentApiFixtures'
import { renderMcpToolsReference } from '../src/lib/docs/renderMcpReference'
import {
  formatPayoutWhenLabel,
  payoutRulesPayload,
  serializeJourney,
  serializeJourneySlot,
} from '../functions/src/desk/corridorPayoutRead'
import {
  convertMznToZar,
  convertZarToMzn,
} from '../functions/src/desk/operatorDeskState'
import { sastToUtcMs } from '../functions/src/routing/routingTime'
import type { PayoutJourney } from '../functions/src/treasury/payoutJourney'

const ROOT = path.join(process.cwd(), 'docs', 'gitbook')

function jsonExample(response: unknown): unknown {
  const content = (response as { content?: { 'application/json'?: { example?: unknown } } })
    ?.content?.['application/json']
  return content?.example
}

function keysOf(value: unknown): string[] {
  return value && typeof value === 'object' ? Object.keys(value as object).sort() : []
}

describe('docs accuracy against implementation', () => {
  it('gives every desk REST operation a complete JSON example', () => {
    const doc = buildDeskOpenApi()
    for (const [route, methods] of Object.entries(doc.paths)) {
      const post = methods.post as { responses?: Record<string, unknown>; deprecated?: boolean }
      const code = post.deprecated ? '403' : '200'
      const example = jsonExample(post.responses?.[code])
      assert.ok(example && typeof example === 'object', `${route} is missing a JSON example`)
    }
  })

  it('gives every vault REST operation a complete JSON example', () => {
    const doc = buildOpenApiDocument()
    for (const op of VAULT_REST_OPERATIONS) {
      const pathItem = doc.paths[op.path] as Record<string, { responses?: Record<string, unknown> }>
      const operation = pathItem?.[op.method.toLowerCase()]
      const example = jsonExample(operation?.responses?.['200'])
      assert.ok(example && typeof example === 'object', `${op.method} ${op.path} is missing a JSON example`)
    }
  })

  it('matches payout rules and conversion helpers to the live serializers', () => {
    assert.deepEqual(payoutRulesExample, payoutRulesPayload())
    assert.equal(deskExamples.get_rates.convert.zarToMzn['1000'], convertZarToMzn(1000, 4.25))
    assert.equal(deskExamples.get_rates.convert.zarToMzn['95000'], convertZarToMzn(95_000, 4.25))
    assert.equal(deskExamples.get_rates.convert.mznToZar['100000'], convertMznToZar(100_000, 4.25))
    assert.equal(deskExamples.get_rates.convert.mznToZar['300000'], convertMznToZar(300_000, 4.25))
  })

  it('matches journey examples to serializeJourney, including labels', () => {
    const accepted = sastToUtcMs(2026, 12, 16, 14, 0, 0)
    const immediateAt = sastToUtcMs(2026, 12, 16, 15, 0, 0)
    const paidAt = sastToUtcMs(2026, 12, 16, 15, 10, 0)
    const next = sastToUtcMs(2026, 12, 17, 11, 0, 0)
    const journey = {
      complete: false,
      nextSlotAtMs: next,
      totalZar: 22000,
      immediateZar: 10000,
      paidZar: 10000,
      acceptedAtMs: accepted,
      mznAccepted: 93500,
      sellRate: 4.25,
      paymentReference: 'EXAMPLE-REF',
      payoutBankTag: 'ABSA',
      slots: [
        {
          id: 'example-journey-imm',
          kind: 'immediate',
          index: 0,
          cycleKey: '2026-12-16',
          plannedAtMs: immediateAt,
          originalPlannedAtMs: immediateAt,
          plannedAmountZar: 10000,
          status: 'paid',
          paidAmountZar: 10000,
          paidAtMs: paidAt,
          payments: [],
          movedAtMs: null,
          moves: [],
          instructedAtMs: null,
        },
        {
          id: 'example-journey-s1',
          kind: 'slot',
          index: 1,
          cycleKey: '2026-12-17',
          plannedAtMs: next,
          originalPlannedAtMs: next,
          plannedAmountZar: 12000,
          status: 'planned',
          paidAmountZar: 0,
          paidAtMs: null,
          payments: [],
          movedAtMs: null,
          moves: [],
          instructedAtMs: null,
        },
      ],
    } as unknown as PayoutJourney
    const serialized = serializeJourney(journey)
    assert.deepEqual(keysOf(journeyPartialExample), keysOf(serialized))
    assert.deepEqual(keysOf(journeyPartialExample.slots[0]), keysOf(serializeJourneySlot(journey.slots[0]!)))
    assert.equal(journeyPartialExample.acceptedAtLabel, formatPayoutWhenLabel(accepted))
    assert.equal(journeyPartialExample.nextLandingLabel, formatPayoutWhenLabel(next))
    assert.equal(journeyPartialExample.slots[0]?.atLabel, formatPayoutWhenLabel(immediateAt))
    assert.equal(journeyPartialExample.remainingZar, serialized.remainingZar)
    assert.equal('proofId' in deskExamples.get_payments, false)
    assert.equal(JSON.stringify(deskExamples.get_payments).includes('proofId'), false)
  })

  it('documents every unified MCP catalog tool and no vault-REST-only tools as MCP tools', () => {
    const catalog = [...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS].map((tool) => tool.name)
    const markdown = fs.readFileSync(path.join(ROOT, 'mcp', 'tools.md'), 'utf8')
    assert.equal(markdown, renderMcpToolsReference())
    for (const name of catalog) {
      assert.ok(markdown.includes(`## ${name}`), `MCP docs missing ${name}`)
      assert.ok(MCP_TOOL_TO_EXAMPLE[name], `fixture missing ${name}`)
    }
    assert.equal(catalog.length, 20)
    for (const restOnly of ['get_data_catalog', 'get_float_series', 'get_market_risk']) {
      assert.equal(catalog.includes(restOnly), false)
      assert.equal(markdown.includes(`## ${restOnly}`), false)
    }
    assert.deepEqual(
      toolsForScopes(null).map((tool) => tool.name),
      toolsForScopes(['corridor.read']).map((tool) => tool.name),
    )
    assert.ok(toolsForScopes(['corridor.read', 'vault.allocate']).some((tool) => tool.name === 'get_position'))
    assert.equal(
      toolsForScopes(['corridor.read']).some((tool) => tool.name === 'get_position'),
      false,
    )
    assert.ok(toolsForScopes(['corridor.read']).some((tool) => tool.name === 'get_proof'))
  })

  it('keeps vault REST examples aligned with handler field names', () => {
    assert.deepEqual(keysOf(vaultExamples.get_position.position), [
      'availableUsdc',
      'committedUsdc',
      'earnedUsdToday',
      'idleUsdc',
      'inUseUsdc',
      'linkedSolanaWallet',
      'note',
      'offeredUsdc',
      'pagPoints',
      'pendingWithdrawal',
      'pendingWithdrawalUsdc',
      'redeemToWallet',
      'redemptionRequestedUsdc',
      'suppliedUsdc',
      'usedUsdc',
      'withdrawableNowUsd',
    ])
    assert.equal(vaultExamples.get_cycle_risk.risk, null)
    assert.equal(vaultExamples.get_cycle_risk.level, 'unassessed')
    assert.equal(vaultExamples.get_cycle_risk.assessment.empirical, false)
    assert.equal(vaultExamples.get_cycle_risk.assessment.status, 'unassessed')
    assert.equal(vaultExamples.get_cycle_risk.assessment.sources.risk, 'unavailable')
    assert.ok(vaultExamples.get_cycle_risk.indicators)
    assert.equal(vaultExamples.get_terms.caps.maxUsdcPerCycle, 250000)
    assert.equal(vaultExamples.get_terms.caps.minMeaningfulUsdc, 5000)
    assert.ok(vaultExamples.pair.treasury)
    assert.ok(vaultExamples.pair.rest_base)
    const reads = fs.readFileSync(
      path.join(process.cwd(), 'functions/src/vault/earnAgentReads.ts'),
      'utf8',
    )
    for (const key of keysOf(vaultExamples.get_position.position)) {
      assert.ok(reads.includes(key), `position field ${key} missing from earnAgentReads`)
    }
    const risk = fs.readFileSync(path.join(process.cwd(), 'functions/src/vault/cycleRisk.ts'), 'utf8')
    assert.ok(risk.includes('unassessed'))
    assert.ok(risk.includes('elapsedHours'))
    assert.ok(risk.includes('assessment'))
    assert.ok(risk.includes('empirical'))
    assert.ok(risk.includes('indicators'))
  })

  it('documents public proof fields from the public GET handler', () => {
    const route = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/public/payout-proof/route.ts'),
      'utf8',
    )
    for (const key of keysOf(PUBLIC_PROOF_EXAMPLE)) {
      if (key === 'ok') continue
      assert.ok(route.includes(key), `public proof field ${key} missing from handler`)
    }
    const payments = fs.readFileSync(
      path.join(process.cwd(), 'functions/src/desk/routingAgent.ts'),
      'utf8',
    )
    const journeyRead = fs.readFileSync(
      path.join(process.cwd(), 'functions/src/desk/corridorPayoutRead.ts'),
      'utf8',
    )
    assert.equal(payments.includes('proofId'), false)
    assert.equal(journeyRead.includes('proofId'), false)
    const proofRead = fs.readFileSync(
      path.join(process.cwd(), 'functions/src/desk/payoutProofRead.ts'),
      'utf8',
    )
    for (const key of keysOf(PUBLIC_PROOF_EXAMPLE)) {
      if (key === 'ok') continue
      assert.ok(proofRead.includes(key), `public proof field ${key} missing from get_proof`)
    }
    assert.equal('userId' in (deskExamples.get_proof.parts[0]?.proof || {}), false)
  })
})
