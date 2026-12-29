import { listDocsApiOperations, type DocsApiField } from './apiCatalog'
import { fillFieldsFromExample } from './docsApiHtml'
import { docsPackPage, listDocsPackPages } from './packPages'

export type DocsPackSearchHit = {
  title: string
  href: string
  hash: string
  section: string
  snippet: string
}

export type DocsPackSearchDoc = {
  title: string
  href: string
  hash: string
  section: string
  text: string
}

function decode(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function plain(html: string): string {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

function sectionsFromHtml(html: string): Array<{ id: string; heading: string; text: string }> {
  const sections: Array<{ id: string; heading: string; text: string }> = []
  const re = /<section\b([^>]*)>([\s\S]*?)<\/section>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html))) {
    const id = match[1].match(/\bid="([^"]+)"/)?.[1] || ''
    const heading = plain(match[2].match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '')
    sections.push({ id, heading, text: plain(match[2]) })
  }
  if (!sections.length) {
    sections.push({ id: '', heading: '', text: plain(html) })
  }
  return sections
}

function fieldText(fields: DocsApiField[]): string {
  return fields
    .map((field) => {
      const nested = field.children?.length ? ` ${fieldText(field.children)}` : ''
      return `${field.name} ${field.type} ${field.description}${nested}`
    })
    .join(' ')
}

export function loadDocsPackSearchIndex(): DocsPackSearchDoc[] {
  const docs: DocsPackSearchDoc[] = []
  for (const page of listDocsPackPages()) {
    const live = docsPackPage(page.href) || page
    docs.push({
      title: live.title,
      href: live.href,
      hash: '',
      section: live.title,
      text: `${live.title} ${live.description} ${live.lead} ${live.note}`,
    })
    for (const section of sectionsFromHtml(live.html)) {
      docs.push({
        title: live.title,
        href: live.href,
        hash: section.id,
        section: section.heading || live.title,
        text: `${live.title} ${section.heading} ${section.text}`,
      })
    }
  }
  for (const op of listDocsApiOperations()) {
    const pack = docsPackPage(op.href)
    const fields = fillFieldsFromExample(op.response, op.exampleResponse)
    docs.push({
      title: op.tool,
      href: op.href,
      hash: 'response',
      section: 'Response',
      text: `${op.tool} ${op.summary} ${op.description} ${op.path} ${pack?.lead || ''} ${pack?.note || ''} ${fieldText(fields)}`,
    })
    docs.push({
      title: op.tool,
      href: op.href,
      hash: 'errors',
      section: 'Errors',
      text: `${op.tool} ${op.errors.map((item) => `${item.status} ${item.meaning}`).join(' ')}`,
    })
  }
  return docs
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/,/g, '')
}

function phraseOf(query: string): string {
  return normalize(query).replace(/\s+/g, ' ').trim()
}

function tokens(query: string): string[] {
  return normalize(query)
    .split(/[^a-z0-9_./+-]+/i)
    .map((part) => part.trim())
    .filter(Boolean)
}

function snippetFor(text: string, query: string): string {
  const hay = text.replace(/\s+/g, ' ').trim()
  const needle = query.trim()
  const at = normalize(hay).indexOf(normalize(needle))
  if (at < 0) return hay.slice(0, 140)
  const start = Math.max(0, at - 40)
  const end = Math.min(hay.length, at + needle.length + 80)
  return `${start > 0 ? '…' : ''}${hay.slice(start, end)}${end < hay.length ? '…' : ''}`
}

export function searchDocsPack(query: string, index = loadDocsPackSearchIndex()): DocsPackSearchHit[] {
  const q = query.trim()
  if (!q) return []
  const parts = tokens(q)
  if (!parts.length) return []
  const phrase = phraseOf(q)
  const hits: Array<DocsPackSearchHit & { score: number }> = []
  for (const doc of index) {
    const hay = normalize(`${doc.title} ${doc.section} ${doc.text}`)
    if (!parts.every((part) => hay.includes(part))) continue
    const phraseHit = phrase.length > 0 && hay.includes(phrase)
    if (parts.length > 1 && !phraseHit) continue
    const titleHit = normalize(doc.title).includes(phrase)
    const sectionHit = normalize(doc.section).includes(phrase)
    const statusQuery = /^\d{3}$/.test(q)
    hits.push({
      title: doc.title,
      href: doc.href,
      hash: doc.hash,
      section: doc.section,
      snippet: snippetFor(doc.text, q),
      score:
        (phraseHit ? 8 : 0) +
        (titleHit ? 4 : 0) +
        (sectionHit ? 2 : 0) +
        (doc.hash ? 1 : 0) +
        (statusQuery && doc.href === 'errors-and-ops' ? 20 : 0),
    })
  }
  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
  const seen = new Set<string>()
  const unique: DocsPackSearchHit[] = []
  for (const hit of hits) {
    const key = `${hit.href}#${hit.hash}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push({
      title: hit.title,
      href: hit.href,
      hash: hit.hash,
      section: hit.section,
      snippet: hit.snippet,
    })
    if (unique.length >= 12) break
  }
  return unique
}
