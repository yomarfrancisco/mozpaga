'use client'

import { useMemo, useState } from 'react'
import type { DocsApiOperation } from '@/lib/docs/apiCatalog'
import { docsApiMcpUrl } from '@/lib/docs/apiCatalog'
import styles from './docsV2.module.css'

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function abridge(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 1).map(abridge)
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 12)) {
    out[key] = abridge(item)
  }
  return out
}

function curlFor(op: DocsApiOperation, env: 'sandbox' | 'production', body: Record<string, string>) {
  const url = env === 'sandbox' ? op.sandboxUrl || op.restUrl : op.restUrl
  const key = env === 'sandbox' ? 'sandbox_demo' : '$PAGA_API_KEY'
  const payload = Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== ''),
  )
  const lines = [
    env === 'sandbox' ? "export PAGA_SANDBOX_KEY='sandbox_demo'" : "export PAGA_API_KEY='paga_…'",
    '',
    `curl -sS -X ${op.method} \\`,
    `  ${url} \\`,
    "  -H 'content-type: application/json' \\",
  ]
  if (op.authentication !== 'Pairing code') {
    lines.push(`  -H "authorization: Bearer ${env === 'sandbox' ? '$PAGA_SANDBOX_KEY' : key}" \\`)
  }
  if (op.method !== 'GET') {
    lines.push(`  -d '${JSON.stringify(payload)}'`)
  } else {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/ \\$/, '')
  }
  return lines.join('\n')
}

function tsFor(op: DocsApiOperation, env: 'sandbox' | 'production', body: Record<string, string>) {
  const url = env === 'sandbox' ? op.sandboxUrl || op.restUrl : op.restUrl
  return `const res = await fetch('${url}', {
  method: '${op.method}',
  headers: {
    'content-type': 'application/json',
    authorization: 'Bearer ${env === 'sandbox' ? 'sandbox_demo' : process.env.PAGA_API_KEY}',
  },
  ${op.method === 'GET' ? '' : `body: JSON.stringify(${JSON.stringify(body)}),`}
})
const json = await res.json()`
}

function pyFor(op: DocsApiOperation, env: 'sandbox' | 'production', body: Record<string, string>) {
  const url = env === 'sandbox' ? op.sandboxUrl || op.restUrl : op.restUrl
  return `import requests
res = requests.${op.method.toLowerCase()}(
    '${url}',
    headers={'authorization': 'Bearer ${env === 'sandbox' ? 'sandbox_demo' : 'PAGA_API_KEY}'},
    ${op.method === 'GET' ? '' : `json=${JSON.stringify(body)},`}
)
print(res.json())`
}

export function DocsApiExplorer({ op }: { op: DocsApiOperation }) {
  const [env, setEnv] = useState<'sandbox' | 'production'>('sandbox')
  const [transport, setTransport] = useState<'REST' | 'MCP'>(op.mcpTool ? 'REST' : 'REST')
  const [lang, setLang] = useState<'curl' | 'TypeScript' | 'Python'>('curl')
  const [view, setView] = useState<'abridged' | 'full'>('abridged')
  const [errorView, setErrorView] = useState<string>('')
  const [params, setParams] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    const example = (op.exampleRequest || {}) as Record<string, unknown>
    for (const field of op.params) {
      const value = example[field.name]
      initial[field.name] =
        field.name === 'paymentReference' ? 'SANDBOX-REF' : value == null ? '' : String(value)
    }
    if (op.tool === 'get_proof') initial.paymentReference = 'SANDBOX-REF'
    return initial
  })
  const [response, setResponse] = useState<unknown>(op.exampleResponse)
  const [status, setStatus] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')

  const body = useMemo(() => {
    const next: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(params)) {
      if (!value) continue
      next[key] = /^-?\d+$/.test(value) ? Number(value) : value
    }
    return next
  }, [params])

  const sample =
    lang === 'curl'
      ? curlFor(op, env, params)
      : lang === 'TypeScript'
        ? tsFor(op, env, params)
        : pyFor(op, env, params)

  const shown = errorView
    ? op.errors.find((item) => item.status === errorView)?.example || { error: errorView }
    : view === 'abridged'
      ? abridge(response)
      : response

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
    window.setTimeout(() => setCopied(''), 1400)
  }

  async function run() {
    if (env !== 'sandbox' || !op.sandboxUrl) return
    setBusy(true)
    setErrorView('')
    try {
      if (transport === 'MCP' && op.mcpTool) {
        const res = await fetch(docsApiMcpUrl(true), {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer sandbox_demo',
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: op.mcpTool, arguments: body },
          }),
        })
        setStatus(res.status)
        setResponse(await res.json())
      } else {
        const res = await fetch(op.sandboxUrl, {
          method: op.method,
          headers: {
            'content-type': 'application/json',
            ...(op.authentication === 'Pairing code' ? {} : { authorization: 'Bearer sandbox_demo' }),
          },
          body: op.method === 'GET' ? undefined : JSON.stringify(body),
        })
        setStatus(res.status)
        setResponse(await res.json())
      }
    } catch (error) {
      setResponse({ error: error instanceof Error ? error.message : 'request failed' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className={styles.sticky}>
      <div className={styles.exec}>
        <div className={styles.modeTabs}>
          <button type="button" className={env === 'sandbox' ? styles.active : undefined} onClick={() => setEnv('sandbox')}>
            sandbox
          </button>
          <button
            type="button"
            className={env === 'production' ? styles.active : undefined}
            onClick={() => setEnv('production')}
          >
            production
          </button>
          <button type="button" className={transport === 'REST' ? styles.active : undefined} onClick={() => setTransport('REST')}>
            REST
          </button>
          {op.mcpTool ? (
            <button type="button" className={transport === 'MCP' ? styles.active : undefined} onClick={() => setTransport('MCP')}>
              MCP
            </button>
          ) : null}
          <button type="button" onClick={() => copy('example', sample)}>
            {copied === 'example' ? 'Copied' : 'Copy'}
          </button>
        </div>
        {op.params.map((field) => (
          <label key={field.name}>
            {field.name.toUpperCase()}
            <input
              value={params[field.name] || ''}
              onChange={(event) => setParams((current) => ({ ...current, [field.name]: event.target.value }))}
            />
          </label>
        ))}
        <div className={styles.langTabs}>
          {(['curl', 'TypeScript', 'Python'] as const).map((item) => (
            <button key={item} type="button" className={lang === item ? styles.active : undefined} onClick={() => setLang(item)}>
              {item}
            </button>
          ))}
        </div>
        <pre>{sample}</pre>
        <button
          type="button"
          className={styles.runBtn}
          disabled={busy || env !== 'sandbox' || !op.sandboxUrl}
          onClick={run}
        >
          {env === 'sandbox' ? (busy ? 'Running…' : 'Run in sandbox') : 'Production is copy-only'}
        </button>
        <p className={styles.note}>
          {env === 'sandbox'
            ? 'Public key. Nothing moves live money.'
            : 'Copy a production example. This interface does not execute live financial requests.'}
        </p>
      </div>
      <div className={styles.response}>
        <div className={styles.viewTabs}>
          <span>{status ?? 200}</span>
          <button type="button" className={view === 'abridged' ? styles.active : undefined} onClick={() => setView('abridged')}>
            Abridged
          </button>
          <button type="button" className={view === 'full' ? styles.active : undefined} onClick={() => setView('full')}>
            Full
          </button>
          {op.errors.map((item) => (
            <button
              key={item.status}
              type="button"
              className={errorView === item.status ? styles.active : undefined}
              onClick={() => setErrorView(item.status)}
            >
              {item.status}
            </button>
          ))}
          <button type="button" onClick={() => copy('json', pretty(shown))}>
            {copied === 'json' ? 'Copied' : 'Copy JSON'}
          </button>
        </div>
        <pre>{pretty(shown)}</pre>
      </div>
    </aside>
  )
}
