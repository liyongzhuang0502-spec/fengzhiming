/* eslint-disable @typescript-eslint/no-explicit-any */
import AMapLoader from '@amap/amap-jsapi-loader'
import type { Point } from './geo'

export interface MapConfig { jsapiKey: string; securityJsCode: string; webServiceKey: string; serviceHost?: string }
export interface Poi {
  id: string
  name: string
  address?: string | string[]
  location?: string
  pname?: string
  cityname?: string
  adname?: string
  type?: string
  tel?: string | string[]
}
export interface PlaceSearchOptions { radius?: number; types?: string; offset?: number }
const STORAGE_KEY = 'fengwuzhi.map.keys'

declare global {
  interface Window {
    __FWZ_CONFIG__?: Partial<MapConfig>
    _AMapSecurityConfig?: { securityJsCode: string }
    AMap?: any
  }
}

export function getMapConfig(): MapConfig {
  let local: Partial<MapConfig> = {}
  try { local = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } catch { /* ignore malformed local data */ }
  const platform = window.__FWZ_CONFIG__ || {}
  const merged = { ...platform, ...Object.fromEntries(Object.entries(local).filter(([, v]) => Boolean(v))) }
  return { jsapiKey: '', securityJsCode: '', webServiceKey: '', ...merged } as MapConfig
}
export const hasLocalKeys = () => Boolean(localStorage.getItem(STORAGE_KEY))
export const saveLocalKeys = (config: MapConfig) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ jsapiKey: config.jsapiKey, securityJsCode: config.securityJsCode, webServiceKey: config.webServiceKey }))
export const clearLocalKeys = () => localStorage.removeItem(STORAGE_KEY)

let loaderPromise: Promise<any> | null = null
export function loadAMap() {
  const config = getMapConfig()
  if (!config.jsapiKey || !config.securityJsCode) return Promise.reject(new Error('地图底图需要本机 Key，请先到地图设置中填写；在此之前先看站点示意图。'))
  if (!loaderPromise) {
    window._AMapSecurityConfig = { securityJsCode: config.securityJsCode }
    loaderPromise = AMapLoader.load({ key: config.jsapiKey, version: '2.0', plugins: ['AMap.Marker', 'AMap.Polyline', 'AMap.Circle', 'AMap.Walking'] }).catch((error) => { loaderPromise = null; throw error })
  }
  return loaderPromise
}

export async function placeSearch(kind: 'text' | 'around', value: string | Point, options: PlaceSearchOptions = {}): Promise<Poi[]> {
  const config = getMapConfig()
  if (!config.webServiceKey && !config.serviceHost) throw new Error('在线搜索需要本机 Key，请先到地图设置中填写。')
  const params = new URLSearchParams({ key: config.webServiceKey, output: 'json', extensions: 'base', offset: String(options.offset || (kind === 'text' ? 20 : 25)) })
  const path = `/v3/place/${kind}`
  if (kind === 'text') {
    params.set('keywords', String(value))
    params.set('city', '全国')
    params.set('citylimit', 'false')
    params.set('types', options.types || '110000')
  } else {
    const p = value as Point
    params.set('location', `${p.longitude},${p.latitude}`)
    params.set('radius', String(options.radius || 5000))
    params.set('types', options.types || '110000')
  }
  const base = config.serviceHost ? config.serviceHost.replace(/\/$/, '') : 'https://restapi.amap.com'
  const response = await fetch(`${base}${path}?${params}`)
  if (!response.ok) throw new Error('搜索服务暂时不可用，请稍后再试。')
  const data = await response.json()
  if (data.status !== '1') throw new Error(data.info || '没有找到相关地点，请换个关键词。')
  return data.pois || []
}
