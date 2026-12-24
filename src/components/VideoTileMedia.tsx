'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import type { VideoTileStill } from '@/lib/desk/videoTileStills'
import { useAllowDeskMotionVideo } from '@/lib/desk/useDeskMotionVideo'
import { useConnectivityStore } from '@/store/connectivity'
import styles from './VideoTileMedia.module.css'

const DESKTOP_MQ = '(min-width: 1200px)'

function currentVideo(still: VideoTileStill): string {
  return window.matchMedia(DESKTOP_MQ).matches
    ? still.desktop.video
    : still.phone.video
}

export function VideoTileMedia({
  still,
  mediaClassName,
  objectPosition,
  videoRef,
  showVideo = false,
  videoVisible = false,
  autoPlay = false,
  onPosterReady,
}: {
  still: VideoTileStill
  mediaClassName?: string
  objectPosition?: string
  videoRef?: RefObject<HTMLVideoElement>
  showVideo?: boolean
  videoVisible?: boolean
  autoPlay?: boolean
  onPosterReady?: () => void
}) {
  const online = useConnectivityStore((s) => s.online)
  const allowMotion = useAllowDeskMotionVideo(online)
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const resolvedVideoRef = videoRef ?? localVideoRef
  const posterRef = useRef<HTMLImageElement>(null)
  const [posterReady, setPosterReady] = useState(false)
  const [autoVisible, setAutoVisible] = useState(false)
  const [sideReady, setSideReady] = useState(false)
  const readySent = useRef(false)

  const markPosterReady = useCallback(() => {
    setPosterReady(true)
    if (readySent.current) return
    readySent.current = true
    onPosterReady?.()
  }, [onPosterReady])

  useLayoutEffect(() => {
    setSideReady(true)
  }, [])

  useLayoutEffect(() => {
    const img = posterRef.current
    if (img?.complete && img.naturalWidth > 0) markPosterReady()
  }, [still, markPosterReady])

  const playSelf = autoPlay && allowMotion && posterReady && sideReady

  useEffect(() => {
    if (!playSelf) {
      setAutoVisible(false)
      return
    }
    const el = resolvedVideoRef.current
    if (!el) return
    const src = currentVideo(still)
    if (el.getAttribute('src') !== src) {
      el.preload = 'metadata'
      el.setAttribute('src', src)
    }
    const onPlaying = () => setAutoVisible(true)
    const onEmpty = () => setAutoVisible(false)
    el.addEventListener('playing', onPlaying)
    el.addEventListener('emptied', onEmpty)
    el.addEventListener('error', onEmpty)
    if (!el.paused && el.readyState >= 3) onPlaying()
    const play = el.play()
    if (play && typeof play.catch === 'function') play.catch(() => undefined)
    return () => {
      el.removeEventListener('playing', onPlaying)
      el.removeEventListener('emptied', onEmpty)
      el.removeEventListener('error', onEmpty)
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
  }, [playSelf, still, resolvedVideoRef])

  const mountVideo = sideReady && (autoPlay ? playSelf : showVideo)
  const visible = autoPlay ? autoVisible : videoVisible

  const style = {
    '--tile-tone-phone': still.phone.tone,
    '--tile-tone-desktop': still.desktop.tone,
    '--tile-blur-phone': `url("${still.phone.blur}")`,
    '--tile-blur-desktop': `url("${still.desktop.blur}")`,
    '--tile-object-position': objectPosition || 'center',
  } as CSSProperties

  return (
    <div className={styles.root} style={style} aria-hidden>
      <div className={[styles.blur, mediaClassName].filter(Boolean).join(' ')} />
      <picture>
        <source media={DESKTOP_MQ} srcSet={still.desktop.poster} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={posterRef}
          src={still.phone.poster}
          alt=""
          className={[
            styles.poster,
            mediaClassName,
            posterReady ? styles.posterIn : '',
          ]
            .filter(Boolean)
            .join(' ')}
          fetchPriority="high"
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={markPosterReady}
        />
      </picture>
      {mountVideo ? (
        <video
          ref={resolvedVideoRef}
          className={[
            styles.video,
            mediaClassName,
            visible ? styles.videoIn : '',
          ]
            .filter(Boolean)
            .join(' ')}
          muted
          loop
          playsInline
          preload="none"
          disablePictureInPicture
          aria-hidden
        />
      ) : null}
    </div>
  )
}

export default VideoTileMedia
