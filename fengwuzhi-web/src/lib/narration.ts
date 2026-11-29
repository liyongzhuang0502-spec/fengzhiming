import { useCallback, useEffect, useRef, useState } from 'react'
import { getStopHook, spots, type TourStop } from '../data/spots'

type CapsuleSpeech = {
  speakText?: (text: string) => void | Promise<void>
  stopSpeech?: () => void | Promise<void>
}

type SpeechMode = 'story' | 'navigation'
type ProgressListener = (progress: number) => void

const capsuleSpeech = () => (window as unknown as { capsule?: CapsuleSpeech }).capsule
let activeAudio: HTMLAudioElement | null = null
let cancelActiveAudio: (() => void) | null = null

class NarrationCancelled extends Error {
  constructor() { super('讲解已停止') }
}

export async function stopNarration() {
  cancelActiveAudio?.()
  cancelActiveAudio = null
  if (activeAudio) {
    activeAudio.pause()
    activeAudio.removeAttribute('src')
    activeAudio.load()
    activeAudio = null
  }
  try { await capsuleSpeech()?.stopSpeech?.() } catch { /* browser fallback may still be active */ }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

function recordedAudioUrl(stop: TourStop) {
  const exists = spots.some((spot) => spot.stops.some((item) => item.id === stop.id))
  return exists ? `${import.meta.env.BASE_URL}audio/narration/${stop.id}.mp3` : undefined
}

async function playRecorded(url: string, onProgress?: ProgressListener) {
  const audio = new Audio(url)
  audio.preload = 'auto'
  activeAudio = audio
  await new Promise<void>((resolve, reject) => {
    let settled = false
    const cleanup = () => {
      audio.onended = null
      audio.onerror = null
      audio.ontimeupdate = null
      cancelActiveAudio = null
    }
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (error) reject(error)
      else { onProgress?.(1); resolve() }
    }
    cancelActiveAudio = () => finish(new NarrationCancelled())
    audio.ontimeupdate = () => {
      if (audio.duration > 0) onProgress?.(audio.currentTime / audio.duration)
    }
    audio.onended = () => finish()
    audio.onerror = () => finish(new Error('预录讲解暂时无法播放'))
    void audio.play().catch(() => finish(new Error('浏览器阻止了音频播放，请再点一次播放。')))
  })
}

async function waitForChineseVoices() {
  if (!('speechSynthesis' in window)) return []
  const existing = window.speechSynthesis.getVoices()
  if (existing.length) return existing
  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const timer = window.setTimeout(() => resolve(window.speechSynthesis.getVoices()), 500)
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      window.clearTimeout(timer)
      resolve(window.speechSynthesis.getVoices())
    }, { once: true })
  })
}

function chooseChineseVoice(voices: SpeechSynthesisVoice[]) {
  const chinese = voices.filter((voice) => /^zh([_-]|$)/i.test(voice.lang) || /中文|普通话|chinese|mandarin/i.test(voice.name))
  const preferred = ['xiaoxiao', 'xiaoyi', 'tingting', 'meijia', 'mei-jia', 'yaoyao', 'google 普通话', 'mandarin', '中文']
  return preferred.map((name) => chinese.find((voice) => voice.name.toLowerCase().includes(name))).find(Boolean)
    || chinese.find((voice) => voice.lang.toLowerCase().startsWith('zh-cn'))
    || chinese[0]
    || null
}

async function speakSystem(text: string, mode: SpeechMode, onProgress?: ProgressListener) {
  const voice = chooseChineseVoice(await waitForChineseVoices())
  await new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'
    if (voice) utterance.voice = voice
    utterance.rate = mode === 'story' ? 0.88 : 0.96
    utterance.pitch = mode === 'story' ? 1.04 : 1
    utterance.volume = 1
    utterance.onboundary = (event) => {
      if (text.length > 0) onProgress?.(Math.min(0.98, event.charIndex / text.length))
    }
    utterance.onend = () => { onProgress?.(1); resolve() }
    utterance.onerror = (event) => reject(event.error === 'canceled' || event.error === 'interrupted' ? new NarrationCancelled() : new Error('语音播报被中断，请点重播再试。'))
    window.speechSynthesis.speak(utterance)
  })
}

export async function speakNarration(text: string, options: { audioUrl?: string; mode?: SpeechMode; onProgress?: ProgressListener } = {}): Promise<void> {
  await stopNarration()
  const mode = options.mode || 'story'
  if (options.audioUrl) {
    try {
      await playRecorded(options.audioUrl, options.onProgress)
      return
    } catch (error) {
      if (error instanceof NarrationCancelled) throw error
    }
  }

  const capsule = capsuleSpeech()
  if (mode === 'navigation' && capsule?.speakText) {
    await capsule.speakText(text)
    options.onProgress?.(1)
    return
  }
  if ('speechSynthesis' in window) {
    await speakSystem(text, mode, options.onProgress)
    return
  }
  if (capsule?.speakText) {
    await capsule.speakText(text)
    options.onProgress?.(1)
    return
  }
  throw new Error('这台设备不支持语音播报，可继续阅读文字。')
}

export function useNarration() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('fengwuzhi.voice.enabled') !== 'false')
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const enabledRef = useRef(enabled)
  const unlockedRef = useRef(false)
  const requestRef = useRef(0)
  useEffect(() => { enabledRef.current = enabled; localStorage.setItem('fengwuzhi.voice.enabled', String(enabled)) }, [enabled])
  useEffect(() => () => { requestRef.current += 1; stopNarration() }, [])

  const runSpeech = useCallback(async (text: string, id: string, automatic: boolean, options: { audioUrl?: string; mode: SpeechMode }) => {
    if (automatic && (!enabledRef.current || !unlockedRef.current)) return false
    const request = ++requestRef.current
    setError(''); setSpeakingId(id); setProgress(options.audioUrl ? 0 : null)
    try {
      await speakNarration(text, {
        ...options,
        onProgress: (value) => { if (request === requestRef.current) setProgress(value) },
      })
      if (request === requestRef.current) { setSpeakingId(null); setProgress(1) }
      return true
    } catch (reason) {
      if (request === requestRef.current) {
        setSpeakingId(null); setProgress(null)
        if (!(reason instanceof NarrationCancelled)) setError((reason as Error).message || '语音暂时不可用')
      }
      return false
    }
  }, [])

  const narrate = useCallback((stop: TourStop, automatic = false) => {
    // Witty hook is part of the spoken script for TTS. Pre-recorded audio
    // plays the original story only; the hook is shown on screen and will be
    // part of the script when recordings are re-made (see stopHooks).
    const hook = getStopHook(stop.id)
    const text = hook ? `${stop.name}。${hook}\n\n${stop.story}\n\n此时，请抬头看。${stop.look}` : `${stop.name}。\n\n${stop.story}\n\n此时，请抬头看。${stop.look}`
    return runSpeech(text, stop.id, automatic, { audioUrl: recordedAudioUrl(stop), mode: 'story' })
  }, [runSpeech])
  const announce = useCallback((text: string) => runSpeech(text, 'navigation', true, { mode: 'navigation' }), [runSpeech])

  const stop = useCallback(() => { requestRef.current += 1; stopNarration(); setSpeakingId(null); setProgress(null) }, [])
  const updateEnabled = useCallback((value: boolean) => {
    enabledRef.current = value
    setEnabled(value)
    if (!value) { requestRef.current += 1; stopNarration(); setSpeakingId(null); setProgress(null) }
  }, [])
  const unlock = useCallback(() => { unlockedRef.current = true; enabledRef.current = true; setEnabled(true) }, [])
  return { enabled, setEnabled: updateEnabled, unlock, speakingId, progress, error, narrate, announce, stop }
}
