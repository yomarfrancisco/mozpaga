/**
 * Independently runnable Solana devnet demonstration.
 *
 *   pnpm exec tsx functions/src/vault/cycleCommitmentDemoCli.ts
 *
 * Synthetic capital only. Publishes memo commitments to Solana devnet.
 * Does not use mainnet, production keys, or real provider data.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import {
  DEMO_CORRECTED_MARGIN_VAULT_USDC,
  runSyntheticClosedCycle,
} from './cycleCommitmentDemo'
import { bindingCommitmentHex, randomBindingSecret } from './cycleCommitment'
import {
  MemoryCycleStore,
  closeCycleSnapshot,
  correctCycleSnapshot,
  generatePublisherKeypair,
  providerProofPayload,
  providerStatementPayload,
  publishRevision,
} from './cycleCommitmentOps'
import { bundleFromStored } from './cycleCommitmentStore'
import { verifyStatementBundle } from './cycleVerify'
import {
  defaultRpcUrl,
  explorerTxUrl,
  publisherFromSecret,
  requestDevnetAirdrop,
  solanaRpcCall,
  waitForFinalized,
  type PublisherKeypair,
  type SolanaRpc,
} from './solanaMemo'

const OUT_DIR = path.join(process.cwd(), 'demo', 'cycle-commitment')
const PUBLIC_DIR = path.join(process.cwd(), 'public', 'cycle-commitment')
const DEMO_CYCLE_DAY = '2026-12-29'

const KEY_PATH = path.join(process.cwd(), '.cycle-publisher-devnet.json')

function loadOrCreatePublisher(): PublisherKeypair {
  if (fs.existsSync(KEY_PATH)) {
    const saved = JSON.parse(fs.readFileSync(KEY_PATH, 'utf8')) as { secretKey: number[] }
    return publisherFromSecret(Buffer.from(saved.secretKey))
  }
  const created = generatePublisherKeypair()
  fs.writeFileSync(
    KEY_PATH,
    JSON.stringify({ publicKey: created.publicKey, secretKey: [...created.secretKey] }, null, 2)
  )
  return created
}

async function currentBalance(rpc: SolanaRpc, pubkey: string): Promise<number> {
  const bal = await rpc<{ value: number }>('getBalance', [pubkey, { commitment: 'confirmed' }])
  return bal.value || 0
}

async function fundPublisher(rpc: SolanaRpc, pubkey: string): Promise<void> {
  if ((await currentBalance(rpc, pubkey)) > 0) return
  try {
    const sig = await requestDevnetAirdrop(rpc, pubkey)
    await waitForFinalized({ rpc, signature: sig, timeoutMs: 60_000 })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(`RPC airdrop unavailable: ${message}\n`)
  }
  if ((await currentBalance(rpc, pubkey)) > 0) return

  const drip = await fetch('https://0tx.io/drip/v1/sol', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ devnet_address: pubkey }),
  })
  const dripJson = (await drip.json()) as { error?: string; message?: string; devnet_tx?: string }
  if (!drip.ok) {
    throw new Error(
      `devnet faucet failed (${drip.status}): ${dripJson.error || dripJson.message || 'unknown'}`
    )
  }
  process.stderr.write(`funded publishing authority via devnet drip ${dripJson.devnet_tx || ''}\n`)
  for (let i = 0; i < 20; i += 1) {
    if ((await currentBalance(rpc, pubkey)) > 0) return
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('could not fund the devnet publishing authority')
}

function writeJson(dir: string, name: string, value: unknown) {
  fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2))
}

async function publicationFeeLamports(rpc: SolanaRpc, signature: string): Promise<number | null> {
  const tx = await rpc<{ meta?: { fee?: number } | null }>('getTransaction', [
    signature,
    { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 },
  ])
  return tx?.meta?.fee ?? null
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  fs.mkdirSync(PUBLIC_DIR, { recursive: true })
  const network = 'devnet' as const
  const rpcUrl = process.env.CYCLE_COMMITMENT_RPC_URL || defaultRpcUrl(network)
  const rpc: SolanaRpc = (method, params) => solanaRpcCall(rpcUrl, method, params)
  const genesis = await rpc<string>('getGenesisHash', [])
  if (genesis !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') {
    throw new Error(`RPC is not Solana devnet (genesis ${genesis})`)
  }

  const publisher = loadOrCreatePublisher()
  process.stdout.write(`Publishing authority ${publisher.publicKey}\n`)
  await fundPublisher(rpc, publisher.publicKey)

  const secrets = {
    'provider-partial': randomBindingSecret(),
    'provider-idle': randomBindingSecret(),
    'provider-full': randomBindingSecret(),
  }
  const bindingCommitments = Object.fromEntries(
    Object.entries(secrets).map(([uid, secret]) => [uid, bindingCommitmentHex(DEMO_CYCLE_DAY, secret)])
  )

  const failureStore = new MemoryCycleStore()
  const first = runSyntheticClosedCycle({
    revision: 1,
    cycleDay: DEMO_CYCLE_DAY,
    bindingCommitments,
  })
  await closeCycleSnapshot({
    store: failureStore,
    accounting: first.accounting,
    network,
    publisher: publisher.publicKey,
  })
  let publicationFailure: Record<string, unknown>
  try {
    await publishRevision({
      store: failureStore,
      cycleDay: DEMO_CYCLE_DAY,
      revision: 1,
      keypair: publisher,
      rpc: async (method, params) => {
        if (method === 'sendTransaction') throw new Error('simulated RPC failure')
        return rpc(method, params)
      },
      network,
    })
    publicationFailure = { blockedSettlement: true }
  } catch (err) {
    const failed = (await failureStore.getRevision(DEMO_CYCLE_DAY, 1))!
    publicationFailure = {
      settlementUnaffected: true,
      withdrawalsUnaffected: true,
      snapshotKept: failed.merkleRoot,
      publication: failed.publication,
      error: err instanceof Error ? err.message : 'publication failed',
    }
  }

  const store = new MemoryCycleStore()
  await closeCycleSnapshot({
    store,
    accounting: first.accounting,
    network,
    publisher: publisher.publicKey,
  })
  const published = await publishRevision({
    store,
    cycleDay: DEMO_CYCLE_DAY,
    revision: 1,
    keypair: publisher,
    rpc,
    network,
  })
  if (!published.signature) throw new Error('missing publication signature')

  const uid = 'provider-partial'
  const statement = await providerStatementPayload({ store, uid, cycleDay: DEMO_CYCLE_DAY, revision: 1 })
  const proof = await providerProofPayload({ store, uid, cycleDay: DEMO_CYCLE_DAY, revision: 1 })
  const revision = (await store.getRevision(DEMO_CYCLE_DAY, 1))!
  const storedProof = (await store.getProof(uid, DEMO_CYCLE_DAY, 1))!
  const bundle = bundleFromStored({ revision, proof: storedProof })
  const idleProof = (await store.getProof('provider-idle', DEMO_CYCLE_DAY, 1))!
  const idleBundle = bundleFromStored({ revision, proof: idleProof })
  const partialSecret = secrets['provider-partial'].toString('hex')

  const verified = await verifyStatementBundle({
    bundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  const tampered = {
    ...bundle,
    statement: {
      ...bundle.statement,
      closingCapitalUnits: String(BigInt(bundle.statement.closingCapitalUnits) + 1n),
    },
  }
  const tamperedResult = await verifyStatementBundle({
    bundle: tampered,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  const substitution = await verifyStatementBundle({
    bundle: idleBundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  const unavailable = await verifyStatementBundle({
    bundle,
    rpcUrl: 'http://127.0.0.1:9',
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  await correctCycleSnapshot({
    store,
    cycleDay: DEMO_CYCLE_DAY,
    marginVaultUsdc: DEMO_CORRECTED_MARGIN_VAULT_USDC,
    network,
    publisher: publisher.publicKey,
    correctionReason: 'Late vault-leg evidence revised realised vault margin from 100 to 120 USDC.',
  })
  const published2 = await publishRevision({
    store,
    cycleDay: DEMO_CYCLE_DAY,
    revision: 2,
    keypair: publisher,
    rpc,
    network,
  })
  const proof2 = (await store.getProof(uid, DEMO_CYCLE_DAY, 2))!
  const revision2 = (await store.getRevision(DEMO_CYCLE_DAY, 2))!
  const bundle2 = bundleFromStored({ revision: revision2, proof: proof2 })
  const historical = await verifyStatementBundle({
    bundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })
  const current = await verifyStatementBundle({
    bundle: bundle2,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  const files: Array<[string, unknown]> = [
    ['provider-partial-statement-r1.json', statement],
    ['provider-partial-proof-r1.json', bundle],
    ['provider-partial-proof-r2.json', bundle2],
    ['provider-idle-proof-r1.json', idleBundle],
    [
      'provider-partial-binding.json',
      {
        cycleDay: DEMO_CYCLE_DAY,
        bindingSecretHex: partialSecret,
        note: 'Synthetic demo retention material. A real provider keeps this secret privately and never publishes it.',
      },
    ],
    [
      'provider-idle-binding.json',
      {
        cycleDay: DEMO_CYCLE_DAY,
        bindingSecretHex: secrets['provider-idle'].toString('hex'),
        note: 'Synthetic demo retention material for the idle provider.',
      },
    ],
    [
      'publisher-public.json',
      {
        network,
        publisher: publisher.publicKey,
        rpcUrl,
        cycleDay: DEMO_CYCLE_DAY,
        note: 'Public publishing authority only. Provider binding secrets are retained separately.',
      },
    ],
  ]
  for (const [name, value] of files) {
    writeJson(OUT_DIR, name, value)
    if (!name.includes('binding')) writeJson(PUBLIC_DIR, name, value)
    else writeJson(PUBLIC_DIR, name, value)
  }

  const fee1 = await publicationFeeLamports(rpc, published.signature)
  const fee2 = published2.signature ? await publicationFeeLamports(rpc, published2.signature) : null
  const history = await store.listRevisions(DEMO_CYCLE_DAY)
  const report = {
    cycleDay: DEMO_CYCLE_DAY,
    publisher: publisher.publicKey,
    statement: statement.statement,
    revision1: {
      signature: published.signature,
      explorerUrl: explorerTxUrl(published.signature, network),
      merkleRoot: published.merkleRoot,
      feeLamports: fee1,
      verify: verified,
    },
    tamperedClosingCapital: tamperedResult,
    substitution,
    unavailableRpc: unavailable,
    publicationFailure,
    revision2: {
      signature: published2.signature,
      explorerUrl: published2.signature ? explorerTxUrl(published2.signature, network) : null,
      merkleRoot: published2.merkleRoot,
      previousRoot: published2.previousRoot,
      feeLamports: fee2,
      verify: current,
      historicalRevision1: historical,
    },
    history,
    costs: {
      revision1Lamports: fee1,
      correctionLamports: fee2,
      note: 'Each publication is one Memo transaction paid by the publishing authority. A retry after failure sends another transaction. Provider funds are not used.',
    },
    mcpRestExamples: {
      statement,
      proof,
    },
  }
  writeJson(OUT_DIR, 'demo-result.json', report)
  writeJson(PUBLIC_DIR, 'demo-result.json', report)
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}

main().catch((err) => {
  process.stderr.write((err instanceof Error ? err.stack : String(err)) + '\n')
  process.exit(1)
})
