// 纯计算地理工具：与 Web 版同源，不含 DOM / 小程序 API。
export interface Point {
  longitude: number
  latitude: number
  accuracy?: number
  heading?: number | null
}

const EARTH_RADIUS = 6378137

export function distanceMeters(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const lat1 = a.latitude * rad
  const lat2 = b.latitude * rad
  const deltaLat = (b.latitude - a.latitude) * rad
  const deltaLon = (b.longitude - a.longitude) * rad
  const h = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h))
}

export function formatDistance(meters?: number): string {
  if (meters === undefined || Number.isNaN(meters)) return '待定位'
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} 公里`
  return `${Math.round(meters)} 米`
}

export function bearing(from: Point, to: Point): number {
  const rad = Math.PI / 180
  const lat1 = from.latitude * rad
  const lat2 = to.latitude * rad
  const deltaLon = (to.longitude - from.longitude) * rad
  const y = Math.sin(deltaLon) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon)
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

const DIRECTIONS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']

export function directionLabel(degree: number): string {
  return DIRECTIONS[Math.round(((degree % 360) + 360) % 360 / 45) % 8]
}

// WGS-84 → GCJ-02。境外坐标不转换。小程序原生定位取 gcj02 类型时无需调用；
// H5 预览使用浏览器定位（WGS-84）时才需要先转换再与腾讯地图坐标比较。
const PI = 3.14159265358979324
const AXIS = 6378245.0
const EE = 0.00669342162296594323

function outOfChina(lon: number, lat: number) {
  return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x: number, y: number) {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0
  ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0
  return ret
}

function transformLon(x: number, y: number) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0
  ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0
  return ret
}

export function wgs84ToGcj02(point: Point): Point {
  if (outOfChina(point.longitude, point.latitude)) return { ...point }
  let dLat = transformLat(point.longitude - 105.0, point.latitude - 35.0)
  let dLon = transformLon(point.longitude - 105.0, point.latitude - 35.0)
  const radLat = point.latitude / 180.0 * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / ((AXIS * (1 - EE)) / (magic * sqrtMagic) * PI)
  dLon = (dLon * 180.0) / (AXIS / sqrtMagic * Math.cos(radLat) * PI)
  return { ...point, longitude: point.longitude + dLon, latitude: point.latitude + dLat }
}
