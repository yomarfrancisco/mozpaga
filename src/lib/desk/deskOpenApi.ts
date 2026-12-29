/** Public desk REST OpenAPI. ChatGPT Actions can still pass api_key in the body. */

import { deskExamples } from '../docs/agentApiFixtures'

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
  '400': jsonResponse('Validation failed', errorSchema, { error: 'Validation failed' }),
  '401': jsonResponse('Missing, invalid or revoked api_key', errorSchema, deskExamples.unauthorized),
  '403': jsonResponse('Mandate does not allow this tool', errorSchema, {
    error: 'Mandate does not allow reading rates',
  }),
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

const journeySlot: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    kind: { type: 'string', enum: ['immediate', 'slot'] },
    status: { type: 'string', enum: ['planned', 'due', 'paid', 'moved', 'failed'] },
    amountZar: { type: 'number' },
    paidZar: { type: 'number' },
    atMs: { type: 'number' },
    atLabel: { type: ['string', 'null'] },
    paidAtMs: { type: ['number', 'null'] },
    paidAtLabel: { type: ['string', 'null'] },
  },
}

const journey: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    journeyId: { type: 'string' },
    paymentReference: { type: ['string', 'null'] },
    acceptedAtMs: { type: 'number' },
    acceptedAtLabel: { type: ['string', 'null'] },
    mznAccepted: { type: 'number' },
    sellRate: { type: 'number' },
    totalZar: { type: 'number' },
    immediateZar: { type: 'number' },
    paidZar: { type: 'number' },
    remainingZar: { type: 'number' },
    complete: { type: 'boolean' },
    nextLandingAtMs: { type: ['number', 'null'] },
    nextLandingLabel: { type: ['string', 'null'] },
    payoutBankTag: { type: ['string', 'null'] },
    slots: { type: 'array', items: journeySlot },
  },
}

const activityEventProperties: Record<string, Schema> = {
  routingAction: { type: ['string', 'null'] },
  amountValue: { type: ['number', 'null'] },
  amountCurrency: { type: ['string', 'null'] },
  createdAtMs: { type: ['number', 'null'] },
  title: { type: ['string', 'null'] },
  body: { type: ['string', 'null'] },
}

const activityEvent: Schema = {
  type: 'object',
  additionalProperties: true,
  properties: activityEventProperties,
}

function authedBody(
  extra?: Record<string, unknown>,
  required: string[] = [],
  example?: Record<string, unknown>,
) {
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
        example: example || {},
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
        'Pair, then read live rates, payment state, settlement events, published proofs and linked banks. Prefer Authorization: Bearer after pair. ChatGPT Actions may pass api_key in the JSON body. Agent keys cannot split payouts. Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published.',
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
              deskExamples.pair,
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
            '200': jsonResponse(
              'Rates',
              {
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
              },
              deskExamples.get_rates,
            ),
            ...errors,
          },
        },
      },
      '/get_calendar': {
        post: {
          operationId: 'get_calendar',
          summary: 'Published payout release times and committed ZA and MZ holiday lists',
          description:
            'Read-only operating calendar. Returns timezone Africa/Johannesburg, the 09:00–09:00 SAST cycle, the published release times, and the committed ZA and MZ holiday lists. Optional year filters to one published year. Landing times remain on get_payments.journeys. The live payout planner does not skip a date solely because it is a weekend or a listed holiday.',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(
            {
              year: {
                type: 'integer',
                description: 'Optional published calendar year, for example 2026',
              },
            },
            [],
            {},
          ),
          responses: {
            '200': jsonResponse(
              'Calendar',
              {
                type: 'object',
                additionalProperties: true,
                properties: {
                  ok: { type: 'boolean' },
                  timezone: { type: 'string' },
                  cycle: { type: 'string' },
                  releaseTimesSast: { type: 'array', items: { type: 'string' } },
                  years: { type: 'array', items: { type: 'string' } },
                  holidays: { type: 'object', additionalProperties: true },
                  landingRule: { type: 'string' },
                  note: { type: 'string' },
                },
              },
              deskExamples.get_calendar,
            ),
            ...errors,
          },
        },
      },
      '/get_payments': {
        post: {
          operationId: 'get_payments',
          summary: 'Operator reference, balances, payout journeys and recent activity',
          description:
            'Journeys are the transaction-specific settlement record. journeys lists every payment for this pairing. A wallet balance change alone does not confirm a particular payment. This payload does not include a proof identifier.',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(),
          responses: {
            '200': jsonResponse(
              'Payments',
              {
                type: 'object',
                additionalProperties: true,
                properties: {
                  ok: { type: 'boolean' },
                  paymentReference: { type: ['string', 'null'] },
                  fundAccountNumber: { type: ['string', 'null'] },
                  fundBankShort: { type: ['string', 'null'] },
                  payInAccounts: { type: 'array', items: payInAccount },
                  yourWallet: {
                    type: 'object',
                    additionalProperties: true,
                    properties: {
                      mznBalance: { type: 'number' },
                      zarBalance: { type: 'number' },
                      liquidZar: { type: 'number' },
                      meaning: { type: 'string' },
                    },
                  },
                  payoutRules,
                  payoutBudget: {
                    type: 'object',
                    additionalProperties: true,
                    properties: {
                      cycleKey: { type: 'string' },
                      cycleStartAtMs: { type: 'number' },
                      cycleEndAtMs: { type: 'number' },
                      cycleStartLabel: { type: ['string', 'null'] },
                      cycleEndLabel: { type: ['string', 'null'] },
                      budgetZar: { type: 'number' },
                      committedZar: { type: 'number' },
                      remainingZar: { type: 'number' },
                      meaning: { type: 'string' },
                    },
                  },
                  journeys: { type: 'array', items: journey },
                  thisPayment: { ...journey, type: ['object', 'null'] },
                  mznBalance: { type: 'number' },
                  zarBalance: { type: 'number' },
                  liquidZar: { type: 'number' },
                  firstPayoutStatus: { type: ['string', 'null'] },
                  lastPayIn: { ...activityEvent, type: ['object', 'null'] },
                  lastPayout: {
                    type: ['object', 'null'],
                    additionalProperties: true,
                    properties: {
                      ...activityEventProperties,
                      payoutBankTag: { type: ['string', 'null'] },
                    },
                  },
                  payments: {
                    type: 'array',
                    items: {
                      type: 'object',
                      additionalProperties: true,
                      properties: {
                        id: { type: 'string' },
                        kind: { type: ['string', 'null'] },
                        routingAction: { type: ['string', 'null'] },
                        title: { type: ['string', 'null'] },
                        body: { type: ['string', 'null'] },
                        amountValue: { type: ['number', 'null'] },
                        amountCurrency: { type: ['string', 'null'] },
                        paymentReference: { type: ['string', 'null'] },
                        payoutBankTag: { type: ['string', 'null'] },
                        createdAtMs: { type: ['number', 'null'] },
                      },
                    },
                  },
                  howToAnswerLanding: { type: 'string' },
                  note: { type: 'string' },
                },
              },
              deskExamples.get_payments,
            ),
            ...errors,
          },
        },
      },
      '/get_events': {
        post: {
          operationId: 'get_events',
          summary: 'Cursor-based settlement events derived from this pairing’s journeys',
          description:
            'Read-only feed of recorded journey events for this pairing. Events are oldest first. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. This is not a webhook. get_payments remains the current snapshot. Events do not include a proof identifier.',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(
            {
              cursor: {
                type: 'string',
                description: 'Pass nextCursor from the previous page of this poll. Start each poll with no cursor.',
              },
              limit: {
                type: 'integer',
                minimum: 1,
                maximum: 50,
                description: 'Page size. Default 20. Maximum 50.',
              },
              paymentReference: {
                type: 'string',
                minLength: 1,
                description: 'Optional journey paymentReference filter',
              },
            },
            [],
            {},
          ),
          responses: {
            '200': jsonResponse(
              'Settlement events',
              {
                type: 'object',
                additionalProperties: true,
                properties: {
                  ok: { type: 'boolean' },
                  events: {
                    type: 'array',
                    items: {
                      type: 'object',
                      additionalProperties: true,
                      properties: {
                        id: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['journey.accepted', 'slot.paid', 'slot.moved', 'journey.completed'],
                        },
                        atMs: { type: 'number' },
                        atLabel: { type: ['string', 'null'] },
                        journeyId: { type: 'string' },
                        paymentReference: { type: ['string', 'null'] },
                        partNo: { type: ['integer', 'null'] },
                        slotId: { type: ['string', 'null'] },
                        amountZar: { type: ['number', 'null'] },
                        paidZar: { type: ['number', 'null'] },
                        status: { type: ['string', 'null'] },
                        fromMs: { type: ['number', 'null'] },
                        toMs: { type: ['number', 'null'] },
                        fromLabel: { type: ['string', 'null'] },
                        toLabel: { type: ['string', 'null'] },
                      },
                    },
                  },
                  nextCursor: { type: ['string', 'null'] },
                  latestCursor: { type: ['string', 'null'] },
                  hasMore: { type: 'boolean' },
                  note: { type: 'string' },
                },
              },
              deskExamples.get_events,
            ),
            ...errors,
          },
        },
      },
      '/get_proof': {
        post: {
          operationId: 'get_proof',
          summary: 'Read already published payout proofs for this pairing',
          description:
            'Owner-isolated lookup by paymentReference and optional partNo. Returns the same public fields as GET /api/public/payout-proof. Does not publish proofs, list other accounts, or return full account numbers. get_payments still does not include a proof identifier. If more than one journey shares the paymentReference, parts is empty and journeys lists each match.',
          'x-openai-isConsequential': false,
          'x-paga-scope': 'corridor.read',
          security: [{ bearerAuth: [] }],
          requestBody: authedBody(
            {
              paymentReference: {
                type: 'string',
                minLength: 1,
                description: 'Journey paymentReference from get_payments',
              },
              partNo: {
                type: 'integer',
                minimum: 1,
                description: 'Optional 1-based payout part. Omit to return every part of this payment.',
              },
            },
            ['paymentReference'],
            { paymentReference: 'EXAMPLE-REF' },
          ),
          responses: {
            '200': jsonResponse(
              'Proof lookup',
              {
                type: 'object',
                additionalProperties: true,
                properties: {
                  ok: { type: 'boolean' },
                  paymentReference: { type: 'string' },
                  partNo: { type: ['integer', 'null'] },
                  status: {
                    type: 'string',
                    enum: ['published', 'unpublished', 'not_paid', 'delayed', 'not_found', 'partial', 'unavailable'],
                  },
                  journeyCount: { type: 'integer' },
                  parts: { type: 'array', items: { type: 'object', additionalProperties: true } },
                  journeys: { type: 'array', items: { type: 'object', additionalProperties: true } },
                  note: { type: 'string' },
                },
              },
              deskExamples.get_proof,
            ),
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
            '200': jsonResponse(
              'Banks',
              {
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
              },
              deskExamples.get_linked_banks,
            ),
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
            '200': jsonResponse(
              'Mandate',
              {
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
                  holdConvertEnabled: { type: 'boolean' },
                  mcp_server: { type: 'string' },
                  note: { type: 'string' },
                },
              },
              deskExamples.get_mandate,
            ),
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
                    amountZar: { type: 'number', description: 'Rand amount for this leg. Unit: ZAR.' },
                    linkedBankId: { type: 'string', description: 'Linked bank id for this leg.' },
                  },
                },
              },
            },
            ['legs'],
            { legs: [{ amountZar: 1000, linkedBankId: 'LINKED_BANK_ID' }] },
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
