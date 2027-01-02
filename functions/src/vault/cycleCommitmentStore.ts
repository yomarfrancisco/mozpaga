/**
 * Durable cycle-commitment records. Production writes Firestore.
 * Tests and the local demo use the in-memory store.
 */
import {
  CYCLE_BUNDLE_SCHEMA,
  CYCLE_COMMITMENT_VERSION,
  type CycleStatement,
  type MerkleSibling,
} from './cycleCommitment'
import { SOLANA_GENESIS, explorerTxUrl, type SolanaNetwork } from './solanaMemo'
import type { VerificationBundle } from './cycleVerify'

export type PublicationState = 'pending' | 'publishing' | 'finalized' | 'failed'

export type StoredProviderProof = {
  uid: string
  cycleDay: string
  revision: number
  statement: CycleStatement
  blindingHex: string
  leafIndex: number
  merklePath: MerkleSibling[]
  bindingScheme?: 'cycle-secret-v1' | 'standing-key-v1'
}

export type StoredRevision = {
  cycleDay: string
  revision: number
  merkleRoot: string
  previousRoot: string | null
  leafCount: number
  network: SolanaNetwork
  publisher: string
  publication: PublicationState
  signature: string | null
  lastError: string | null
  createdAtMs: number
  publishedAtMs: number | null
  correctionReason: string | null
  marginVaultUsdc?: number
  totalDeployedUsdc?: number
  providerUids?: string[]
}

export type PublishJob = {
  id: string
  cycleDay: string
  revision: number
  merkleRoot: string
  previousRoot: string | null
  attempts: number
  status: 'queued' | 'running' | 'done' | 'failed'
  lastError: string | null
  claimedAtMs?: number | null
  claimedBy?: string | null
}

export type CycleCommitmentStore = {
  getRevision(cycleDay: string, revision: number): Promise<StoredRevision | null>
  listRevisions(cycleDay: string): Promise<StoredRevision[]>
  latestRevision(cycleDay: string): Promise<StoredRevision | null>
  /** Insert-only. Throws if this cycleDay+revision already exists. */
  insertRevision(row: StoredRevision, proofs: StoredProviderProof[]): Promise<void>
  updatePublication(
    cycleDay: string,
    revision: number,
    patch: Partial<Pick<StoredRevision, 'publication' | 'signature' | 'lastError' | 'publishedAtMs'>>
  ): Promise<void>
  getProof(uid: string, cycleDay: string, revision: number): Promise<StoredProviderProof | null>
  listProofsForProvider(uid: string, cycleDay: string): Promise<StoredProviderProof[]>
  listProofsForRevision(cycleDay: string, revision: number): Promise<StoredProviderProof[]>
  enqueueJob(job: PublishJob): Promise<void>
  claimJob(id: string, workerId?: string): Promise<PublishJob | null>
  finishJob(
    id: string,
    status: 'done' | 'failed' | 'queued',
    error?: string | null,
    workerId?: string
  ): Promise<void>
  listOpenJobs(): Promise<PublishJob[]>
}

export function bundleFromStored(params: {
  revision: StoredRevision
  proof: StoredProviderProof
}): VerificationBundle {
  const { revision, proof } = params
  return {
    schema: CYCLE_BUNDLE_SCHEMA,
    version: CYCLE_COMMITMENT_VERSION,
    network: revision.network,
    genesisHash: SOLANA_GENESIS[revision.network],
    publisher: revision.publisher,
    cycleDay: revision.cycleDay,
    revision: revision.revision,
    previousRoot: revision.previousRoot,
    merkleRoot: revision.merkleRoot,
    signature: revision.signature,
    explorerUrl: revision.signature
      ? explorerTxUrl(revision.signature, revision.network)
      : null,
    statement: proof.statement,
    blindingHex: proof.blindingHex,
    merklePath: proof.merklePath,
    bindingScheme: proof.bindingScheme || 'cycle-secret-v1',
    publication:
      revision.publication === 'finalized'
        ? 'finalized'
        : revision.publication === 'failed'
          ? 'failed'
          : 'pending',
  }
}

export class MemoryCycleStore implements CycleCommitmentStore {
  revisions = new Map<string, StoredRevision>()
  proofs = new Map<string, StoredProviderProof>()
  jobs = new Map<string, PublishJob>()

  private revKey(cycleDay: string, revision: number) {
    return `${cycleDay}:${revision}`
  }
  private proofKey(uid: string, cycleDay: string, revision: number) {
    return `${uid}:${cycleDay}:${revision}`
  }

  async getRevision(cycleDay: string, revision: number) {
    return this.revisions.get(this.revKey(cycleDay, revision)) || null
  }

  async listRevisions(cycleDay: string) {
    return [...this.revisions.values()]
      .filter((r) => r.cycleDay === cycleDay)
      .sort((a, b) => a.revision - b.revision)
  }

  async latestRevision(cycleDay: string) {
    const rows = await this.listRevisions(cycleDay)
    return rows[rows.length - 1] || null
  }

  async insertRevision(row: StoredRevision, proofs: StoredProviderProof[]) {
    const key = this.revKey(row.cycleDay, row.revision)
    if (this.revisions.has(key)) {
      throw new Error('revision already exists')
    }
    this.revisions.set(key, { ...row })
    for (const proof of proofs) {
      this.proofs.set(this.proofKey(proof.uid, proof.cycleDay, proof.revision), proof)
    }
  }

  async updatePublication(
    cycleDay: string,
    revision: number,
    patch: Partial<Pick<StoredRevision, 'publication' | 'signature' | 'lastError' | 'publishedAtMs'>>
  ) {
    const key = this.revKey(cycleDay, revision)
    const row = this.revisions.get(key)
    if (!row) throw new Error('revision missing')
    this.revisions.set(key, { ...row, ...patch })
  }

  async getProof(uid: string, cycleDay: string, revision: number) {
    return this.proofs.get(this.proofKey(uid, cycleDay, revision)) || null
  }

  async listProofsForProvider(uid: string, cycleDay: string) {
    return [...this.proofs.values()]
      .filter((p) => p.uid === uid && p.cycleDay === cycleDay)
      .sort((a, b) => a.revision - b.revision)
  }

  async listProofsForRevision(cycleDay: string, revision: number) {
    return [...this.proofs.values()]
      .filter((p) => p.cycleDay === cycleDay && p.revision === revision)
      .sort((a, b) => a.uid.localeCompare(b.uid))
  }

  async enqueueJob(job: PublishJob) {
    const existing = this.jobs.get(job.id)
    if (existing && (existing.status === 'done' || existing.status === 'running')) return
    this.jobs.set(job.id, { ...job })
  }

  async claimJob(id: string, workerId?: string) {
    const job = this.jobs.get(id)
    if (!job || job.status === 'done') return null
    if (job.status === 'running' && Date.now() - Number(job.claimedAtMs || 0) < 10 * 60_000) {
      return null
    }
    const next = {
      ...job,
      status: 'running' as const,
      attempts: job.attempts + 1,
      claimedAtMs: Date.now(),
      claimedBy: workerId || job.claimedBy || null,
    }
    this.jobs.set(id, next)
    return next
  }

  async finishJob(
    id: string,
    status: 'done' | 'failed' | 'queued',
    error?: string | null,
    workerId?: string
  ) {
    const job = this.jobs.get(id)
    if (!job) return
    if (workerId && job.claimedBy && job.claimedBy !== workerId) return
    this.jobs.set(id, { ...job, status, lastError: error || null })
  }

  async listOpenJobs() {
    const staleBefore = Date.now() - 10 * 60_000
    return [...this.jobs.values()].filter(
      (j) =>
        j.status === 'queued' ||
        j.status === 'failed' ||
        (j.status === 'running' && Number(j.claimedAtMs || 0) < staleBefore)
    )
  }
}
