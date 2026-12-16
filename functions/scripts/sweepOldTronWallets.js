#!/usr/bin/env node
/**
 * Move USDT (TRC-20) from wallets derived from a rotated-out TRON master seed
 * to the new treasury address.
 *
 *   TRON_ROTATION_FILE=~/.gob-secrets/tron-rotation-2026-12-16.json \
 *     node scripts/sweepOldTronWallets.js            # dry run: balances only
 *   ... node scripts/sweepOldTronWallets.js --execute  # send
 *
 * The file (mode 0600, outside the repo) holds `old_master_seed`,
 * `treasury_address` (new) and `tron_api_key`/`fullhost`. Secret values are never
 * printed — only public addresses, balances and transaction ids.
 * Each source address needs a little TRX for network fees; sources without enough
 * are listed and skipped (send ~30 TRX to that address, then run again).
 */
const path = require('path')
const fs = require('fs')
const N = path.join(__dirname, '..', 'node_modules') + path.sep
const TronWeb = require(N + 'tronweb')
const bip39 = require(N + 'bip39')
const { BIP32Factory } = require(N + 'bip32')
const ecc = require(N + 'tiny-secp256k1')

const file = (process.env.TRON_ROTATION_FILE || '').replace(/^~/, process.env.HOME || '')
if (!file || !fs.existsSync(file)) {
  console.error('Set TRON_ROTATION_FILE to the rotation secrets file.')
  process.exit(1)
}
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
const execute = process.argv.includes('--execute')
const MAX_INDEX = Number(process.env.MAX_INDEX || 300)
const MIN_TRX_FOR_FEES = Number(process.env.MIN_TRX_FOR_FEES || 30)
const USDT = cfg.usdt_contract || 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function retry(fn) {
  for (let i = 0; i < 5; i++) {
    try {
      return await fn()
    } catch (e) {
      await sleep(1200 * (i + 1))
    }
  }
  return fn()
}

;(async () => {
  const seed = await bip39.mnemonicToSeed(cfg.old_master_seed)
  const hd = BIP32Factory(ecc).fromSeed(Buffer.from(seed))
  const headers = cfg.tron_api_key ? { 'TRON-PRO-API-KEY': cfg.tron_api_key } : undefined
  const fullHost = cfg.fullhost || 'https://api.trongrid.io'
  const dest = cfg.treasury_address
  console.log(`${execute ? 'EXECUTE' : 'DRY RUN'} → new treasury ${dest}`)
  let moved = 0
  let stuck = 0
  for (let i = 0; i <= MAX_INDEX; i++) {
    const key = Buffer.from(hd.derivePath(`m/44'/195'/0'/0/${i}`).privateKey).toString('hex')
    const from = TronWeb.address.fromPrivateKey(key)
    const tw = new TronWeb({ fullHost, headers, privateKey: key })
    const ct = await retry(() => tw.contract().at(USDT))
    const raw = await retry(async () => (await ct.balanceOf(from).call()).toString())
    const usdt = Number(raw) / 1e6
    if (!(usdt > 0)) {
      await sleep(200)
      continue
    }
    const trx = (await retry(() => tw.trx.getBalance(from))) / 1e6
    console.log(`index ${i} ${from}: ${usdt} USDT, ${trx} TRX`)
    if (trx < MIN_TRX_FOR_FEES) {
      stuck++
      console.log(`  needs ~${MIN_TRX_FOR_FEES} TRX at ${from} for fees; skipped`)
      continue
    }
    if (!execute) continue
    const txid = await ct.transfer(dest, raw).send({ feeLimit: 100_000_000 })
    console.log(`  sent ${usdt} USDT, tx ${txid}`)
    moved++
    await sleep(1500)
  }
  console.log(`done: moved ${moved}, waiting for TRX ${stuck}`)
})().catch((e) => {
  console.error('failed:', String(e && e.message ? e.message : e))
  process.exit(1)
})
