'use client'

import { useEffect, useRef } from 'react'

function copyText(value: string) {
  try {
    void navigator.clipboard.writeText(value)
  } catch {
    /* ignore */
  }
}

export function DocsPackHtml({ html }: { html: string }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = root.current
    if (!node) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    node.querySelectorAll('video').forEach((video) => {
      video.muted = true
      video.loop = true
      video.playsInline = true
      video.setAttribute('playsinline', '')
      if (reduce) {
        video.autoplay = false
        video.pause()
        video.removeAttribute('autoplay')
      } else {
        void video.play().catch(() => undefined)
      }
    })

    const host = node
    function onClick(event: MouseEvent) {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-copy], [data-more], [data-ev], [data-show]',
      )
      if (!target || !host.contains(target)) return
      if ('copy' in target.dataset) {
        const box = target.closest('.code, .card')
        const src =
          box?.querySelector<HTMLElement>('[data-full]') || box?.querySelector('pre')
        const text = src?.dataset.full || src?.textContent || ''
        const old = target.textContent
        copyText(text)
        target.textContent = 'Copied'
        window.setTimeout(() => {
          target.textContent = old
        }, 1400)
      }
      if ('more' in target.dataset) {
        const prompt = target.closest('.card')?.querySelector<HTMLElement>('[data-full]')
        if (!prompt) return
        const open = target.dataset.more === '1'
        prompt.textContent = open ? prompt.dataset.short || '' : prompt.dataset.full || ''
        target.dataset.more = open ? '0' : '1'
        target.textContent = open ? 'Show full prompt' : 'Show less'
      }
      if ('ev' in target.dataset) {
        const on = target.dataset.ev === '1'
        const card = target.closest('.card')
        if (!card) return
        const parts = card.querySelectorAll<HTMLElement>('.split div')
        const north = parts[0]
        const south = parts[1]
        card.querySelectorAll('[data-ev]').forEach((button) => {
          button.setAttribute('aria-pressed', button === target ? 'true' : 'false')
        })
        if (!north || !south) return
        north.style.flexBasis = on ? 'calc(41.667% - 3px)' : '100%'
        south.style.flexBasis = on ? '58.333%' : '0%'
        south.style.opacity = on ? '1' : '0'
        south.style.padding = on ? '' : '0'
        const northAmt = north.querySelector('b')
        const southAmt = south.querySelector('b')
        if (northAmt) northAmt.textContent = on ? 'R5 000' : 'R12 000'
        if (southAmt) southAmt.textContent = on ? 'R7 000' : 'R0'
        const result = card.querySelector('.key b')
        if (result) {
          result.textContent = on
            ? 'R7 000 moves to the second route. 58.3% of the outstanding payment.'
            : 'All R12 000 stays on one route. Nothing moves.'
        }
      }
      if ('show' in target.dataset) {
        const card = target.closest('.card')
        if (!card) return
        card.querySelectorAll('[data-show]').forEach((button) => {
          button.setAttribute('aria-pressed', button === target ? 'true' : 'false')
        })
        card.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
          panel.hidden = panel.dataset.panel !== target.dataset.show
        })
      }
    }

    node.addEventListener('click', onClick)
    const hash = window.location.hash.slice(1)
    if (hash) document.getElementById(hash)?.scrollIntoView()
    return () => node.removeEventListener('click', onClick)
  }, [html])

  return <div ref={root} dangerouslySetInnerHTML={{ __html: html }} />
}
