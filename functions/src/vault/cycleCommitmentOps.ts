/**
 * Close-cycle snapshot, async Solana publication, corrections, and
 * provider-scoped proof reads. Settlement callers must catch errors here
 * so a publication failure never delays capital recovery or withdrawals.
 */
import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { bucketsFromPosition } from './capitalLedger'
import {
  CYCLE_COMMITMENT_VERSION,
  buildMerkleTree,
  commitStatement,
  encodeCycleMemo,
  merklePath,
  randomBlinding,
  standingBindingCommitmentHex,
  unboundBindingCommitmentHex,
  unitsToUsdc,
  BINDING_SCHEME_STANDING_KEY,
  type CycleStatement,
} from './cycleCommitment'
import {
  cycleStartMsSast,
  statementsFromClosedCycle,
  withdrawalTotalsForCycle,
  type ClosedCycleAccounting,
  type ProviderCycleInputs,
} from './cycleStatement'
import {
  MemoryCycleStore,
  bundleFromStored,
  type CycleCommitmentStore,
  type PublishJob,
  type StoredProviderProof,
  type StoredRevision,
} from './cycleCommitmentStore'
import {
  defaultRpcUrl,
  fetchMemoTransaction,
  generatePublisherKeypair,
  publisherFromSecret,
  sendMemoTransaction,
  solanaRpcCall,
  waitForFinalized,
  type PublisherKeypair,
  type SolanaNetwork,
  type SolanaRpc,
} from './solanaMemo'
import type { VerificationBundle } from './cycleVerify'
import { cycleLookupAddress } from './cycleLookup'
import { statementPresentation } from './cycleStatementView'
import {
  RECONCILE_PAGE_SIZE,
  claimCursor,
  classifyCycle,
  cycleNeedsReconcile,
  emptyMonitor,
  mergeMonitor,
  type ReconcileCursor,
  type ReconcileCycle,
  type ReconcileIntentStatus,
} from './cycleReconcile'

export type PublisherConfig = {
  network: SolanaNetwork
  publisher: string
  keypair: PublisherKeypair | null
  rpcUrl: string
}

function db() {
  return admin.firestore()
}

export function loadPublisherConfig(): PublisherConfig {
  const network = (process.env.CYCLE_COMMITMENT_NETWORK || 'devnet') as SolanaNetwork
  const rpcUrl = process.env.CYCLE_COMMITMENT_RPC_URL || defaultRpcUrl(network)
  const secret = process.env.CYCLE_PUBLISHER_SECRET || ''
  const declared = process.env.CYCLE_PUBLISHER_PUBKEY || ''
  let keypair: PublisherKeypair | null = null
  if (secret) {
    keypair = publisherFromSecret(secret)
  }
  const publisher = declared || keypair?.publicKey || ''
  return { network, publisher, keypair, rpcUrl }
}

export function snapshotClosedCycle(params: {
  accounting: ClosedCycleAccounting
  network: SolanaNetwork
  publisher: string
  previousRoot: string | null
  correctionReason?: string | null
  createdAtMs?: number
}): { revision: StoredRevision; proofs: StoredProviderProof[] } {
  const built = statementsFromClosedCycle(params.accounting)
  if (built.length === 0) throw new Error('closed cycle has no provider statements')
  const proofs: StoredProviderProof[] = []
  const leaves: string[] = []
  // Stable leaf order by uid so a retry rebuilds the same tree only if
  // blindings are reused. Blindings are random and stored with the snapshot.
  const ordered = built.slice().sort((a, b) => a.uid.localeCompare(b.uid))
  ordered.forEach((row, index) => {
    const blinding = randomBlinding()
    const leaf = commitStatement(row.statement, blinding)
    leaves.push(leaf)
    proofs.push({
      uid: row.uid,
      cycleDay: params.accounting.cycleDay,
      revision: params.accounting.revision,
      statement: row.statement,
      blindingHex: blinding.toString('hex'),
      leafIndex: index,
      merklePath: [],
      bindingScheme: row.bindingScheme || 'cycle-secret-v1',
    })
  })
  const tree = buildMerkleTree(leaves)
  for (const proof of proofs) {
    proof.merklePath = merklePath(tree, proof.leafIndex)
  }
  const revision: StoredRevision = {
    cycleDay: params.accounting.cycleDay,
    revision: params.accounting.revision,
    merkleRoot: tree.root,
    previousRoot: params.previousRoot,
    leafCount: tree.leafCount,
    network: params.network,
    publisher: params.publisher,
    publication: 'pending',
    signature: null,
    lastError: null,
    createdAtMs: params.createdAtMs ?? Date.now(),
    publishedAtMs: null,
    correctionReason: params.correctionReason || null,
    marginVaultUsdc: params.accounting.marginVaultUsdc,
    totalDeployedUsdc: params.accounting.totalDeployedUsdc,
    providerUids: ordered.map((row) => row.uid),
  }
  return { revision, proofs }
}

export async function closeCycleSnapshot(params: {
  store: CycleCommitmentStore
  accounting: ClosedCycleAccounting
  network: SolanaNetwork
  publisher: string
  correctionReason?: string | null
}): Promise<StoredRevision> {
  const latest = await params.store.latestRevision(params.accounting.cycleDay)
  if (params.accounting.revision === 1) {
    if (latest) return latest
  } else {
    if (!latest) throw new Error('cannot correct a cycle with no prior commitment')
    if (params.accounting.revision !== latest.revision + 1) {
      throw new Error('correction revision must be previous revision + 1')
    }
    if (latest.publication !== 'finalized' && latest.publication !== 'failed') {
      throw new Error('previous revision must be published or failed before a correction')
    }
  }
  const previousRoot = latest ? latest.merkleRoot : null
  const snap = snapshotClosedCycle({
    accounting: params.accounting,
    network: params.network,
    publisher: params.publisher,
    previousRoot,
    correctionReason: params.correctionReason,
  })
  try {
    await params.store.insertRevision(snap.revision, snap.proofs)
  } catch (err) {
    const raced = await params.store.getRevision(
      params.accounting.cycleDay,
      params.accounting.revision
    )
    if (raced) return raced
    throw err
  }
  const job: PublishJob = {
    id: `${params.accounting.cycleDay}:${params.accounting.revision}`,
    cycleDay: params.accounting.cycleDay,
    revision: params.accounting.revision,
    merkleRoot: snap.revision.merkleRoot,
    previousRoot: snap.revision.previousRoot,
    attempts: 0,
    status: 'queued',
    lastError: null,
  }
  await params.store.enqueueJob(job)
  return snap.revision
}

export async function publishRevision(params: {
  store: CycleCommitmentStore
  cycleDay: string
  revision: number
  keypair: PublisherKeypair
  rpc: SolanaRpc
  network: SolanaNetwork
}): Promise<StoredRevision> {
  const row = await params.store.getRevision(params.cycleDay, params.revision)
  if (!row) throw new Error('revision missing')
  if (row.publication === 'finalized' && row.signature) return row
  if (row.publisher !== params.keypair.publicKey) {
    throw new Error('publishing key does not match the snapshot authority')
  }
  const memo = encodeCycleMemo({
    version: CYCLE_COMMITMENT_VERSION,
    network: params.network,
    cycleDay: row.cycleDay,
    revision: row.revision,
    merkleRoot: row.merkleRoot,
    previousRoot: row.previousRoot,
  })
  await params.store.updatePublication(row.cycleDay, row.revision, {
    publication: 'publishing',
    lastError: null,
  })
  try {
    if (row.signature) {
      const existing = await fetchMemoTransaction({ rpc: params.rpc, signature: row.signature })
      if (existing && !existing.err && existing.parsedMemo?.merkleRoot === row.merkleRoot) {
        await waitForFinalized({ rpc: params.rpc, signature: row.signature })
        await params.store.updatePublication(row.cycleDay, row.revision, {
          publication: 'finalized',
          publishedAtMs: Date.now(),
          lastError: null,
        })
        return (await params.store.getRevision(row.cycleDay, row.revision))!
      }
    }
    const sent = await sendMemoTransaction({
      rpc: params.rpc,
      publisher: params.keypair,
      memo,
      lookupAddress: cycleLookupAddress(params.network, row.cycleDay),
    })
    await params.store.updatePublication(row.cycleDay, row.revision, {
      signature: sent.signature,
    })
    await waitForFinalized({ rpc: params.rpc, signature: sent.signature })
    const fetched = await fetchMemoTransaction({ rpc: params.rpc, signature: sent.signature })
    if (!fetched || fetched.err) throw new Error('published transaction failed')
    if (fetched.feePayer !== params.keypair.publicKey) {
      throw new Error('published fee payer mismatch')
    }
    if (fetched.parsedMemo?.merkleRoot !== row.merkleRoot) {
      throw new Error('published memo root mismatch')
    }
    await params.store.updatePublication(row.cycleDay, row.revision, {
      publication: 'finalized',
      signature: sent.signature,
      publishedAtMs: Date.now(),
      lastError: null,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'publication failed'
    await params.store.updatePublication(row.cycleDay, row.revision, {
      publication: 'failed',
      lastError: message,
    })
    throw err
  }
  return (await params.store.getRevision(row.cycleDay, row.revision))!
}

const PUBLISH_PAGE_SIZE = 20

export async function runPublishJobs(params: {
  store: CycleCommitmentStore
  keypair: PublisherKeypair
  rpc: SolanaRpc
  network: SolanaNetwork
  afterJobId?: string | null
  workerId?: string
}): Promise<{ published: number; failed: number; nextAfterJobId: string | null }> {
  const open = (await params.store.listOpenJobs()).slice().sort((a, b) => a.id.localeCompare(b.id))
  const start = params.afterJobId ? open.findIndex((job) => job.id > params.afterJobId!) : 0
  const from = start < 0 ? 0 : start
  const jobs = open.slice(from, from + PUBLISH_PAGE_SIZE)
  let published = 0
  let failed = 0
  for (const job of jobs) {
    const workerId = params.workerId || CYCLE_WORKER_ID
    const claimed = await params.store.claimJob(job.id, workerId)
    if (!claimed) continue
    try {
      await publishRevision({
        store: params.store,
        cycleDay: job.cycleDay,
        revision: job.revision,
        keypair: params.keypair,
        rpc: params.rpc,
        network: params.network,
      })
      await params.store.finishJob(job.id, 'done', null, workerId)
      published += 1
    } catch (err) {
      const message = err instanceof Error ? err.message : 'publication failed'
      await params.store.finishJob(job.id, 'queued', message, workerId)
      failed += 1
    }
  }
  const last = jobs[jobs.length - 1]
  const nextAfterJobId =
    last && open[open.length - 1] && last.id !== open[open.length - 1]!.id ? last.id : null
  return { published, failed, nextAfterJobId }
}

export async function providerStatementPayload(params: {
  store: CycleCommitmentStore
  uid: string
  cycleDay: string
  revision?: number
}): Promise<Record<string, unknown>> {
  const revisions = await params.store.listRevisions(params.cycleDay)
  if (revisions.length === 0) {
    return { ok: false, error: 'Cycle commitment not found', cycleDay: params.cycleDay }
  }
  const wanted = params.revision || revisions[revisions.length - 1]!.revision
  const revision = revisions.find((r) => r.revision === wanted)
  if (!revision) {
    return { ok: false, error: 'Cycle commitment revision not found', cycleDay: params.cycleDay }
  }
  const proof = await params.store.getProof(params.uid, params.cycleDay, wanted)
  if (!proof) {
    return { ok: false, error: 'Statement not found for this provider', cycleDay: params.cycleDay }
  }
  return {
    ok: true,
    cycleDay: params.cycleDay,
    revision: wanted,
    latestRevision: revisions[revisions.length - 1]!.revision,
    statement: proof.statement,
    presentation: statementPresentation(proof.statement),
    publication: revision.publication,
    signature: revision.signature,
    explorerUrl: bundleFromStored({ revision, proof }).explorerUrl,
    merkleRoot: revision.merkleRoot,
    previousRoot: revision.previousRoot,
    publisher: revision.publisher,
    network: revision.network,
    history: revisions.map((r) => ({
      revision: r.revision,
      merkleRoot: r.merkleRoot,
      previousRoot: r.previousRoot,
      publication: r.publication,
      signature: r.signature,
      correctionReason: r.correctionReason,
    })),
    verification: {
      independent: true,
      note:
        'This payload is a PAGA record, not a verification result. Check the bundle against a Solana RPC you choose. Discover later revisions from the cycle lookup address when the publication includes it, otherwise from the publishing authority history.',
    },
  }
}

export async function providerProofPayload(params: {
  store: CycleCommitmentStore
  uid: string
  cycleDay: string
  revision?: number
}): Promise<Record<string, unknown>> {
  const statement = await providerStatementPayload(params)
  if (statement.ok !== true) return statement
  const revisionNo = Number(statement.revision)
  const revision = (await params.store.getRevision(params.cycleDay, revisionNo))!
  const proof = (await params.store.getProof(params.uid, params.cycleDay, revisionNo))!
  const bundle: VerificationBundle = bundleFromStored({ revision, proof })
  return {
    ok: true,
    bundle,
    presentation: statementPresentation(proof.statement),
    note:
      'Verify this bundle with the standalone verifier and an independently chosen Solana RPC. Discover later revisions from the cycle lookup address when the publication includes it, otherwise from the publishing authority. Supply the binding secret retained before settlement. Do not trust a PAGA verification result.',
    verification: {
      independent: true,
    },
  }
}

export class FirestoreCycleStore implements CycleCommitmentStore {
  private revRef(cycleDay: string, revision: number) {
    return db().collection('vaultCycleCommitments').doc(cycleDay).collection('revisions').doc(String(revision))
  }

  async getRevision(cycleDay: string, revision: number) {
    const snap = await this.revRef(cycleDay, revision).get()
    return snap.exists ? (snap.data() as StoredRevision) : null
  }

  async listRevisions(cycleDay: string) {
    const snap = await db()
      .collection('vaultCycleCommitments')
      .doc(cycleDay)
      .collection('revisions')
      .get()
    return snap.docs
      .map((d) => d.data() as StoredRevision)
      .sort((a, b) => a.revision - b.revision)
  }

  async latestRevision(cycleDay: string) {
    const rows = await this.listRevisions(cycleDay)
    return rows[rows.length - 1] || null
  }

  async insertRevision(row: StoredRevision, proofs: StoredProviderProof[]) {
    const ref = this.revRef(row.cycleDay, row.revision)
    await db().runTransaction(async (tx) => {
      const existing = await tx.get(ref)
      if (existing.exists) throw new Error('revision already exists')
      tx.set(ref, row)
      tx.set(
        db().collection('vaultCycleCommitments').doc(row.cycleDay),
        {
          cycleDay: row.cycleDay,
          latestRevision: row.revision,
          latestRoot: row.merkleRoot,
          publisher: row.publisher,
          network: row.network,
          updatedAtMs: Date.now(),
        },
        { merge: true }
      )
      for (const proof of proofs) {
        tx.set(
          db()
            .collection('users')
            .doc(proof.uid)
            .collection('vaultCycleStatements')
            .doc(`${proof.cycleDay}_${proof.revision}`),
          proof
        )
      }
    })
  }

  async updatePublication(
    cycleDay: string,
    revision: number,
    patch: Partial<Pick<StoredRevision, 'publication' | 'signature' | 'lastError' | 'publishedAtMs'>>
  ) {
    await this.revRef(cycleDay, revision).set(patch, { merge: true })
  }

  async getProof(uid: string, cycleDay: string, revision: number) {
    const snap = await db()
      .collection('users')
      .doc(uid)
      .collection('vaultCycleStatements')
      .doc(`${cycleDay}_${revision}`)
      .get()
    return snap.exists ? (snap.data() as StoredProviderProof) : null
  }

  async listProofsForProvider(uid: string, cycleDay: string) {
    const snap = await db()
      .collection('users')
      .doc(uid)
      .collection('vaultCycleStatements')
      .get()
    return snap.docs
      .map((d) => d.data() as StoredProviderProof)
      .filter((p) => p.cycleDay === cycleDay)
      .sort((a, b) => a.revision - b.revision)
  }

  async listProofsForRevision(cycleDay: string, revision: number) {
    const row = await this.getRevision(cycleDay, revision)
    const uids = row?.providerUids || []
    const proofs: StoredProviderProof[] = []
    for (const uid of uids) {
      const proof = await this.getProof(uid, cycleDay, revision)
      if (proof) proofs.push(proof)
    }
    return proofs
  }

  async enqueueJob(job: PublishJob) {
    const ref = db().collection('vaultCyclePublishJobs').doc(job.id)
    await db().runTransaction(async (tx) => {
      const existing = await tx.get(ref)
      if (existing.exists) {
        const status = String(existing.data()?.status || '')
        if (status === 'done' || status === 'running') return
      }
      tx.set(ref, job, { merge: true })
    })
  }

  async claimJob(id: string, workerId?: string) {
    const ref = db().collection('vaultCyclePublishJobs').doc(id)
    return db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return null
      const job = snap.data() as PublishJob
      if (job.status === 'done') return null
      if (
        job.status === 'running' &&
        Date.now() - Number(job.claimedAtMs || 0) < 10 * 60_000
      ) {
        return null
      }
      const next = {
        ...job,
        status: 'running' as const,
        attempts: (job.attempts || 0) + 1,
        claimedAtMs: Date.now(),
        claimedBy: workerId || job.claimedBy || null,
      }
      tx.set(ref, next, { merge: true })
      return next
    })
  }

  async finishJob(
    id: string,
    status: 'done' | 'failed' | 'queued',
    error?: string | null,
    workerId?: string
  ) {
    const ref = db().collection('vaultCyclePublishJobs').doc(id)
    await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return
      const claimedBy = String(snap.data()?.claimedBy || '')
      if (workerId && claimedBy && claimedBy !== workerId) return
      tx.set(ref, { status, lastError: error || null }, { merge: true })
    })
  }

  async listOpenJobs() {
    const snap = await db()
      .collection('vaultCyclePublishJobs')
      .where('status', 'in', ['queued', 'failed', 'running'])
      .get()
    const staleBefore = Date.now() - 10 * 60_000
    return snap.docs
      .map((d) => d.data() as PublishJob)
      .filter(
        (job) =>
          job.status === 'queued' ||
          job.status === 'failed' ||
          (job.status === 'running' && Number(job.claimedAtMs || 0) < staleBefore)
      )
      .sort((a, b) => a.id.localeCompare(b.id))
  }
}

export async function recordCycleOpenings(cycleDay: string, uids: string[]): Promise<void> {
  const now = Date.now()
  for (const uid of uids) {
    const pos = await db().collection('users').doc(uid).collection('vault').doc('position').get()
    const buckets = bucketsFromPosition((pos.data() || {}) as Record<string, unknown>)
    const ref = db().collection('vaultCycleOpenings').doc(cycleDay).collection('providers').doc(uid)
    try {
      await ref.create({ uid, cycleDay, buckets, recordedAtMs: now })
    } catch (err) {
      const code = (err as { code?: number | string }).code
      if (code !== 6 && code !== 'already-exists') throw err
    }
  }
}

export type CycleCloseRecord = {
  cycleDay: string
  settledAtMs: number
  marginVaultUsdc: number
  totalDeployedUsdc: number
  providers: ProviderCycleInputs[]
}

/**
 * True while a live position has not moved after the cycle-close cutoff.
 * Idle providers may lack a settlement timestamp. Pending rewards settle the
 * cycle after principal return, so the position settlement time can be earlier.
 */
export function livePositionStillAtClose(params: {
  cycleSettledAtMs: number
  positionSettledAtMs?: unknown
  positionUpdatedAtMs?: unknown
}): boolean {
  const settled = Number(params.positionSettledAtMs)
  const updated = Number(params.positionUpdatedAtMs)
  if (!Number.isFinite(params.cycleSettledAtMs) || params.cycleSettledAtMs <= 0) return false
  if (Number.isFinite(settled) && settled > params.cycleSettledAtMs) return false
  if (Number.isFinite(updated) && updated > params.cycleSettledAtMs) return false
  return true
}

export function missingCloseInputs(record: Partial<CycleCloseRecord> | null): string[] {
  const missing: string[] = []
  if (!record) return ['cycle-close record']
  if (!record.cycleDay) missing.push('cycleDay')
  if (!Number.isFinite(Number(record.settledAtMs)) || Number(record.settledAtMs) <= 0) {
    missing.push('settledAtMs')
  }
  if (record.marginVaultUsdc == null || !Number.isFinite(Number(record.marginVaultUsdc))) {
    missing.push('marginVaultUsdc')
  }
  if (!Array.isArray(record.providers) || record.providers.length === 0) {
    missing.push('providers')
    return missing
  }
  for (const provider of record.providers) {
    if (!provider.uid) missing.push('provider uid')
    if (!provider.opening) missing.push(`${provider.uid || 'provider'} opening`)
    if (!provider.closing) missing.push(`${provider.uid || 'provider'} closing`)
    if (!Number.isFinite(Number(provider.deployedUsdc))) {
      missing.push(`${provider.uid || 'provider'} deployed`)
    }
    if (!Number.isFinite(Number(provider.capitalReturnedUsdc))) {
      missing.push(`${provider.uid || 'provider'} capital returned`)
    }
    if (!/^[0-9a-f]{64}$/.test(String(provider.providerBindingCommitment || ''))) {
      missing.push(`${provider.uid || 'provider'} statement binding`)
    }
  }
  return missing
}

async function markSettleIntent(
  cycleDay: string,
  patch: Record<string, unknown>
): Promise<void> {
  await db()
    .collection('vaultCycleSettleIntents')
    .doc(cycleDay)
    .set({ cycleDay, updatedAtMs: Date.now(), ...patch }, { merge: true })
}

/** Durable settle intent. Settlement writes this even if close capture later fails. */
export async function recordSettleIntentSafe(cycleDay: string): Promise<void> {
  try {
    const existing = await db().collection('vaultCycleSettleIntents').doc(cycleDay).get()
    const status = String(existing.data()?.status || '')
    if (status === 'published' || status === 'unrecoverable') return
    await markSettleIntent(cycleDay, {
      status: status || 'awaiting_close',
      pendingSinceMs: existing.data()?.pendingSinceMs || Date.now(),
    })
  } catch (err) {
    functions.logger.warn('[cycleCommitment] settle intent write failed', err)
  }
}

/**
 * Freeze the financial position at cycle close. Call this during settlement.
 * Later deposits, withdrawals, or balance changes must not rewrite this record.
 */
export async function recordCycleCloseSafe(cycleDay: string): Promise<void> {
  try {
    const cycleSnap = await db().collection('vaultCycles').doc(cycleDay).get()
    const cycle = cycleSnap.data() || {}
    if (String(cycle.status) !== 'settled' || cycle.rewardsPending === true) {
      return
    }
    const existing = await db().collection('vaultCycleCloses').doc(cycleDay).get()
    if (existing.exists) {
      await markSettleIntent(cycleDay, { status: 'closed' })
      return
    }
    const settledAtMs = Number(cycle.settledAtMs)
    if (!Number.isFinite(settledAtMs) || settledAtMs <= 0) {
      await markSettleIntent(cycleDay, {
        status: 'needs_reconciliation',
        reason: 'settledAtMs missing',
      })
      return
    }
    if (cycle.marginVaultUsdc == null || !Number.isFinite(Number(cycle.marginVaultUsdc))) {
      await markSettleIntent(cycleDay, {
        status: 'needs_reconciliation',
        reason: 'marginVaultUsdc missing',
      })
      return
    }

    const offers = await db()
      .collection('vaultCapitalOffers')
      .where('cycleDay', '==', cycleDay)
      .get()
    const deployedByUid = new Map<string, number>()
    for (const docSnap of offers.docs) {
      const status = String(docSnap.data()?.status || '')
      if (status !== 'committed' && status !== 'settled') continue
      const uid = String(docSnap.data()?.uid || '')
      if (!uid) continue
      const deployed = Number(docSnap.data()?.committedUsdc) || Number(docSnap.data()?.amountUsdc) || 0
      deployedByUid.set(uid, (deployedByUid.get(uid) || 0) + deployed)
    }
    const openings = await db()
      .collection('vaultCycleOpenings')
      .doc(cycleDay)
      .collection('providers')
      .get()
    const openingByUid = new Map<string, ReturnType<typeof bucketsFromPosition>>()
    for (const docSnap of openings.docs) {
      openingByUid.set(
        docSnap.id,
        bucketsFromPosition((docSnap.data()?.buckets || {}) as Record<string, unknown>)
      )
    }
    const bindings = await db().collection('vaultProviderBindings').get()
    const bindingByUid = new Map<string, string>()
    for (const docSnap of bindings.docs) {
      const key = publicKeyForCycle(docSnap.data() || {}, cycleDay)
      if (key) bindingByUid.set(docSnap.id, key)
    }

    const uids = new Set<string>([...openingByUid.keys(), ...deployedByUid.keys()])
    const cycleStartMs = cycleStartMsSast(cycleDay)
    const providers: ProviderCycleInputs[] = []
    let totalDeployed = 0
    const missing: string[] = []
    for (const uid of uids) {
      const opening = openingByUid.get(uid)
      if (!opening) {
        missing.push(`${uid} opening`)
        continue
      }
      const publicKey = bindingByUid.get(uid)
      const binding = publicKey
        ? standingBindingCommitmentHex(cycleDay, publicKey)
        : unboundBindingCommitmentHex(cycleDay, uid)
      const pos = await db().collection('users').doc(uid).collection('vault').doc('position').get()
      const posData = (pos.data() || {}) as Record<string, unknown>
      if (
        !livePositionStillAtClose({
          cycleSettledAtMs: settledAtMs,
          positionSettledAtMs: posData.settledAtMs,
          positionUpdatedAtMs: posData.updatedAtMs,
        })
      ) {
        missing.push(`${uid} close cutoff no longer reconstructable`)
        continue
      }
      if (posData.returnedUsdc == null || !Number.isFinite(Number(posData.returnedUsdc))) {
        missing.push(`${uid} capital returned`)
        continue
      }
      const closing = bucketsFromPosition(posData)
      const deployed = deployedByUid.get(uid) || 0
      const returned = Number(posData.returnedUsdc)
      const releasedAtSettle = Math.max(0, deployed - returned)
      const withdrawals = await db()
        .collection('users')
        .doc(uid)
        .collection('vaultWithdrawals')
        .get()
      const withdrawalRows = withdrawals.docs.map((w) => ({
        status: String(w.data()?.status || ''),
        amountUsdc: Number(w.data()?.amountUsdc) || 0,
        createdAtMs: Number(w.data()?.createdAtMs) || 0,
        paidAtMs: w.data()?.paidAtMs == null ? null : Number(w.data()?.paidAtMs),
      }))
      if (
        withdrawalRows.some(
          (row) =>
            row.createdAtMs > settledAtMs || (row.paidAtMs != null && row.paidAtMs > settledAtMs)
        )
      ) {
        missing.push(`${uid} close cutoff no longer reconstructable`)
        continue
      }
      const totals = withdrawalTotalsForCycle(withdrawalRows, cycleStartMs, settledAtMs)
      totalDeployed += deployed
      providers.push({
        uid,
        opening,
        committedUsdc: opening.offeredUsdc,
        deployedUsdc: deployed,
        capitalReturnedUsdc: returned,
        closing,
        withdrawalsUsdc: totals.withdrawalsUsdc + releasedAtSettle,
        outstandingUsdc: totals.outstandingUsdc + closing.redemptionRequestedUsdc,
        providerBindingCommitment: binding,
        bindingScheme: BINDING_SCHEME_STANDING_KEY,
      })
    }
    if (missing.length || providers.length === 0) {
      await markSettleIntent(cycleDay, {
        status: 'needs_reconciliation',
        reason: missing.join(', ') || 'no provider close inputs',
      })
      return
    }
    const record: CycleCloseRecord = {
      cycleDay,
      settledAtMs,
      marginVaultUsdc: Number(cycle.marginVaultUsdc),
      totalDeployedUsdc: totalDeployed,
      providers,
    }
    try {
      await db().collection('vaultCycleCloses').doc(cycleDay).create(record)
    } catch (err) {
      const code = (err as { code?: number | string }).code
      if (code !== 6 && code !== 'already-exists') throw err
    }
    await markSettleIntent(cycleDay, { status: 'closed', settledAtMs })
  } catch (err) {
    functions.logger.warn('[cycleCommitment] cycle-close record failed', err)
    try {
      await markSettleIntent(cycleDay, {
        status: 'needs_reconciliation',
        reason: err instanceof Error ? err.message : 'cycle-close record failed',
      })
    } catch {
      // Settlement must still return.
    }
  }
}

type BindingKeyRecord = {
  publicKeyHex?: string
  effectiveFromCycleDay?: string
  previous?: BindingKeyRecord[]
}

export function publicKeyForCycle(record: BindingKeyRecord, cycleDay: string): string | null {
  const keys = [...(record.previous || []), record].slice().sort((a, b) =>
    String(a.effectiveFromCycleDay || '').localeCompare(String(b.effectiveFromCycleDay || ''))
  )
  let chosen: string | null = null
  for (const key of keys) {
    const hex = String(key.publicKeyHex || '')
    const from = String(key.effectiveFromCycleDay || '')
    if (!/^[0-9a-f]{64}$/.test(hex) || !/^\d{4}-\d{2}-\d{2}$/.test(from)) continue
    if (from <= cycleDay) chosen = hex
  }
  return chosen
}

export function nextCycleDay(cycleDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cycleDay)
  if (!match) throw new Error('cycleDay must be YYYY-MM-DD')
  const next = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1))
  return next.toISOString().slice(0, 10)
}

function sastToday(nowMs = Date.now()): string {
  return new Date(nowMs + 2 * 3600_000).toISOString().slice(0, 10)
}

export async function registerCycleBinding(params: {
  uid: string
  publicKeyHex: string
  replace?: boolean
  effectiveFromCycleDay?: string
}): Promise<Record<string, unknown>> {
  const publicKeyHex = String(params.publicKeyHex || '').trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(publicKeyHex)) {
    return { ok: false, error: 'publicKeyHex must be 32-byte lowercase hex' }
  }
  const today = sastToday()
  const ref = db().collection('vaultProviderBindings').doc(params.uid)
  const existing = await ref.get()
  if (!existing.exists) {
    const effectiveFromCycleDay = params.effectiveFromCycleDay || today
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFromCycleDay)) {
      return { ok: false, error: 'effectiveFromCycleDay must be YYYY-MM-DD' }
    }
    await ref.create({
      uid: params.uid,
      publicKeyHex,
      effectiveFromCycleDay,
      recordedAtMs: Date.now(),
      previous: [],
    })
    return { ok: true, publicKeyHex, effectiveFromCycleDay }
  }
  const current = existing.data() as BindingKeyRecord
  if (String(current.publicKeyHex || '') === publicKeyHex) {
    return {
      ok: true,
      publicKeyHex,
      effectiveFromCycleDay: current.effectiveFromCycleDay,
    }
  }
  if (params.replace !== true) {
    return { ok: false, error: 'a binding is already registered; replace applies to future cycles only' }
  }
  const effectiveFromCycleDay = params.effectiveFromCycleDay || nextCycleDay(today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFromCycleDay) || effectiveFromCycleDay <= today) {
    return { ok: false, error: 'a replacement secret applies to future cycles only' }
  }
  const previous = [...(current.previous || []), {
    publicKeyHex: current.publicKeyHex,
    effectiveFromCycleDay: current.effectiveFromCycleDay,
  }]
  await ref.set({
    uid: params.uid,
    publicKeyHex,
    effectiveFromCycleDay,
    recordedAtMs: Date.now(),
    previous,
  })
  return { ok: true, publicKeyHex, effectiveFromCycleDay, replaced: true }
}

async function ensurePublishJob(store: CycleCommitmentStore, cycleDay: string): Promise<void> {
  const revisions = await store.listRevisions(cycleDay)
  for (const revision of revisions) {
    if (revision.publication === 'finalized' && revision.signature) continue
    await store.enqueueJob({
      id: `${cycleDay}:${revision.revision}`,
      cycleDay,
      revision: revision.revision,
      merkleRoot: revision.merkleRoot,
      previousRoot: revision.previousRoot,
      attempts: 0,
      status: 'queued',
      lastError: null,
    })
  }
}

/**
 * After a cycle is fully settled, snapshot statements from the sealed close
 * record. Never throws to the settlement caller. Never reads live balances.
 */
export async function snapshotSettledCycleSafe(cycleDay: string): Promise<void> {
  try {
    const cfg = loadPublisherConfig()
    if (!cfg.publisher) {
      functions.logger.warn('[cycleCommitment] publisher not configured; snapshot skipped', {
        cycleDay,
      })
      return
    }
    const store = new FirestoreCycleStore()
    const existing = await store.latestRevision(cycleDay)
    if (existing) {
      await ensurePublishJob(store, cycleDay)
      return
    }
    const cycleSnap = await db().collection('vaultCycles').doc(cycleDay).get()
    const cycle = cycleSnap.data() || {}
    if (cycle.statementPublish === false || cycle.marginSource === 'manual' || cycle.manual === true) {
      functions.logger.warn('[cycleCommitment] manual margin cannot publish a statement', { cycleDay })
      return
    }
    const filledUsdc = Number(cycle.filledUsdc) || 0
    if (filledUsdc > 0) {
      const { missingEvidenceRows } = await import('./cycleEvidence')
      const evidenceSnap = await db().collection('vaultCycleEvidence').doc(cycleDay).get()
      const missingEvidence = missingEvidenceRows(
        evidenceSnap.exists ? (evidenceSnap.data() as import('./cycleEvidence').CycleEvidence) : null,
        filledUsdc
      )
      if (missingEvidence.length) {
        await markSettleIntent(cycleDay, {
          status: 'needs_reconciliation',
          reason: `missing evidence: ${missingEvidence.join(', ')}`,
        })
        return
      }
    }
    const closeSnap = await db().collection('vaultCycleCloses').doc(cycleDay).get()
    const record = closeSnap.exists ? (closeSnap.data() as CycleCloseRecord) : null
    const missing = missingCloseInputs(record)
    if (missing.length) {
      await markSettleIntent(cycleDay, {
        status: 'needs_reconciliation',
        reason: missing.join(', '),
      })
      functions.logger.warn('[cycleCommitment] snapshot waiting for close inputs', {
        cycleDay,
        missing,
      })
      return
    }
    await closeCycleSnapshot({
      store,
      accounting: {
        cycleDay,
        revision: 1,
        marginVaultUsdc: record!.marginVaultUsdc,
        totalDeployedUsdc: record!.totalDeployedUsdc,
        providers: record!.providers,
      },
      network: cfg.network,
      publisher: cfg.publisher,
    })
    await markSettleIntent(cycleDay, { status: 'snapshotted' })
  } catch (err) {
    functions.logger.warn('[cycleCommitment] snapshot after settle failed', err)
  }
}

async function loadReconcileCycle(cycleDay: string): Promise<ReconcileCycle> {
  const [cycleSnap, intentSnap, closeSnap, revision] = await Promise.all([
    db().collection('vaultCycles').doc(cycleDay).get(),
    db().collection('vaultCycleSettleIntents').doc(cycleDay).get(),
    db().collection('vaultCycleCloses').doc(cycleDay).get(),
    new FirestoreCycleStore().latestRevision(cycleDay),
  ])
  const intentStatus = (intentSnap.data()?.status || null) as ReconcileIntentStatus | null
  const publication = revision?.publication === 'finalized'
    ? 'finalized'
    : revision?.publication === 'failed'
      ? 'failed'
      : revision
        ? 'pending'
        : 'none'
  const unrecoverableReason =
    intentStatus === 'unrecoverable'
      ? String(intentSnap.data()?.reason || 'unrecoverable')
      : null
  return {
    cycleDay,
    settled: String(cycleSnap.data()?.status || '') === 'settled',
    intentStatus,
    hasClose: closeSnap.exists,
    hasSnapshot: Boolean(revision),
    publication,
    recoverable: intentStatus !== 'unrecoverable',
    unrecoverableReason,
    pendingSinceMs:
      Number(intentSnap.data()?.pendingSinceMs) ||
      Number(cycleSnap.data()?.settledAtMs) ||
      revision?.createdAtMs ||
      null,
  }
}

async function processReconcileCycle(cycle: ReconcileCycle): Promise<ReconcileCycle> {
  if (!cycle.hasClose) {
    await recordCycleCloseSafe(cycle.cycleDay)
    const closeSnap = await db().collection('vaultCycleCloses').doc(cycle.cycleDay).get()
    if (!closeSnap.exists) {
      const intent = await db().collection('vaultCycleSettleIntents').doc(cycle.cycleDay).get()
      const reason = String(intent.data()?.reason || '')
      if (reason.includes('close cutoff no longer reconstructable')) {
        await markSettleIntent(cycle.cycleDay, { status: 'unrecoverable', reason })
      }
    }
  }
  await snapshotSettledCycleSafe(cycle.cycleDay)
  const latest = await new FirestoreCycleStore().latestRevision(cycle.cycleDay)
  if (latest?.publication === 'finalized') {
    await markSettleIntent(cycle.cycleDay, { status: 'published' })
  } else if (latest?.publication === 'failed') {
    await markSettleIntent(cycle.cycleDay, { status: 'publication_failed' })
  }
  return loadReconcileCycle(cycle.cycleDay)
}

async function settledCyclePage(
  afterCycleDay: string | null
): Promise<{ settledDays: string[]; lastExamined: string | null; examined: number }> {
  let query = db()
    .collection('vaultCycles')
    .orderBy(admin.firestore.FieldPath.documentId())
    .limit(RECONCILE_PAGE_SIZE)
  if (afterCycleDay) query = query.startAfter(afterCycleDay)
  const snap = await query.get()
  return {
    settledDays: snap.docs
      .filter((docSnap) => String(docSnap.data()?.status || '') === 'settled')
      .map((docSnap) => docSnap.id),
    lastExamined: snap.docs.length ? snap.docs[snap.docs.length - 1]!.id : null,
    examined: snap.docs.length,
  }
}

export const CYCLE_WORKER_ID = `worker-${crypto.randomUUID()}`

export async function reconcileSettledCyclesSafe(workerId = CYCLE_WORKER_ID): Promise<Record<string, unknown>> {
  const cursorRef = db().collection('vaultCycleReconcileState').doc('cursor')
  const nowMs = Date.now()
  const claimed = await db().runTransaction(async (tx) => {
    const snap = await tx.get(cursorRef)
    const current: ReconcileCursor = {
      afterCycleDay: (snap.data()?.afterCycleDay as string | null) || null,
      claimedAtMs: snap.data()?.claimedAtMs == null ? null : Number(snap.data()?.claimedAtMs),
      workerId: (snap.data()?.workerId as string | null) || null,
    }
    const next = claimCursor(current, workerId, nowMs)
    if (!next) return null
    tx.set(cursorRef, next, { merge: true })
    return next
  })
  if (!claimed) {
    return { ok: true, skipped: 'cursor_claimed' }
  }

  let nextAfter = claimed.afterCycleDay
  let wrapped = false
  const monitor = emptyMonitor()
  let snapshotted = 0
  try {
    let page = await settledCyclePage(claimed.afterCycleDay)
    if (page.examined === 0 && claimed.afterCycleDay) {
      page = await settledCyclePage(null)
      wrapped = true
    }

    for (const cycleDay of page.settledDays) {
      const cycle = await loadReconcileCycle(cycleDay)
      monitor.considered += 1
      mergeMonitor(monitor, classifyCycle(cycle, nowMs))
      if (cycle.publication === 'finalized' && cycle.hasSnapshot) {
        await markSettleIntent(cycleDay, { status: 'published' })
        continue
      }
      if (!cycleNeedsReconcile(cycle)) continue
      const before = cycle.hasSnapshot
      const after = await processReconcileCycle(cycle)
      if (!before && after.hasSnapshot) snapshotted += 1
      mergeMonitor(monitor, classifyCycle(after, nowMs))
    }

    nextAfter = page.examined < RECONCILE_PAGE_SIZE ? null : page.lastExamined
  } finally {
    await db().runTransaction(async (tx) => {
      const snap = await tx.get(cursorRef)
      if (String(snap.data()?.workerId || '') !== workerId) return
      tx.set(
        cursorRef,
        {
          afterCycleDay: nextAfter,
          claimedAtMs: null,
          workerId: null,
          updatedAtMs: Date.now(),
          wrapped,
        },
        { merge: true }
      )
    })
  }
  await db()
    .collection('vaultCycleCommitmentOps')
    .doc('status')
    .set(
      {
        updatedAtMs: Date.now(),
        considered: monitor.considered,
        snapshotted,
        missingSnapshots: monitor.missingSnapshots,
        unresolvedAccounting: monitor.unresolvedAccounting,
        failedPublications: monitor.failedPublications,
        stalePending: monitor.stalePending,
        unrecoverable: monitor.unrecoverable,
        cursorAfterCycleDay: nextAfter,
      },
      { merge: true }
    )
  if (
    monitor.missingSnapshots.length ||
    monitor.unresolvedAccounting.length ||
    monitor.failedPublications.length ||
    monitor.stalePending.length ||
    monitor.unrecoverable.length
  ) {
    functions.logger.warn('[cycleCommitment] reconciliation monitor', monitor)
  }
  return {
    ok: true,
    considered: monitor.considered,
    snapshotted,
    wrapped,
    monitor,
  }
}

/**
 * Publish a new revision from the previous sealed statements and a revised
 * vault margin. Does not overwrite the previous commitment.
 */
export async function correctCycleSnapshot(params: {
  store: CycleCommitmentStore
  cycleDay: string
  marginVaultUsdc: number
  network: SolanaNetwork
  publisher: string
  correctionReason: string
}): Promise<StoredRevision> {
  const latest = await params.store.latestRevision(params.cycleDay)
  if (!latest) throw new Error('cannot correct a cycle with no prior commitment')
  const previousProofs = await params.store.listProofsForRevision(
    params.cycleDay,
    latest.revision
  )
  if (previousProofs.length === 0) throw new Error('previous revision has no statements')
  const totalDeployedUsdc =
    latest.totalDeployedUsdc ??
    previousProofs.reduce((sum, proof) => sum + unitsToUsdc(proof.statement.deployedUnits), 0)
  const providers: ProviderCycleInputs[] = previousProofs.map((proof) => {
    const previousShare = unitsToUsdc(proof.statement.contractualShareUnits)
    const opening = {
      suppliedUsdc: unitsToUsdc(proof.statement.openingCapitalUnits),
      idleUsdc: 0,
      offeredUsdc: unitsToUsdc(proof.statement.committedUnits),
      usedUsdc: 0,
      redemptionRequestedUsdc: 0,
      earnedUsdToday: 0,
    }
    const closingSupplied = unitsToUsdc(proof.statement.closingCapitalUnits) - previousShare
    return {
      uid: proof.uid,
      opening,
      committedUsdc: unitsToUsdc(proof.statement.committedUnits),
      deployedUsdc: unitsToUsdc(proof.statement.deployedUnits),
      capitalReturnedUsdc: unitsToUsdc(proof.statement.capitalReturnedUnits),
      closing: {
        ...opening,
        suppliedUsdc: closingSupplied,
      },
      withdrawalsUsdc: unitsToUsdc(proof.statement.withdrawalsUnits),
      outstandingUsdc: unitsToUsdc(proof.statement.outstandingUnits),
      adjustmentsUsdc: 0,
      providerBindingCommitment: proof.statement.providerBindingCommitment,
      bindingScheme: proof.bindingScheme || 'cycle-secret-v1',
    }
  })
  const nextRevision = latest.revision + 1
  const accounting: ClosedCycleAccounting = {
    cycleDay: params.cycleDay,
    revision: nextRevision,
    marginVaultUsdc: params.marginVaultUsdc,
    totalDeployedUsdc,
    providers,
  }
  // Rebuild statements so the share delta is recorded as an adjustment and
  // closing capital moves by that same delta.
  const built = statementsFromClosedCycle(accounting)
  for (let i = 0; i < built.length; i += 1) {
    const previous = previousProofs.find((proof) => proof.uid === built[i]!.uid)!
    const nextShare = unitsToUsdc(built[i]!.statement.contractualShareUnits)
    const previousShare = unitsToUsdc(previous.statement.contractualShareUnits)
    const delta = Math.round((nextShare - previousShare) * 1e6) / 1e6
    providers[i]!.adjustmentsUsdc = delta
    providers[i]!.closing.suppliedUsdc =
      Math.round((unitsToUsdc(previous.statement.closingCapitalUnits) + delta) * 1e6) / 1e6
  }
  return closeCycleSnapshot({
    store: params.store,
    accounting: { ...accounting, providers },
    network: params.network,
    publisher: params.publisher,
    correctionReason: params.correctionReason,
  })
}

export async function correctSettledCycleSafe(params: {
  cycleDay: string
  correctionReason: string
  marginVaultUsdc?: number
}): Promise<Record<string, unknown>> {
  const cfg = loadPublisherConfig()
  if (!cfg.publisher) return { ok: false, error: 'publisher_not_configured' }
  const cycleSnap = await db().collection('vaultCycles').doc(params.cycleDay).get()
  const margin =
    params.marginVaultUsdc != null
      ? params.marginVaultUsdc
      : Number(cycleSnap.data()?.marginVaultUsdc) || 0
  const store = new FirestoreCycleStore()
  const revision = await correctCycleSnapshot({
    store,
    cycleDay: params.cycleDay,
    marginVaultUsdc: margin,
    network: cfg.network,
    publisher: cfg.publisher,
    correctionReason: params.correctionReason,
  })
  return {
    ok: true,
    cycleDay: params.cycleDay,
    revision: revision.revision,
    merkleRoot: revision.merkleRoot,
    previousRoot: revision.previousRoot,
  }
}

export async function publishQueuedCommitmentsSafe(): Promise<Record<string, unknown>> {
  try {
    const cfg = loadPublisherConfig()
    if (!cfg.keypair) {
      return { ok: true, skipped: 'publisher_secret_missing' }
    }
    const rpc: SolanaRpc = (method, params) => solanaRpcCall(cfg.rpcUrl, method, params)
    const reconciled = await reconcileSettledCyclesSafe()
    const store = new FirestoreCycleStore()
    const jobCursorRef = db().collection('vaultCycleReconcileState').doc('jobs')
    const jobCursor = await jobCursorRef.get()
    const result = await runPublishJobs({
      store,
      keypair: cfg.keypair,
      rpc,
      network: cfg.network,
      afterJobId: (jobCursor.data()?.afterJobId as string | null) || null,
    })
    await jobCursorRef.set(
      { afterJobId: result.nextAfterJobId, updatedAtMs: Date.now() },
      { merge: true }
    )
    const open = await store.listOpenJobs()
    for (const job of open) {
      if (job.status === 'failed' || job.lastError) {
        await markSettleIntent(job.cycleDay, { status: 'publication_failed' })
      }
    }
    return { ok: true, reconciled, ...result }
  } catch (err) {
    functions.logger.warn('[cycleCommitment] publish worker failed', err)
    return { ok: false, error: err instanceof Error ? err.message : 'publish failed' }
  }
}

export { MemoryCycleStore, generatePublisherKeypair }
export type { CycleStatement }
