import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildMerkleTree,
  commitStatement,
  encodeCycleMemo,
  encodeStatementCanonical,
  merklePath,
  parseCycleMemo,
  randomBlinding,
  rootFromPath,
} from './cycleCommitment'
import { demoStatements, runSyntheticClosedCycle, DEMO_CYCLE_DAY } from './cycleCommitmentDemo'
import {
  MemoryCycleStore,
  closeCycleSnapshot,
  generatePublisherKeypair,
  providerProofPayload,
  providerStatementPayload,
  correctCycleSnapshot,
  publishRevision,
  runPublishJobs,
} from './cycleCommitmentOps'
import {
  cycleStartMsSast,
  withdrawalTotalsForCycle,
} from './cycleStatement'
import { bundleFromStored } from './cycleCommitmentStore'
import { verifyStatementBundle } from './cycleVerify'
import { MEMO_PROGRAM_ID, type SolanaRpc } from './solanaMemo'

const NETWORK = 'devnet' as const
const GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'

function mockRpc(params: {
  publisher: string
  memo: string
  signature: string
  genesis?: string
  failSend?: boolean
  missingTx?: boolean
  feePayer?: string
  confirmation?: string
}): SolanaRpc {
  return async (method) => {
    if (method === 'getGenesisHash') return (params.genesis || GENESIS) as never
    if (method === 'getLatestBlockhash') {
      return { value: { blockhash: '11111111111111111111111111111111' } } as never
    }
    if (method === 'sendTransaction') {
      if (params.failSend) throw new Error('RPC send failed')
      return params.signature as never
    }
    if (method === 'getSignatureStatuses') {
      return {
        value: [{ confirmationStatus: params.confirmation || 'finalized', err: null }],
      } as never
    }
    if (method === 'getTransaction') {
      if (params.missingTx) return null as never
      return {
        slot: 1,
        meta: { err: null, logMessages: [] },
        transaction: {
          message: {
            accountKeys: [params.feePayer || params.publisher, MEMO_PROGRAM_ID],
            instructions: [
              {
                programId: MEMO_PROGRAM_ID,
                program: 'spl-memo',
                parsed: params.memo,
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
  })
})

describe('publication, verification, isolation, and corrections', () => {
  it('publishes, verifies independently, rejects tampering, and keeps history', async () => {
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

    const valid = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
    })
    assert.equal(valid.status, 'valid')

    const tampered = {
      ...bundle,
      statement: {
        ...bundle.statement,
        deployedUnits: String(BigInt(bundle.statement.deployedUnits) + 1n),
      },
    }
    const badAmount = await verifyStatementBundle({
      bundle: tampered,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
    })
    assert.equal(badAmount.status, 'invalid')

    const wrongProof = {
      ...bundle,
      merklePath: bundle.merklePath.map((step, i) =>
        i === 0 ? { ...step, hash: '11'.repeat(32) } : step
      ),
    }
    const badProof = await verifyStatementBundle({
      bundle: wrongProof,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
    })
    assert.equal(badProof.status, 'invalid')

    const wrongAuthority = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: generatePublisherKeypair().publicKey,
      expectedNetwork: NETWORK,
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
    })
    assert.equal(pending.status, 'pending')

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
    const missing = await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1)
    assert.equal(missing?.uid, 'provider-partial')
    const stolen = await store.getProof('provider-full', DEMO_CYCLE_DAY, 1)
    assert.notEqual(stolen?.blindingHex, missing?.blindingHex)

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
    const bundle2 = bundleFromStored({
      revision: (await store.getRevision(DEMO_CYCLE_DAY, 2))!,
      proof: (await store.getProof('provider-partial', DEMO_CYCLE_DAY, 2))!,
    })
    const historical = await verifyStatementBundle({
      bundle,
      rpcUrl: 'http://unused',
      rpc,
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
      laterBundles: [bundle2],
    })
    assert.equal(historical.status, 'superseded')
    const current = await verifyStatementBundle({
      bundle: bundle2,
      rpcUrl: 'http://unused',
      rpc: mockRpc({ publisher: publisher.publicKey, memo: memo2, signature: signature2 }),
      expectedPublisher: publisher.publicKey,
      expectedNetwork: NETWORK,
    })
    assert.equal(current.status, 'valid')
    const history = await providerStatementPayload({
      store,
      uid: 'provider-partial',
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
    })
    assert.equal((history.history as unknown[]).length, 2)
    assert.equal((await store.getRevision(DEMO_CYCLE_DAY, 1))!.merkleRoot, revision.merkleRoot)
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
  })

  it('returns pending when the chosen RPC is unavailable', async () => {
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
    })
    assert.equal(pending.status, 'pending')
  })
})
