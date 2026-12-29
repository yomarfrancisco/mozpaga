import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import { listDocsApiOperations } from './apiCatalog'
import { fillFieldsFromExample } from './docsApiHtml'
import { undescribedFields } from './fieldDescriptions'
import { markdownForDocsPath } from './docsMarkdown'
import { docsPackPage } from './packPages'
import { searchDocsPack } from './packSearch'
import { isDocsSurface } from './docsSurface'

describe('docs faults', () => {
  it('treats docs paths and the docs host as a docs surface', () => {
    assert.equal(isDocsSurface('/docs'), true)
    assert.equal(isDocsSurface('/docs/faq'), true)
    assert.equal(isDocsSurface('/', 'docs.mozpaga.xyz'), true)
    assert.equal(isDocsSurface('/', 'www.mozpaga.xyz'), false)
  })

  it('finds body terms and jumps to a section', () => {
    for (const term of ['webhook', 'rate limit', '401', 'idempotency', 'refund', '22,400', 'Solana']) {
      const hits = searchDocsPack(term)
      assert.ok(hits.length > 0, `no hits for ${term}`)
      assert.ok(hits[0]?.href !== undefined)
    }
    const webhook = searchDocsPack('webhook')
    assert.ok(webhook.some((hit) => hit.href === 'faq' && hit.hash === 'payments'))
    const rateLimit = searchDocsPack('rate limit')
    assert.ok(rateLimit.some((hit) => hit.href === 'faq' && hit.hash === 'operations'))
    assert.ok(rateLimit.every((hit) => `${hit.title} ${hit.section} ${hit.snippet}`.toLowerCase().includes('rate limit')))
    const unauthorized = searchDocsPack('401')
    assert.equal(unauthorized[0]?.href, 'errors-and-ops')
    assert.ok(unauthorized.some((hit) => hit.href === 'errors-and-ops' && hit.hash === 'access'))
    assert.ok(unauthorized.some((hit) => hit.hash === 'errors'))
    const paths = searchDocsPack('22,400')
    assert.ok(paths.some((hit) => hit.href === 'guides/routing-replay' && hit.hash === 'many-banks'))
    assert.equal(searchDocsPack('zzzxnotinthedocs').length, 0)
  })

  it('describes every response field from the catalog examples', () => {
    const missing: string[] = []
    for (const op of listDocsApiOperations()) {
      const filled = fillFieldsFromExample(op.response, op.exampleResponse)
      for (const path of undescribedFields(filled)) missing.push(`${op.surface}/${op.tool}:${path}`)
      for (const path of undescribedFields(op.params)) missing.push(`${op.surface}/${op.tool}:request.${path}`)
    }
    assert.deepEqual(missing, [])
    const payments = markdownForDocsPath(['rest', 'desk', 'get_payments']) || ''
    assert.match(payments, /remainingZar/)
    assert.match(payments, /Unit: ZAR/)
    assert.match(payments, /planned: not yet due/)
    assert.match(payments, /immediate: the first payout part/)
  })

  it('shows expected sandbox results on the quickstart pages', () => {
    const sandbox = docsPackPage('quickstart/sandbox')?.html || ''
    assert.match(sandbox, /Expected response, shortened/)
    assert.match(sandbox, /sandbox_demo/)
    assert.match(sandbox, /SANDBOX-PROOF-1/)
    assert.match(sandbox, /remainingZar": 12000/)
    const production = docsPackPage('quickstart/rest')?.html || ''
    assert.match(production, /Expected response, shortened/)
    assert.match(production, /revoked": true/)
    const sandboxMd = fs.readFileSync('docs/gitbook/quickstart/sandbox.md', 'utf8')
    assert.match(sandboxMd, /Expected response, shortened/)
    assert.match(sandboxMd, /SANDBOX-PROOF-1/)
    const restMd = fs.readFileSync('docs/gitbook/quickstart/rest.md', 'utf8')
    assert.match(restMd, /Expected response, shortened/)
    assert.match(restMd, /"revoked": true/)
  })

  it('publishes the SDK and uptime lines, and a solid share image', () => {
    const faq = docsPackPage('faq')?.html || ''
    const support = docsPackPage('support')?.html || ''
    const errors = docsPackPage('errors-and-ops')?.html || ''
    assert.match(faq, /There is no official SDK\. Use REST or MCP\./)
    assert.match(support, /The status page publishes no uptime percentage, SLA or recovery commitment\./)
    assert.match(errors, /The status page publishes no uptime percentage, SLA or recovery commitment\./)
    assert.match(fs.readFileSync('docs/gitbook/faq.md', 'utf8'), /There is no official SDK\. Use REST or MCP\./)
    assert.match(
      fs.readFileSync('docs/gitbook/support.md', 'utf8'),
      /The status page publishes no uptime percentage, SLA or recovery commitment\./,
    )
    assert.match(fs.readFileSync('src/app/docs/layout.tsx', 'utf8'), /paga-architecture-share\.png/)
    assert.equal(fs.existsSync('public/docs-pack/assets/paga-architecture-share.png'), true)
    assert.match(
      docsPackPage('concepts/how-settlement-works')?.html || '',
      /\/docs-pack\/assets\/paga-architecture\.png/,
    )
  })

  it('tells clients to start each get_events poll with no cursor', () => {
    const faq = docsPackPage('faq')?.html || ''
    const monitor = docsPackPage('guides/monitor-settlement')?.html || ''
    const events = docsPackPage('rest/desk/get_events')
    assert.match(faq, /Start each <code>get_events<\/code> poll with no cursor/)
    assert.match(monitor, /Start each <code>get_events<\/code> poll with no cursor/)
    assert.match(events?.note || '', /Start each poll with no cursor/)
    assert.doesNotMatch(faq, /last cursor/)
    assert.doesNotMatch(monitor, /latestCursor/)
    assert.match(
      fs.readFileSync('docs/gitbook/guides/monitor-settlement.md', 'utf8'),
      /Start each `get_events` poll with no cursor/,
    )
    assert.match(
      fs.readFileSync('docs/gitbook/faq.md', 'utf8'),
      /Start each `get_events` poll with no cursor/,
    )
  })
})
