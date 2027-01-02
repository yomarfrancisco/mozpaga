import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'

const PUBLIC = 'public/cycle-commitment'

describe('public cycle-statement demonstration assets', () => {
  it('publishes the verifier, synthetic bundles, and public authority only', () => {
    for (const name of [
      'verify-cycle-statement.mjs',
      'provider-partial-proof-r1.json',
      'provider-partial-proof-r2.json',
      'provider-partial-binding.json',
      'publisher-public.json',
    ]) {
      assert.equal(fs.existsSync(`${PUBLIC}/${name}`), true, name)
    }
    const publisher = JSON.parse(fs.readFileSync(`${PUBLIC}/publisher-public.json`, 'utf8')) as {
      publisher?: string
      network?: string
      rpcUrl?: string
      rpcFallbackUrl?: string
    }
    assert.equal(publisher.network, 'mainnet-beta')
    assert.equal(publisher.publisher, '4H9Jd6Qe3SnELV1pu5r1piqS552tZLA5g98e4JkonwWN')
    assert.equal(publisher.rpcUrl, 'https://solana-rpc.publicnode.com')
    assert.equal(publisher.rpcFallbackUrl, 'https://moltnode.ag/solana')
    assert.doesNotMatch(JSON.stringify(publisher), /mozpaga\.xyz|cycle-rpc/)
    const script = fs.readFileSync(`${PUBLIC}/verify-cycle-statement.mjs`, 'utf8')
    assert.match(script, /Calls only the Solana RPC you pass/)
    assert.doesNotMatch(script, /functions\/src\/vault/)
    for (const name of fs.readdirSync(PUBLIC)) {
      const text = fs.readFileSync(`${PUBLIC}/${name}`, 'utf8')
      assert.doesNotMatch(text, /secretKey|privateKey|publisherSecret/)
    }
  })

  it('keeps the corrected demonstration statement free of double counting', () => {
    const r1 = JSON.parse(fs.readFileSync(`${PUBLIC}/provider-partial-proof-r1.json`, 'utf8')) as {
      statement: Record<string, string>
    }
    const r2 = JSON.parse(fs.readFileSync(`${PUBLIC}/provider-partial-proof-r2.json`, 'utf8')) as {
      statement: Record<string, string>
    }
    assert.equal(r1.statement.contractualShareUnits, '17142857')
    assert.equal(r2.statement.contractualShareUnits, '20571429')
    assert.equal(r2.statement.adjustmentsUnits, '3428572')
    assert.equal(
      (
        BigInt(r2.statement.contractualShareUnits) - BigInt(r2.statement.adjustmentsUnits)
      ).toString(),
      r1.statement.contractualShareUnits,
    )
    assert.equal(r2.statement.closingCapitalUnits, '8020571429')
  })
})
