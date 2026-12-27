/** Public desk REST OpenAPI. ChatGPT Actions can still pass api_key in the body. */

const DESK_REST = 'https://www.mozpaga.xyz/api/desk'

type Schema = Record<string, unknown>

const errorSchema: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    error: { type: 'string' },
  },
}

function jsonResponse(description: string, schema: Schema, example?: unknown) {
  return {
    description,
    content: {
      'application/json': {
        schema,
        ...(example ? { example } : {}),
      },
    },
  }
}

const errors = {
  '400': jsonResponse('Validation failed', errorSchema),
  '401': jsonResponse('Missing, invalid or revoked api_key', errorSchema),
  '403': jsonResponse('Mandate does not allow this tool', errorSchema),
}

const apiKey = {
  type: 'string',
  description:
    'api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body.',
}

const payoutRules: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    immediateCapZar: { type: 'number' },
    immediateRule: { type: 'string' },
    releaseTimesSast: { type: 'array', items: { type: 'string' } },
    dailyBudgetZar: { type: 'number' },
    cycle: { type: 'string' },
    budgetRule: { type: 'string' },
    landingRule: { type: 'string' },
  },
}

const payInAccount: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    bankShort: { type: 'string' },
    bankFull: { type: 'string' },
    recipient: { type: 'string' },
    accountNumber: { type: 'string' },
  },
}

function authedBody(extra?: Record<string, unknown>, required: string[] = []) {
  return {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            api_key: apiKey,
            ...(extra || {}),
          },
          ...(required.length ? { required } : {}),
        },
      },
    },
  }
}

export function buildDeskOpenApi() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'PAGA desk API',
      version: '1.0.0',
      description:
        'Pair, then read live rates, payment state and linked banks. Prefer Authorization: Bearer after pair. ChatGPT Actions may pass api_key in the JSON body. Agent keys cannot split payouts.',
    },
    servers: [{ url: DESK_REST, description: 'Public desk REST' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'paga_…' },
      },
    },
    paths: {
      '/pair': {
        post: {
          operationId: 'pair',
          summary: 'Pair with a pairing code and receive an api_key',
          description:
            'Exchange the 15-minute pairing code from the PAGA app. Save api_key for later tools.',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'none',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['code'],
                  properties: {
                    code: { type: 'string', description: 'Pairing code, for example ABCD-EFGH' },
                    name: { type: 'string', description: 'Cursor, OpenClaw, Claude or ChatGPT' },
                  },
                },
                example: { code: 'ABCD-EFGH', name: 'Cursor' },
              },
            },
          },
          responses: {
            '200': jsonResponse(
              'Paired',
              {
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
                  note: { type: 'string' },
                },
              },
              {
                ok: true,
                api_key: 'paga_…',
                scopes: ['corridor.read'],
                mcp_server: 'https://www.mozpaga.xyz/api/paga/mcp',
              },
            ),
            '400': errors['400'],
          },
        },
      },
      '/get_rates': {
        post: {
          operationId: 'get_rates',
          summary: 'Live sell rate, payout rules, pay-in accounts and conversion helpers',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(),
          responses: {
            '200': jsonResponse('Rates', {
              type: 'object',
              additionalProperties: true,
              properties: {
                ok: { type: 'boolean' },
                corridor: { type: 'string' },
                sellRateMZNperZAR: { type: 'number' },
                sellRateDisplay: { type: 'string' },
                payoutRules,
                payByBanks: { type: 'string' },
                payInAccounts: { type: 'array', items: payInAccount },
                convert: { type: 'object', additionalProperties: true },
                howToAnswerLanding: { type: 'string' },
                note: { type: 'string' },
              },
            }),
            ...errors,
          },
        },
      },
      '/get_payments': {
        post: {
          operationId: 'get_payments',
          summary: 'Operator reference, balances, payout journeys and recent activity',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(),
          responses: {
            '200': jsonResponse('Payments', {
              type: 'object',
              additionalProperties: true,
              properties: {
                ok: { type: 'boolean' },
                paymentReference: { type: ['string', 'null'] },
                fundAccountNumber: { type: ['string', 'null'] },
                fundBankShort: { type: ['string', 'null'] },
                payInAccounts: { type: 'array', items: payInAccount },
                yourWallet: { type: 'object', additionalProperties: true },
                payoutRules,
                payoutBudget: { type: 'object', additionalProperties: true },
                journeys: { type: 'array', items: { type: 'object', additionalProperties: true } },
                thisPayment: { type: ['object', 'null'], additionalProperties: true },
                lastPayIn: { type: ['object', 'null'], additionalProperties: true },
                lastPayout: { type: ['object', 'null'], additionalProperties: true },
                payments: { type: 'array', items: { type: 'object', additionalProperties: true } },
                howToAnswerLanding: { type: 'string' },
                note: { type: 'string' },
              },
            }),
            ...errors,
          },
        },
      },
      '/get_linked_banks': {
        post: {
          operationId: 'get_linked_banks',
          summary: 'Verified payout bank accounts, masked',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(),
          responses: {
            '200': jsonResponse('Banks', {
              type: 'object',
              additionalProperties: true,
              properties: {
                ok: { type: 'boolean' },
                banks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: true,
                    properties: {
                      linkedBankId: { type: 'string' },
                      country: { type: ['string', 'null'] },
                      bankName: { type: ['string', 'null'] },
                      accountHolderName: { type: ['string', 'null'] },
                      accountMasked: { type: 'string' },
                      isDefault: { type: 'boolean' },
                    },
                  },
                },
              },
            }),
            ...errors,
          },
        },
      },
      '/get_mandate': {
        post: {
          operationId: 'get_mandate',
          summary: 'Scopes and desk or vault mandates for this pairing',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(),
          responses: {
            '200': jsonResponse('Mandate', {
              type: 'object',
              additionalProperties: true,
              properties: {
                ok: { type: 'boolean' },
                mandate: { type: 'object', additionalProperties: true },
                desk_mandate: { type: 'object', additionalProperties: true },
                vault_mandate: { type: ['object', 'null'], additionalProperties: true },
                scopes: { type: 'array', items: { type: 'string' } },
                status: { type: 'string' },
                name: { type: ['string', 'null'] },
                authMode: { type: 'string' },
                mcp_server: { type: 'string' },
                note: { type: 'string' },
              },
            }),
            ...errors,
          },
        },
      },
      '/split_payout': {
        post: {
          operationId: 'split_payout',
          summary: 'Split a ZAR payout across verified linked banks',
          description:
            'Unavailable to agent keys. Agent mandates keep canSplitPayouts off. Calls return 403.',
          deprecated: true,
          'x-openai-isConsequential': true,
          'x-paga-scope': 'unavailable',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(
            {
              legs: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['amountZar', 'linkedBankId'],
                  properties: {
                    amountZar: { type: 'number' },
                    linkedBankId: { type: 'string' },
                  },
                },
              },
            },
            ['legs'],
          ),
          responses: {
            '403': jsonResponse('Mandate does not allow split payouts', errorSchema, {
              error: 'Mandate does not allow split payouts',
            }),
            '401': errors['401'],
          },
        },
      },
    },
  }
}
