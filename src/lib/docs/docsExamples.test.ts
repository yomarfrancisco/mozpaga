import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'

const ROOT = path.join(process.cwd(), 'docs', 'gitbook')

function publishedMarkdownFiles(): string[] {
  const summary = fs.readFileSync(path.join(ROOT, 'SUMMARY.md'), 'utf8')
  const files: string[] = []
  for (const line of summary.split('\n')) {
    const match = line.match(/^\s*\*\s+\[[^\]]+\]\(([^)]+)\)\s*$/)
    if (!match) continue
    const rel = match[1].trim().replace(/^\.\//, '')
    if (!rel.toLowerCase().endsWith('.md')) continue
    if (/^hosting\.md$/i.test(rel)) continue
    files.push(path.join(ROOT, rel))
  }
  return files
}

function bashBlocks(markdown: string): string[] {
  const blocks: string[] = []
  const re = /```bash\n([\s\S]*?)```/g
  let match: RegExpExecArray | null
  while ((match = re.exec(markdown))) blocks.push(match[1])
  return blocks
}

function joinContinuations(block: string): string {
  return block.replace(/\\\n[ \t]*/g, ' ')
}

function curlCommands(block: string): string[] {
  return joinContinuations(block)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('curl '))
}

function extractDashD(command: string): { raw: string; quote: "'" | '"' } | null {
  const single = command.match(/(?:^|\s)-d\s+'([^']*)'/)
  if (single) return { raw: single[1], quote: "'" }
  const dbl = command.match(/(?:^|\s)-d\s+"((?:\\.|[^"\\])*)"/)
  if (dbl) return { raw: dbl[1], quote: '"' }
  return null
}

function unescapeDoubleQuoted(value: string): string {
  return value.replace(/\\(["\\$`])/g, '$1')
}

function expandExampleEnv(value: string): string {
  return value.replace(/\$\{?PAGA_API_KEY\}?/g, 'paga_example')
}

describe('published developer docs', () => {
  it('contain no TODO markers or internal notes', () => {
    const banned = [
      /\bTODO\b/,
      /Do not invent test rails/,
      /mark product follow-up/,
      /Add entries here when agent-facing behaviour changes/,
    ]
    for (const file of publishedMarkdownFiles()) {
      const text = fs.readFileSync(file, 'utf8')
      const rel = path.relative(ROOT, file)
      for (const pattern of banned) {
        assert.equal(pattern.test(text), false, `${rel} still matches ${pattern}`)
      }
    }
  })

  it('keep every bash curl JSON body valid after shell quoting', () => {
    let bodies = 0
    for (const file of publishedMarkdownFiles()) {
      const rel = path.relative(ROOT, file)
      const markdown = fs.readFileSync(file, 'utf8')
      for (const block of bashBlocks(markdown)) {
        for (const command of curlCommands(block)) {
          const payload = extractDashD(command)
          if (!payload) continue
          const unquoted =
            payload.quote === '"' ? unescapeDoubleQuoted(payload.raw) : payload.raw
          const jsonText = expandExampleEnv(unquoted)
          assert.doesNotThrow(
            () => JSON.parse(jsonText),
            `${rel} has invalid JSON in: ${command}`,
          )
          bodies += 1
        }
      }
    }
    assert.ok(bodies >= 6, `expected several JSON curl bodies, found ${bodies}`)
  })

  it('keep REST reference pages generated from the current OpenAPI documents', async () => {
    const { renderDeskApiReference, renderVaultApiReference } = await import('./renderApiReference')
    assert.equal(
      fs.readFileSync(path.join(ROOT, 'rest', 'desk.md'), 'utf8'),
      renderDeskApiReference(),
    )
    assert.equal(
      fs.readFileSync(path.join(ROOT, 'rest', 'vault.md'), 'utf8'),
      renderVaultApiReference(),
    )
    const { renderMcpToolsReference } = await import('./renderMcpReference')
    assert.equal(
      fs.readFileSync(path.join(ROOT, 'mcp', 'tools.md'), 'utf8'),
      renderMcpToolsReference(),
    )
  })

  it('contain no leftover internal engineering notes', () => {
    const banned = [
      /No TTL in code/,
      /feature-gated/,
      /in current code/,
      /Didit webhook/,
      /GitBook scaffold/,
      /server seed code/,
      /Do not hard-code/,
      /PAGA operates as \*\*FSP 52815\*\*/,
      /Signup states \*\*Licensed Financial Services Provider/,
    ]
    for (const file of publishedMarkdownFiles()) {
      const text = fs.readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '')
      const rel = path.relative(ROOT, file)
      for (const pattern of banned) {
        assert.equal(pattern.test(text), false, `${rel} still matches ${pattern}`)
      }
    }
  })
})
