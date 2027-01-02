/**
 * Unified MCP tool catalog — corridor always; vault.allocate when scoped.
 */

export const UNIFIED_MCP_URL = 'https://www.mozpaga.xyz/api/paga/mcp'
export const UNIFIED_PAIR_URL = 'https://www.mozpaga.xyz/api/paga/pair'

export const SCOPE_CORRIDOR_READ = 'corridor.read'
export const SCOPE_VAULT_ALLOCATE = 'vault.allocate'

export type PagaScope = typeof SCOPE_CORRIDOR_READ | typeof SCOPE_VAULT_ALLOCATE

export type McpToolDef = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  /** Minimum scope to list / call (pair is unauthenticated). */
  scope?: PagaScope | 'none'
}

export const CORRIDOR_TOOLS: McpToolDef[] = [
  {
    name: 'pair',
    description: 'Exchange a one-time pairing code for an API key (one install for both desks).',
    scope: 'none',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Pairing code.' },
        name: { type: 'string', description: 'Cursor, OpenClaw, or Claude' },
      },
      required: ['code'],
    },
  },
  {
    name: 'get_rates',
    description:
      'Live MZN/ZAR sell rate, payout rules (R10 000 immediate; rest at 09:00/11:00/13:00/15:00/17:00 SAST; R10m daily budget), pay-in accounts, conversion helpers. Landing times are on each payment in get_payments.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: { type: 'object', properties: { api_key: { type: 'string' } } },
  },
  {
    name: 'get_calendar',
    description:
      'Published payout release times and the committed ZA and MZ holiday lists. Landing times remain on get_payments.journeys. A listed holiday does not by itself move a slot.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: {
      type: 'object',
      properties: {
        api_key: { type: 'string' },
        year: { type: 'integer', description: 'Optional published calendar year, for example 2026' },
      },
    },
  },
  {
    name: 'get_payments',
    description:
      'Operator ref, wallets, payout rules, this cycle’s budget, every payment journey (when each part lands), recent activity. Quote journeys for landing times — not a 15:00 cut-off.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: { type: 'object', properties: { api_key: { type: 'string' } } },
  },
  {
    name: 'get_events',
    description:
      'Cursor-based settlement events derived from this pairing’s payout journeys. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. Not a webhook. get_payments remains the current snapshot. Events do not include a proof identifier.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: {
      type: 'object',
      properties: {
        api_key: { type: 'string' },
        cursor: {
          type: 'string',
          description: 'Pass nextCursor from the previous page of this poll. Start each poll with no cursor.',
        },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum number of events to return.' },
        paymentReference: {
          type: 'string',
          minLength: 1,
          description: 'Customer payment reference used to match a pay-in to a journey.',
        },
      },
    },
  },
  {
    name: 'get_proof',
    description:
      'Read-only lookup of already published payout proofs for this pairing, by paymentReference and optional partNo. Same public fields as GET /api/public/payout-proof. Does not publish proofs or list other accounts. If more than one journey shares the paymentReference, read journeys.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: {
      type: 'object',
      properties: {
        api_key: { type: 'string' },
        paymentReference: {
          type: 'string',
          minLength: 1,
          description: 'Customer payment reference used to match a pay-in to a journey.',
        },
        partNo: { type: 'integer', minimum: 1, description: 'Part number, starting at 1.' },
      },
      required: ['paymentReference'],
    },
  },
  {
    name: 'get_linked_banks',
    description: 'Verified payout banks (masked). Read-only.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: { type: 'object', properties: { api_key: { type: 'string' } } },
  },
  {
    name: 'get_mandate',
    description: 'Scopes + desk/vault mandates for this pairing. Payouts stay disabled.',
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: { type: 'object', properties: { api_key: { type: 'string' } } },
  },
]

export const VAULT_ALLOCATE_TOOLS: McpToolDef[] = [
  {
    name: 'get_capacity',
    description: 'Vault capacity / utilisation for this cycle.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_position',
    description: 'Current vault position for the paired agent.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_terms',
    description: 'Facility terms (clock, return rule, risk).',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_risk_disclosure',
    description: 'Risk disclosure for suppliers.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_withdrawal_status',
    description: 'Pending + recent withdrawals.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_withdrawal',
    description: 'Single withdrawal by id.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Withdrawal id.' } },
      required: ['id'],
    },
  },
  {
    name: 'get_cycle_history',
    description: 'Recent cycle history.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Maximum number of cycle rows to return. Default 14.' } },
    },
  },
  {
    name: 'get_cycle_statement',
    description:
      'This provider’s closed-cycle capital statement. Amounts are integer micro-USDC. Presentation separates current amounts from any change from the previous statement. Other providers’ statements are not returned.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
        revision: { type: 'number', description: 'Statement revision. Default: latest.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'get_cycle_statement_proof',
    description:
      'Downloadable verification bundle for this provider’s cycle statement. Verify with an independent Solana RPC. Discover later revisions from the cycle lookup address when present, otherwise from the publishing authority. Supply the binding secret retained before settlement.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
        revision: { type: 'number', description: 'Statement revision. Default: latest.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'get_cycle_commitments',
    description:
      'Revision history for a cycle commitment. Roots and publication signatures only. No provider amounts.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'register_cycle_binding',
    description:
      'Register a standing public binding key once. It covers every later cycle. Submit only the public key. The secret and any wallet signature stay on the provider side. A replacement applies to future cycles only.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        publicKeyHex: {
          type: 'string',
          description: '32-byte lowercase hex public key derived from the provider-retained secret.',
        },
        replace: {
          type: 'boolean',
          description: 'Replace the registered key. The new key applies to future cycles only.',
        },
        effectiveFromCycleDay: {
          type: 'string',
          description: 'First cycle day the key applies to. A replacement must be a future cycle day.',
        },
      },
      required: ['publicKeyHex'],
    },
  },
  {
    name: 'get_cycle_risk',
    description:
      'Cycle clock, accounting cycle records, unassessed risk fields and observed indicators. risk is null and level is unassessed until a calibrated model lands.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_opportunity',
    description: 'Live cycle opportunity feed.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'register_agent_wallet',
    description: 'Register agent Solana wallet (SIWS). Upgrades pairing into vault.allocate.',
    // Listed under corridor so agents can unlock capital without already having allocate.
    scope: SCOPE_CORRIDOR_READ,
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Solana wallet address.' },
        message: { type: 'string', description: 'Message the wallet must sign.' },
        signature: { type: 'string', description: 'Wallet signature of message.' },
      },
    },
  },
  {
    name: 'deposit_instructions',
    description: 'Treasury + Solana Pay URL for funding.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: { amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' } },
    },
  },
  {
    name: 'commit_to_cycle',
    description: 'Commit idle residual into the cycle (SIWS may be required).',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', exclusiveMinimum: 0, description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
      },
    },
  },
  {
    name: 'request_withdrawal',
    description: 'Withdraw idle/offered USDC to the agent wallet (SIWS).',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
      },
    },
  },
  {
    name: 'cancel_offer',
    description: 'Cancel an open offer / commitment.',
    scope: SCOPE_VAULT_ALLOCATE,
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
      },
    },
  },
]

export function toolsForScopes(scopes: PagaScope[] | null): McpToolDef[] {
  const set = new Set(scopes || [])
  const out: McpToolDef[] = []
  for (const t of [...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS]) {
    if (t.scope === 'none') {
      out.push(t)
      continue
    }
    // Unauthenticated tools/list: show corridor + pair only (not vault allocate).
    if (!scopes) {
      if (t.scope === SCOPE_CORRIDOR_READ || t.name === 'pair') out.push(t)
      continue
    }
    if (t.scope === SCOPE_CORRIDOR_READ && set.has(SCOPE_CORRIDOR_READ)) out.push(t)
    else if (t.scope === SCOPE_VAULT_ALLOCATE && set.has(SCOPE_VAULT_ALLOCATE)) out.push(t)
  }
  return out
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Authorization, Content-Type, Accept, Idempotency-Key, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'Deprecation, Sunset, Link',
}
