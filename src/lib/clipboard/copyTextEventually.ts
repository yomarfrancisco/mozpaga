/**
 * Copy text that is only known after an async step (e.g. creating a pairing code), without
 * losing the tap. iOS Safari only allows a clipboard write inside the tap itself; a plain
 * `writeText` after an `await` is refused. Handing the browser a ClipboardItem whose content is
 * a promise lets the write start inside the tap and finish when the text arrives.
 *
 * Call it synchronously from the tap handler, with the promise of the text.
 */
async function copyTextNow(value: string): Promise<boolean> {
  if (!value) return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // fall through to execCommand
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = value
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, ta.value.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export async function copyTextEventually(valueP: Promise<string>): Promise<boolean> {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function'
    ) {
      const blobP = valueP.then((v) => {
        if (!v) throw new Error('empty')
        return new Blob([v], { type: 'text/plain' })
      })
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blobP })])
      return true
    }
  } catch {
    // The text may not exist (pairing failed) or the browser refused: try the plain way below.
  }
  try {
    return await copyTextNow(await valueP)
  } catch {
    return false
  }
}

/** A promise you resolve later (when the text is ready) or reject (when it never will be). */
export function deferredText(): {
  promise: Promise<string>
  resolve: (v: string) => void
  reject: () => void
} {
  let resolve!: (v: string) => void
  let reject!: () => void
  const promise = new Promise<string>((res, rej) => {
    resolve = res
    reject = () => rej(new Error('no text'))
  })
  return { promise, resolve, reject }
}
