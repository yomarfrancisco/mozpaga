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
import { renderDeskApiReference, renderVaultApiReference } from '../src/lib/docs/renderApiReference'
import { renderMcpToolsReference } from '../src/lib/docs/renderMcpReference'
import { validateJsonSchema } from '../src/lib/docs/validateJsonSchema'

function splitMarkdownTableRow(row: string): string[] {
  const trimmed = row.trim()
  if (!trimmed.startsWith('|')) return []
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let current = ''
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]
    if (ch === '\\' && inner[i + 1] === '|') {
      current += '|'
      i += 1
      continue
    }
    if (ch === '|') {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current.trim())
  return cells
}

function assertMarkdownTableColumns(markdown: string, label: string) {
  const lines = markdown.replace(/```[\s\S]*?```/g, '').split('\n')
  let headerCount: number | null = null
  let tables = 0
  for (const line of lines) {
    if (!line.trim().startsWith('|')) {
      headerCount = null
      continue
    }
    const cells = splitMarkdownTableRow(line)
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue
    if (headerCount == null) {
      headerCount = cells.length
      tables += 1
      assert.ok(headerCount >= 2, `${label} table header has too few columns: ${line}`)
      continue
    }
    assert.equal(
      cells.length,
      headerCount,
      `${label} table row has ${cells.length} columns, expected ${headerCount}: ${line}`,
    )
  }
  assert.ok(tables > 0, `${label} has no Markdown tables`)
}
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

  it('validates every published REST and MCP request example against its schema', () => {
    const desk = buildDeskOpenApi()
    for (const [route, methods] of Object.entries(desk.paths)) {
      const post = methods.post as {
        requestBody?: { content?: { 'application/json'?: { schema?: unknown; example?: unknown } } }
        responses?: Record<string, unknown>
      }
      const json = post.requestBody?.content?.['application/json']
      if (!json?.schema) continue
      assert.ok(json.example && typeof json.example === 'object', `${route} is missing a request example`)
      assert.deepEqual(validateJsonSchema(json.example, json.schema), [], `${route} request example`)
      const response = post.responses?.['200'] || post.responses?.['403']
      const responseJson = (response as { content?: { 'application/json'?: { schema?: unknown; example?: unknown } } })
        ?.content?.['application/json']
      if (responseJson?.schema && responseJson.example) {
        assert.deepEqual(
          validateJsonSchema(responseJson.example, responseJson.schema),
          [],
          `${route} response example`,
        )
      }
    }
    const vault = buildOpenApiDocument()
    for (const op of VAULT_REST_OPERATIONS) {
      if (op.method !== 'POST') continue
      const pathItem = vault.paths[op.path] as Record<
        string,
        { requestBody?: { content?: { 'application/json'?: { schema?: unknown; example?: unknown } } } }
      >
      const json = pathItem?.post?.requestBody?.content?.['application/json']
      if (!json?.schema) continue
      assert.ok(json.example && typeof json.example === 'object', `${op.method} ${op.path} is missing a request example`)
      assert.deepEqual(
        validateJsonSchema(json.example, json.schema),
        [],
        `${op.method} ${op.path} request example`,
      )
    }
    for (const tool of [...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS]) {
      const markdown = renderMcpToolsReference()
      const match = markdown.match(
        new RegExp(`"name":"${tool.name}","arguments":(\\{.*?\\})\\}\\}'`),
      )
      assert.ok(match, `MCP docs missing example arguments for ${tool.name}`)
      const args = JSON.parse(match![1]!)
      assert.deepEqual(validateJsonSchema(args, tool.inputSchema), [], `${tool.name} MCP arguments`)
    }
    const publishedDesk = fs.readFileSync(path.join(ROOT, 'rest', 'desk.md'), 'utf8')
    const publishedVault = fs.readFileSync(path.join(ROOT, 'rest', 'vault.md'), 'utf8')
    const publishedMcp = fs.readFileSync(path.join(ROOT, 'mcp', 'tools.md'), 'utf8')
    const publishedMonitor = fs.readFileSync(path.join(ROOT, 'guides', 'monitor-settlement.md'), 'utf8')
    for (const [route, methods] of Object.entries(desk.paths)) {
      const schema = (
        methods.post as {
          requestBody?: { content?: { 'application/json'?: { schema?: unknown } } }
        }
      ).requestBody?.content?.['application/json']?.schema
      if (!schema) continue
      const section = publishedDesk.split(`## POST ${route}`)[1]?.split('\n## ')[0] || ''
      const match = section.match(/-d '(\{.*?\})'/)
      assert.ok(match, `published desk docs missing curl body for ${route}`)
      assert.deepEqual(
        validateJsonSchema(JSON.parse(match![1]!), schema),
        [],
        `published desk ${route} request example`,
      )
    }
    for (const op of VAULT_REST_OPERATIONS) {
      if (op.method !== 'POST') continue
      const pathItem = vault.paths[op.path] as Record<
        string,
        { requestBody?: { content?: { 'application/json'?: { schema?: unknown } } } }
      >
      const schema = pathItem?.post?.requestBody?.content?.['application/json']?.schema
      if (!schema) continue
      const heading = `## POST ${op.path === '/withdrawals/{id}' ? '/withdrawals/WITHDRAWAL_ID' : op.path}`
      const section = publishedVault.split(heading)[1]?.split('\n## ')[0] || ''
      const match = section.match(/-d '(\{.*?\})'/)
      assert.ok(match, `published vault docs missing curl body for ${op.path}`)
      assert.deepEqual(
        validateJsonSchema(JSON.parse(match![1]!), schema),
        [],
        `published vault ${op.path} request example`,
      )
    }
    for (const tool of [...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS]) {
      const section = publishedMcp.split(`## ${tool.name}\n`)[1]?.split('\n## ')[0] || ''
      const match = section.match(/-d '(\{.*\})'/)
      assert.ok(match, `published MCP docs missing arguments for ${tool.name}`)
      const body = JSON.parse(match![1]!) as { params?: { name?: string; arguments?: unknown } }
      assert.equal(body.params?.name, tool.name)
      assert.deepEqual(
        validateJsonSchema(body.params?.arguments || {}, tool.inputSchema),
        [],
        `published MCP ${tool.name} arguments`,
      )
    }
    const monitorProof = publishedMonitor.match(
      /POST https:\/\/www\.mozpaga\.xyz\/api\/desk\/get_proof[\s\S]*?-d '(\{.*?\})'/,
    )
    assert.ok(monitorProof, 'monitoring tutorial missing get_proof curl body')
    const proofSchema = (
      desk.paths['/get_proof'] as {
        post: { requestBody: { content: { 'application/json': { schema: unknown } } } }
      }
    ).post.requestBody.content['application/json'].schema
    assert.deepEqual(
      validateJsonSchema(JSON.parse(monitorProof![1]!), proofSchema),
      [],
      'monitoring tutorial get_proof body',
    )
    assert.match(publishedDesk, /POST \/get_proof[\s\S]*?-d '\{"paymentReference":"EXAMPLE-REF"\}'/)
    assert.equal(
      (publishedDesk.split('## POST /get_proof')[1]?.split('## POST /')[0] || '').includes("-d '{}'"),
      false,
    )
    const deskMarkdown = renderDeskApiReference()
    assert.match(deskMarkdown, /POST \/get_proof[\s\S]*?-d '\{"paymentReference":"EXAMPLE-REF"\}'/)
    const proofSection = deskMarkdown.split('## POST /get_proof')[1]?.split('## POST /')[0] || ''
    assert.equal(proofSection.includes("-d '{}'"), false)
    assert.match(proofSection, /"paymentReference": "EXAMPLE-REF"/)
    assert.equal(renderVaultApiReference().includes('"address":"AGENT_SOLANA_ADDRESS"'), true)
    const proofRequest = (
      desk.paths['/get_proof'] as {
        post: {
          requestBody: {
            content: { 'application/json': { schema: { properties: { partNo: unknown } } } }
          }
        }
      }
    ).post.requestBody.content['application/json'].schema.properties.partNo
    assert.deepEqual(proofRequest, {
      type: 'integer',
      minimum: 1,
      description: 'Optional 1-based payout part. Omit to return every part of this payment.',
    })
    const mcpProof = CORRIDOR_TOOLS.find((tool) => tool.name === 'get_proof')
    assert.deepEqual(mcpProof?.inputSchema.properties && (mcpProof.inputSchema.properties as { partNo: unknown }).partNo, {
      type: 'integer',
      minimum: 1,
      description: 'Part number, starting at 1.',
    })
  })

  it('keeps generated REST Markdown tables at a consistent column count', () => {
    const pages = [
      ['desk', renderDeskApiReference()],
      ['vault', renderVaultApiReference()],
      ['published desk', fs.readFileSync(path.join(ROOT, 'rest', 'desk.md'), 'utf8')],
      ['published vault', fs.readFileSync(path.join(ROOT, 'rest', 'vault.md'), 'utf8')],
    ] as const
    for (const [label, markdown] of pages) {
      assertMarkdownTableColumns(markdown, label)
      assert.equal(
        /(?<!\\)\| null \|/.test(markdown),
        false,
        `${label} still has an unescaped nullable type pipe`,
      )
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
      journeyId: 'EXAMPLE-REF',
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
    assert.equal(catalog.length, 26)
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
    assert.ok(toolsForScopes(['corridor.read']).some((tool) => tool.name === 'get_events'))
    assert.ok(toolsForScopes(['corridor.read']).some((tool) => tool.name === 'get_calendar'))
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

  it('keeps the sandbox quickstart aligned with sandbox proof and routing behaviour', () => {
    const sandbox = fs.readFileSync(
      path.join(process.cwd(), 'docs/gitbook/quickstart/sandbox.md'),
      'utf8',
    )
    assert.ok(sandbox.includes('partTotal: 3'))
    assert.ok(sandbox.includes('status: delayed'))
    assert.ok(sandbox.includes('status: not_paid'))
    assert.ok(sandbox.includes('/api/sandbox/scenario'))
    assert.ok(sandbox.includes('/api/sandbox/mcp'))
    assert.ok(sandbox.includes('assessment.empirical'))
    assert.ok(sandbox.includes('synthetic bank routes'))
    assert.ok(sandbox.includes('allocationWithoutNewEvidence'))
    assert.ok(sandbox.includes('all R12 000 on `ROUTE_NORTH`'))
    assert.ok(sandbox.includes('R5 000 on `ROUTE_NORTH` and R7 000 on `ROUTE_SOUTH`'))
    assert.ok(sandbox.includes('## API base URLs'))
    assert.ok(sandbox.includes('<!-- routing-replay -->'))
    assert.equal(sandbox.includes('routingDecision'), false)
    assert.equal(sandbox.includes('per sandbox key'), false)
    assert.equal(sandbox.includes('made-up routes'), false)
    assert.equal(sandbox.includes('After the sandbox key'), false)
    const visual = fs.readFileSync(path.join(process.cwd(), 'src/app/docs/SandboxRoutingReplay.tsx'), 'utf8')
    assert.ok(visual.includes("from '@/lib/sandbox/scenario'"))
    const rest = fs.readFileSync(path.join(process.cwd(), 'docs/gitbook/rest/overview.md'), 'utf8')
    assert.ok(rest.includes('## API base URLs'))
  })
})
