import fs from 'fs'
import path from 'path'

export type DocsNavItem = {
  title: string
  /** URL path under /docs, e.g. "" | "faq" | "quickstart/cursor" */
  href: string
  /** Absolute file path to the markdown source */
  filePath: string
  group: string
  external?: boolean
}

export type DocsNavGroup = {
  title: string
  items: DocsNavItem[]
}

export type DocsHeading = {
  id: string
  text: string
  level: 2 | 3
}

export type DocsSearchDoc = {
  title: string
  href: string
  group: string
  headings: string[]
  text: string
}

export { docsWebHref } from './docsPaths'

const ROOT = path.join(process.cwd(), 'docs', 'gitbook')

export function mdPathToHref(mdPath: string): string {
  const cleaned = mdPath.replace(/^\.\//, '').replace(/\\/g, '/')
  if (cleaned === 'README.md' || cleaned === 'readme.md') return ''
  if (/\/README\.md$/i.test(cleaned) || /\/readme\.md$/i.test(cleaned)) {
    return cleaned.replace(/\/README\.md$/i, '').replace(/\/readme\.md$/i, '')
  }
  return cleaned.replace(/\.md$/i, '')
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function parseSummaryLine(line: string): { title: string; target: string } | null {
  const m = line.match(/^\s*\*\s+\[([^\]]+)\]\(([^)]+)\)\s*$/)
  if (!m) return null
  return { title: m[1].trim(), target: m[2].trim().replace(/^\.\//, '') }
}

/** Parse SUMMARY.md into grouped nav. Skip HOSTING.md and missing files. */
export function loadDocsNavGroups(): DocsNavGroup[] {
  const summaryPath = path.join(ROOT, 'SUMMARY.md')
  if (!fs.existsSync(summaryPath)) return []
  const text = fs.readFileSync(summaryPath, 'utf8')
  const groups: DocsNavGroup[] = []
  let current: DocsNavGroup = { title: '', items: [] }

  const pushGroup = () => {
    if (current.items.length) groups.push(current)
  }

  for (const line of text.split('\n')) {
    const heading = line.match(/^##\s+(.+)\s*$/)
    if (heading) {
      pushGroup()
      current = { title: heading[1].trim(), items: [] }
      continue
    }
    const parsed = parseSummaryLine(line)
    if (!parsed) continue
    const { title, target } = parsed
    if (/^https?:\/\//i.test(target)) {
      current.items.push({
        title,
        href: target,
        filePath: '',
        group: current.title,
        external: true,
      })
      continue
    }
    if (!target.toLowerCase().endsWith('.md')) continue
    if (/^hosting\.md$/i.test(target)) continue
    const filePath = path.join(ROOT, target)
    if (!fs.existsSync(filePath)) continue
    current.items.push({
      title,
      href: mdPathToHref(target),
      filePath,
      group: current.title,
    })
  }
  pushGroup()
  return groups
}

/** Flat list of published markdown pages, in nav order. */
export function loadDocsNav(): DocsNavItem[] {
  return loadDocsNavGroups().flatMap((group) =>
    group.items.filter((item) => !item.external),
  )
}

export function resolveDocsPage(slug: string[] | undefined): DocsNavItem | null {
  const nav = loadDocsNav()
  const key = (slug || []).join('/')
  const hit = nav.find((item) => item.href === key)
  if (hit) return hit
  if (!key) {
    const readme = path.join(ROOT, 'README.md')
    if (fs.existsSync(readme)) {
      return {
        title: 'Introduction',
        href: '',
        filePath: readme,
        group: 'Getting started',
      }
    }
  }
  return null
}

export function readDocsMarkdown(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8')
}

export function docsPager(href: string): {
  prev: DocsNavItem | null
  next: DocsNavItem | null
} {
  const nav = loadDocsNav()
  const index = nav.findIndex((item) => item.href === href)
  if (index < 0) return { prev: null, next: null }
  return {
    prev: index > 0 ? nav[index - 1] : null,
    next: index < nav.length - 1 ? nav[index + 1] : null,
  }
}

export function extractDocsHeadings(markdown: string): DocsHeading[] {
  const headings: DocsHeading[] = []
  const seen = new Map<string, number>()
  for (const line of markdown.split('\n')) {
    const match = line.match(/^(#{2,3})\s+(.+?)\s*$/)
    if (!match) continue
    const level = match[1].length as 2 | 3
    const text = match[2].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*_]/g, '')
    let id = slugifyHeading(text) || 'section'
    const count = seen.get(id) || 0
    seen.set(id, count + 1)
    if (count) id = `${id}-${count + 1}`
    headings.push({ id, text, level })
  }
  return headings
}

function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[*_>#|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function loadDocsSearchIndex(): DocsSearchDoc[] {
  return loadDocsNav().map((item) => {
    const markdown = readDocsMarkdown(item.filePath)
    return {
      title: item.title,
      href: item.href,
      group: item.group,
      headings: extractDocsHeadings(markdown).map((heading) => heading.text),
      text: plainText(markdown).slice(0, 4000),
    }
  })
}

export function githubDocsUrl(filePath: string): string {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, '/')
  return `https://github.com/yomarfrancisco/mozpaga/blob/main/docs/gitbook/${rel}`
}

export function githubDocsRawUrl(filePath: string): string {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, '/')
  return `https://raw.githubusercontent.com/yomarfrancisco/mozpaga/main/docs/gitbook/${rel}`
}

/** Rewrite relative .md links inside content for the web docs router. */
export function rewriteMarkdownLinks(markdown: string, currentHref: string): string {
  const baseDir = currentHref.includes('/') ? currentHref.replace(/\/[^/]+$/, '') : ''
  return markdown.replace(/\]\(([^)]+)\)/g, (full, raw: string) => {
    const target = String(raw).trim()
    if (
      !target ||
      target.startsWith('http://') ||
      target.startsWith('https://') ||
      target.startsWith('mailto:') ||
      target.startsWith('#') ||
      target.startsWith('/')
    ) {
      return full
    }
    if (/\.(png|jpe?g|gif|webp|svg)$/i.test(target)) {
      const file = target.split('/').pop()
      return `](/assets/docs/${file})`
    }
    if (!/\.md($|#)/i.test(target)) return full
    const [filePart, hash = ''] = target.split('#')
    let joined = filePart.replace(/^\.\//, '')
    if (joined.startsWith('../')) {
      const up = joined.match(/^(\.\.\/)+/)?.[0] || ''
      const rest = joined.slice(up.length)
      const levels = up.length / 3
      const parts = baseDir ? baseDir.split('/') : []
      const trimmed = parts.slice(0, Math.max(0, parts.length - levels))
      joined = [...trimmed, rest].filter(Boolean).join('/')
    } else if (baseDir) {
      joined = `${baseDir}/${joined}`
    }
    const href = mdPathToHref(joined)
    const web = href ? `/docs/${href}` : '/docs'
    return `](${web}${hash ? `#${hash}` : ''})`
  })
}
