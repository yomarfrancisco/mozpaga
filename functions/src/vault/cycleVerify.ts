/**
 * Independent verification of a provider cycle-statement bundle.
 * Talks only to a caller-chosen Solana RPC. Does not call PAGA.
 */
import {
  CYCLE_BUNDLE_SCHEMA,
  CYCLE_COMMITMENT_VERSION,
  commitStatement,
  encodeCycleMemo,
  parseCycleMemo,
  rootFromPath,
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

export type StatementStatus = 'valid' | 'invalid' | 'pending' | 'superseded'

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
}

export type VerifyResult = {
  status: StatementStatus
  reasons: string[]
  memo: string | null
  explorerUrl: string | null
}

export function rpcFor(url: string): SolanaRpc {
  return (method, params) => solanaRpcCall(url, method, params)
}

export async function verifyStatementBundle(params: {
  bundle: VerificationBundle
  rpcUrl: string
  expectedPublisher: string
  expectedNetwork: SolanaNetwork
  rpc?: SolanaRpc
  laterBundles?: Array<Pick<VerificationBundle, 'revision' | 'previousRoot' | 'merkleRoot' | 'signature'>>
}): Promise<VerifyResult> {
  const reasons: string[] = []
  const bundle = params.bundle
  if (bundle.schema !== CYCLE_BUNDLE_SCHEMA || bundle.version !== CYCLE_COMMITMENT_VERSION) {
    return { status: 'invalid', reasons: ['unsupported bundle schema'], memo: null, explorerUrl: null }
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

  let blinding: Buffer
  try {
    blinding = Buffer.from(bundle.blindingHex, 'hex')
    if (blinding.length !== 32) throw new Error('bad blinding')
  } catch {
    return { status: 'invalid', reasons: ['blinding must be 32-byte hex'], memo: null, explorerUrl: null }
  }

  let leaf: string
  let computedRoot: string
  try {
    leaf = commitStatement(bundle.statement, blinding)
    computedRoot = rootFromPath(leaf, bundle.merklePath)
  } catch (err) {
    return {
      status: 'invalid',
      reasons: [err instanceof Error ? err.message : 'commitment reconstruction failed'],
      memo: null,
      explorerUrl: null,
    }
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

  if (!bundle.signature || bundle.publication !== 'finalized') {
    if (reasons.length) {
      return { status: 'invalid', reasons, memo: null, explorerUrl: bundle.explorerUrl }
    }
    return {
      status: 'pending',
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
    }
  }

  const rpc = params.rpc || rpcFor(params.rpcUrl)
  let genesis: string
  try {
    genesis = await rpc<string>('getGenesisHash', [])
  } catch (err) {
    return {
      status: 'pending',
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      memo: null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
  }
  if (genesis !== SOLANA_GENESIS[params.expectedNetwork]) {
    reasons.push('RPC genesis hash is not the expected network')
  }

  let fetched
  try {
    fetched = await fetchMemoTransaction({ rpc, signature: bundle.signature })
  } catch (err) {
    return {
      status: 'pending',
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      memo: null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
  }
  if (!fetched) {
    return {
      status: 'pending',
      reasons: ['transaction not yet visible at finalized commitment'],
      memo: null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
  }
  if (fetched.err) reasons.push('transaction failed')
  if (fetched.confirmationStatus && fetched.confirmationStatus !== 'finalized') {
    return {
      status: 'pending',
      reasons: ['transaction is not finalised'],
      memo: fetched.memos[0] || null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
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
    reasons.push('transaction does not contain a paga.cycle.v1 memo')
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
  }

  const later = (params.laterBundles || []).filter((row) => row.revision > bundle.revision)
  const superseded = later.some(
    (row) => row.previousRoot === bundle.merkleRoot && row.revision === bundle.revision + 1
  )

  if (reasons.length) {
    return {
      status: 'invalid',
      reasons,
      memo: fetched.memos[0] || null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
  }
  if (superseded) {
    return {
      status: 'superseded',
      reasons: ['a later revision references this commitment; this historical statement still verifies'],
      memo: fetched.memos[0] || null,
      explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
    }
  }
  return {
    status: 'valid',
    reasons: [],
    memo: fetched.memos[0] || parseCycleMemo(expectedMemo) ? expectedMemo : expectedMemo,
    explorerUrl: explorerTxUrl(bundle.signature, params.expectedNetwork),
  }
}
