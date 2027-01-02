/**
 * Firestore emulator isolation for provider cycle statements.
 *
 *   npx firebase-tools emulators:exec --only firestore --project demo-cycle-commitment \
 *     "pnpm exec tsx --test functions/src/vault/cycleCommitment.emulator.test.ts"
 */
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import * as admin from 'firebase-admin'
import { demoStatements, DEMO_CYCLE_DAY } from './cycleCommitmentDemo'
import {
  FirestoreCycleStore,
  closeCycleSnapshot,
  providerProofPayload,
  providerStatementPayload,
} from './cycleCommitmentOps'

const PROJECT =
  process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || 'demo-gob-journey'

process.env.GCLOUD_PROJECT = PROJECT
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'

if (!admin.apps.length) {
  admin.initializeApp({ projectId: PROJECT })
}

function emulatorDocUrl(uid: string): string {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  return `http://${host}/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}/vaultCycleStatements/${DEMO_CYCLE_DAY}_1`
}

function unsignedAuth(uid: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(
    JSON.stringify({
      sub: uid,
      user_id: uid,
      aud: PROJECT,
      iss: `https://securetoken.google.com/${PROJECT}`,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      firebase: { sign_in_provider: 'custom', identities: {} },
    })
  ).toString('base64url')
  return `Bearer ${header}.${payload}.`
}

describe('cycle statement emulator isolation', () => {
  before(async () => {
    const store = new FirestoreCycleStore()
    const statements = demoStatements()
    await closeCycleSnapshot({
      store,
      accounting: {
        cycleDay: DEMO_CYCLE_DAY,
        revision: 1,
        marginVaultUsdc: 100,
        totalDeployedUsdc: 7000,
        providers: statements.map((row) => ({
          uid: row.uid,
          opening: {
            suppliedUsdc: Number(row.statement.openingCapitalUnits) / 1e6,
            idleUsdc: 0,
            offeredUsdc: Number(row.statement.committedUnits) / 1e6,
            usedUsdc: 0,
            redemptionRequestedUsdc: 0,
            earnedUsdToday: 0,
          },
          committedUsdc: Number(row.statement.committedUnits) / 1e6,
          deployedUsdc: Number(row.statement.deployedUnits) / 1e6,
          capitalReturnedUsdc: Number(row.statement.capitalReturnedUnits) / 1e6,
          closing: {
            suppliedUsdc: Number(row.statement.closingCapitalUnits) / 1e6,
            idleUsdc: 0,
            offeredUsdc: 0,
            usedUsdc: 0,
            redemptionRequestedUsdc: 0,
            earnedUsdToday: 0,
          },
          withdrawalsUsdc: Number(row.statement.withdrawalsUnits) / 1e6,
          outstandingUsdc: Number(row.statement.outstandingUnits) / 1e6,
          providerBindingCommitment: row.statement.providerBindingCommitment,
        })),
      },
      network: 'devnet',
      publisher: 'Av7u82a5nSVtxriP5SfMfPqzrt9MDaCwq1BzDbVmsBq7',
    })
  })

  after(async () => {
    await admin.app().delete()
  })

  it('returns only the authenticated provider statement and proof', async () => {
    const store = new FirestoreCycleStore()
    const partial = await providerStatementPayload({
      store,
      uid: 'provider-partial',
      cycleDay: DEMO_CYCLE_DAY,
    })
    const idle = await providerStatementPayload({
      store,
      uid: 'provider-idle',
      cycleDay: DEMO_CYCLE_DAY,
    })
    assert.equal(partial.ok, true)
    assert.equal(idle.ok, true)
    const partialStatement = partial.statement as { committedUnits: string }
    const idleStatement = idle.statement as { committedUnits: string }
    assert.equal(partialStatement.committedUnits, '8000000000')
    assert.equal(idleStatement.committedUnits, '6000000000')
    const partialProof = await providerProofPayload({
      store,
      uid: 'provider-partial',
      cycleDay: DEMO_CYCLE_DAY,
    })
    const idleProof = await providerProofPayload({
      store,
      uid: 'provider-idle',
      cycleDay: DEMO_CYCLE_DAY,
    })
    const partialBundle = partialProof.bundle as { blindingHex: string; statement: { committedUnits: string } }
    const idleBundle = idleProof.bundle as { blindingHex: string; statement: { committedUnits: string } }
    assert.equal(partialBundle.statement.committedUnits, '8000000000')
    assert.equal(idleBundle.statement.committedUnits, '6000000000')
    assert.notEqual(partialBundle.blindingHex, idleBundle.blindingHex)
    assert.equal(JSON.stringify(partialProof).includes(idleBundle.blindingHex), false)
  })

  it('lets a provider read only their own Firestore statement document', async () => {
    const own = await fetch(emulatorDocUrl('provider-partial'), {
      headers: { authorization: unsignedAuth('provider-partial') },
    })
    const other = await fetch(emulatorDocUrl('provider-idle'), {
      headers: { authorization: unsignedAuth('provider-partial') },
    })
    const anonymous = await fetch(emulatorDocUrl('provider-partial'))
    assert.equal(own.status, 200)
    const ownJson = (await own.json()) as { fields?: { uid?: { stringValue?: string } } }
    assert.equal(ownJson.fields?.uid?.stringValue, 'provider-partial')
    assert.equal(other.status, 403)
    assert.equal(anonymous.status, 403)
  })
})
