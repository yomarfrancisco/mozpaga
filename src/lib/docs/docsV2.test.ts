import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { agentIntegrationPrompt } from './agentIntegrationPrompt'
import { listDocsApiOperations, resolveDocsApiOperation } from './apiCatalog'
import { publishedDocsHrefs } from './docsExperienceNav'
import { fillFieldsFromExample } from './docsApiHtml'
import { markdownForDocsPath } from './docsMarkdown'
import { loadDocsNav } from './gitbookNav'
import { renderLlmsFullTxt, renderLlmsTxt } from './llmsTxt'
import { docsPackNavHrefs, loadDocsPackNav } from './packNav'
import { docsPackPage, listDocsPackPages } from './packPages'
import { sandboxExpectedResults } from './sandboxExpected'

describe('docs v2 preservation', () => {
  it('keeps every published page in the docs menu', () => {
    const published = publishedDocsHrefs()
    const menu = new Set(docsPackNavHrefs())
    for (const href of published) {
      assert.ok(menu.has(href), `missing menu entry for ${href || '/'}`)
    }
    assert.ok(loadDocsPackNav().some((group) => group.title === 'Build'))
    assert.equal(listDocsPackPages().length, 58)
    assert.equal(docsPackPage('')?.title, 'Build with PAGA')
    assert.match(docsPackPage('')?.html || '', /US\$1\.5m settled on US\$10k of working float/)
    assert.match(docsPackPage('quickstart/cursor')?.html || '', /Show full prompt/)
  })

  it('derives sandbox expected results from the canonical fixtures', () => {
    const expected = sandboxExpectedResults()
    assert.equal(expected.paymentReference, 'SANDBOX-REF')
    assert.equal(expected.fundedZar, 22000)
    assert.equal(expected.settledZar, 10000)
    assert.equal(expected.outstandingZar, 12000)
    assert.equal(expected.reallocatedZar, 7000)
    assert.equal(expected.publishedProof, 'SANDBOX-PROOF-1')
    assert.equal(expected.redirectedPct, 58.3)
  })

  it('publishes an executable sandbox prompt and machine-readable expected results', () => {
    const prompt = agentIntegrationPrompt('Cursor')
    assert.match(prompt, /api\/sandbox\/pair/)
    assert.match(prompt, /SANDBOX-REF/)
    assert.match(prompt, /api\/sandbox\/scenario/)
    assert.match(prompt, /get_proof/)
    assert.match(prompt, /quickstart\/sandbox\.md/)
  })

  it('keeps get_proof and every generated desk and vault operation', () => {
    const proof = resolveDocsApiOperation('desk', 'get_proof')
    assert.ok(proof)
    assert.equal(proof?.method, 'POST')
    assert.equal(proof?.sandbox, true)
    assert.ok(proof?.params.some((field) => field.name === 'paymentReference' && field.required))
    const payments = resolveDocsApiOperation('desk', 'get_payments')
    assert.ok(payments?.response.some((field) => field.name === 'journeys' && field.children?.length))
    const filled = fillFieldsFromExample(proof!.response, proof!.exampleResponse)
    const parts = filled.find((field) => field.name === 'parts')
    assert.ok(parts?.children?.some((field) => field.name === 'proof' && field.children?.some((child) => child.name === 'id')))
    const journeys = filled.find((field) => field.name === 'journeys')
    const journeyParts = journeys?.children?.find((field) => field.name === 'parts')
    assert.ok(journeyParts?.children?.some((field) => field.name === 'proof'))
    const desk = listDocsApiOperations('desk').map((op) => op.tool)
    for (const tool of [
      'pair',
      'get_rates',
      'get_calendar',
      'get_payments',
      'get_events',
      'get_proof',
      'get_linked_banks',
      'get_mandate',
      'split_payout',
    ]) {
      assert.ok(desk.includes(tool), `missing desk operation ${tool}`)
    }
    assert.ok(listDocsApiOperations('vault').some((op) => op.tool === 'get_cycle_risk'))
  })

  it('serves markdown and llms indexes for every published page', () => {
    const llms = renderLlmsTxt()
    const full = renderLlmsFullTxt()
    for (const page of loadDocsNav()) {
      assert.ok(llms.includes(page.title), `llms.txt missing ${page.title}`)
      assert.ok(full.includes(page.title), `llms-full missing ${page.title}`)
      assert.ok(markdownForDocsPath(page.href ? page.href.split('/') : []))
    }
    assert.match(llms, /api\/desk\/openapi/)
    assert.match(markdownForDocsPath(['rest', 'desk', 'get_proof']) || '', /paymentReference/)
  })

  it('keeps pack cards in normal flow against the app wallet card CSS', async () => {
    const fs = await import('node:fs')
    const css = fs.readFileSync('src/app/docs/docsPack.css', 'utf8')
    assert.match(css, /\.docsPack \.card,\s*\.docsPack \.card:hover,\s*\.docsPack \.card\.d \{[^}]*position:\s*static/)
    assert.match(css, /\.docsPack \.card,\s*\.docsPack \.card:hover,\s*\.docsPack \.card\.d \{[^}]*overflow:\s*visible/)
  })

  it('keeps the pack TypeScript and Python samples free of the old key bugs', async () => {
    const fs = await import('node:fs')
    const source = fs.readFileSync('src/app/docs/DocsPackEndpoint.tsx', 'utf8')
    assert.match(source, /process\.env\.\$\{key\}/)
    assert.match(source, /os\.environ\['\$\{key\}'\]/)
    assert.doesNotMatch(source, /process\.env\.PAGA_API_KEY'/)
    assert.doesNotMatch(source, /os\.environ\['\$\{K\}'\]/)
  })
})
