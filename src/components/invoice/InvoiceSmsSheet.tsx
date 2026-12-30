'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Check, FileText, Plus, X } from 'lucide-react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import ActionSheet from '@/components/ActionSheet'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import VideoTileMedia from '@/components/VideoTileMedia'
import { videoTileStill } from '@/lib/desk/videoTileStills'
import { formatCardTopline } from '@/lib/formatCurrency'
import { formatDeskBoardMzn, formatDeskBoardZar } from '@/lib/desk/deskMoneyFormat'
import { generateQRCodeDataURL } from '@/lib/qr'
import { prefersReducedMotion } from '@/lib/deskSnap'
import listStyles from '@/components/Inbox/FinancialInboxListSheet.module.css'
import payoutStyles from '@/components/notifications/DeskPayoutStepsMessage.module.css'
import streamStyles from '@/components/notifications/MultipartPayoutStream.module.css'
import '@/lib/desk/deskVideoTile.css'
import styles from './InvoiceSmsSheet.module.css'

type InvoiceRow = {
  id: string
  supplierName?: string | null
  totalZar?: number | null
  createdAtMs?: number | null
}

type LinkView = {
  ended?: boolean
  amountMzn?: number
  amountZar?: number | null
  paymentReference?: string
  invoices?: InvoiceRow[]
}

type Read = {
  supplierName?: string | null
  importerName?: string | null
  invoiceNumber?: string | null
  totalZar?: number | null
  unclearReason?: string | null
}

type Phase = 'load' | 'home' | 'camera' | 'reading' | 'check' | 'bad' | 'sent' | 'ended'

const CAMERA_WAIT_MS = 4000
const MARKET_STILL = videoTileStill('market')

function moneyR(amount?: number | null) {
  if (!amount) return ''
  return `R ${formatCardTopline(amount).major}`
}

function metaLine(view: LinkView | null) {
  const amount = view?.amountMzn ? `${formatDeskBoardMzn(view.amountMzn)} received` : 'Mt received'
  const ref = view?.paymentReference ? ` · ${view.paymentReference}` : ''
  return `${amount}${ref}`
}

async function fileToBase64(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

function fileContentType(file: File): string {
  if (file.type) return file.type
  if (file.name.toLowerCase().endsWith('.pdf')) return 'application/pdf'
  return 'image/jpeg'
}

function clockHm(ms?: number | null) {
  const d = ms && ms > 0 ? new Date(ms) : new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function InvoiceSmsSheet({
  token,
  preview,
}: {
  token: string
  preview?: {
    view: LinkView
    phase: Phase
    read?: Read | null
    previewUrl?: string | null
    blocked?: boolean
  }
}) {
  const router = useRouter()
  const [view, setView] = useState<LinkView | null>(preview?.view || null)
  const [phase, setPhase] = useState<Phase>(preview?.phase || 'load')
  const [previewUrl, setPreviewUrl] = useState<string | null>(preview?.previewUrl || null)
  const [file, setFile] = useState<File | null>(null)
  const [read, setRead] = useState<Read | null>(preview?.read || null)
  const [blocked, setBlocked] = useState(Boolean(preview?.blocked))
  const [pictureReady, setPictureReady] = useState(false)
  const [desktop, setDesktop] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const [dropOn, setDropOn] = useState(false)
  const [editField, setEditField] = useState<'supplierName' | 'importerName' | 'invoiceNumber' | 'totalZar' | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const waitTimer = useRef<number | null>(null)
  const reduced = prefersReducedMotion()

  const call = useCallback(async (name: string, data: Record<string, unknown>) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const stopCamera = useCallback(() => {
    if (waitTimer.current) window.clearTimeout(waitTimer.current)
    waitTimer.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setPictureReady(false)
  }, [])

  const close = useCallback(() => {
    stopCamera()
    router.replace('/')
  }, [router, stopCamera])

  const refresh = useCallback(async () => {
    if (preview) return
    try {
      const next = (await call('invoice_openLink', { token })) as LinkView
      if (next.ended !== false) {
        setView(next)
        setPhase('ended')
        return
      }
      setView(next)
      setPhase((current) => (current === 'load' || current === 'home' ? (next.invoices?.length ? 'sent' : 'home') : current))
    } catch {
      setPhase('ended')
    }
  }, [call, preview, token])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)')
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (!desktop) return
    const href = `${window.location.origin}/i/${token}`
    void generateQRCodeDataURL(href, 144).then(setQr).catch(() => setQr(null))
  }, [desktop, preview, token])

  const attachStream = useCallback(() => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return
    if (video.srcObject !== stream) video.srcObject = stream
    void video.play().catch(() => undefined)
  }, [])

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node
      if (node) attachStream()
    },
    [attachStream]
  )

  useEffect(() => {
    if (phase !== 'camera') return
    attachStream()
  }, [attachStream, phase])

  const failCamera = useCallback(() => {
    stopCamera()
    setBlocked(true)
    setPhase('home')
  }, [stopCamera])

  const openCamera = async () => {
    setBlocked(false)
    setPhase('camera')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      attachStream()
      waitTimer.current = window.setTimeout(() => {
        const video = videoRef.current
        if (!video || video.videoWidth < 2) failCamera()
      }, CAMERA_WAIT_MS)
    } catch {
      failCamera()
    }
  }

  const readFile = async (picked: File) => {
    setFile(picked)
    setPreviewUrl(picked.type.startsWith('image/') ? URL.createObjectURL(picked) : null)
    setPhase('reading')
    try {
      const result = await call('invoice_read', {
        token,
        fileName: picked.name,
        contentType: fileContentType(picked),
        base64: await fileToBase64(picked),
      })
      const nextRead = (result.read || {}) as Read
      setRead(nextRead)
      setPhase(result.unclear ? 'bad' : 'check')
    } catch (caught) {
      setBlocked(false)
      setPhase('home')
      setRead(null)
      setFile(null)
      console.error(caught)
    }
  }

  const onFile = async (picked: File | null) => {
    if (!picked || preview) return
    stopCamera()
    await readFile(picked)
  }

  const snap = async () => {
    const video = videoRef.current
    if (!video || video.videoWidth < 2 || !pictureReady) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    stopCamera()
    if (!blob) return
    await readFile(new File([blob], 'invoice.jpg', { type: 'image/jpeg' }))
  }

  const send = async (sendAnyway = false) => {
    if (!file || preview) return
    setPhase('reading')
    try {
      await call('invoice_upload', {
        token,
        fileName: file.name,
        contentType: fileContentType(file),
        base64: await fileToBase64(file),
        sendAnyway,
        edited: read || undefined,
      })
      setFile(null)
      await refresh()
      setPhase('sent')
    } catch {
      setPhase(sendAnyway ? 'bad' : 'check')
    }
  }

  const retake = () => {
    setFile(null)
    setRead(null)
    setPreviewUrl(null)
    setEditField(null)
    if (desktop) {
      setPhase('home')
      return
    }
    void openCamera()
  }

  const invoices = view?.invoices || []
  const covered = invoices.reduce((sum, row) => sum + (row.totalZar || 0), 0)
  const need = Number(view?.amountZar || 0)
  const covers = need > 0 && covered + 0.5 >= need
  const showTile = phase === 'home' || phase === 'camera'

  return (
    <ActionSheet
      open
      onClose={close}
      title=""
      size="tall"
      ariaLabelledBy="invoice-sheet-title"
      className={`${listStyles.financialInboxSheet} financialInboxSheet ${listStyles.deskSheet} deskSheet inboxTallSheet`}
    >
      <div className={`${listStyles.content} ${listStyles.activityContent} ${listStyles.deskContent}`}>
        <h2 id="invoice-sheet-title" className={listStyles.deskSheetTitle}>
          Supplier invoice
        </h2>
        <div className={listStyles.deskCloseDock}>
          <button type="button" className={listStyles.deskAskClose} aria-label="Close" onClick={close}>
            <X size={18} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
        <div className={styles.sheetBody}>
          <div className={payoutStyles.pillRow}>
            <div className={payoutStyles.speakerPill}>
              <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
              <span className={payoutStyles.speakerName}>Routing Manager</span>
            </div>
          </div>

          {phase === 'ended' ? (
            <div className={styles.endedCard}>This link has ended.</div>
          ) : null}

          {showTile ? (
            <div className={styles.tileWrap}>
              <div
                className={[styles.tile, reduced ? '' : styles.tileIn, dropOn ? styles.dropOn : ''].filter(Boolean).join(' ')}
                onDragOver={(event) => {
                  if (!desktop) return
                  event.preventDefault()
                  setDropOn(true)
                }}
                onDragLeave={() => setDropOn(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDropOn(false)
                  void onFile(event.dataTransfer.files?.[0] || null)
                }}
              >
                {phase !== 'camera' ? (
                  <VideoTileMedia still={MARKET_STILL} mediaClassName={styles.video} autoPlay />
                ) : (
                  <video
                    ref={setVideoNode}
                    className={[styles.cameraVideo, pictureReady ? styles.cameraVideoOn : ''].join(' ')}
                    playsInline
                    muted
                    autoPlay
                    onLoadedData={(event) => {
                      if (event.currentTarget.videoWidth > 1) {
                        setPictureReady(true)
                        if (waitTimer.current) window.clearTimeout(waitTimer.current)
                      }
                    }}
                  />
                )}
                {phase !== 'camera' ? <div className={styles.tint} aria-hidden /> : null}
                {phase !== 'camera' ? (
                  <div className={styles.tileContent}>
                    <div>
                      <h2 className={styles.headline}>Show us the supplier invoice.</h2>
                      <p className={styles.metaLine}>{metaLine(view)}</p>
                    </div>
                    <div className={styles.tileGap} aria-hidden />
                    <div className={styles.tileActions}>
                      <div className={styles.actionRow}>
                        {desktop ? (
                          <>
                            <button type="button" className={streamStyles.downloadBtn} style={{ background: '#fff', color: '#18181b' }} onClick={() => fileRef.current?.click()}>
                              <FileText size={18} strokeWidth={2.4} aria-hidden />
                              Choose a file
                            </button>
                            <button type="button" className={styles.cameraBtn} onClick={() => void openCamera()}>
                              <Camera size={18} strokeWidth={2.4} aria-hidden />
                              Open camera
                            </button>
                          </>
                        ) : (
                          <button type="button" className={streamStyles.downloadBtn} style={{ background: '#fff', color: '#18181b' }} onClick={() => void openCamera()}>
                            <Camera size={18} strokeWidth={2.4} aria-hidden />
                            Open camera
                          </button>
                        )}
                      </div>
                      {desktop && qr ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className={styles.qr} src={qr} alt="" />
                      ) : !desktop ? (
                        <button type="button" className={styles.fileIcon} aria-label="Choose a file" onClick={() => fileRef.current?.click()}>
                          <FileText size={22} strokeWidth={2} aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className={styles.frame} aria-hidden>
                      <span className={`${styles.corner} ${styles.cornerTl}`} />
                      <span className={`${styles.corner} ${styles.cornerTr}`} />
                      <span className={`${styles.corner} ${styles.cornerBl}`} />
                      <span className={`${styles.corner} ${styles.cornerBr}`} />
                    </div>
                    {pictureReady ? (
                      <div className={styles.shutterWrap}>
                        <button type="button" className={styles.shutter} aria-label="Take photo" onClick={() => void snap()}>
                          <span className={styles.shutterInner} />
                        </button>
                      </div>
                    ) : null}
                    <div className={styles.cameraFile}>
                      <button type="button" className={styles.fileIcon} aria-label="Choose a file" onClick={() => fileRef.current?.click()}>
                        <FileText size={22} strokeWidth={2} aria-hidden />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : null}

          {blocked && phase === 'home' ? (
            <div className={styles.managerBubble}>
              <SpeakerAvatar agent="sam" size={46} shape="circle" />
              <div className={styles.managerText}>We can’t open the camera. Choose a file instead.</div>
            </div>
          ) : null}

          {phase === 'reading' || phase === 'check' || phase === 'bad' ? (
            <>
              <div className={styles.photoRow}>
                <div className={styles.photoBubble}>
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.photoThumb} src={previewUrl} alt="" />
                  ) : (
                    <span className={styles.photoThumb} />
                  )}
                </div>
              </div>
              {phase === 'reading' ? (
                <div className={payoutStyles.typingSlot}>
                  <DeskTypingDots paused={reduced} />
                </div>
              ) : null}
            </>
          ) : null}

          {phase === 'check' && read ? (
            <>
              <div className={[payoutStyles.card, payoutStyles.cardVisible].join(' ')}>
                {editField === 'totalZar' ? (
                  <input
                    className={payoutStyles.question}
                    defaultValue={read.totalZar ? String(Math.round(read.totalZar)) : ''}
                    inputMode="numeric"
                    onBlur={(event) => {
                      const next = Number(String(event.target.value).replace(/[^\d]/g, ''))
                      setRead({ ...read, totalZar: Number.isFinite(next) && next > 0 ? next : read.totalZar })
                      setEditField(null)
                    }}
                  />
                ) : (
                  <button type="button" className={payoutStyles.question} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => setEditField('totalZar')}>
                    {moneyR(read.totalZar) || 'Amount unread'}
                  </button>
                )}
                {(['supplierName', 'importerName', 'invoiceNumber'] as const).map((field) => (
                  <div className={payoutStyles.field} key={field}>
                    <span className={payoutStyles.fieldLabel}>
                      {field === 'supplierName' ? 'Supplier' : field === 'importerName' ? 'Importer' : 'Invoice'}
                    </span>
                    {editField === field ? (
                      <input
                        className={styles.fieldInput}
                        defaultValue={String(read[field] || '')}
                        autoFocus
                        onBlur={(event) => {
                          setRead({ ...read, [field]: event.target.value })
                          setEditField(null)
                        }}
                      />
                    ) : (
                      <button type="button" className={styles.fieldInput} style={{ textAlign: 'left' }} onClick={() => setEditField(field)}>
                        {read[field] || '—'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className={styles.askRow}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={styles.askAvatar} src="/assets/benjamin_grey_square.png" alt="" width={46} height={46} />
                <div className={styles.askBubble}>Is this right?</div>
              </div>
              <div className={styles.buttonRow}>
                <button type="button" className={styles.lightBtn} onClick={retake}>
                  Retake
                </button>
                <button type="button" className={styles.darkBtn} onClick={() => void send(false)}>
                  Send
                </button>
              </div>
            </>
          ) : null}

          {phase === 'bad' ? (
            <>
              <div className={styles.managerBubble}>
                <SpeakerAvatar agent="sam" size={46} shape="circle" />
                <div className={styles.managerText}>
                  {read?.unclearReason
                    ? `${read.unclearReason.replace(/\.$/, '')}. Try near a window.`
                    : 'Too dark to read the total. Try near a window.'}
                </div>
              </div>
              <div className={styles.buttonRow}>
                <button type="button" className={styles.lightBtn} onClick={() => void send(true)}>
                  Send anyway
                </button>
                <button type="button" className={styles.darkBtn} onClick={retake}>
                  <Camera size={18} strokeWidth={2.4} aria-hidden />
                  Retake
                </button>
              </div>
            </>
          ) : null}

          {phase === 'sent' ? (
            <>
              <div className={[streamStyles.card, streamStyles.cardSingle, streamStyles.cardProgress, styles.gotIt].join(' ')}>
                <div className={streamStyles.copyBlock}>
                  <p className={streamStyles.title}>Got it.</p>
                  <p className={streamStyles.subtitle}>
                    {invoices.length} invoice{invoices.length === 1 ? '' : 's'} for {view?.paymentReference || 'this payment'}.
                  </p>
                </div>
                <div className={streamStyles.timerBlock}>
                  <div>
                    <p className={streamStyles.timerLabel}>
                      Covered{need ? `, of ${formatDeskBoardZar(need)}` : ''}
                    </p>
                    <p className={streamStyles.timerValue}>{formatDeskBoardZar(covered) || 'Invoice received'}</p>
                  </div>
                  <div className={streamStyles.barTrack}>
                    <div
                      className={streamStyles.barFill}
                      style={{ width: `${need ? Math.min(100, (covered / need) * 100) : 100}%` }}
                    />
                  </div>
                </div>
                <div className={streamStyles.partsBox}>
                  <p className={streamStyles.groupLabel}>Today</p>
                  {invoices.map((row) => (
                    <div key={row.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 0', fontSize: 17 }}>
                      <span style={{ flexShrink: 0, width: 22, height: 22, borderRadius: '50%', background: '#2F9E6B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Check size={12} strokeWidth={3.6} color="#fff" aria-hidden />
                      </span>
                      <span style={{ fontWeight: 600 }}>{clockHm(row.createdAtMs)}</span>
                      <span>{row.supplierName || 'Invoice'}</span>
                      <span style={{ marginLeft: 'auto', fontWeight: 700 }}>{moneyR(row.totalZar)}</span>
                    </div>
                  ))}
                </div>
              </div>
              {!covers ? (
                <div className={styles.buttonRow}>
                  <button
                    type="button"
                    className={styles.darkBtn}
                    onClick={() => {
                      setPhase('home')
                      setBlocked(false)
                    }}
                  >
                    <Plus size={18} strokeWidth={2.8} aria-hidden />
                    Add another invoice
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        <input
          ref={fileRef}
          className={styles.hidden}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(event) => void onFile(event.target.files?.[0] || null)}
        />
      </div>
    </ActionSheet>
  )
}
