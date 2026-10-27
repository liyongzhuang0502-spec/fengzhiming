// 腾讯位置服务接入：Key 只存本机（小程序本地存储），不上传、不进代码、不打日志。
import Taro from '@tarojs/taro'
import { wgs84ToGcj02, type Point } from './geo'
import { storageGet, storageRemove, storageSet } from './storage'

export interface Poi {
  id: string
  name: string
  address: string
  city: string
  district: string
  tel: string
  /** "lng,lat"，与高德坐标系一致（GCJ-02） */
  location?: string
}

export interface WalkingResult {
  /** 仅使用腾讯返回的道路几何，绝不生成点位直线兜底 */
  path: Point[]
  distance: number
  duration: number
}

const KEY_STORAGE = 'fengwuzhi.qqmap.key'
const BASE = 'https://apis.map.qq.com/ws'

export const getMapKey = (): string => storageGet(KEY_STORAGE)
export const hasMapKey = (): boolean => Boolean(getMapKey())
export const saveMapKey = (key: string) => storageSet(KEY_STORAGE, key.trim())
export const clearMapKey = () => storageRemove(KEY_STORAGE)

interface TencentResponse {
  status: number
  message: string
  data?: unknown
  result?: unknown
}

function request(path: string, params: Record<string, string>): Promise<TencentResponse> {
  const key = getMapKey()
  if (!key) {
    return Promise.reject(new Error('在线搜索需要本机 Key，请先到「地图与搜索」中填写腾讯位置服务 Key。'))
  }
  return new Promise((resolve, reject) => {
    Taro.request({
      url: `${BASE}${path}`,
      data: { ...params, key },
      timeout: 12000,
      success: (res) => {
        const data = res.data as TencentResponse
        if (data?.status === 0) resolve(data)
        else if (data?.status === 110 || data?.status === 121) reject(new Error('Key 校验未通过，请检查腾讯位置服务 Key。'))
        else reject(new Error('搜索服务暂时不可用，请稍后再试。'))
      },
      fail: () => reject(new Error('网络暂时不可用，请稍后再试。')),
    })
  })
}

interface TencentPoi {
  id?: string
  title?: string
  address?: string
  tel?: string
  location?: { lat: number; lng: number }
  ad_info?: { city?: string; district?: string }
}

const toPoi = (item: TencentPoi): Poi => ({
  id: item.id || `${item.location?.lng},${item.location?.lat}`,
  name: item.title || '',
  address: item.address || '',
  city: item.ad_info?.city || '',
  district: item.ad_info?.district || '',
  tel: item.tel || '',
  location: item.location ? `${item.location.lng},${item.location.lat}` : undefined,
})

export async function placeTextSearch(keyword: string): Promise<Poi[]> {
  const data = await request('/place/v1/search', {
    keyword,
    boundary: 'region(全国,0)',
    filter: 'category=旅游景点',
    page_size: '20',
    page_index: '1',
  })
  return ((data.data as TencentPoi[]) || []).map(toPoi).filter((poi) => poi.name)
}

export async function placeSearchAny(keyword: string): Promise<Poi[]> {
  const data = await request('/place/v1/search', {
    keyword,
    boundary: 'region(全国,0)',
    page_size: '10',
    page_index: '1',
  })
  return ((data.data as TencentPoi[]) || []).map(toPoi).filter((poi) => poi.name)
}

export async function placeNearby(point: Point, keyword = '景区', radius = 5000): Promise<Poi[]> {
  const data = await request('/place/v1/search', {
    keyword,
    boundary: `nearby(${point.latitude},${point.longitude},${radius},1)`,
    page_size: '20',
    page_index: '1',
  })
  return ((data.data as TencentPoi[]) || []).map(toPoi).filter((poi) => poi.name)
}

export async function walkingDirection(from: Point, to: Point): Promise<WalkingResult> {
  const data = await request('/direction/v1/walking/', {
    from: `${from.latitude},${from.longitude}`,
    to: `${to.latitude},${to.longitude}`,
  })
  const routes = (data.result as { routes?: Array<{ distance?: number; duration?: number; polyline?: number[] }> })?.routes || []
  const route = routes[0]
  const polyline = route?.polyline || []
  const path: Point[] = []
  for (let i = 0; i + 1 < polyline.length; i += 2) {
    if (Number.isFinite(polyline[i]) && Number.isFinite(polyline[i + 1])) {
      path.push({ latitude: polyline[i], longitude: polyline[i + 1] })
    }
  }
  if (path.length < 2) throw new Error('这一站之间暂无步行道路数据')
  return { path, distance: Number(route?.distance || 0), duration: Number(route?.duration || 0) }
}

/** 端侧定位：小程序返回 GCJ-02；H5 预览是 WGS-84，比较前先转 GCJ-02。 */
export function locateUser(): Promise<Point> {
  if (process.env.TARO_ENV === 'weapp') {
    return new Promise((resolve, reject) => {
      Taro.getLocation({
        type: 'gcj02',
        isHighAccuracy: true,
        success: (res) => resolve({ latitude: res.latitude, longitude: res.longitude, accuracy: res.accuracy }),
        fail: () => reject(new Error('暂时拿不到位置。请允许定位权限，或先按站点顺序手动随行。')),
      })
    })
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('当前环境不支持定位，可先按站点顺序手动随行。')); return }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(wgs84ToGcj02({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        heading: position.coords.heading,
      })),
      () => reject(new Error('暂时拿不到位置。请允许定位权限，或先按站点顺序手动随行。')),
      { enableHighAccuracy: true, timeout: 12000 },
    )
  })
}
