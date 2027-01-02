/**
 * Independent verification of a provider cycle-statement bundle.
 * Talks only to a caller-chosen Solana RPC. Does not call PAGA.
 *
 * Correction discovery uses the cycle lookup address when the publication
 * includes it, then checks publishing-authority signatures after the original
 * transaction so a later memo that omitted the lookup account cannot hide.
 * Legacy publications without the lookup account still scan publishing-authority
 * history. A statement is never reported as current when that history is incomplete.
 */
import {
  CYCLE_BUNDLE_SCHEMA,
  CYCLE_COMMITMENT_VERSION,
  CYCLE_MEMO_PREFIX,
  expectedBindingCommitmentHex,
  bindingSecretFromHex,
  commitStatement,
  encodeCycleMemo,
  parseCycleMemo,
  rootFromPath,
  type CycleMemo,
  type CycleStatement,
  type MerkleSibling,
} from './cycleCommitment'
import {
  SOLANA_GENESIS,
  explorerTxUrl,
  fetchMemoTransaction,
  solanaRpcCall,
  type SolanaNetwork,
  type SolanaRpc,
} from './solanaMemo'
import { cycleLookupAddress } from './cycleLookup'

export type StatementStatus =
  | 'current'
  | 'superseded'
  | 'invalid'
  | 'conflict'
  | 'inconclusive'

export type BindingCheck = 'matched' | 'mismatch' | 'unchecked'

export type VerificationBundle = {
  schema: typeof CYCLE_BUNDLE_SCHEMA
  version: typeof CYCLE_COMMITMENT_VERSION
  network: SolanaNetwork
  genesisHash: string
  publisher: string
  cycleDay: string
  revision: number
  previousRoot: string | null
  merkleRoot: string
  signature: string | null
  explorerUrl: string | null
  statement: CycleStatement
  blindingHex: string
  merklePath: MerkleSibling[]
  publication: 'pending' | 'finalized' | 'failed'
  bindingScheme?: 'cycle-secret-v1' | 'standing-key-v1'
}

export type DiscoveredPublication = {
  signature: string
  revision: number
  merkleRoot: string
  previousRoot: string | null
  memo: string
}

export type ChainHistory = {
  complete: boolean
  publications: DiscoveredPublication[]
  reasons: string[]
}

export type VerifyResult = {
  status: StatementStatus
  reasons: string[]
  memo: string | null
  explorerUrl: string | null
  binding: BindingCheck
  historyComplete: boolean
  discovered: DiscoveredPublication[]
}

const SIGNATURE_PAGE = 1000
const MAX_SIGNATURE_PAGES = 20

export function rpcFor(url: string): SolanaRpc {
  return (method, params) => solanaRpcCall(url, method, params)
}

function explorerFor(signature: string | null, network: SolanaNetwork): string | null {
  return signature ? explorerTxUrl(signature, network) : null
}

function checkBinding(params: {
  statement: CycleStatement
  cycleDay: string
  bindingSecretHex?: string | null
  bindingScheme?: string | null
}): { binding: BindingCheck; reasons: string[] } {
  if (!params.bindingSecretHex) {
    return { binding: 'unchecked', reasons: [] }
  }
  try {
    const secret = bindingSecretFromHex(params.bindingSecretHex)
    const expected = expectedBindingCommitmentHex({
      scheme: params.bindingScheme,
      cycleDay: params.cycleDay,
      secret,
    })
    if (expected !== params.statement.providerBindingCommitment) {
      return {
        binding: 'mismatch',
        reasons: ['statement does not match the provider-retained binding secret'],
      }
    }
    return { binding: 'matched', reasons: [] }
  } catch (err) {
    return {
      binding: 'mismatch',
      reasons: [err instanceof Error ? err.message : 'provider binding secret is invalid'],
    }
  }
}

async function scanPublicationHistory(params: {
  rpc: SolanaRpc
  address: string
  publisher: string
  network: SolanaNetwork
  cycleDay: string
  historyLabel: string
  untilSignature?: string | null
}): Promise<ChainHistory> {
  const reasons: string[] = []
  const publications: DiscoveredPublication[] = []
  let before: string | undefined
  let complete = false

  try {
    for (let page = 0; page < MAX_SIGNATURE_PAGES; page += 1) {
      const opts: {
        limit: number
        commitment: 'finalized'
        before?: string
        until?: string
      } = {
        limit: SIGNATURE_PAGE,
        commitment: 'finalized',
      }
      if (before) opts.before = before
      if (params.untilSignature) opts.until = params.untilSignature
      const rows = await params.rpc<
        Array<{ signature: string; err: unknown; confirmationStatus?: string | null }>
      >('getSignaturesForAddress', [params.address, opts])
      if (!Array.isArray(rows)) {
        return {
          complete: false,
          publications,
          reasons: [`${params.historyLabel} history was not a signature list`],
        }
      }
      if (rows.length === 0) {
        complete = true
        break
      }
      for (const row of rows) {
        if (row.err) continue
        let fetched
        try {
          fetched = await fetchMemoTransaction({ rpc: params.rpc, signature: row.signature })
        } catch (err) {
          return {
            complete: false,
            publications,
            reasons: [
              err instanceof Error
                ? `history fetch failed: ${err.message}`
                : 'history fetch failed',
            ],
          }
        }
        if (!fetched) {
          return {
            complete: false,
            publications,
            reasons: [`a finalized ${params.historyLabel} signature was not readable`],
          }
        }
        if (fetched.err) continue
        if (fetched.confirmationStatus && fetched.confirmationStatus !== 'finalized') {
          return {
            complete: false,
            publications,
            reasons: [`a ${params.historyLabel} transaction was not finalized`],
          }
        }
        if (fetched.feePayer !== params.publisher) continue
        for (const memoText of fetched.memos) {
          const memo = parseCycleMemo(memoText)
          if (!memo) continue
          if (memo.network !== params.network) continue
          if (memo.cycleDay !== params.cycleDay) continue
          publications.push({
            signature: row.signature,
            revision: memo.revision,
            merkleRoot: memo.merkleRoot,
            previousRoot: memo.previousRoot,
            memo: encodeCycleMemo(memo),
          })
        }
      }
      before = rows[rows.length - 1]!.signature
      if (rows.length < SIGNATURE_PAGE) {
        complete = true
        break
      }
    }
  } catch (err) {
    return {
      complete: false,
      publications,
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
    }
  }

  if (!complete) {
    reasons.push(`${params.historyLabel} history exceeded the scan limit`)
  }
  return { complete, publications, reasons }
}

function mergeHistories(left: ChainHistory, right: ChainHistory): ChainHistory {
  const bySignature = new Map<string, DiscoveredPublication>()
  for (const row of [...left.publications, ...right.publications]) {
    bySignature.set(row.signature, row)
  }
  return {
    complete: left.complete && right.complete,
    publications: [...bySignature.values()],
    reasons: [...left.reasons, ...right.reasons],
  }
}

export async function discoverCyclePublications(params: {
  rpc: SolanaRpc
  publisher: string
  network: SolanaNetwork
  cycleDay: string
  lookupAddress?: string | null
  afterSignature?: string | null
}): Promise<ChainHistory> {
  if (params.lookupAddress) {
    const lookup = await scanPublicationHistory({
      rpc: params.rpc,
      address: params.lookupAddress,
      publisher: params.publisher,
      network: params.network,
      cycleDay: params.cycleDay,
      historyLabel: 'cycle lookup',
    })
    const later = await scanPublicationHistory({
      rpc: params.rpc,
      address: params.publisher,
      publisher: params.publisher,
      network: params.network,
      cycleDay: params.cycleDay,
      historyLabel: 'publishing-authority',
      untilSignature: params.afterSignature || null,
    })
    return mergeHistories(lookup, later)
  }
  return scanPublicationHistory({
    rpc: params.rpc,
    address: params.publisher,
    publisher: params.publisher,
    network: params.network,
    cycleDay: params.cycleDay,
    historyLabel: 'publishing-authority',
  })
}

function analyzeHistory(history: ChainHistory, cycleDay: string): {
  conflict: boolean
  reasons: string[]
  byRevision: Map<number, DiscoveredPublication>
} {
  const reasons: string[] = []
  const byRevision = new Map<number, DiscoveredPublication>()
  let conflict = false
  const seen = new Map<number, DiscoveredPublication[]>()
  for (const row of history.publications) {
    const list = seen.get(row.revision) || []
    list.push(row)
    seen.set(row.revision, list)
  }
  for (const [revision, rows] of seen) {
    const roots = new Set(rows.map((row) => row.merkleRoot))
    const previous = new Set(rows.map((row) => row.previousRoot || '-'))
    if (roots.size > 1 || previous.size > 1) {
      conflict = true
      reasons.push(
        `conflicting publications for cycle ${cycleDay} revision ${revision}`
      )
    }
    byRevision.set(revision, rows[0]!)
  }
  const revisions = [...byRevision.keys()].sort((a, b) => a - b)
  if (revisions.length > 0 && revisions[0] !== 1) {
    conflict = true
    reasons.push('revision sequence does not start at 1')
  }
  for (let i = 0; i < revisions.length; i += 1) {
    const revision = revisions[i]!
    if (revision !== i + 1) {
      conflict = true
      reasons.push('revision sequence has a gap')
      break
    }
    const row = byRevision.get(revision)!
    if (revision === 1 && row.previousRoot) {
      conflict = true
      reasons.push('revision 1 names a previous root')
    }
    if (revision > 1) {
      const prior = byRevision.get(revision - 1)
      if (!prior || row.previousRoot !== prior.merkleRoot) {
        conflict = true
        reasons.push(`revision ${revision} does not name the previous commitment`)
      }
    }
  }
  return { conflict, reasons, byRevision }
}

export async function verifyStatementBundle(params: {
  bundle: VerificationBundle
  rpcUrl: string
  expectedPublisher: string
  expectedNetwork: SolanaNetwork
  rpc?: SolanaRpc
  bindingSecretHex?: string | null
}): Promise<VerifyResult> {
  const reasons: string[] = []
  const bundle = params.bundle
  const empty = (
    status: StatementStatus,
    extra: string[],
    binding: BindingCheck = 'unchecked'
  ): VerifyResult => ({
    status,
    reasons: extra,
    memo: null,
    explorerUrl: explorerFor(bundle.signature, params.expectedNetwork),
    binding,
    historyComplete: false,
    discovered: [],
  })

  if (bundle.schema !== CYCLE_BUNDLE_SCHEMA || bundle.version !== CYCLE_COMMITMENT_VERSION) {
    return empty('invalid', ['unsupported bundle schema'])
  }
  if (bundle.network !== params.expectedNetwork) {
    reasons.push('bundle network does not match the expected network')
  }
  if (bundle.publisher !== params.expectedPublisher) {
    reasons.push('bundle publisher does not match the expected publishing authority')
  }
  if (bundle.genesisHash !== SOLANA_GENESIS[params.expectedNetwork]) {
    reasons.push('bundle genesis hash does not match the expected network')
  }

  const bindingCheck = checkBinding({
    statement: bundle.statement,
    cycleDay: bundle.cycleDay,
    bindingSecretHex: params.bindingSecretHex,
    bindingScheme: bundle.bindingScheme,
  })
  reasons.push(...bindingCheck.reasons)

  let blinding: Buffer
  try {
    blinding = Buffer.from(bundle.blindingHex, 'hex')
    if (blinding.length !== 32) throw new Error('bad blinding')
  } catch {
    return empty('invalid', ['blinding must be 32-byte hex'], bindingCheck.binding)
  }

  let leaf: string
  let computedRoot: string
  try {
    leaf = commitStatement(bundle.statement, blinding)
    computedRoot = rootFromPath(leaf, bundle.merklePath)
  } catch (err) {
    return empty(
      'invalid',
      [err instanceof Error ? err.message : 'commitment reconstruction failed'],
      bindingCheck.binding
    )
  }
  if (computedRoot !== bundle.merkleRoot) {
    reasons.push('reconstructed Merkle root does not match the bundle root')
  }
  if (
    bundle.statement.cycleDay !== bundle.cycleDay ||
    bundle.statement.revision !== bundle.revision
  ) {
    reasons.push('statement cycle or revision does not match the bundle')
  }

  if (reasons.length) {
    return empty('invalid', reasons, bindingCheck.binding)
  }

  if (!bundle.signature || bundle.publication !== 'finalized') {
    return {
      status: 'inconclusive',
      reasons: ['publication is not finalised'],
      memo: encodeCycleMemo({
        version: CYCLE_COMMITMENT_VERSION,
        network: bundle.network,
        cycleDay: bundle.cycleDay,
        revision: bundle.revision,
        merkleRoot: bundle.merkleRoot,
        previousRoot: bundle.previousRoot,
      }),
      explorerUrl: bundle.explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: false,
      discovered: [],
    }
  }

  const rpc = params.rpc || rpcFor(params.rpcUrl)
  let genesis: string
  try {
    genesis = await rpc<string>('getGenesisHash', [])
  } catch (err) {
    return empty(
      'inconclusive',
      [err instanceof Error ? err.message : 'RPC unavailable'],
      bindingCheck.binding
    )
  }
  if (genesis !== SOLANA_GENESIS[params.expectedNetwork]) {
    reasons.push('RPC genesis hash is not the expected network')
  }

  let fetched
  try {
    fetched = await fetchMemoTransaction({ rpc, signature: bundle.signature })
  } catch (err) {
    return empty(
      'inconclusive',
      [err instanceof Error ? err.message : 'RPC unavailable'],
      bindingCheck.binding
    )
  }
  if (!fetched) {
    return empty(
      'inconclusive',
      ['transaction not yet visible at finalized commitment'],
      bindingCheck.binding
    )
  }
  if (fetched.err) reasons.push('transaction failed')
  if (fetched.confirmationStatus && fetched.confirmationStatus !== 'finalized') {
    return empty('inconclusive', ['transaction is not finalised'], bindingCheck.binding)
  }
  if (!fetched.confirmationStatus) {
    return empty(
      'inconclusive',
      ['transaction finality could not be confirmed'],
      bindingCheck.binding
    )
  }
  if (fetched.feePayer !== params.expectedPublisher) {
    reasons.push('transaction fee payer is not the expected publishing authority')
  }
  const expectedMemo = encodeCycleMemo({
    version: CYCLE_COMMITMENT_VERSION,
    network: params.expectedNetwork,
    cycleDay: bundle.cycleDay,
    revision: bundle.revision,
    merkleRoot: bundle.merkleRoot,
    previousRoot: bundle.previousRoot,
  })
  const onChainMemo = fetched.parsedMemo
  if (!onChainMemo) {
    reasons.push(`transaction does not contain a ${CYCLE_MEMO_PREFIX} memo`)
  } else {
    const encoded = encodeCycleMemo(onChainMemo)
    if (encoded !== expectedMemo) {
      reasons.push('on-chain memo does not match the bundle commitment')
    }
    if (onChainMemo.merkleRoot !== computedRoot) {
      reasons.push('on-chain Merkle root does not match the reconstructed root')
    }
    if (onChainMemo.network !== params.expectedNetwork) {
      reasons.push('on-chain memo network does not match the expected network')
    }
    if (onChainMemo.cycleDay !== bundle.cycleDay || onChainMemo.revision !== bundle.revision) {
      reasons.push('on-chain memo cycle or revision does not match the bundle')
    }
  }

  if (reasons.length) {
    return {
      status: 'invalid',
      reasons,
      memo: fetched.memos[0] || null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
      binding: bindingCheck.binding,
      historyComplete: false,
      discovered: [],
    }
  }

  const lookupAddress = cycleLookupAddress(params.expectedNetwork, bundle.cycleDay)
  const usedLookup = Boolean(fetched.accountKeys?.includes(lookupAddress))
  const history = await discoverCyclePublications({
    rpc,
    publisher: params.expectedPublisher,
    network: params.expectedNetwork,
    cycleDay: bundle.cycleDay,
    lookupAddress: usedLookup ? lookupAddress : null,
    afterSignature: usedLookup ? bundle.signature : null,
  })
  const analysis = analyzeHistory(history, bundle.cycleDay)
  const discovered = history.publications
  const explorerUrl = explorerTxUrl(bundle.signature, params.expectedNetwork)
  const memo = fetched.memos[0] || expectedMemo

  if (analysis.conflict) {
    return {
      status: 'conflict',
      reasons: analysis.reasons,
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: history.complete,
      discovered,
    }
  }

  const onChain = analysis.byRevision.get(bundle.revision)
  if (history.complete && !onChain) {
    return {
      status: 'invalid',
      reasons: ['checked chain history does not contain this cycle revision'],
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: true,
      discovered,
    }
  }
  if (onChain && onChain.merkleRoot !== bundle.merkleRoot) {
    return {
      status: 'conflict',
      reasons: ['checked chain history contains a different root for this revision'],
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: history.complete,
      discovered,
    }
  }

  const later = [...analysis.byRevision.values()]
    .filter((row) => row.revision > bundle.revision)
    .sort((a, b) => a.revision - b.revision)
  const successor = later.find(
    (row) => row.revision === bundle.revision + 1 && row.previousRoot === bundle.merkleRoot
  )
  if (successor) {
    if (bindingCheck.binding !== 'matched') {
      return {
        status: 'inconclusive',
        reasons: [
          'a later finalized revision names this commitment',
          'the provider-retained binding secret was not supplied, so identity is not established',
        ],
        memo,
        explorerUrl,
        binding: bindingCheck.binding,
        historyComplete: history.complete,
        discovered,
      }
    }
    return {
      status: 'superseded',
      reasons: [
        'a later finalized revision names this commitment; this historical statement still verifies',
      ],
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: history.complete,
      discovered,
    }
  }
  if (later.length > 0) {
    return {
      status: 'conflict',
      reasons: ['a later publication does not continue this commitment'],
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: history.complete,
      discovered,
    }
  }

  if (!history.complete) {
    return {
      status: 'inconclusive',
      reasons: [
        ...history.reasons,
        'available chain history is incomplete, so this statement is not reported as current',
      ],
      memo,
      explorerUrl,
      binding: bindingCheck.binding,
      historyComplete: false,
      discovered,
    }
  }

  if (bindingCheck.binding === 'unchecked') {
    return {
      status: 'inconclusive',
      reasons: [
        'the published statement verifies, but the provider-retained binding secret was not supplied',
      ],
      memo,
      explorerUrl,
      binding: 'unchecked',
      historyComplete: true,
      discovered,
    }
  }

  return {
    status: 'current',
    reasons: [],
    memo,
    explorerUrl,
    binding: bindingCheck.binding,
    historyComplete: true,
    discovered,
  }
}

export type { CycleMemo }
