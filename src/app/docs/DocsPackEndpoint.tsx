'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { DocsApiField, DocsApiOperation } from '@/lib/docs/apiCatalog'
import {
  docsApiMcpUrl,
  docsApiNeedsIdempotency,
  docsApiPathNames,
  docsApiQueryNames,
  docsApiRunFields,
  fillFieldsFromExample,
  docsApiHtmlParams,
} from '@/lib/docs/docsApiHtml'
import type { DocsPackPage } from '@/lib/docs/packPages'
import { docsPackHref } from '@/lib/docs/packPages'

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
}

function highlight(value: string): string {
  return escapeHtml(value)
    .replace(/('[^'\n]*'|"[^"\n]*")/g, '<span class="s">$1</span>')
    .replace(/(\$PAGA_[A-Z_]+)/g, '<span class="v">$1</span>')
}

function parseValue(type: string, value: string): unknown {
  if (type === 'array') return JSON.parse(value)
  if ((type === 'integer' || type === 'number') && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value)
  }
  return value
}

function FieldTable({ fields }: { fields: DocsApiField[] }) {
  return (
    <table className="tbl v">
      <tbody>
        <tr>
          <th>Field</th>
          <th>Type</th>
        </tr>
        {fields.map((field) => (
          <tr key={field.name}>
            <td>
              <code>{field.name}</code>
              {field.description || field.required ? (
                <>
                  <br />
                  <span className="m">
                    {field.description}
                    {field.required ? `${field.description ? ' ' : ''}Required` : ''}
                  </span>
                </>
              ) : null}
            </td>
            <td>{field.type}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function NestedFields({ fields, prefix = '' }: { fields: DocsApiField[]; prefix?: string }) {
  const blocks: Array<{ title: string; fields: DocsApiField[] }> = []
  function walk(list: DocsApiField[], path: string) {
    for (const field of list) {
      if (!field.children?.length) continue
      const title = field.type === 'array' ? `${path}${field.name}[]` : `${path}${field.name}`
      blocks.push({ title, fields: field.children })
      walk(field.children, field.type === 'array' ? `${path}${field.name}[].` : `${path}${field.name}.`)
    }
  }
  walk(fields, prefix)
  if (!blocks.length) return null
  return (
    <div style={{ marginTop: 18 }}>
      {blocks.map((block) => (
        <details key={block.title}>
          <summary>{block.title}</summary>
          <FieldTable fields={block.fields} />
        </details>
      ))}
    </div>
  )
}

export function DocsPackEndpoint({
  op,
  siblings,
  pack,
  docsHost,
}: {
  op: DocsApiOperation
  siblings: DocsApiOperation[]
  pack: DocsPackPage | null
  docsHost: boolean
}) {
  const runFields = useMemo(() => docsApiRunFields(op), [op])
  const queryNames = useMemo(() => docsApiQueryNames(op), [op])
  const pathNames = useMemo(() => docsApiPathNames(op), [op])
  const requestFields = useMemo(() => docsApiHtmlParams(op), [op])
  const responseFields = useMemo(
    () => fillFieldsFromExample(op.response, op.exampleResponse),
    [op],
  )
  const aside = useRef<HTMLElement>(null)
  const [env, setEnv] = useState<'sandbox' | 'production'>(op.sandboxUrl ? 'sandbox' : 'production')
  const [via, setVia] = useState<'REST' | 'MCP'>('REST')
  const [lang, setLang] = useState<'curl' | 'ts' | 'py'>('curl')
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const field of runFields) initial[field.name] = op.sandboxUrl ? field.sandbox : field.production
    return initial
  })
  const [live, setLive] = useState<[number, unknown, string] | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const [unreachable, setUnreachable] = useState(false)

  useEffect(() => {
    const node = aside.current?.querySelector<HTMLElement>('.on')
    if (node && aside.current) aside.current.scrollLeft = node.offsetLeft - 20
  }, [op.tool])

  const args = useMemo(() => {
    const out: Record<string, unknown> = {}
    for (const field of runFields) {
      const value = values[field.name]
      if (!value) continue
      try {
        out[field.name] = parseValue(field.type, value)
      } catch {
        out[field.name] = value
      }
    }
    return out
  }, [runFields, values])

  const call = useMemo(() => {
    const sandbox = env === 'sandbox'
    const headers: Record<string, string> = {}
    if (via === 'MCP') {
      headers['content-type'] = 'application/json'
      if (op.authentication !== 'Pairing code') headers.authorization = '1'
      return {
        method: 'POST',
        url: docsApiMcpUrl(sandbox),
        headers,
        body: {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: op.mcpTool || op.tool, arguments: args },
        },
      }
    }
    let url = sandbox ? op.sandboxUrl || op.restUrl : op.restUrl
    for (const name of pathNames) {
      url = url.replace(`{${name}}`, encodeURIComponent(String(args[name] || 'WITHDRAWAL_ID')))
    }
    const qs = queryNames
      .filter((name) => args[name] !== undefined)
      .map((name) => `${name}=${encodeURIComponent(String(args[name]))}`)
      .join('&')
    if (qs) url += `?${qs}`
    if (op.authentication !== 'Pairing code') headers.authorization = '1'
    if (op.method === 'POST') {
      headers['content-type'] = 'application/json'
      if (docsApiNeedsIdempotency(op)) headers['idempotency-key'] = 'example-1'
    }
    return {
      method: op.method,
      url,
      headers,
      body: op.method === 'POST' ? args : null,
    }
  }, [args, env, op, pathNames, queryNames, via])

  const sample = useMemo(() => {
    const key = env === 'sandbox' ? 'PAGA_SANDBOX_KEY' : 'PAGA_API_KEY'
    const body = call.body ? JSON.stringify(call.body) : ''
    const headers = Object.entries(call.headers)
    if (lang === 'curl') {
      return [
        `curl -sS -X ${call.method} '${call.url}'`,
        ...headers.map(([name, value]) =>
          name === 'authorization'
            ? `  -H "authorization: Bearer $${key}"`
            : `  -H '${name}: ${value}'`,
        ),
        ...(body ? [`  -d '${body.replace(/'/g, "'\\''")}'`] : []),
      ].join(' \\\n')
    }
    if (lang === 'ts') {
      return `const res = await fetch('${call.url}', {\n  method: '${call.method}',\n  headers: {\n${headers
        .map(([name, value]) =>
          name === 'authorization'
            ? `    authorization: \`Bearer \${process.env.${key}}\`,`
            : `    '${name}': '${value}',`,
        )
        .join('\n')}\n  },${call.body ? `\n  body: JSON.stringify(${pretty(call.body).replace(/\n/g, '\n  ')}),` : ''}\n})\nconst data = await res.json()`
    }
    const py = (value: unknown) =>
      pretty(value)
        .replace(/\btrue\b/g, 'True')
        .replace(/\bfalse\b/g, 'False')
        .replace(/\bnull\b/g, 'None')
        .replace(/\n/g, '\n    ')
    return `import os\nimport requests\n\nres = requests.${call.method.toLowerCase()}(\n    '${call.url}',\n    headers={\n${headers
      .filter(([name]) => name !== 'content-type')
      .map(([name, value]) =>
        name === 'authorization'
          ? `        'authorization': 'Bearer ' + os.environ['${key}'],`
          : `        '${name}': '${value}',`,
      )
      .join('\n')}\n    },${call.body ? `\n    json=${py(call.body)},` : ''}\n)\ndata = res.json()`
  }, [call, env, lang])

  const example = op.exampleResponse ?? { ok: true }
  const wrapped =
    via === 'MCP'
      ? {
          jsonrpc: '2.0',
          id: 1,
          result: {
            content: [{ type: 'text', text: 'The same JSON, as text' }],
            isError: false,
            structuredContent: example,
          },
        }
      : example
  const shown = live || [200, wrapped, 'Example response']
  const sandbox = env === 'sandbox' && Boolean(op.sandboxUrl)

  async function copy(kind: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      /* ignore */
    }
    setCopied(kind)
    window.setTimeout(() => setCopied(''), 1400)
  }

  async function run() {
    if (!sandbox || !op.sandboxUrl) return
    setBusy(true)
    setUnreachable(false)
    try {
      const headers: Record<string, string> = { ...call.headers }
      if (headers.authorization) headers.authorization = 'Bearer sandbox_demo'
      const target = via === 'MCP' ? docsApiMcpUrl(true) : call.url
      if (!target.includes('/sandbox/')) {
        setBusy(false)
        return
      }
      const res = await fetch(target, {
        method: call.method,
        headers,
        body: call.body ? JSON.stringify(call.body) : undefined,
      })
      const json = await res.json()
      setLive([res.status, json, 'Live sandbox response'])
    } catch {
      setLive(null)
      setUnreachable(true)
    } finally {
      setBusy(false)
    }
  }

  const authLabel = pack?.authLabel || (op.authentication === 'Pairing code' ? 'Pairing code' : 'API key')
  const scopeLabel = pack?.scopeLabel || op.scope
  const mcpLabel = pack?.mcpLabel || op.mcpTool || 'REST only'
  const sandboxLabel = pack?.sandboxLabel || (op.sandbox ? 'Available' : 'Copy only')
  const showRequest = pack?.hasRequest ?? requestFields.length > 0
  const showResponse = pack?.hasResponse ?? true

  return (
    <div className="op">
      <aside ref={aside}>
        <b>{op.surface === 'desk' ? 'Desk API' : 'Vault API'}</b>
        {siblings.map((item) => (
          <a
            key={item.tool}
            href={docsPackHref(item.href, docsHost)}
            className={item.tool === op.tool ? 'on' : undefined}
          >
            {item.tool}
          </a>
        ))}
      </aside>
      <div>
        <h1>{op.tool}</h1>
        <div className="path">
          {op.method} {op.path}
        </div>
        <p className="lead">{pack?.lead || op.summary}</p>
        <div className="meta">
          <div>
            <small>Scope</small>
            {scopeLabel.includes('.') || scopeLabel === 'None' || scopeLabel === 'Not available' ? (
              scopeLabel === 'None' || scopeLabel === 'Not available' ? (
                scopeLabel
              ) : (
                <code>{scopeLabel}</code>
              )
            ) : (
              scopeLabel
            )}
          </div>
          <div>
            <small>Authentication</small>
            {authLabel}
          </div>
          <div>
            <small>MCP tool</small>
            {mcpLabel === 'REST only' ? mcpLabel : <code>{mcpLabel}</code>}
          </div>
          <div>
            <small>Sandbox</small>
            {sandboxLabel}
          </div>
        </div>
        <div className="run">
          <div className="bar2">
            <span className="seg" role="group" aria-label="env">
              <button
                type="button"
                data-seg="env"
                aria-pressed={env === 'sandbox'}
                disabled={!op.sandboxUrl}
                onClick={() => {
                  setEnv('sandbox')
                  setLive(null)
                  const next: Record<string, string> = {}
                  for (const field of runFields) next[field.name] = field.sandbox
                  setValues(next)
                }}
              >
                Sandbox
              </button>
              <button
                type="button"
                data-seg="env"
                aria-pressed={env === 'production'}
                onClick={() => {
                  setEnv('production')
                  setLive(null)
                  const next: Record<string, string> = {}
                  for (const field of runFields) next[field.name] = field.production
                  setValues(next)
                }}
              >
                Production
              </button>
            </span>
            <span className="seg" role="group" aria-label="via">
              <button type="button" aria-pressed={via === 'REST'} onClick={() => { setVia('REST'); setLive(null) }}>
                REST
              </button>
              <button
                type="button"
                aria-pressed={via === 'MCP'}
                disabled={!op.mcpTool}
                onClick={() => { setVia('MCP'); setLive(null) }}
              >
                MCP
              </button>
            </span>
            <button className="cp" type="button" onClick={() => copy('req', sample)}>
              {copied === 'req' ? 'Copied' : 'Copy'}
            </button>
          </div>
          {runFields.length ? (
            <div className="fields">
              {runFields.map((field) => (
                <label key={field.name}>
                  {field.name}
                  <input
                    value={values[field.name] || ''}
                    placeholder="optional"
                    spellCheck={false}
                    onChange={(event) => {
                      setValues((current) => ({ ...current, [field.name]: event.target.value }))
                      setLive(null)
                    }}
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="fields" hidden />
          )}
          <div className="lang">
            <span className="seg" role="group" aria-label="lang">
              {(['curl', 'ts', 'py'] as const).map((item) => (
                <button key={item} type="button" aria-pressed={lang === item} onClick={() => setLang(item)}>
                  {item === 'ts' ? 'TypeScript' : item === 'py' ? 'Python' : 'curl'}
                </button>
              ))}
            </span>
          </div>
          <pre className="req" dangerouslySetInnerHTML={{ __html: highlight(sample) }} />
          <div className="go">
            {sandbox ? (
              <button className="cta" type="button" disabled={busy} onClick={run}>
                {busy ? 'Running…' : 'Run in sandbox'}
              </button>
            ) : null}
            <span>
              {sandbox
                ? 'Public key: sandbox_demo. Nothing moves live money.'
                : 'Copy this into your own code. Live calls don’t run from the docs.'}
            </span>
          </div>
          <div className="bar2">
            <span className={`st${Number(shown[0]) >= 400 ? ' e' : ''}`}>
              {shown[0]} · {shown[2]}
              {unreachable ? ' (the sandbox could not be reached)' : ''}
            </span>
            <button className="cp" type="button" onClick={() => copy('res', pretty(shown[1]))}>
              {copied === 'res' ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="res" dangerouslySetInnerHTML={{ __html: highlight(pretty(shown[1])) }} />
        </div>
        {pack?.noteHtml ? <div dangerouslySetInnerHTML={{ __html: pack.noteHtml }} /> : null}
        {showRequest ? (
          <>
            <h2 id="request">Request</h2>
            {requestFields.length ? <FieldTable fields={requestFields} /> : <p>No request fields.</p>}
            {pack?.afterRequestHtml ? (
              <div dangerouslySetInnerHTML={{ __html: pack.afterRequestHtml }} />
            ) : null}
          </>
        ) : null}
        {showResponse ? (
          <>
            <h2 id="response">Response</h2>
            {responseFields.length ? <FieldTable fields={responseFields} /> : <p>JSON object from the handler.</p>}
            <NestedFields fields={responseFields} />
          </>
        ) : null}
        <h2 id="errors">Errors</h2>
        <table className="tbl t3">
          <tbody>
            <tr>
              <th>Status</th>
              <th>Meaning</th>
            </tr>
            {op.errors.map((item) => (
              <tr key={item.status}>
                <td>{item.status}</td>
                <td>{item.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
