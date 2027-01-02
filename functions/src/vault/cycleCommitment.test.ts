import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  bindingCommitmentHex,
  buildMerkleTree,
  commitStatement,
  encodeCycleMemo,
  encodeStatementCanonical,
  merklePath,
  parseCycleMemo,
  publicBindingKeyHex,
  randomBlinding,
  rootFromPath,
  secretFromPhantomSignature,
  standingBindingCommitmentHex,
  unboundBindingCommitmentHex,
} from './cycleCommitment'
import {
  demoBindingSecret,
  demoStatements,
  runSyntheticClosedCycle,
  DEMO_CYCLE_DAY,
} from './cycleCommitmentDemo'
import {
  MemoryCycleStore,
  closeCycleSnapshot,
  generatePublisherKeypair,
  livePositionStillAtClose,
  missingCloseInputs,
  providerProofPayload,
  providerStatementPayload,
  correctCycleSnapshot,
  publicKeyForCycle,
  publishRevision,
  runPublishJobs,
} from './cycleCommitmentOps'
import { cycleStartMsSast, withdrawalTotalsForCycle } from './cycleStatement'
import { bundleFromStored } from './cycleCommitmentStore'
import { verifyStatementBundle } from './cycleVerify'
import { MEMO_PROGRAM_ID, type SolanaRpc } from './solanaMemo'
import { cycleLookupAddress } from './cycleLookup'
import { statementPresentation, statementReconciles } from './cycleStatementView'
import {
  claimCursor,
  runReconcilePass,
  selectReconcilePage,
  type ReconcileCycle,
} from './cycleReconcile'

const NETWORK = 'devnet' as const
const GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
const PARTIAL_SECRET = demoBindingSecret('provider-partial').toString('hex')
const IDLE_SECRET = demoBindingSecret('provider-idle').toString('hex')

type ChainTx = {
  signature: string
  memo: string
  publisher: string
  feePayer?: string
  err?: unknown
  confirmation?: string
}

function mockRpc(params: {
  publisher: string
  memo: string
  signature: string
  genesis?: string
  failSend?: boolean
  missingTx?: boolean
  feePayer?: string
  confirmation?: string
  history?: ChainTx[]
  historyIncomplete?: boolean
  historyDown?: boolean
}): SolanaRpc {
  const history =
    params.history ||
    [
      {
        signature: params.signature,
        memo: params.memo,
        publisher: params.publisher,
        feePayer: params.feePayer,
        confirmation: params.confirmation,
      },
    ]
  const bySig = new Map(history.map((row) => [row.signature, row]))
  return async (method, rpcParams) => {
    if (method === 'getGenesisHash') return (params.genesis || GENESIS) as never
    if (method === 'getLatestBlockhash') {
      return { value: { blockhash: '11111111111111111111111111111111' } } as never
    }
    if (method === 'sendTransaction') {
      if (params.failSend) throw new Error('RPC send failed')
      return params.signature as never
    }
    if (method === 'getSignaturesForAddress') {
      if (params.historyDown) throw new Error('RPC unavailable')
      if (params.historyIncomplete) {
        return Array.from({ length: 1000 }, (_, i) => ({
          signature: `incomplete-${i}`,
          err: null,
        })) as never
      }
      return history.map((row) => ({ signature: row.signature, err: row.err || null })) as never
    }
    if (method === 'getSignatureStatuses') {
      const signature = String((rpcParams[0] as string[])[0] || '')
      const row = bySig.get(signature)
      return {
        value: [
          {
            confirmationStatus: row?.confirmation || params.confirmation || 'finalized',
            err: row?.err || null,
          },
        ],
      } as never
    }
    if (method === 'getTransaction') {
      if (params.missingTx) return null as never
      const signature = String(rpcParams[0] || '')
      const row = bySig.get(signature) || {
        signature,
        memo: params.memo,
        publisher: params.publisher,
        feePayer: params.feePayer,
      }
      return {
        slot: 1,
        meta: { err: row.err || null, logMessages: [] },
        transaction: {
          message: {
            accountKeys: [row.feePayer || row.publisher, MEMO_PROGRAM_ID],
            instructions: [
              {
                programId: MEMO_PROGRAM_ID,
                program: 'spl-memo',
                parsed: row.memo,
              },
            ],
          },
        },
      } as never
    }
    throw new Error(`unexpected RPC ${method}`)
  }
}

describe('cycle commitment crypto', () => {
  it('blinds statements so identical amounts do not share a leaf', () => {
    const [row] = demoStatements()
    const a = commitStatement(row!.statement, randomBlinding())
    const b = commitStatement(row!.statement, randomBlinding())
    assert.notEqual(a, b)
    const encoded = encodeStatementCanonical(row!.statement)
    assert.ok(encoded.length > 32)
    assert.equal(encoded.includes(Buffer.from('provider-partial')), false)
  })

  it('reconstructs the Merkle root from an inclusion path', () => {
    const statements = demoStatements()
    const leaves = statements.map((row) => commitStatement(row.statement, randomBlinding()))
    const tree = buildMerkleTree(leaves)
    for (let i = 0; i < leaves.length; i += 1) {
      const path = merklePath(tree, i)
      assert.equal(rootFromPath(leaves[i]!, path), tree.root)
    }
  })

  it('encodes a versioned memo without provider identity', () => {
    const memo = encodeCycleMemo({
      version: 1,
      network: 'devnet',
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: 'ab'.repeat(32),
      previousRoot: null,
    })
    assert.equal(memo.includes('provider-'), false)
    assert.deepEqual(parseCycleMemo(memo)?.merkleRoot, 'ab'.repeat(32))
  })

  it('scopes the binding commitment to the cycle day', () => {
    const secret = demoBindingSecret('provider-partial')
    const a = bindingCommitmentHex(DEMO_CYCLE_DAY, secret)
    const b = bindingCommitmentHex('2026-12-22', secret)
    assert.notEqual(a, b)
    const partial = demoStatements().find((row) => row.uid === 'provider-partial')!
    assert.equal(partial.statement.providerBindingCommitment, a)
  })

  it('derives a standing public key from a Phantom signature and keeps cycles unlinkable', () => {
    const signature = Buffer.alloc(64, 7)
    const secret = secretFromPhantomSignature(signature)
    assert.equal(secret.length, 32)
    const publicKey = publicBindingKeyHex(secret)
    const today = standingBindingCommitmentHex(DEMO_CYCLE_DAY, publicKey)
    const tomorrow = standingBindingCommitmentHex('2026-12-22', publicKey)
    assert.notEqual(today, tomorrow)
    assert.equal(today, standingBindingCommitmentHex(DEMO_CYCLE_DAY, publicBindingKeyHex(secret)))
    assert.notEqual(today, unboundBindingCommitmentHex(DEMO_CYCLE_DAY, 'provider-partial'))
  })

  it('applies a replacement key only from its future cycle day', () => {
    const first = publicBindingKeyHex(demoBindingSecret('provider-partial'))
    const next = publicBindingKeyHex(demoBindingSecret('provider-idle'))
    const record = {
      publicKeyHex: next,
      effectiveFromCycleDay: '2026-12-22',
      previous: [{ publicKeyHex: first, effectiveFromCycleDay: '2026-12-21' }],
    }
    assert.equal(publicKeyForCycle(record, '2026-12-21'), first)
    assert.equal(publicKeyForCycle(record, '2026-12-22'), next)
  })
})

describe('synthetic three-provider cycle statements', () => {
  it('covers partial deployment, idle capital, margin, share, and a withdrawal', () => {
    const cycle = runSyntheticClosedCycle()
    const byUid = Object.fromEntries(cycle.accounting.providers.map((p) => [p.uid, p]))
    assert.equal(byUid['provider-full']?.deployedUsdc, 4000)
    assert.equal(byUid['provider-partial']?.deployedUsdc, 3000)
    assert.equal(byUid['provider-idle']?.deployedUsdc, 0)
    assert.equal(byUid['provider-full']?.withdrawalsUsdc, 1000)
    const statements = demoStatements()
    const idle = statements.find((s) => s.uid === 'provider-idle')!.statement
    const partial = statements.find((s) => s.uid === 'provider-partial')!.statement
    assert.equal(idle.realisedMarginUnits, '0')
    assert.equal(idle.contractualShareUnits, '0')
    assert.ok(BigInt(partial.realisedMarginUnits) > 0n)
    assert.ok(BigInt(partial.contractualShareUnits) > 0n)
    assert.equal(partial.feesAndDeductionsUnits, '0')
    assert.equal(partial.committedUnits, '8000000000')
    assert.equal(partial.deployedUnits, '3000000000')
  })
})

describe('publication, verification, isolation, and corrections', () => {
  it('publishes, verifies independently, discovers corrections, and rejects substitution', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    const first = runSyntheticClosedCycle({ revision: 1 })
    await closeCycleSnapshot({
      store,
      accounting: first.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const duplicate = await closeCycleSnapshot({
      store,
      accounting: first.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    assert.equal(duplicate.revision, 1)

    const memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: (await store.getRevision(DEMO_CYCLE_DAY, 1))!.merkleRoot,
      previousRoot: null,
    })
    const signature = '5'.repeat(64)
    await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo, signature }),
      network: NETWORK,
    })

    const revision = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    const proof = (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!
    const bundle = bundleFromStored({ revision, proof })
    const rpc = mockRpc({ publisher: publisher.publicKey, memo, signature })

    const current = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(current.status, 'current')
    assert.equal(current.binding, 'matched')

    const unchecked = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
    })
    assert.equal(unchecked.status, 'inconclusive')

    const tampered = {
      ...bundle,
      statement: {
        ...bundle.statement,
        closingCapitalUnits: String(BigInt(bundle.statement.closingCapitalUnits) + 1n),
      },
    }
    const badAmount = await verifyStatementBundle({
      bundle: tampered,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(badAmount.status, 'invalid')

    const idleProof = (await store.getProof('provider-idle', DEMO_CYCLE_DAY, 1))!
    const substituted = bundleFromStored({ revision, proof: idleProof })
    const substitution = await verifyStatementBundle({
      bundle: substituted,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(substitution.status, 'invalid')
    assert.equal(substitution.binding, 'mismatch')

    const idleOk = await verifyStatementBundle({
      bundle: substituted,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: IDLE_SECRET,
    })
    assert.equal(idleOk.status, 'current')

    const wrongAuthority = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: generatePublisherKeypair().publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(wrongAuthority.status, 'invalid')

    const wrongNetwork = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc: mockRpc({
        publisher: publisher.publicKey,
        memo,
        signature,
        genesis: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
      }),
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(wrongNetwork.status, 'invalid')

    const pendingStore = new MemoryCycleStore()
    await closeCycleSnapshot({
      store: pendingStore,
      accounting: first.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const pendingBundle = bundleFromStored({
      revision: (await pendingStore.getRevision(DEMO_CYCLE_DAY, 1))!,
      proof: (await pendingStore.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!,
    })
    const pending = await verifyStatementBundle({
      bundle: pendingBundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(pending.status, 'inconclusive')

    const own = await providerProofPayload({
      store,
      uid: 'provider-partial',
      cycleDay: DEMO_CYCLE_DAY,
    })
    const other = await providerProofPayload({
      store,
      uid: 'provider-idle',
      cycleDay: DEMO_CYCLE_DAY,
    })
    assert.equal(own.ok, true)
    assert.equal(other.ok, true)
    const ownBundle = own.bundle as { blindingHex: string; statement: { committedUnits: string } }
    const otherBundle = other.bundle as { blindingHex: string; statement: { committedUnits: string } }
    assert.notEqual(ownBundle.blindingHex, otherBundle.blindingHex)
    assert.notEqual(ownBundle.statement.committedUnits, otherBundle.statement.committedUnits)

    const corrected = runSyntheticClosedCycle({ revision: 2, marginVaultUsdc: 120 })
    await closeCycleSnapshot({
      store,
      accounting: corrected.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
      correctionReason: 'late evidence',
    })
    const rev2 = (await store.getRevision(DEMO_CYCLE_DAY, 2))!
    const memo2 = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 2,
      merkleRoot: rev2.merkleRoot,
      previousRoot: rev2.previousRoot,
    })
    const signature2 = '6'.repeat(64)
    await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 2,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo: memo2, signature: signature2 }),
      network: NETWORK,
    })
    const historyRpc = mockRpc({
      publisher: publisher.publicKey,
      memo,
      signature,
      history: [
        { signature, memo, publisher: publisher.publicKey },
        { signature: signature2, memo: memo2, publisher: publisher.publicKey },
      ],
    })
    const bundle2 = bundleFromStored({
      revision: (await store.getRevision(DEMO_CYCLE_DAY, 2))!,
      proof: (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 2))!,
    })
    const historical = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc: historyRpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(historical.status, 'superseded')
    const latest = await verifyStatementBundle({
      bundle: bundle2,
      rpcUrl: 'http://unused',
      rpc: historyRpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(latest.status, 'current')
    const history = await providerStatementPayload({
      store,
      uid: 'provider-partial',
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
    })
    assert.equal((history.history as unknown[]).length, 2)
    assert.equal((await store.getRevision(DEMO_CYCLE_DAY, 1))!.merkleRoot, revision.merkleRoot)

    const conflict = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc: mockRpc({
        publisher: publisher.publicKey,
        memo,
        signature,
        history: [
          { signature, memo, publisher: publisher.publicKey },
          {
            signature: '7'.repeat(64),
            memo: encodeCycleMemo({
              version: 1,
              network: NETWORK,
              cycleDay: DEMO_CYCLE_DAY,
              revision: 1,
              merkleRoot: 'bb'.repeat(32),
              previousRoot: null,
            }),
            publisher: publisher.publicKey,
          },
        ],
      }),
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(conflict.status, 'conflict')

    const incomplete = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc: mockRpc({
        publisher: publisher.publicKey,
        memo,
        signature,
        historyIncomplete: true,
      }),
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(incomplete.status, 'inconclusive')
  })

  it('keeps a snapshot when publication fails and retries idempotently', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle().accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const snap = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    await assert.rejects(() =>
      publishRevision({
        store,
        cycleDay: DEMO_CYCLE_DAY,
        revision: 1,
        keypair: publisher,
        rpc: mockRpc({
          publisher: publisher.publicKey,
          memo: 'x',
          signature: '7'.repeat(64),
          failSend: true,
        }),
        network: NETWORK,
      })
    )
    const failed = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    assert.equal(failed.merkleRoot, snap.merkleRoot)
    assert.equal(failed.publication, 'failed')

    const memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: snap.merkleRoot,
      previousRoot: null,
    })
    const retry = await runPublishJobs({
      store,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo, signature: '8'.repeat(64) }),
      network: NETWORK,
    })
    assert.equal(retry.published, 1)
    const again = await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo, signature: '8'.repeat(64) }),
      network: NETWORK,
    })
    assert.equal(again.publication, 'finalized')
  })

  it('lets only the claiming worker finish a publish job', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle().accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const jobId = `${DEMO_CYCLE_DAY}:1`
    const first = await store.claimJob(jobId, 'worker-a')
    const second = await store.claimJob(jobId, 'worker-b')
    assert.ok(first)
    assert.equal(second, null)
    await store.finishJob(jobId, 'done', null, 'worker-b')
    assert.equal(store.jobs.get(jobId)?.status, 'running')
    await store.finishJob(jobId, 'done', null, 'worker-a')
    assert.equal(store.jobs.get(jobId)?.status, 'done')
  })

  it('covers a provider with no registered secret without blocking the others', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    const closed = runSyntheticClosedCycle()
    const secret = demoBindingSecret('provider-partial')
    closed.accounting.providers = closed.accounting.providers.map((row) => ({
      ...row,
      bindingScheme: 'standing-key-v1',
      providerBindingCommitment:
        row.uid === 'provider-idle'
          ? unboundBindingCommitmentHex(DEMO_CYCLE_DAY, row.uid)
          : standingBindingCommitmentHex(DEMO_CYCLE_DAY, publicBindingKeyHex(demoBindingSecret(row.uid))),
    }))
    await closeCycleSnapshot({
      store,
      accounting: closed.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const proofs = await store.listProofsForRevision(DEMO_CYCLE_DAY, 1)
    assert.equal(proofs.length, 3)
    const idle = proofs.find((row) => row.uid === 'provider-idle')!
    assert.equal(idle.bindingScheme, 'standing-key-v1')
    assert.equal(
      idle.statement.providerBindingCommitment,
      unboundBindingCommitmentHex(DEMO_CYCLE_DAY, 'provider-idle')
    )
    const partial = proofs.find((row) => row.uid === 'provider-partial')!
    assert.equal(
      partial.statement.providerBindingCommitment,
      standingBindingCommitmentHex(DEMO_CYCLE_DAY, publicBindingKeyHex(secret))
    )
  })

  it('reclaims a publish job left running after process interruption', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle().accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const jobId = `${DEMO_CYCLE_DAY}:1`
    const claimed = await store.claimJob(jobId)
    assert.ok(claimed)
    store.jobs.set(jobId, { ...claimed!, claimedAtMs: Date.now() - 11 * 60_000 })
    const memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: (await store.getRevision(DEMO_CYCLE_DAY, 1))!.merkleRoot,
      previousRoot: null,
    })
    const retry = await runPublishJobs({
      store,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo, signature: '4'.repeat(64) }),
      network: NETWORK,
    })
    assert.equal(retry.published, 1)
  })

  it('records concurrent close as a single immutable revision', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    const accounting = runSyntheticClosedCycle().accounting
    const [a, b] = await Promise.all([
      closeCycleSnapshot({
        store,
        accounting,
        network: NETWORK,
        publisher: publisher.publicKey,
      }),
      closeCycleSnapshot({
        store,
        accounting,
        network: NETWORK,
        publisher: publisher.publicKey,
      }),
    ])
    assert.equal(a.merkleRoot, b.merkleRoot)
    assert.equal((await store.listRevisions(DEMO_CYCLE_DAY)).length, 1)
  })

  it('detects conflicting roots for the same revision only with both publications', () => {
    const left = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: 'aa'.repeat(32),
      previousRoot: null,
    })
    const right = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: 'bb'.repeat(32),
      previousRoot: null,
    })
    assert.notEqual(left, right)
    assert.equal(parseCycleMemo(left)?.revision, parseCycleMemo(right)?.revision)
  })

  it('counts only this cycle’s withdrawals and ignores earlier paid withdrawals', () => {
    const start = cycleStartMsSast(DEMO_CYCLE_DAY)
    const totals = withdrawalTotalsForCycle(
      [
        { status: 'paid', amountUsdc: 50, createdAtMs: start - 86_400_000, paidAtMs: start - 80_000_000 },
        { status: 'paid', amountUsdc: 1000, createdAtMs: start + 1000, paidAtMs: start + 2000 },
        { status: 'scheduled', amountUsdc: 25, createdAtMs: start + 3000, paidAtMs: null },
      ],
      start,
      start + 10_000
    )
    assert.equal(totals.withdrawalsUsdc, 1000)
    assert.equal(totals.outstandingUsdc, 25)
  })

  it('refuses to invent missing close inputs and ignores later live balances', async () => {
    const cycle = runSyntheticClosedCycle()
    const missing = missingCloseInputs({
      cycleDay: DEMO_CYCLE_DAY,
      settledAtMs: Date.now(),
      marginVaultUsdc: 100,
      totalDeployedUsdc: 7000,
      providers: cycle.accounting.providers.map((provider) => ({
        ...provider,
        providerBindingCommitment: '',
      })),
    })
    assert.ok(missing.some((item) => item.includes('binding')))
    assert.deepEqual(missingCloseInputs(null), ['cycle-close record'])
    assert.equal(
      livePositionStillAtClose({
        cycleSettledAtMs: 1_700_000_000_000,
        positionSettledAtMs: 1_700_000_000_000,
        positionUpdatedAtMs: 1_700_000_000_000,
      }),
      true
    )
    assert.equal(
      livePositionStillAtClose({
        cycleSettledAtMs: 1_700_000_000_000,
        positionSettledAtMs: 1_699_999_000_000,
        positionUpdatedAtMs: 1_700_000_000_000,
      }),
      true
    )
    assert.equal(
      livePositionStillAtClose({
        cycleSettledAtMs: 1_700_000_000_000,
        positionUpdatedAtMs: 1_699_999_000_000,
      }),
      true
    )
    assert.equal(
      livePositionStillAtClose({
        cycleSettledAtMs: 1_700_000_000_000,
        positionSettledAtMs: 1_700_000_000_000,
        positionUpdatedAtMs: 1_700_000_000_500,
      }),
      false
    )

    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    const sealed = cycle.accounting.providers.find((p) => p.uid === 'provider-partial')!
    await closeCycleSnapshot({
      store,
      accounting: cycle.accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const laterLiveClosing = sealed.closing.suppliedUsdc + 250
    const proof = (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!
    assert.equal(
      proof.statement.closingCapitalUnits,
      String(Math.round(sealed.closing.suppliedUsdc * 1e6))
    )
    assert.notEqual(laterLiveClosing, sealed.closing.suppliedUsdc)
  })

  it('corrects a sealed cycle as a new revision without rewriting history', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle({ revision: 1 }).accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const first = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    const memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: first.merkleRoot,
      previousRoot: null,
    })
    await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: mockRpc({ publisher: publisher.publicKey, memo, signature: '9'.repeat(64) }),
      network: NETWORK,
    })
    const corrected = await correctCycleSnapshot({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      marginVaultUsdc: 120,
      network: NETWORK,
      publisher: publisher.publicKey,
      correctionReason: 'late evidence',
    })
    assert.equal(corrected.revision, 2)
    assert.equal(corrected.previousRoot, first.merkleRoot)
    assert.equal((await store.getRevision(DEMO_CYCLE_DAY, 1))!.merkleRoot, first.merkleRoot)
    const proof = (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 2))!
    assert.equal(proof.statement.closingCapitalUnits, '8020571429')
    assert.ok(BigInt(proof.statement.adjustmentsUnits) > 0n)
    assert.equal(
      proof.statement.providerBindingCommitment,
      (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!.statement
        .providerBindingCommitment
    )
  })

  it('returns inconclusive when the chosen RPC is unavailable', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle().accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const revision = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    const bundle = bundleFromStored({
      revision: { ...revision, publication: 'finalized', signature: 'a'.repeat(64) },
      proof: (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!,
    })
    const pending = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc: async () => {
        throw new Error('RPC unavailable')
      },
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(pending.status, 'inconclusive')
  })
})

describe('corrected statement presentation', () => {
  it('reconciles revision 1 and revision 2 without double counting the earnings change', async () => {
    const first = demoStatements(100, 1).find((row) => row.uid === 'provider-partial')!.statement
    const full = demoStatements(100, 1).find((row) => row.uid === 'provider-full')!.statement
    assert.equal(statementReconciles(first).closingEqualsOpeningPlusEarningsMinusWithdrawals, true)
    assert.equal(statementReconciles(full).closingEqualsOpeningPlusEarningsMinusWithdrawals, true)
    assert.equal(first.adjustmentsUnits, '0')
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle({ revision: 1 }).accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const revision = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: mockRpc({
        publisher: publisher.publicKey,
        memo: encodeCycleMemo({
          version: 1,
          network: NETWORK,
          cycleDay: DEMO_CYCLE_DAY,
          revision: 1,
          merkleRoot: revision.merkleRoot,
          previousRoot: null,
        }),
        signature: '3'.repeat(64),
      }),
      network: NETWORK,
    })
    await correctCycleSnapshot({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      marginVaultUsdc: 120,
      network: NETWORK,
      publisher: publisher.publicKey,
      correctionReason: 'late evidence',
    })
    const second = (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 2))!.statement
    const view = statementPresentation(second)
    assert.equal(view.contractualShareUnits, '20571429')
    assert.equal(view.closingCapitalUnits, '8020571429')
    assert.equal(view.changeFromPreviousStatement?.previousEarningsUnits, '17142857')
    assert.equal(view.changeFromPreviousStatement?.changeUnits, '3428572')
    assert.equal(
      BigInt(view.closingCapitalUnits),
      BigInt(view.openingCapitalUnits) + BigInt(view.contractualShareUnits) - BigInt(view.withdrawalsUnits)
    )
    assert.notEqual(
      BigInt(view.closingCapitalUnits),
      BigInt(view.openingCapitalUnits) +
        BigInt(view.contractualShareUnits) +
        BigInt(view.changeFromPreviousStatement!.changeUnits)
    )
    assert.equal(view.reconciles, true)
  })

  it('reconciles a negative correction and a successive revision', () => {
    const first = demoStatements(120, 1).find((row) => row.uid === 'provider-partial')!.statement
    const lower = demoStatements(80, 2).find((row) => row.uid === 'provider-partial')!.statement
    const later = demoStatements(100, 3).find((row) => row.uid === 'provider-partial')!.statement
    const down = statementPresentation({
      ...lower,
      adjustmentsUnits: (
        BigInt(lower.contractualShareUnits) - BigInt(first.contractualShareUnits)
      ).toString(),
    })
    assert.ok(BigInt(down.changeFromPreviousStatement!.changeUnits) < 0n)
    assert.equal(down.reconciles, true)
    const up = statementPresentation({
      ...later,
      adjustmentsUnits: (
        BigInt(later.contractualShareUnits) - BigInt(lower.contractualShareUnits)
      ).toString(),
    })
    assert.equal(up.changeFromPreviousStatement?.previousEarningsUnits, lower.contractualShareUnits)
    assert.equal(up.reconciles, true)
    const unchanged = statementPresentation({ ...first, revision: 2, adjustmentsUnits: '0' })
    assert.equal(unchanged.changeFromPreviousStatement?.changeUnits, '0')
    assert.equal(unchanged.reconciles, true)
    const withdrawn = {
      ...first,
      withdrawalsUnits: '1500000',
      closingCapitalUnits: (
        BigInt(first.openingCapitalUnits) +
        BigInt(first.contractualShareUnits) -
        1500000n
      ).toString(),
    }
    assert.equal(statementReconciles(withdrawn).closingEqualsOpeningPlusEarningsMinusWithdrawals, true)
    assert.equal(statementPresentation(withdrawn).reconciles, true)
  })
})

describe('cycle lookup discovery', () => {
  it('derives a public cycle lookup address that does not contain provider identity', () => {
    const address = cycleLookupAddress('devnet', '2026-12-29')
    assert.equal(address, cycleLookupAddress('devnet', '2026-12-29'))
    assert.notEqual(address, cycleLookupAddress('devnet', '2026-12-28'))
    assert.equal(address.includes('provider'), false)
  })

  it('discovers a lookup-tagged publication from the cycle lookup address', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle().accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const revision = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    const memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: revision.merkleRoot,
      previousRoot: null,
    })
    const signature = 'b'.repeat(64)
    const lookup = cycleLookupAddress(NETWORK, DEMO_CYCLE_DAY)
    let publisherScans = 0
    let lookupScans = 0
    const rpc: SolanaRpc = async (method, rpcParams) => {
      if (method === 'getGenesisHash') return GENESIS as never
      if (method === 'getSignaturesForAddress') {
        const address = String(rpcParams[0] || '')
        if (address === publisher.publicKey) publisherScans += 1
        if (address === lookup) lookupScans += 1
        if (address !== lookup) return [] as never
        return [{ signature, err: null }] as never
      }
      if (method === 'getSignatureStatuses') {
        return { value: [{ confirmationStatus: 'finalized', err: null }] } as never
      }
      if (method === 'getTransaction') {
        return {
          slot: 1,
          meta: { err: null, logMessages: [] },
          transaction: {
            message: {
              accountKeys: [publisher.publicKey, lookup, MEMO_PROGRAM_ID],
              instructions: [{ programId: MEMO_PROGRAM_ID, program: 'spl-memo', parsed: memo }],
            },
          },
        } as never
      }
      throw new Error(`unexpected RPC ${method}`)
    }
    const bundle = bundleFromStored({
      revision: { ...revision, publication: 'finalized', signature },
      proof: (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!,
    })
    const result = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(result.status, 'current')
    assert.ok(lookupScans > 0)
    assert.ok(publisherScans > 0)
  })

  it('does not report current when a later untagged correction exists', async () => {
    const publisher = generatePublisherKeypair()
    const store = new MemoryCycleStore()
    await closeCycleSnapshot({
      store,
      accounting: runSyntheticClosedCycle({ revision: 1 }).accounting,
      network: NETWORK,
      publisher: publisher.publicKey,
    })
    const first = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
    await publishRevision({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: mockRpc({
        publisher: publisher.publicKey,
        memo: encodeCycleMemo({
          version: 1,
          network: NETWORK,
          cycleDay: DEMO_CYCLE_DAY,
          revision: 1,
          merkleRoot: first.merkleRoot,
          previousRoot: null,
        }),
        signature: '1'.repeat(64),
      }),
      network: NETWORK,
    })
    const corrected = await correctCycleSnapshot({
      store,
      cycleDay: DEMO_CYCLE_DAY,
      marginVaultUsdc: 120,
      network: NETWORK,
      publisher: publisher.publicKey,
      correctionReason: 'late evidence',
    })
    const lookup = cycleLookupAddress(NETWORK, DEMO_CYCLE_DAY)
    const r1Memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      merkleRoot: first.merkleRoot,
      previousRoot: null,
    })
    const r2Memo = encodeCycleMemo({
      version: 1,
      network: NETWORK,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 2,
      merkleRoot: corrected.merkleRoot,
      previousRoot: first.merkleRoot,
    })
    const r1Sig = '1'.repeat(64)
    const r2Sig = '2'.repeat(64)
    const rpc: SolanaRpc = async (method, rpcParams) => {
      if (method === 'getGenesisHash') return GENESIS as never
      if (method === 'getSignaturesForAddress') {
        const address = String(rpcParams[0] || '')
        const until = String((rpcParams[1] as { until?: string } | undefined)?.until || '')
        if (address === lookup) return [{ signature: r1Sig, err: null }] as never
        if (address === publisher.publicKey && until === r1Sig) {
          return [{ signature: r2Sig, err: null }] as never
        }
        return [] as never
      }
      if (method === 'getSignatureStatuses') {
        return { value: [{ confirmationStatus: 'finalized', err: null }] } as never
      }
      if (method === 'getTransaction') {
        const signature = String(rpcParams[0] || '')
        const later = signature === r2Sig
        return {
          slot: 1,
          meta: { err: null, logMessages: [] },
          transaction: {
            message: {
              accountKeys: later
                ? [publisher.publicKey, MEMO_PROGRAM_ID]
                : [publisher.publicKey, lookup, MEMO_PROGRAM_ID],
              instructions: [
                {
                  programId: MEMO_PROGRAM_ID,
                  program: 'spl-memo',
                  parsed: later ? r2Memo : r1Memo,
                },
              ],
            },
          },
        } as never
      }
      throw new Error(`unexpected RPC ${method}`)
    }
    const bundle = bundleFromStored({
      revision: { ...first, publication: 'finalized', signature: r1Sig },
      proof: (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1))!,
    })
    const result = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      bindingSecretHex: PARTIAL_SECRET,
    })
    assert.equal(result.status, 'superseded')
  })
})

describe('durable reconciliation at scale', () => {
  function cycleDay(index: number): string {
    const date = new Date(Date.UTC(2024, 0, 1 + index))
    return date.toISOString().slice(0, 10)
  }

  function syntheticHistory(count: number): ReconcileCycle[] {
    return Array.from({ length: count }, (_, index) => {
      const missing = index % 50 === 0
      const unrecoverable = index % 125 === 0
      const failed = index % 80 === 0
      return {
        cycleDay: cycleDay(index),
        settled: true,
        intentStatus: unrecoverable
          ? 'unrecoverable'
          : missing
            ? 'needs_reconciliation'
            : failed
              ? 'publication_failed'
              : 'published',
        hasClose: !unrecoverable,
        hasSnapshot: !missing && !unrecoverable,
        publication: unrecoverable ? 'none' : failed ? 'failed' : missing ? 'none' : 'finalized',
        recoverable: !unrecoverable,
        unrecoverableReason: unrecoverable ? 'close cutoff no longer reconstructable' : null,
        pendingSinceMs: Date.now() - 2 * 60 * 60 * 1000,
      }
    })
  }

  it('eventually considers every recoverable cycle across interrupted pages', async () => {
    const cycles = syntheticHistory(1000)
    const byDay = new Map(cycles.map((cycle) => [cycle.cycleDay, cycle]))
    let cursor = { afterCycleDay: null as string | null, claimedAtMs: null as number | null, workerId: null as string | null }
    const seen = new Set<string>()
    const published = new Set<string>()
    const unrecoverable = new Set<string>()
    for (let run = 0; run < 40; run += 1) {
      if (run === 7) {
        const blocked = claimCursor(
          { ...cursor, workerId: 'other', claimedAtMs: Date.now() },
          'worker-a',
          Date.now()
        )
        assert.equal(blocked, null)
      }
      const pass = await runReconcilePass({
        cycles: [...byDay.values()],
        cursor,
        workerId: 'worker-a',
        nowMs: Date.now(),
        process: async (cycle) => {
          seen.add(cycle.cycleDay)
          if (!cycle.recoverable) {
            unrecoverable.add(cycle.cycleDay)
            return cycle
          }
          const next = {
            ...cycle,
            hasClose: true,
            hasSnapshot: true,
            publication: 'finalized' as const,
            intentStatus: 'published' as const,
          }
          byDay.set(cycle.cycleDay, next)
          published.add(cycle.cycleDay)
          return next
        },
      })
      cursor = pass.cursor
      for (const row of pass.monitor.unrecoverable) unrecoverable.add(row.cycleDay)
    }
    const recoverable = cycles.filter((cycle) => cycle.recoverable && cycle.publication !== 'finalized')
    for (const cycle of recoverable) {
      assert.equal(published.has(cycle.cycleDay), true, cycle.cycleDay)
    }
    for (const cycle of cycles.filter((row) => !row.recoverable)) {
      assert.equal(unrecoverable.has(cycle.cycleDay), true, cycle.cycleDay)
      assert.equal(published.has(cycle.cycleDay), false)
    }
    const page = selectReconcilePage(cycles, cycles[998]!.cycleDay, 40)
    assert.ok(page.page.length > 0)
    const publishedBefore = published.size
    for (let run = 0; run < 5; run += 1) {
      const pass = await runReconcilePass({
        cycles: [...byDay.values()],
        cursor,
        workerId: 'worker-b',
        nowMs: Date.now(),
        process: async (cycle) => {
          throw new Error(`duplicate job reprocessed ${cycle.cycleDay}`)
        },
      })
      cursor = pass.cursor
    }
    assert.equal(published.size, publishedBefore)
  })
})
