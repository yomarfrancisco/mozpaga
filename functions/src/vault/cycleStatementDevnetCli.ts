/**
 * Step 2 real-statement flow on Solana devnet.
 * Synthetic capital only. Uses a publishing key that is not the demo key
 * and not the treasury. Does not publish to mainnet or move USDC.
 *
 *   pnpm exec tsx functions/src/vault/cycleStatementDevnetCli.ts
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  publicBindingKeyHex,
  randomBindingSecret,
  standingBindingCommitmentHex,
  unboundBindingCommitmentHex,
} from './cycleCommitment'
import { runSyntheticClosedCycle, DEMO_CORRECTED_MARGIN_VAULT_USDC } from './cycleCommitmentDemo'
import {
  MemoryCycleStore,
  closeCycleSnapshot,
  correctCycleSnapshot,
  generatePublisherKeypair,
  publishRevision,
  runPublishJobs,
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

const CYCLE_DAY = '2027-01-03'
const FORBIDDEN = new Set([
  '4H9Jd6Qe3SnELV1pu5r1piqS552tZLA5g98e4JkonwWN',
  '3Rv4hEhdsn92vjstUw7cBkBAKY87bb7qUAC5VtXzjzcY',
  '2pVRNVuUekuTgpY7nCj7aUD1mZ7LApBNspxVCiuTYHyh',
])
const KEY_PATH = path.join(os.homedir(), '.paga', 'cycle-statement-devnet-publisher.json')
const OUT_DIR = path.join(process.cwd(), 'demo', 'cycle-statement')

function loadOrCreatePublisher(): PublisherKeypair {
  fs.mkdirSync(path.dirname(KEY_PATH), { recursive: true, mode: 0o700 })
  if (fs.existsSync(KEY_PATH)) {
    const saved = JSON.parse(fs.readFileSync(KEY_PATH, 'utf8')) as { secretKey: number[] }
    return publisherFromSecret(Buffer.from(saved.secretKey))
  }
  const created = generatePublisherKeypair()
  fs.writeFileSync(
    KEY_PATH,
    JSON.stringify({ publicKey: created.publicKey, secretKey: [...created.secretKey] }, null, 2),
    { mode: 0o600 }
  )
  fs.chmodSync(KEY_PATH, 0o600)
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
    process.stderr.write(`RPC airdrop unavailable: ${err instanceof Error ? err.message : String(err)}\n`)
  }
  if ((await currentBalance(rpc, pubkey)) > 0) return
  const drip = await fetch('https://0tx.io/drip/v1/sol', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ devnet_address: pubkey }),
  })
  if (!drip.ok) throw new Error(`devnet faucet failed (${drip.status})`)
  for (let i = 0; i < 20; i += 1) {
    if ((await currentBalance(rpc, pubkey)) > 0) return
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('could not fund the devnet publishing authority')
}

function writeJson(name: string, value: unknown) {
  fs.writeFileSync(path.join(OUT_DIR, name), JSON.stringify(value, null, 2))
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const network = 'devnet' as const
  const rpcUrl = process.env.CYCLE_COMMITMENT_RPC_URL || defaultRpcUrl(network)
  const rpc: SolanaRpc = (method, params) => solanaRpcCall(rpcUrl, method, params)
  const genesis = await rpc<string>('getGenesisHash', [])
  if (genesis !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') {
    throw new Error(`RPC is not Solana devnet (genesis ${genesis})`)
  }

  const publisher = loadOrCreatePublisher()
  if (FORBIDDEN.has(publisher.publicKey)) {
    throw new Error('statement publisher must not be the demo key or the treasury')
  }
  process.stdout.write(`Publishing authority ${publisher.publicKey}\n`)
  await fundPublisher(rpc, publisher.publicKey)

  const secrets = {
    'provider-partial': randomBindingSecret(),
    'provider-full': randomBindingSecret(),
  }
  const closed = runSyntheticClosedCycle({ cycleDay: CYCLE_DAY, revision: 1 })
  closed.accounting.providers = closed.accounting.providers.map((row) => {
    const secret = secrets[row.uid as keyof typeof secrets]
    return {
      ...row,
      bindingScheme: 'standing-key-v1' as const,
      providerBindingCommitment: secret
        ? standingBindingCommitmentHex(CYCLE_DAY, publicBindingKeyHex(secret))
        : unboundBindingCommitmentHex(CYCLE_DAY, row.uid),
    }
  })

  const failureStore = new MemoryCycleStore()
  await closeCycleSnapshot({
    store: failureStore,
    accounting: closed.accounting,
    network,
    publisher: publisher.publicKey,
  })
  let publicationFailure: Record<string, unknown>
  try {
    await publishRevision({
      store: failureStore,
      cycleDay: CYCLE_DAY,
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
    const failed = (await failureStore.getRevision(CYCLE_DAY, 1))!
    publicationFailure = {
      snapshotKept: failed.merkleRoot,
      publication: failed.publication,
      error: err instanceof Error ? err.message : 'publication failed',
    }
  }

  const store = new MemoryCycleStore()
  await closeCycleSnapshot({
    store,
    accounting: closed.accounting,
    network,
    publisher: publisher.publicKey,
  })

  const [workerA, workerB] = await Promise.all([
    runPublishJobs({ store, keypair: publisher, rpc, network, workerId: 'worker-a' }),
    runPublishJobs({ store, keypair: publisher, rpc, network, workerId: 'worker-b' }),
  ])
  const published = (await store.getRevision(CYCLE_DAY, 1))!
  if (published.publication !== 'finalized' || !published.signature) {
    throw new Error('revision 1 did not finalise')
  }

  const idle = (await store.getProof('provider-idle', CYCLE_DAY, 1))!
  const partial = (await store.getProof('provider-partial', CYCLE_DAY, 1))!
  const idleBundle = bundleFromStored({ revision: published, proof: idle })
  const partialBundle = bundleFromStored({ revision: published, proof: partial })
  const partialSecret = secrets['provider-partial'].toString('hex')

  const verified = await verifyStatementBundle({
    bundle: partialBundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })
  const missingSecret = await verifyStatementBundle({
    bundle: idleBundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })
  const demoKeyCheck = await verifyStatementBundle({
    bundle: partialBundle,
    rpcUrl,
    expectedPublisher: '4H9Jd6Qe3SnELV1pu5r1piqS552tZLA5g98e4JkonwWN',
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  await correctCycleSnapshot({
    store,
    cycleDay: CYCLE_DAY,
    marginVaultUsdc: DEMO_CORRECTED_MARGIN_VAULT_USDC,
    network,
    publisher: publisher.publicKey,
    correctionReason: 'Recorded USDC return revised realised vault margin.',
  })
  const published2 = await publishRevision({
    store,
    cycleDay: CYCLE_DAY,
    revision: 2,
    keypair: publisher,
    rpc,
    network,
  })
  const proof2 = (await store.getProof('provider-partial', CYCLE_DAY, 2))!
  const revision2 = (await store.getRevision(CYCLE_DAY, 2))!
  const bundle2 = bundleFromStored({ revision: revision2, proof: proof2 })
  const current = await verifyStatementBundle({
    bundle: bundle2,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })
  const historical = await verifyStatementBundle({
    bundle: partialBundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
    bindingSecretHex: partialSecret,
  })

  const proofs = await store.listProofsForRevision(CYCLE_DAY, 1)
  const report = {
    cycleDay: CYCLE_DAY,
    network,
    publisher: publisher.publicKey,
    demoPublisherRejected: demoKeyCheck.status,
    providers: proofs.map((row) => ({
      uid: row.uid,
      bindingScheme: row.bindingScheme,
      unbound: row.uid === 'provider-idle',
    })),
    publicationFailure,
    concurrentWorkers: { workerA, workerB },
    revision1: {
      signature: published.signature,
      explorerUrl: explorerTxUrl(published.signature, network),
      merkleRoot: published.merkleRoot,
      verify: verified,
      missingSecret,
    },
    revision2: {
      signature: published2.signature,
      explorerUrl: published2.signature ? explorerTxUrl(published2.signature, network) : null,
      merkleRoot: published2.merkleRoot,
      previousRoot: published2.previousRoot,
      verify: current,
      historicalRevision1: historical,
    },
  }
  writeJson('statement-result.json', report)
  writeJson('provider-partial-proof-r1.json', partialBundle)
  writeJson('provider-partial-proof-r2.json', bundle2)
  writeJson('provider-idle-proof-r1.json', idleBundle)
  writeJson('provider-partial-binding.json', {
    cycleDay: CYCLE_DAY,
    bindingSecretHex: partialSecret,
    note: 'Synthetic retention material for this local devnet run. Not for the public demo.',
  })
  writeJson('publisher-public.json', {
    network,
    publisher: publisher.publicKey,
    rpcUrl,
    cycleDay: CYCLE_DAY,
    note: 'Devnet statement publishing authority only. Not the demo key and not the treasury.',
  })
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}

main().catch((err) => {
  process.stderr.write((err instanceof Error ? err.stack : String(err)) + '\n')
  process.exit(1)
})
