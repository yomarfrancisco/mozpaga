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
  DEMO_CYCLE_DAY,
  runSyntheticClosedCycle,
} from './cycleCommitmentDemo'
import {
  MemoryCycleStore,
  closeCycleSnapshot,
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
  process.stdout.write(`Publishing authority ${publisher.publicKey}\n`)
  await fundPublisher(rpc, publisher.publicKey)

  const store = new MemoryCycleStore()
  const first = runSyntheticClosedCycle({ revision: 1 })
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

  const verified = await verifyStatementBundle({
    bundle,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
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
  })

  const corrected = runSyntheticClosedCycle({
    revision: 2,
    marginVaultUsdc: DEMO_CORRECTED_MARGIN_VAULT_USDC,
  })
  await closeCycleSnapshot({
    store,
    accounting: corrected.accounting,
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
    laterBundles: [bundle2],
  })
  const current = await verifyStatementBundle({
    bundle: bundle2,
    rpcUrl,
    expectedPublisher: publisher.publicKey,
    expectedNetwork: network,
  })

  const other = await providerProofPayload({
    store,
    uid: 'provider-idle',
    cycleDay: DEMO_CYCLE_DAY,
    revision: 1,
  })
  const isolated = await store.getProof('provider-partial', DEMO_CYCLE_DAY, 1)
  const leaked = isolated && isolated.uid !== 'provider-partial'

  fs.writeFileSync(path.join(OUT_DIR, 'provider-partial-statement-r1.json'), JSON.stringify(statement, null, 2))
  fs.writeFileSync(path.join(OUT_DIR, 'provider-partial-proof-r1.json'), JSON.stringify(bundle, null, 2))
  fs.writeFileSync(path.join(OUT_DIR, 'provider-partial-proof-r2.json'), JSON.stringify(bundle2, null, 2))
  fs.writeFileSync(
    path.join(OUT_DIR, 'publisher-public.json'),
    JSON.stringify(
      {
        network,
        publisher: publisher.publicKey,
        rpcUrl,
        note: 'Public publishing authority only. The demo secret is not written.',
      },
      null,
      2
    )
  )
  const history = await store.listRevisions(DEMO_CYCLE_DAY)
  const report = {
    cycleDay: DEMO_CYCLE_DAY,
    publisher: publisher.publicKey,
    revision1: {
      signature: published.signature,
      explorerUrl: explorerTxUrl(published.signature, network),
      merkleRoot: published.merkleRoot,
      verify: verified,
    },
    tamperedClosingCapital: tamperedResult,
    revision2: {
      signature: published2.signature,
      explorerUrl: published2.signature ? explorerTxUrl(published2.signature, network) : null,
      merkleRoot: published2.merkleRoot,
      previousRoot: published2.previousRoot,
      verify: current,
      historicalRevision1: historical,
    },
    history,
    isolation: {
      partialProofUid: isolated?.uid || null,
      leakedOtherProvider: Boolean(leaked),
      idleProofOk: other.ok === true,
    },
    mcpRestExamples: {
      statement,
      proof,
    },
  }
  fs.writeFileSync(path.join(OUT_DIR, 'demo-result.json'), JSON.stringify(report, null, 2))
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}

main().catch((err) => {
  process.stderr.write((err instanceof Error ? err.stack : String(err)) + '\n')
  process.exit(1)
})
