'use client'

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  bindDeskVideoFlag,
  canPlayDeskMotionVideo,
  subscribeDeskVideoFlag,
} from '@/lib/desk/deskMotionVideo'
import { registerDeskMotionVideo } from '@/lib/desk/deskMotionVideoDirector'

export function useAllowDeskMotionVideo(online: boolean): boolean {
  const [allow, setAllow] = useState(false)
  useEffect(() => {
    bindDeskVideoFlag()
    const sync = () => setAllow(canPlayDeskMotionVideo(online))
    sync()
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    mq.addEventListener('change', sync)
    const unsub = subscribeDeskVideoFlag(sync)
    return () => {
      mq.removeEventListener('change', sync)
      unsub()
    }
  }, [online])
  return allow
}

/**
 * Register a tile with the one-at-a-time video director.
 * The director mutates src / play / pause on the video node — no retry timers.
 */
export function useDeskMotionVideo(opts: {
  src: string
  enabled: boolean
  rootRef: { current: HTMLElement | null }
}): { videoRef: RefObject<HTMLVideoElement>; hasFrames: boolean } {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [hasFrames, setHasFrames] = useState(false)
  const { src, enabled, rootRef } = opts

  useLayoutEffect(() => {
    if (!enabled) return
    const root = rootRef.current
    if (!root) return
    return registerDeskMotionVideo({
      root,
      src,
      enabled: true,
      getVideo: () => videoRef.current,
    })
  }, [enabled, src, rootRef])

  useEffect(() => {
    if (!enabled) {
      setHasFrames(false)
      return
    }
    const el = videoRef.current
    if (!el) return
    const onReady = () => setHasFrames(true)
    const onEmpty = () => setHasFrames(false)
    el.addEventListener('playing', onReady)
    el.addEventListener('emptied', onEmpty)
    el.addEventListener('error', onEmpty)
    if (!el.paused && el.readyState >= 3) onReady()
    return () => {
      el.removeEventListener('playing', onReady)
      el.removeEventListener('emptied', onEmpty)
      el.removeEventListener('error', onEmpty)
    }
  }, [enabled, src])

  return { videoRef, hasFrames }
}
