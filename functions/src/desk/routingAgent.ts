/**
 * Phase E — desk routing AI: pairing, mandate, HTTP tools.
 * Tools: get_rates, get_calendar, get_payments, get_events, get_proof, get_linked_banks, get_mandate, split_payout.
 * hold_rands / convert_reward rejected while DESK_AI_HOLD_CONVERT_ENABLED is off.
 * Never pay in. Destinations = caller's verified linkedBanks only.
 */
import * as functions from 'firebase-functions'
import * as admin from 'firebase-admin'
import * as crypto from 'crypto'
import { fetchQuotedMznPerZar } from '../fx/quotedMznZar'
import { createBankWithdrawalRequestForUser } from '../tx/createBankWithdrawalRequest'
import { deskAiHoldConvertEnabled, deskRoutingAiEnabled } from './routingAgentFlags'
import {
  convertMznToZar,
  convertZarToMzn,
  DESK_PAYIN_ACCOUNTS,
  roundSellRateDisplay,
} from './operatorDeskState'
import {
  loadCycleBudget,
  loadJourneyRecordsForUser,
  loadJourneysForUser,
  payoutRulesPayload,
} from './corridorPayoutRead'
import { assembleSettlementEvents } from './settlementEvents'
import { assembleOperatingCalendar } from './operatingCalendar'
import { assembleProofLookup, loadOwnedPublishedProofs } from './payoutProofRead'
import {
  linkedBankKey,
  resolveSplitLegs,
  type DeskLinkedBank,
  type SplitLegInput,
} from './routingAgentMandate'

function db() {
  return admin.firestore()
}

const PAIRING_TTL_MS = 15 * 60 * 1000
/** Legacy Firebase HTTP (often blocked by Claude/workspace allowlists). */
const HTTP_URL_FIREBASE =
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_mcpRoutingAgent'
/** ChatGPT Actions (OpenAPI) + Streamable HTTP MCP (Firebase origin). */
export const CHATGPT_ACTIONS_URL =
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_chatgptActions'
export const CHATGPT_OPENAPI_URL = `${CHATGPT_ACTIONS_URL}/openapi.json`
export const CHATGPT_MCP_URL = `${CHATGPT_ACTIONS_URL}/mcp`
/** Public mozpaga mirrors — prefer these (pass Claude/ChatGPT allowlists). */
export const CHATGPT_PUBLIC_OPENAPI_URL = 'https://www.mozpaga.xyz/api/desk/openapi'
export const CHATGPT_PUBLIC_MCP_URL = 'https://www.mozpaga.xyz/api/desk/mcp'
export const DESK_PUBLIC_PAIR_URL = 'https://www.mozpaga.xyz/api/desk/pair'
export const DESK_PUBLIC_HTTP_BASE = 'https://www.mozpaga.xyz/api/desk'

const DEFAULT_MANDATE = {
  canReadRates: true,
  canReadPayments: true,
  /** Operator desk agent is read-only by default — payouts stay in the app/system. */
  canSplitPayouts: false,
  canHoldRands: false,
  canConvertReward: false,
  maxSplitLegs: 5,
}

type Mandate = typeof DEFAULT_MANDATE

function agentRef(uid: string) {
  return db().collection('users').doc(uid).collection('desk').doc('agent')
}

function hashSecret(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

function randomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(8)
  let out = ''
  for (let i = 0; i < 8; i++) out += alphabet[bytes[i]! % alphabet.length]
  return `${out.slice(0, 4)}-${out.slice(4)}`
}

function randomApiKey(): string {
  return `paga_desk_${crypto.randomBytes(24).toString('base64url')}`
}

function asMandate(raw: unknown): Mandate {
  const m = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    canReadRates: m.canReadRates !== false,
    canReadPayments: m.canReadPayments !== false,
    canSplitPayouts: m.canSplitPayouts === true,
    canHoldRands: deskAiHoldConvertEnabled() && m.canHoldRands === true,
    canConvertReward: deskAiHoldConvertEnabled() && m.canConvertReward === true,
    maxSplitLegs: Math.max(
      1,
      Math.min(10, Number(m.maxSplitLegs) || DEFAULT_MANDATE.maxSplitLegs)
    ),
  }
}

function publicAgent(data: admin.firestore.DocumentData | undefined) {
  return {
    status: String(data?.status || 'none'),
    name: data?.name == null ? null : String(data.name),
    keySuffix: data?.keySuffix == null ? null : String(data.keySuffix),
    pairingExpiresAtMs:
      data?.pairingExpiresAtMs == null ? null : Number(data.pairingExpiresAtMs) || null,
    lastActionText: data?.lastActionText == null ? null : String(data.lastActionText),
    lastActionAtMs: data?.lastActionAtMs == null ? null : Number(data.lastActionAtMs) || null,
    mandate: asMandate(data?.mandate),
    connectedAtMs: data?.connectedAtMs == null ? null : Number(data.connectedAtMs) || null,
    updatedAtMs: data?.updatedAtMs == null ? null : Number(data.updatedAtMs) || null,
  }
}

function buildPrompt(code: string): string {
  return [
    'You are my PAGA operator desk agent. Pair, then answer from live tools only.',
    `Pairing code (expires in 15 min): ${code}`,
    '',
    'IMPORTANT: Only use www.mozpaga.xyz hosts. Do NOT call *.cloudfunctions.net — many workspaces block it (403).',
    '',
    '=== Connect ===',
    `Add MCP/connector: ${CHATGPT_PUBLIC_MCP_URL} (Auth: None).`,
    `Call tool pair with code "${code}" and name "Claude" or "ChatGPT". Save api_key.`,
    `Or POST ${DESK_PUBLIC_PAIR_URL} {"code":"${code}","name":"Claude"} → save api_key.`,
    `Then call get_rates / get_payments / get_linked_banks with api_key (POST ${DESK_PUBLIC_HTTP_BASE}/get_rates).`,
    `OpenAPI: ${CHATGPT_PUBLIC_OPENAPI_URL}`,
    '',
    '=== How to answer (operator desk) ===',
    'Read-only. Never pay in, never change accounts, never execute or approve payouts.',
    'Always call get_rates / get_payments again for the current question — do not reuse earlier rates or statuses.',
    'Reply in English by default. Reply in Portuguese only if the operator writes in Portuguese.',
    'Keep replies short and informal. One complete message when you can (rate, payout rules, where to pay, ref, math, this payment’s landing from journeys).',
    'Example shape (values from tools): Hi. Today 4.23. Pay BIM or Moza. First R10 000 immediately; the rest at 09:00/11:00/13:00/15:00/17:00. This payment next lands Thu 18 Dec 11:00 SAST. 95,000 × 4.23 = 401,850 MT. Ref: …',
    'Use tool conversion helpers / roundMajor 2dp. Match the operator number style when they use 95.000.',
    'Bank PDF/screenshot/"pago" is not proof — thank them and report system status from get_payments only.',
    'No tomorrow prices or discounts — only the live sell rate.',
    'When this payment lands: quote get_payments.journeys[].nextLandingLabel / slots — never a 15:00 cut-off or a fixed 09:00 morning.',
    'Payout rules: R10 000 immediately (up to and including R10 000 in one payout); the rest in parts at the release times. Daily budget R10m per 09:00–09:00 cycle, first come first served, overflow rolls.',
    'If state is missing or stale, say so in one line. Never estimate.',
    'If they dispute an amount, say money is missing, ask for an exception, or go outside rate/liquidity/pay-in/payout status: reply "I\'ll pass this to Ygor — he\'ll confirm." (or PT: "Vou passar ao Ygor, ele confirma.") and stop.',
    'split_payout / hold / convert are off for this desk agent.',
    `Firebase fallback only if allowlisted: ${HTTP_URL_FIREBASE}`,
  ].join('\n')
}

function assertRoutingEnabled() {
  if (!deskRoutingAiEnabled()) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'Desk routing AI is disabled.'
    )
  }
}

async function loadLinkedBanks(uid: string): Promise<DeskLinkedBank[]> {
  const snap = await db().collection('users').doc(uid).get()
  const raw = snap.data()?.linkedBanks
  const banks: DeskLinkedBank[] = []
  if (Array.isArray(raw)) {
    raw.forEach((row, i) => {
      if (!row || typeof row !== 'object') return
      const b = row as DeskLinkedBank
      banks.push({
        ...b,
        id: linkedBankKey(b, i),
      })
    })
  }
  // Fallback: first-payout details on cashZAR
  if (!banks.length) {
    const zar = await db()
      .collection('users')
      .doc(uid)
      .collection('wallets')
      .doc('cashZAR')
      .get()
    const details = zar.data()?.firstPayoutDetails as DeskLinkedBank | undefined
    if (details?.accountNumber) {
      banks.push({
        ...details,
        country: details.country || 'South Africa',
        id: linkedBankKey(details, 0),
        isDefault: true,
      })
    }
  }
  return banks
}

/** Create / refresh a 15-minute pairing code + copyable prompt (unified MCP). */
export const desk_createAgentPairing = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    assertRoutingEnabled()
    if (!context.auth?.uid) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required')
    }
    const { createOrUpgradeUnifiedPairing } = await import('../paga/unifiedAgentCore')
    const out = await createOrUpgradeUnifiedPairing({
      uid: context.auth.uid,
      focus: 'routing',
    })
    return {
      ok: true,
      code: out.code,
      prompt: out.prompt,
      expiresAtMs: out.expiresAtMs,
      upgraded: out.upgraded,
      scopes: out.scopes,
      agent: out.agent,
      httpUrl: DESK_PUBLIC_HTTP_BASE,
      mcpUrl: 'https://www.mozpaga.xyz/api/paga/mcp',
    }
  })

export const desk_setAgentStatus = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    assertRoutingEnabled()
    if (!context.auth?.uid) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required')
    }
    const status = String((data || {}).status || '')
    if (status !== 'active' && status !== 'paused') {
      throw new functions.https.HttpsError('invalid-argument', 'status must be active or paused')
    }
    const uid = context.auth.uid
    const ref = agentRef(uid)
    const snap = await ref.get()
    const cur = String(snap.data()?.status || 'none')
    if (cur !== 'active' && cur !== 'paused') {
      throw new functions.https.HttpsError('failed-precondition', 'No connected AI to update')
    }
    const now = Date.now()
    await ref.set(
      {
        status,
        updatedAtMs: now,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    const keyHash = snap.data()?.keyHash
    if (keyHash) {
      await db().collection('deskAgentKeys').doc(String(keyHash)).set(
        { status, updatedAtMs: now },
        { merge: true }
      )
    }
    const next = await ref.get()
    return { ok: true, agent: publicAgent(next.data()) }
  })

export const desk_revokeAgent = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    assertRoutingEnabled()
    if (!context.auth?.uid) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required')
    }
    const { revokeUnifiedPairing, pagaAgentRef, publicUnifiedAgent } = await import(
      '../paga/unifiedAgentCore'
    )
    await revokeUnifiedPairing(context.auth.uid)
    const fresh = await pagaAgentRef(context.auth.uid).get()
    return { ok: true, agent: publicUnifiedAgent(fresh.data()) }
  })

const PUBLIC_MCP_RESOURCE = 'https://www.mozpaga.xyz/api/desk/public/mcp'

const OAUTH_READ_MANDATE: Mandate = {
  canReadRates: true,
  canReadPayments: true,
  canSplitPayouts: false,
  canHoldRands: false,
  canConvertReward: false,
  maxSplitLegs: 5,
}

async function resolveOauthAccessToken(
  token: string
): Promise<{ uid: string } | null> {
  const key = String(token || '').trim()
  if (!key.startsWith('paga_oauth_')) return null
  const snap = await db().collection('deskOauthTokens').doc(hashSecret(key)).get()
  if (!snap.exists) return null
  const data = snap.data() || {}
  if (String(data.type) !== 'access') return null
  if (Number(data.expiresAtMs) < Date.now()) return null
  if (String(data.resource) !== PUBLIC_MCP_RESOURCE) return null
  const uid = String(data.uid || '')
  if (!uid) return null
  return { uid }
}

async function resolveAgentFromApiKey(
  apiKey: string
): Promise<{ uid: string; agent: admin.firestore.DocumentData; authMode: 'pair' | 'oauth' }> {
  const key = String(apiKey || '').trim()
  if (!key) {
    throw Object.assign(new Error('Missing Bearer token'), { status: 401 })
  }

  const oauth = await resolveOauthAccessToken(key)
  if (oauth) {
    return {
      uid: oauth.uid,
      agent: {
        status: 'active',
        name: 'Claude Directory',
        mandate: OAUTH_READ_MANDATE,
      },
      authMode: 'oauth',
    }
  }

  const keyHash = hashSecret(key)
  let keySnap = await db().collection('pagaAgentKeys').doc(keyHash).get()
  if (!keySnap.exists) keySnap = await db().collection('deskAgentKeys').doc(keyHash).get()
  if (!keySnap.exists) keySnap = await db().collection('agentKeys').doc(keyHash).get()
  if (!keySnap.exists) {
    throw Object.assign(new Error('Invalid agent key'), { status: 401 })
  }
  const uid = String(keySnap.data()?.uid || '')
  if (!uid) {
    throw Object.assign(new Error('Invalid agent key'), { status: 401 })
  }
  if (String(keySnap.data()?.status || '') === 'revoked') {
    throw Object.assign(new Error('Agent key revoked'), { status: 401 })
  }
  // Prefer unified agent doc; fall back to desk.
  const pagaSnap = await db().collection('users').doc(uid).collection('paga').doc('agent').get()
  const agentSnap = pagaSnap.exists ? pagaSnap : await agentRef(uid).get()
  const agent = agentSnap.data() || {}
  // Corridor tools use desk mandate shape.
  if (agent.deskMandate && !agent.mandate) {
    agent.mandate = agent.deskMandate
  }
  return { uid, agent, authMode: 'pair' }
}

export type DeskToolResult = { status: number; json: Record<string, unknown> }

/**
 * Shared desk tool runner for HTTP MCP, ChatGPT Actions REST, and Streamable MCP.
 * Auth: Bearer header OR body.api_key (ChatGPT Actions cannot set dynamic Bearer).
 */
export async function executeDeskRoutingTool(params: {
  tool: string
  body?: Record<string, unknown>
  bearerToken?: string | null
}): Promise<DeskToolResult> {
  if (!deskRoutingAiEnabled()) {
    return { status: 503, json: { error: 'Desk routing AI is disabled' } }
  }

  const body = params.body || {}
  const tool = String(params.tool || '').replace(/^tools\//, '')

  try {
    if (tool === 'pair' || tool === 'exchange_pairing') {
      const { exchangeUnifiedPairing } = await import('../paga/unifiedAgentCore')
      const code = String(body.code || body.pairing_code || '').trim().toUpperCase()
      const name = String(body.name || body.agent_name || 'Routing AI').slice(0, 64)
      return exchangeUnifiedPairing({ code, name })
    }

    const token =
      String(params.bearerToken || '').trim() ||
      String(body.api_key || body.apiKey || '').trim()
    const { uid, agent, authMode } = await resolveAgentFromApiKey(token)
    const mandate =
      authMode === 'oauth' ? OAUTH_READ_MANDATE : assertActive(agent)

    if (authMode === 'oauth' && (tool === 'pair' || tool === 'split_payout' || tool === 'hold_rands' || tool === 'convert_reward')) {
      return {
        status: 403,
        json: {
          error: `${tool} is not available on the public Claude directory connector (read-only).`,
        },
      }
    }

    if (tool === 'get_mandate') {
      const { computeScopes } = await import('../paga/unifiedAgentCore')
      const scopes = computeScopes(agent)
      return {
        status: 200,
        json: {
          ok: true,
          mandate,
          desk_mandate: mandate,
          vault_mandate: agent.vaultMandate || null,
          scopes,
          status: agent.status,
          name: agent.name,
          authMode,
          holdConvertEnabled: deskAiHoldConvertEnabled(),
          mcp_server: 'https://www.mozpaga.xyz/api/paga/mcp',
          note: 'Payouts disabled. USDC tools appear when scopes include vault.allocate.',
        },
      }
    }

    if (tool === 'get_rates') {
      if (!mandate.canReadRates) {
        return { status: 403, json: { error: 'Mandate does not allow reading rates' } }
      }
      const sellRateRaw = await fetchQuotedMznPerZar()
      const sellRate = roundSellRateDisplay(sellRateRaw)
      const payoutRules = payoutRulesPayload()
      return {
        status: 200,
        json: {
          ok: true,
          corridor: 'MZN_ZAR',
          sellRateMZNperZAR: sellRate,
          sellRateDisplay: `${sellRate.toFixed(2)} Mt/R`,
          payoutRules,
          payByBanks: 'BIM or Moza (also FNB / Standard — same reference)',
          payInAccounts: DESK_PAYIN_ACCOUNTS.map((a) => ({
            id: a.id,
            bankShort: a.bankShort,
            bankFull: a.bankFull,
            recipient: a.recipient,
            accountNumber: a.nib,
          })),
          convert: {
            zarToMzn: {
              '1000': convertZarToMzn(1000, sellRate),
              '95000': convertZarToMzn(95_000, sellRate),
            },
            mznToZar: {
              '100000': convertMznToZar(100_000, sellRate),
              '300000': convertMznToZar(300_000, sellRate),
            },
            rule: 'ZAR→MZN and MZN→ZAR use live sell rate with 2 decimal (cent) rounding.',
          },
          howToAnswerLanding:
            'Do not quote a 15:00 cut-off or a next-morning 09:00 as when money lands. Landing times are on each payment in get_payments.journeys.',
          note: 'Live sell quote only — re-fetch for every question. Not a fixed APY. No future/discount prices.',
        },
      }
    }

    if (tool === 'get_payments') {
      if (!mandate.canReadPayments) {
        return { status: 403, json: { error: 'Mandate does not allow reading payments' } }
      }
      const nowMs = Date.now()
      const [events, zarWallet, mznWallet, journeys, payoutBudget] = await Promise.all([
        db()
          .collection('users')
          .doc(uid)
          .collection('activityEvents')
          .orderBy('createdAt', 'desc')
          .limit(40)
          .get(),
        db().collection('users').doc(uid).collection('wallets').doc('cashZAR').get(),
        db().collection('users').doc(uid).collection('wallets').doc('cashMZN').get(),
        loadJourneysForUser(db(), uid),
        loadCycleBudget(db(), nowMs),
      ])
      const zar = zarWallet.data() || {}
      const mzn = mznWallet.data() || {}

      let paymentReference: string | null = null
      let fundAccountNumber: string | null = null
      let fundBankShort: string | null = null
      let lastPayout: Record<string, unknown> | null = null
      let lastPayIn: Record<string, unknown> | null = null

      const payments = events.docs.map((d) => {
        const x = d.data()
        const routingAction = x.routingAction == null ? null : String(x.routingAction)
        const createdAtMs =
          typeof x.createdAtMs === 'number'
            ? Number(x.createdAtMs)
            : x.createdAt?.toMillis?.() || null
        if (!paymentReference && x.paymentReference) {
          paymentReference = String(x.paymentReference)
        }
        if (!fundAccountNumber && x.fundAccountNumber) {
          fundAccountNumber = String(x.fundAccountNumber)
        }
        if (!fundBankShort && (x.fundBankShort || x.bankShort)) {
          fundBankShort = String(x.fundBankShort || x.bankShort)
        }
        if (
          !lastPayout &&
          (routingAction === 'payout_confirmed' ||
            routingAction === 'daily_liquid_zar_payout' ||
            routingAction === 'youre_set_up')
        ) {
          lastPayout = {
            routingAction,
            amountValue: x.amountValue ?? null,
            amountCurrency: x.amountCurrency || 'ZAR',
            payoutBankTag: x.payoutBankTag || null,
            createdAtMs,
            title: x.title || null,
            body: x.body || null,
          }
        }
        if (
          !lastPayIn &&
          (routingAction === 'mzn_received' ||
            String(d.id).startsWith('mzn-recv-') ||
            String(x.kind || '') === 'mzn_received')
        ) {
          lastPayIn = {
            routingAction,
            amountValue: x.amountValue ?? null,
            amountCurrency: x.amountCurrency || 'MZN',
            createdAtMs,
            title: x.title || null,
            body: x.body || null,
          }
        }
        return {
          id: d.id,
          kind: x.kind || null,
          routingAction,
          title: x.title || null,
          body: x.body || null,
          amountValue: x.amountValue ?? null,
          amountCurrency: x.amountCurrency || null,
          paymentReference: x.paymentReference || null,
          payoutBankTag: x.payoutBankTag || null,
          createdAtMs,
        }
      })

      const mznBalance = Number(mzn.fiatBalance) || 0
      const zarBalance = Number(zar.fiatBalance) || 0
      const liquidZar = Number(zar.liquidZarBalance ?? zar.fiatBalance) || 0
      const payoutRules = payoutRulesPayload()
      const openJourney = journeys.find((j) => !j.complete) || journeys[0] || null

      const yourWallet = {
        mznBalance,
        zarBalance,
        liquidZar,
        meaning: "THIS operator's balances in PAGA.",
      }

      return {
        status: 200,
        json: {
          ok: true,
          paymentReference,
          fundAccountNumber,
          fundBankShort,
          payInAccounts: DESK_PAYIN_ACCOUNTS.map((a) => ({
            id: a.id,
            bankShort: a.bankShort,
            bankFull: a.bankFull,
            recipient: a.recipient,
            accountNumber: a.nib,
          })),
          yourWallet,
          payoutRules,
          payoutBudget,
          journeys,
          thisPayment: openJourney,
          mznBalance,
          zarBalance,
          liquidZar,
          firstPayoutStatus: zar.firstPayoutStatus || null,
          lastPayIn,
          lastPayout,
          payments: payments.slice(0, 20),
          howToAnswerLanding:
            'Quote journeys[].nextLandingLabel and journeys[].slots for THIS payment. Never quote a 15:00 cut-off, a next-morning 09:00, or an R100 000 instant cap.',
          note:
            'Confirm pay-in by matching the monitored paymentReference to a journey. lastPayIn is recent account activity only and has no paymentReference. If no journey matches, report recognition as unconfirmed. If more than one journey shares that paymentReference, distinguish them by journeyId, acceptedAtMs, amounts and slots. A customer PDF or screenshot is not recognition.',
        },
      }
    }

    if (tool === 'get_calendar') {
      if (!mandate.canReadRates) {
        return { status: 403, json: { error: 'Mandate does not allow reading rates' } }
      }
      return assembleOperatingCalendar(body)
    }

    if (tool === 'get_events') {
      if (!mandate.canReadPayments) {
        return { status: 403, json: { error: 'Mandate does not allow reading payments' } }
      }
      try {
        const journeys = await loadJourneyRecordsForUser(db(), uid)
        return assembleSettlementEvents(journeys, body)
      } catch (err) {
        functions.logger.error('get_events', err)
        return { status: 500, json: { error: 'Settlement events unavailable' } }
      }
    }

    if (tool === 'get_proof') {
      if (!mandate.canReadPayments) {
        return { status: 403, json: { error: 'Mandate does not allow reading payments' } }
      }
      const paymentReference = String(body.paymentReference || body.payment_reference || '').trim()
      if (!paymentReference) {
        return { status: 400, json: { error: 'paymentReference required' } }
      }
      const rawPart = body.partNo ?? body.part_no
      const partNo =
        rawPart == null || rawPart === ''
          ? null
          : Number(rawPart)
      if (partNo != null && (!Number.isInteger(partNo) || partNo < 1)) {
        return { status: 400, json: { error: 'partNo must be a positive integer' } }
      }
      try {
        const [journeys, proofs] = await Promise.all([
          loadJourneysForUser(db(), uid),
          loadOwnedPublishedProofs({ db: db(), uid, paymentReference }),
        ])
        const matched = journeys.filter(
          (row) => String(row.paymentReference || '') === paymentReference,
        )
        return {
          status: 200,
          json: assembleProofLookup({
            paymentReference,
            partNo,
            journeys: matched,
            proofs,
          }),
        }
      } catch (err) {
        functions.logger.error('get_proof', err)
        return {
          status: 200,
          json: {
            ok: true,
            paymentReference,
            partNo,
            status: 'unavailable',
            journeyCount: 0,
            parts: [],
            journeys: [],
            note: 'Proof lookup is unavailable. Re-read get_payments.journeys and retry get_proof.',
          },
        }
      }
    }

    if (tool === 'get_linked_banks') {
      const banks = await loadLinkedBanks(uid)
      return {
        status: 200,
        json: {
          ok: true,
          banks: banks.map((b, i) => ({
            linkedBankId: linkedBankKey(b, i),
            country: b.country || null,
            bankName: b.bankName || null,
            accountHolderName: b.accountHolderName || null,
            accountMasked: String(b.accountNumber || '').replace(/\d(?=\d{4})/g, '•'),
            isDefault: Boolean(b.isDefault),
          })),
        },
      }
    }

    if (tool === 'hold_rands' || tool === 'convert_reward') {
      return {
        status: 403,
        json: {
          error: `${tool} is not enabled (pending legal review). Feature flag DESK_AI_HOLD_CONVERT_ENABLED is off.`,
          holdConvertEnabled: false,
        },
      }
    }

    if (tool === 'split_payout') {
      if (!mandate.canSplitPayouts) {
        return { status: 403, json: { error: 'Mandate does not allow split payouts' } }
      }
      const legsRaw = Array.isArray(body.legs) ? (body.legs as SplitLegInput[]) : []
      if (legsRaw.length > mandate.maxSplitLegs) {
        return {
          status: 400,
          json: { error: `Too many legs (max ${mandate.maxSplitLegs})` },
        }
      }
      const banks = await loadLinkedBanks(uid)
      const resolved = resolveSplitLegs(banks, legsRaw)
      if (!resolved.ok) {
        return { status: 400, json: { error: resolved.error } }
      }

      const groupId = `desk-ai-split-${Date.now()}`
      const results: Array<{ txId: string; amountZar: number; linkedBankId: string }> = []
      for (const leg of resolved.legs) {
        const bank = leg.bank
        const out = await createBankWithdrawalRequestForUser(
          uid,
          {
            country: String(bank.country || 'South Africa'),
            bankName: String(bank.bankName || 'Bank'),
            accountHolderName: String(bank.accountHolderName || ''),
            accountNumber: String(bank.accountNumber || ''),
            swiftBic: String(bank.swiftBic || 'ZARZAJJ'),
            sourceCurrency: 'ZAR',
            amountZAR: leg.amountZar,
            linkedBankId: leg.linkedBankId,
            groupId,
          },
          {
            instructionSource: 'AGENT_INSTRUCTED',
            recordingSource: 'ROUTING_AI',
          }
        )
        results.push({
          txId: out.txId,
          amountZar: leg.amountZar,
          linkedBankId: leg.linkedBankId,
        })
      }

      const now = Date.now()
      await agentRef(uid).set(
        {
          lastActionText: `split payout ${results.length} leg(s)`,
          lastActionAtMs: now,
          updatedAtMs: now,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      return {
        status: 200,
        json: {
          ok: true,
          action: 'split_payout',
          groupId,
          legs: results,
        },
      }
    }

    return {
      status: 400,
      json: {
        error: 'Unknown tool',
        tools: [
          'pair',
          'get_mandate',
          'get_rates',
          'get_calendar',
          'get_payments',
          'get_events',
          'get_proof',
          'get_linked_banks',
          'split_payout',
          'hold_rands',
          'convert_reward',
        ],
      },
    }
  } catch (err: unknown) {
    const status = Number((err as { status?: number })?.status) || 500
    const message = err instanceof Error ? err.message : 'Server error'
    if (status === 401) return { status: 401, json: { error: message } }
    if (err instanceof functions.https.HttpsError) {
      return { status: 400, json: { error: err.message } }
    }
    functions.logger.error('executeDeskRoutingTool', err)
    return {
      status: status >= 400 && status < 600 ? status : 500,
      json: { error: message },
    }
  }
}

function assertActive(agent: admin.firestore.DocumentData | undefined): Mandate {
  const status = String(agent?.status || 'none')
  if (status === 'paused') {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'AI is paused. Resume it in Your AI before acting.'
    )
  }
  if (status !== 'active') {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'No active desk AI mandate for this key.'
    )
  }
  return asMandate(agent?.mandate)
}

function cors(res: functions.Response) {
  res.set('Access-Control-Allow-Origin', '*')
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
}

export const desk_mcpRoutingAgent = functions
  .region('us-central1')
  .https.onRequest(async (req, res) => {
    cors(res)
    if (req.method === 'OPTIONS') {
      res.status(204).send('')
      return
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const tool = String(body.tool || body.method || req.query.tool || '').replace(/^tools\//, '')
    const header = String(req.get('authorization') || '')
    const match = header.match(/^Bearer\s+(.+)$/i)
    const out = await executeDeskRoutingTool({
      tool,
      body,
      bearerToken: match?.[1]?.trim() || null,
    })
    res.status(out.status).json(out.json)
  })

export const desk_expireAgentPairings = functions
  .region('us-central1')
  .pubsub.schedule('every 15 minutes')
  .onRun(async () => {
    const now = Date.now()
    const snap = await db()
      .collection('deskAgentPairings')
      .where('expiresAtMs', '<', now)
      .limit(100)
      .get()
    const batch = db().batch()
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref)
      const uid = String(docSnap.data()?.uid || '')
      if (!uid) continue
      batch.set(
        agentRef(uid),
        {
          status: 'none',
          pairingCodeHash: null,
          pairingExpiresAtMs: null,
          updatedAtMs: now,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
    }
    if (!snap.empty) await batch.commit()
    return null
  })
