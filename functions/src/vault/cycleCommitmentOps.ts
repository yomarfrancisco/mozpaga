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
  unitsToUsdc,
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

export async function runPublishJobs(params: {
  store: CycleCommitmentStore
  keypair: PublisherKeypair
  rpc: SolanaRpc
  network: SolanaNetwork
}): Promise<{ published: number; failed: number }> {
  const jobs = await params.store.listOpenJobs()
  let published = 0
  let failed = 0
  for (const job of jobs) {
    const claimed = await params.store.claimJob(job.id)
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
      await params.store.finishJob(job.id, 'done')
      published += 1
    } catch (err) {
      const message = err instanceof Error ? err.message : 'publication failed'
      await params.store.finishJob(job.id, 'queued', message)
      failed += 1
    }
  }
  return { published, failed }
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
    note:
      'Verify this bundle with the standalone verifier and an independently chosen Solana RPC. Do not trust a PAGA verification result.',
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

  async claimJob(id: string) {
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
      }
      tx.set(ref, next, { merge: true })
      return next
    })
  }

  async finishJob(id: string, status: 'done' | 'failed' | 'queued', error?: string | null) {
    await db()
      .collection('vaultCyclePublishJobs')
      .doc(id)
      .set({ status, lastError: error || null }, { merge: true })
  }

  async listOpenJobs() {
    const snap = await db()
      .collection('vaultCyclePublishJobs')
      .where('status', 'in', ['queued', 'failed', 'running'])
      .limit(20)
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

/**
 * After a cycle is fully settled, snapshot statements from existing ledger
 * fields. Never throws to the settlement caller.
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
    const cycleSnap = await db().collection('vaultCycles').doc(cycleDay).get()
    const cycle = cycleSnap.data() || {}
    if (String(cycle.status) !== 'settled' || cycle.rewardsPending === true) {
      return
    }
    const store = new FirestoreCycleStore()
    const existing = await store.latestRevision(cycleDay)
    if (existing) return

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
    const uids = new Set<string>([...openingByUid.keys(), ...deployedByUid.keys()])
    const snapshotAtMs = Date.now()
    const cycleStartMs = cycleStartMsSast(cycleDay)

    const providers: ProviderCycleInputs[] = []
    let totalDeployed = 0
    for (const uid of uids) {
      const pos = await db().collection('users').doc(uid).collection('vault').doc('position').get()
      const posData = (pos.data() || {}) as Record<string, unknown>
      const closing = bucketsFromPosition(posData)
      const opening = openingByUid.get(uid) || closing
      const deployed = deployedByUid.get(uid) || 0
      const committed = openingByUid.has(uid) ? opening.offeredUsdc : deployed
      const returned =
        posData.returnedUsdc != null && Number.isFinite(Number(posData.returnedUsdc))
          ? Number(posData.returnedUsdc)
          : deployed
      const releasedAtSettle = Math.max(0, deployed - returned)
      const withdrawals = await db()
        .collection('users')
        .doc(uid)
        .collection('vaultWithdrawals')
        .get()
      const totals = withdrawalTotalsForCycle(
        withdrawals.docs.map((w) => ({
          status: String(w.data()?.status || ''),
          amountUsdc: Number(w.data()?.amountUsdc) || 0,
          createdAtMs: Number(w.data()?.createdAtMs) || 0,
          paidAtMs: w.data()?.paidAtMs == null ? null : Number(w.data()?.paidAtMs),
        })),
        cycleStartMs,
        snapshotAtMs
      )
      totalDeployed += deployed
      providers.push({
        uid,
        opening,
        committedUsdc: committed,
        deployedUsdc: deployed,
        capitalReturnedUsdc: returned,
        closing,
        withdrawalsUsdc: totals.withdrawalsUsdc + releasedAtSettle,
        outstandingUsdc: totals.outstandingUsdc + closing.redemptionRequestedUsdc,
      })
    }
    if (providers.length === 0) return
    await closeCycleSnapshot({
      store,
      accounting: {
        cycleDay,
        revision: 1,
        marginVaultUsdc: Number(cycle.marginVaultUsdc) || 0,
        totalDeployedUsdc: totalDeployed,
        providers,
      },
      network: cfg.network,
      publisher: cfg.publisher,
    })
  } catch (err) {
    functions.logger.warn('[cycleCommitment] snapshot after settle failed', err)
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
    const store = new FirestoreCycleStore()
    const result = await runPublishJobs({
      store,
      keypair: cfg.keypair,
      rpc,
      network: cfg.network,
    })
    return { ok: true, ...result }
  } catch (err) {
    functions.logger.warn('[cycleCommitment] publish worker failed', err)
    return { ok: false, error: err instanceof Error ? err.message : 'publish failed' }
  }
}

export { MemoryCycleStore, generatePublisherKeypair }
export type { CycleStatement }
