import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  extractDocsHeadings,
  loadDocsNav,
  loadDocsNavGroups,
  loadDocsSearchIndex,
} from './gitbookNav'

describe('docs navigation', () => {
  it('keeps SUMMARY groups instead of a flat list', () => {
    const groups = loadDocsNavGroups()
    assert.deepEqual(
      groups.map((group) => group.title),
      [
        'Getting started',
        'Settlement network',
        'AI agents',
        'Programmable capital',
        'API reference',
        'Research',
        'Resources',
      ],
    )
    assert.equal(groups[0]?.items[0]?.title, 'Introduction')
    assert.ok(groups[0]?.items.some((item) => item.title === 'Try the sandbox'))
    assert.ok(groups[0]?.items.some((item) => item.title === 'Explore adaptive routing'))
    assert.ok(groups[0]?.items.some((item) => item.title === 'Build a settlement monitoring agent'))
    assert.ok(groups[1]?.items.some((item) => item.title === 'How settlement works'))
    assert.ok(groups[3]?.items.some((item) => item.title === 'Build a settlement capital agent'))
    assert.ok(groups.at(-1)?.items.some((item) => item.title === 'Replay a settlement cycle'))
    assert.ok(groups.at(-1)?.items.some((item) => item.external && item.title === 'GitHub'))
  })

  it('indexes every published page for search and keeps existing addresses', () => {
    const nav = loadDocsNav()
    const search = loadDocsSearchIndex()
    assert.equal(search.length, nav.length)
    assert.ok(nav.some((item) => item.href === 'quickstart/rest'))
    assert.ok(nav.some((item) => item.href === 'faq'))
    assert.ok(search.some((doc) => doc.text.toLowerCase().includes('pair')))
  })

  it('extracts on-this-page headings from markdown', () => {
    const headings = extractDocsHeadings('# Title\n\n## Pair\n\n## Desk\n\n### Nested\n')
    assert.deepEqual(
      headings.map((heading) => heading.id),
      ['pair', 'desk', 'nested'],
    )
  })
})
