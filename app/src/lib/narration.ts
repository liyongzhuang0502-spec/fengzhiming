// 预录讲解播放：内置 36 站有温暖女声 MP3；动态景区站点暂无录音时明确降级为文字。
import Taro from '@tarojs/taro'
import { spots } from '../data/spots'
import type { TourStop } from '../data/spots'
import { assetUrl } from './config'

let context: Taro.InnerAudioContext | null = null
let currentId = ''
let onEndCallback: (() => void) | null = null
let onErrorCallback: ((message: string) => void) | null = null

function cleanup() {
  if (context) {
    try { context.stop(); context.destroy() } catch { /* 忽略 */ }
    context = null
  }
  currentId = ''
}

function recordedAudioUrl(stop: TourStop): string | undefined {
  const exists = spots.some((spot) => spot.stops.some((item) => item.id === stop.id))
  if (!exists) return undefined
  return assetUrl(`/audio/narration/${stop.id}.mp3`) || undefined
}

export function hasRecording(stop: TourStop): boolean {
  return Boolean(recordedAudioUrl(stop))
}

export function playStop(stop: TourStop, onEnd?: () => void, onError?: (message: string) => void): boolean {
  cleanup()
  const url = recordedAudioUrl(stop)
  if (!url) {
    onError?.(spots.some((s) => s.stops.some((i) => i.id === stop.id))
      ? '讲解音频需要服务地址，请到「地图与搜索」里填写。'
      : '这一站暂无预录讲解，请先阅读文字。')
    return false
  }
  onEndCallback = onEnd || null
  onErrorCallback = onError || null
  const audio = Taro.createInnerAudioContext()
  context = audio
  currentId = stop.id
  audio.src = url
  audio.onEnded(() => { cleanup(); onEndCallback?.() })
  audio.onError(() => { cleanup(); onErrorCallback?.('预录讲解暂时无法播放，请先阅读文字。') })
  audio.play()
  return true
}

export function stopAudio() {
  cleanup()
}

export function playingStopId(): string {
  return currentId
}
