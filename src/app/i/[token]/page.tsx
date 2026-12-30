'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import styles from '../invoice.module.css'

type LinkView = {
  ended?: boolean
  amountMzn?: number
  amountZar?: number | null
  paymentReference?: string
  invoices?: Array<{ id: string; supplierName?: string | null; totalZar?: number | null }>
}

type Read = {
  supplierName?: string | null
  importerName?: string | null
  invoiceNumber?: string | null
  totalZar?: number | null
  bankName?: string | null
  accountNumber?: string | null
  unclearReason?: string | null
}

function moneyMt(amount?: number) {
  if (!amount) return 'Mt received'
  if (amount >= 1_000_000) return `Mt ${Math.round(amount / 1_000_000)} million received`
  return `Mt ${Math.round(amount).toLocaleString('en-US')} received`
}

function moneyR(amount?: number | null) {
  if (!amount) return ''
  return `R ${Math.round(amount).toLocaleString('en-US')}`
}

async function fileToBase64(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export default function InvoiceLinkPage({ params }: { params: { token: string } }) {
  const token = params.token
  const [view, setView] = useState<LinkView | null>(null)
  const [phase, setPhase] = useState<'load' | 'home' | 'camera' | 'check' | 'bad' | 'sent' | 'ended'>('load')
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [read, setRead] = useState<Read | null>(null)
  const [edit, setEdit] = useState(false)
  const [error, setError] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const call = useCallback(async (name: string, data: Record<string, unknown>) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const refresh = useCallback(async () => {
    try {
      const next = (await call('invoice_openLink', { token })) as LinkView
      if (next.ended) {
        setPhase('ended')
        setView(next)
        return
      }
      setView(next)
      setPhase((current) => (current === 'load' || current === 'home' ? (next.invoices?.length ? 'sent' : 'home') : current))
    } catch {
      setPhase('ended')
    }
  }, [call, token])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }

  const openCamera = async () => {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      setPhase('camera')
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      })
    } catch {
      fileRef.current?.click()
    }
  }

  const upload = async (nextFile: File, sendAnyway = false, edited?: Read) => {
    setError('')
    const contentType =
      nextFile.type ||
      (nextFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
    const result = await call('invoice_upload', {
      token,
      fileName: nextFile.name,
      contentType,
      base64: await fileToBase64(nextFile),
      sendAnyway,
      edited,
    })
    if (result.unclear) {
      setRead((result.read || {}) as Read)
      setPhase('bad')
      return
    }
    setRead((result.read || {}) as Read)
    await refresh()
    setPhase(result.read && (result.read as Read).totalZar ? 'check' : 'sent')
    if (result.read && (result.read as Read).totalZar) setPhase('check')
  }

  const onFile = async (picked: File | null) => {
    if (!picked) return
    setFile(picked)
    setPreview(picked.type.startsWith('image/') ? URL.createObjectURL(picked) : null)
    try {
      await upload(picked)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send that file.')
      setPhase('home')
    }
  }

  const snap = async () => {
    const video = videoRef.current
    if (!video) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1200
    canvas.height = video.videoHeight || 1600
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    stopCamera()
    if (!blob) return
    const photo = new File([blob], 'invoice.jpg', { type: 'image/jpeg' })
    await onFile(photo)
  }

  if (phase === 'ended') {
    return (
      <main className={styles.page}>
        <div className={styles.brand}>
          <span className={styles.mark}>P</span>PAGA
        </div>
        <div className={styles.ended}>
          <h1>This link has ended.</h1>
        </div>
        <div className={styles.stack}>
          <a className={`${styles.primary} ${styles.black}`} href="/">
            Open PAGA
          </a>
          <a className={`${styles.primary} ${styles.white}`} href="https://wa.me/">
            WhatsApp
          </a>
        </div>
      </main>
    )
  }

  if (phase === 'camera') {
    return (
      <div className={styles.camera}>
        <video ref={videoRef} playsInline muted autoPlay />
        <div className={styles.frame} />
        <button className={styles.close} onClick={() => { stopCamera(); setPhase('home') }} aria-label="Close">
          ×
        </button>
        <div className={styles.hold}>Hold still</div>
        <button className={styles.shutter} onClick={() => void snap()} aria-label="Take photo" />
      </div>
    )
  }

  if (phase === 'bad') {
    return (
      <main className={styles.page} style={{ background: '#111', minHeight: '100dvh' }}>
        {preview ? <img src={preview} alt="" style={{ width: '100%', opacity: 0.45, filter: 'blur(2px)' }} /> : null}
        <div className={styles.badSheet}>
          <h1>{read?.unclearReason || 'Too dark to read the total.'}</h1>
          <p className={styles.muted}>Move near a window and try again.</p>
          <div className={styles.stack}>
            <button className={`${styles.primary} ${styles.black}`} onClick={() => void openCamera()}>
              Retake
            </button>
            <button
              className={`${styles.primary} ${styles.white}`}
              onClick={() => file && void upload(file, true).then(() => setPhase('sent'))}
            >
              Send it anyway
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (phase === 'check' && read) {
    const last4 = String(read.accountNumber || '').slice(-4)
    return (
      <main className={styles.page}>
        <div className={styles.checkHead}>
          {preview ? <img className={styles.thumb} src={preview} alt="" /> : <div className={styles.thumb} />}
          <h1 className={styles.checkTitle}>Is this right?</h1>
        </div>
        <div className={styles.sheet}>
          <p className={styles.amount}>{moneyR(read.totalZar) || 'Amount unread'}</p>
          {edit ? (
            <div className={styles.stack}>
              <input defaultValue={read.supplierName || ''} onBlur={(e) => setRead({ ...read, supplierName: e.target.value })} />
              <input defaultValue={read.invoiceNumber || ''} onBlur={(e) => setRead({ ...read, invoiceNumber: e.target.value })} />
              <input defaultValue={read.accountNumber || ''} onBlur={(e) => setRead({ ...read, accountNumber: e.target.value })} />
            </div>
          ) : (
            <>
              <div className={styles.row}><span>Supplier</span><strong>{read.supplierName || '—'}</strong></div>
              <div className={styles.row}><span>Importer</span><strong>{read.importerName || '—'}</strong></div>
              <div className={styles.row}><span>Invoice</span><strong>{read.invoiceNumber || '—'}</strong></div>
              <div className={styles.row}><span>Bank</span><strong>{read.bankName || 'Bank'} ··{last4 || '—'}</strong></div>
            </>
          )}
        </div>
        <div className={styles.stack}>
          <button className={`${styles.primary} ${styles.black}`} onClick={() => setPhase('sent')}>
            Send
          </button>
          <div className={styles.pair}>
            <button className={`${styles.primary} ${styles.white}`} onClick={() => void openCamera()}>
              Retake
            </button>
            <button className={`${styles.primary} ${styles.white}`} onClick={() => setEdit(true)}>
              Edit
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (phase === 'sent') {
    const invoices = view?.invoices || []
    const covered = invoices.reduce((sum, row) => sum + (row.totalZar || 0), 0)
    const need = Number(view?.amountZar || 0)
    const done = !need || covered + 0.5 >= need
    return (
      <main className={styles.page}>
        <div className={styles.brand}>
          <span className={styles.mark}>P</span>PAGA
        </div>
        <div className={styles.got}>
          <h1>Got it.</h1>
          <div className={styles.row} style={{ border: 0, color: '#18181b' }}>
            <strong>{moneyR(covered) || 'Invoice received'}</strong>
            <span>{need ? `of ${moneyR(need)}` : ''}</span>
          </div>
          <div className={styles.progress}>
            <i style={{ width: `${need ? Math.min(100, (covered / need) * 100) : 100}%` }} />
          </div>
          {invoices.map((row) => (
            <div className={styles.chip} key={row.id}>
              ✓ {row.supplierName || 'Invoice'} <span style={{ marginLeft: 'auto' }}>{moneyR(row.totalZar)}</span>
            </div>
          ))}
        </div>
        <div className={styles.stack}>
          {done ? (
            <>
              <p>Next, tell us where to send it.</p>
              <a className={`${styles.primary} ${styles.black}`} href="/">
                Open PAGA
              </a>
            </>
          ) : (
            <>
              <button className={`${styles.primary} ${styles.black}`} onClick={() => setPhase('home')}>
                + Add another invoice
              </button>
              <button className={`${styles.primary} ${styles.white}`} onClick={() => { window.location.href = '/' }}>
                Done
              </button>
            </>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className={styles.page}>
      <div className={styles.brand}>
        <span className={styles.mark}>P</span>PAGA
      </div>
      <div className={styles.hero}>
        <div className={styles.heroShade} />
        <div className={styles.heroCopy}>
          <span className={styles.heroTitle}>Show us the supplier invoice.</span>
          <span className={styles.heroMeta}>
            {moneyMt(view?.amountMzn)} · {view?.paymentReference || ''}
          </span>
        </div>
        <div className={styles.heroActions}>
          <button className={styles.primary} onClick={() => void openCamera()}>
            Open camera
          </button>
          <button className={styles.secondary} onClick={() => fileRef.current?.click()}>
            Choose a file
          </button>
        </div>
      </div>
      {error ? <p className={styles.muted}>{error}</p> : null}
      <input
        ref={fileRef}
        className={styles.hidden}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        onChange={(event) => void onFile(event.target.files?.[0] || null)}
      />
    </main>
  )
}
