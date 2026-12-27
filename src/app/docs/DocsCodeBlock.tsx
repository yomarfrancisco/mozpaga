'use client'

import { useState, type ReactNode } from 'react'
import { CopyIcon } from './DocsIcons'
import styles from './docs.module.css'

type Token = { text: string; kind: string }

function tokenizePlain(code: string): Token[] {
  const tokens: Token[] = []
  const pattern =
    /(#[^\n]*)|('(?:\\'|[^'])*'|"(?:\\"|[^"])*")|(-H|-d)\b/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(code))) {
    if (match.index > last) tokens.push({ text: code.slice(last, match.index), kind: 'plain' })
    const kind = match[1] ? 'comment' : match[2] ? 'string' : 'flag'
    tokens.push({ text: match[0], kind })
    last = match.index + match[0].length
  }
  if (last < code.length) tokens.push({ text: code.slice(last), kind: 'plain' })
  return tokens
}

function tokenize(code: string): Token[] {
  const tokens: Token[] = []
  const variable = /\$[A-Za-z_][A-Za-z0-9_]*/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = variable.exec(code))) {
    if (match.index > last) tokens.push(...tokenizePlain(code.slice(last, match.index)))
    tokens.push({ text: match[0], kind: 'variable' })
    last = match.index + match[0].length
  }
  if (last < code.length) tokens.push(...tokenizePlain(code.slice(last)))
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
  tabs,
}: {
  language: string
  code: string
  tabs?: ReactNode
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
        {tabs || <span>{language || 'code'}</span>}
        <button type="button" onClick={copy} className={styles.copyBtn}>
          <CopyIcon />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>
        <code>{renderCode(code)}</code>
      </pre>
    </div>
  )
}
