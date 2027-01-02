/** Request, response and error schemas for the vault REST OpenAPI document. */

import { vaultExamples } from '../docs/agentApiFixtures'

type Schema = Record<string, unknown>

const errorSchema: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
  },
}

const needsSiwsSchema: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', enum: [false] },
    needsSiws: { type: 'boolean', enum: [true] },
    challenge: { type: 'object', additionalProperties: true },
    openInApp: { type: 'string' },
    propose: { type: 'object', additionalProperties: true },
    note: { type: 'string' },
  },
}

const withdrawalSchema: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    amountUsdc: { type: 'number' },
    status: { type: 'string', enum: ['processing', 'scheduled', 'paid'] },
    expectedByMs: { type: 'number' },
    expectedByLabel: { type: 'string' },
    toWallet: { type: 'string' },
    createdAtMs: { type: 'number' },
    paidAtMs: { type: ['number', 'null'] },
    txHash: { type: ['string', 'null'] },
  },
}

const opportunitySchema: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    atMs: { type: 'number' },
    cycleDay: { type: 'string' },
    corridor: { type: 'string' },
    cycleReturnPct: { type: 'number' },
    lockHours: { type: 'number' },
    cutoff: { type: 'string' },
    returnAt: { type: 'string' },
    demandUsdc: { type: 'number' },
    openOfferUsdc: { type: 'number' },
    filledUsdc: { type: 'number' },
    utilizationPct: { type: 'number' },
    status: { type: 'string' },
    expectedMarginUsdc: { type: ['number', 'null'] },
    realizedMarginUsdc: { type: ['number', 'null'] },
    shortfallZar: { type: ['number', 'null'] },
    usdZar: { type: ['number', 'null'] },
  },
}

function jsonResponse(description: string, schema: Schema, example?: unknown) {
  return {
    description,
    content: {
      'application/json': {
        schema,
        ...(example !== undefined ? { example } : {}),
      },
    },
  }
}

const errorResponses = {
  '400': jsonResponse('Validation failed', errorSchema, { error: 'wallet / address required' }),
  '401': jsonResponse('Missing, invalid or revoked api_key', errorSchema, vaultExamples.unauthorized),
  '403': jsonResponse('Scope missing or mandate inactive', errorSchema, vaultExamples.forbidden),
  '404': jsonResponse('Not found', errorSchema, {
    ok: false,
    error: 'Withdrawal not found',
    id: 'WITHDRAWAL_ID',
  }),
}

const success: Record<string, Schema> = {
  pair: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      api_key: { type: 'string' },
      agent_name: { type: 'string' },
      scopes: { type: 'array', items: { type: 'string' } },
      desk_mandate: { type: 'object', additionalProperties: true },
      vault_mandate: { type: ['object', 'null'], additionalProperties: true },
      mcp_server: { type: 'string' },
      desk_rest: { type: 'string' },
      vault_rest: { type: 'string' },
      openapi_desk: { type: 'string' },
      openapi_vault: { type: 'string' },
      treasury: { type: 'string' },
      mint: { type: 'string' },
      fundFirst: { type: 'string' },
      rest_base: { type: 'string' },
      openapi: { type: 'string' },
      note: { type: 'string' },
    },
  },
  get_mandate: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      job: { type: 'string' },
      mandate: { type: 'object', additionalProperties: true },
      status: { type: 'string' },
      name: { type: ['string', 'null'] },
      agentWallet: { type: ['string', 'null'] },
      treasury: { type: 'string' },
      mint: { type: 'string' },
      fundFirst: { type: 'string' },
      authMode: { type: 'string' },
      firstJobTools: { type: 'array', items: { type: 'string' } },
    },
  },
  get_capacity: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      current: {
        type: 'object',
        additionalProperties: true,
        properties: {
          cycleDay: { type: 'string' },
          status: { type: 'string' },
          cycleReturnPct: { type: 'number' },
          lockHours: { type: 'number' },
          cutoff: { type: 'string' },
          returnAt: { type: 'string' },
          demandUsdc: { type: 'number' },
          filledUsdc: { type: 'number' },
          openOfferUsdc: { type: 'number' },
          utilizationPct: { type: 'number' },
          remainingDemandUsdc: { type: 'number' },
          openCapacityUsdc: { type: 'number' },
        },
      },
      next: { type: 'object', additionalProperties: true },
      mandate: { type: 'object', additionalProperties: true },
    },
  },
  get_position: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      position: {
        type: 'object',
        additionalProperties: true,
        properties: {
          availableUsdc: { type: 'number' },
          committedUsdc: { type: 'number' },
          inUseUsdc: { type: 'number' },
          pendingWithdrawalUsdc: { type: 'number' },
          pagPoints: { type: 'number' },
          pendingWithdrawal: { ...withdrawalSchema, type: ['object', 'null'] },
          idleUsdc: { type: 'number' },
          offeredUsdc: { type: 'number' },
          usedUsdc: { type: 'number' },
          suppliedUsdc: { type: 'number' },
          redeemToWallet: { type: ['string', 'null'] },
        },
      },
    },
  },
  get_terms: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      corridor: { type: 'string' },
      deposit: { type: 'object', additionalProperties: true },
      caps: { type: 'object', additionalProperties: true },
      cycle: { type: 'object', additionalProperties: true },
      rewards: { type: 'object', additionalProperties: true },
      withdrawal: { type: 'object', additionalProperties: true },
      auth: { type: 'object', additionalProperties: true },
    },
  },
  get_risk_disclosure: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      disclosures: { type: 'array', items: { type: 'string' } },
    },
  },
  get_cycle_history: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      cycles: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: true,
          properties: {
            cycleDay: { type: 'string' },
            status: { type: 'string' },
            cycleReturnPct: { type: 'number' },
            demandUsdc: { type: 'number' },
            filledUsdc: { type: 'number' },
            utilizationPct: { type: 'number' },
            expectedMarginUsdc: { type: ['number', 'null'] },
            realizedMarginUsdc: { type: ['number', 'null'] },
            lockHours: { type: 'number' },
            atMs: { type: 'number' },
          },
        },
      },
    },
  },
  get_cycle_statement: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      cycleDay: { type: 'string' },
      revision: { type: 'number' },
      latestRevision: { type: 'number' },
      statement: { type: 'object', additionalProperties: true },
      presentation: { type: 'object', additionalProperties: true },
      publication: { type: 'string' },
      signature: { type: ['string', 'null'] },
      explorerUrl: { type: ['string', 'null'] },
      merkleRoot: { type: 'string' },
      previousRoot: { type: ['string', 'null'] },
      publisher: { type: 'string' },
      network: { type: 'string' },
      history: { type: 'array', items: { type: 'object', additionalProperties: true } },
    },
  },
  get_cycle_statement_proof: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      bundle: { type: 'object', additionalProperties: true },
      presentation: { type: 'object', additionalProperties: true },
      note: { type: 'string' },
    },
  },
  get_cycle_commitments: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      cycleDay: { type: 'string' },
      revisions: { type: 'array', items: { type: 'object', additionalProperties: true } },
    },
  },
  get_cycle_risk: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      cycles: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: true,
          properties: {
            date: { type: 'string' },
            hours: { type: ['number', 'null'] },
            onTime: { type: ['boolean', 'null'] },
            filledUsdc: { type: ['number', 'null'] },
            demandUsdc: { type: ['number', 'null'] },
            accountingIntervalHours: { type: ['number', 'null'] },
            durationDefinition: { type: 'string' },
            capitalDeployed: { type: 'boolean' },
          },
        },
      },
      live: {
        type: 'object',
        additionalProperties: true,
        properties: {
          startedAt: { type: 'number' },
          elapsedHours: { type: 'number' },
          dueAt: { type: 'number' },
        },
      },
      risk: {
        type: ['object', 'null'],
        additionalProperties: true,
        properties: {
          early: { type: 'number' },
          onTime: { type: 'number' },
          late: { type: 'number' },
          severe: { type: 'number' },
          notReturned: { type: 'number' },
        },
      },
      level: { type: 'string', enum: ['unassessed', 'low', 'moderate', 'high'] },
      drivers: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: true,
          properties: {
            key: { type: 'string' },
            status: { type: 'string' },
            ok: { type: 'boolean' },
          },
        },
      },
      buffer: {
        type: 'object',
        additionalProperties: true,
        properties: { amount: { type: 'number' } },
      },
      assessment: {
        type: 'object',
        additionalProperties: true,
        properties: {
          status: { type: 'string', enum: ['unassessed', 'empirical', 'unavailable'] },
          empirical: { type: 'boolean' },
          model: { type: ['string', 'null'] },
          asOfMs: { type: 'number' },
          sources: {
            type: 'object',
            additionalProperties: true,
            properties: {
              live: { type: 'string' },
              cycles: { type: 'string', enum: ['accounting', 'unavailable'] },
              risk: { type: 'string', enum: ['unavailable', 'empirical'] },
              drivers: { type: 'string', enum: ['unavailable', 'empirical'] },
              buffer: { type: 'string' },
            },
          },
          historyStatus: { type: 'string', enum: ['insufficient', 'observed'] },
          note: { type: 'string' },
        },
      },
      indicators: {
        type: 'object',
        additionalProperties: true,
        description:
          'Observed operational indicators. Missing values are null. Stale observations are marked stale. Not a risk score.',
      },
    },
  },
  get_opportunity: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      opportunity: opportunitySchema,
      opportunities: { type: 'array', items: opportunitySchema },
      history: { type: 'array', items: opportunitySchema },
      mandate: { type: 'object', additionalProperties: true },
      note: { type: 'string' },
    },
  },
  get_data_catalog: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      spec: { type: 'string' },
      riskConfigVersion: { type: ['string', 'number'] },
      rows: { type: 'array', items: { type: 'object', additionalProperties: true } },
    },
  },
  get_float_series: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      latest: { type: ['object', 'null'], additionalProperties: true },
      series: { type: 'array', items: { type: 'object', additionalProperties: true } },
      note: { type: 'string' },
    },
  },
  get_market_risk: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      latest: { type: ['object', 'null'], additionalProperties: true },
      eurobond: { type: ['object', 'null'], additionalProperties: true },
      usdcPeg: { type: ['object', 'null'], additionalProperties: true },
      riskConfig: { type: 'object', additionalProperties: true },
      note: { type: 'string' },
    },
  },
  register_agent_wallet: {
    oneOf: [
      needsSiwsSchema,
      {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          agentWallet: { type: 'string' },
          scopes: { type: 'array', items: { type: 'string' } },
          agent: { type: 'object', additionalProperties: true },
        },
      },
    ],
  },
  deposit_instructions: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      supplyId: { type: 'string' },
      reference: { type: 'string' },
      treasury: { type: 'string' },
      mint: { type: 'string' },
      amountUsdc: { type: ['number', 'null'] },
      solanaPayUrl: { type: 'string' },
      note: { type: 'string' },
    },
  },
  commit_to_cycle: {
    oneOf: [
      needsSiwsSchema,
      {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          offerId: { type: 'string' },
          amountUsdc: { type: 'number' },
          mandate: { type: 'object', additionalProperties: true },
        },
      },
    ],
  },
  cancel_offer: {
    oneOf: [
      needsSiwsSchema,
      {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          cancelledUsdc: { type: 'number' },
          offerIds: { type: 'array', items: { type: 'string' } },
          mandate: { type: 'object', additionalProperties: true },
        },
      },
    ],
  },
  get_withdrawal_status: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      pending: { ...withdrawalSchema, type: ['object', 'null'] },
      recent: { type: 'array', items: withdrawalSchema },
      note: { type: 'string' },
    },
  },
  request_withdrawal: {
    oneOf: [
      needsSiwsSchema,
      {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          withdrawalId: { type: 'string' },
          amountUsdc: { type: 'number' },
          status: { type: 'string' },
          expectedByMs: { type: 'number' },
          toWallet: { type: 'string' },
          expectedByLabel: { type: 'string' },
          mandate: { type: 'object', additionalProperties: true },
        },
      },
    ],
  },
  get_withdrawal: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      withdrawal: withdrawalSchema,
    },
  },
}

const SIWS_TOOLS = new Set([
  'register_agent_wallet',
  'commit_to_cycle',
  'cancel_offer',
  'request_withdrawal',
])

export function vaultOpenApiResponses(tool: string): Record<string, unknown> {
  const schema = success[tool] || {
    type: 'object',
    additionalProperties: true,
    properties: { ok: { type: 'boolean' } },
  }
  const example = (vaultExamples as Record<string, unknown>)[tool]
  const ok = jsonResponse('Success', schema, example)
  if (SIWS_TOOLS.has(tool)) {
    const content = ok.content['application/json'] as Record<string, unknown>
    content.examples = {
      success: { value: example },
      needsSiws: { value: vaultExamples.needs_siws },
    }
  }
  const responses: Record<string, unknown> = { '200': ok }
  if (tool !== 'pair') {
    responses['401'] = errorResponses['401']
    if (tool === 'get_mandate' || tool === 'register_agent_wallet') {
      responses['400'] = jsonResponse('Agent inactive, paused, or validation failed', errorSchema, {
        error: 'No active agent mandate for this key.',
      })
    } else {
      responses['403'] = errorResponses['403']
    }
  }
  if (
    tool === 'register_agent_wallet' ||
    tool === 'commit_to_cycle' ||
    tool === 'cancel_offer' ||
    tool === 'request_withdrawal' ||
    tool === 'deposit_instructions' ||
    tool === 'get_withdrawal'
  ) {
    responses['400'] = errorResponses['400']
  }
  if (tool === 'get_withdrawal') responses['404'] = errorResponses['404']
  if (
    tool === 'get_cycle_statement' ||
    tool === 'get_cycle_statement_proof' ||
    tool === 'get_cycle_commitments'
  ) {
    responses['400'] = errorResponses['400']
    responses['404'] = errorResponses['404']
  }
  return responses
}

export function vaultOpenApiScope(tool: string): 'none' | 'corridor.read' | 'vault.allocate' {
  if (tool === 'pair') return 'none'
  if (tool === 'register_agent_wallet' || tool === 'get_mandate') return 'corridor.read'
  return 'vault.allocate'
}
