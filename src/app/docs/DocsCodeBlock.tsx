'use client'

import { useState, type ReactNode } from 'react'
import styles from './docs.module.css'

type Token = { text: string; kind: string }

function tokenize(code: string): Token[] {
  const tokens: Token[] = []
  const pattern =
    /(#[^\n]*)|('(?:\\'|[^'])*'|"(?:\\"|[^"])*")|(\$[A-Za-z_][A-Za-z0-9_]*)|(--?[A-Za-z][\w-]*)|\b(curl|export|POST|GET|PUT|PATCH|DELETE)\b|(https?:\/\/[^\s\\]+)/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(code))) {
    if (match.index > last) tokens.push({ text: code.slice(last, match.index), kind: 'plain' })
    const kind = match[1]
      ? 'comment'
      : match[2]
        ? 'string'
        : match[3]
          ? 'variable'
          : match[4]
            ? 'flag'
            : match[5]
              ? 'command'
              : 'url'
    tokens.push({ text: match[0], kind })
    last = match.index + match[0].length
  }
  if (last < code.length) tokens.push({ text: code.slice(last), kind: 'plain' })
  return tokens
}

function renderCode(code: string): ReactNode {
  return tokenize(code).map((token, index) => (
    <span key={index} className={styles[`tok_${token.kind}` as keyof typeof styles]}>
      {token.text}
    </span>
  ))
}

export function DocsCodeBlock({
  language,
  code,
}: {
  language: string
  code: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code)
      } else {
        throw new Error('clipboard unavailable')
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      const field = document.createElement('textarea')
      field.value = code
      field.setAttribute('readonly', '')
      field.style.position = 'fixed'
      field.style.left = '-9999px'
      document.body.appendChild(field)
      field.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(field)
      setCopied(ok)
      if (ok) window.setTimeout(() => setCopied(false), 1400)
    }
  }

  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeHead}>
        <span>{language || 'code'}</span>
        <button type="button" onClick={copy} className={styles.copyBtn}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>
        <code>{renderCode(code)}</code>
      </pre>
    </div>
  )
}
