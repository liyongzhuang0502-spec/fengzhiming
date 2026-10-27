export interface Point {
  latitude: number
  longitude: number
  /** GPS accuracy in metres, when supplied by the device. */
  accuracy?: number
  /** Course over ground in degrees, when supplied by the device. */
  heading?: number
}

export function distanceMeters(a: Point, b: Point) {
  const rad = (n: number) => n * Math.PI / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const lat1 = rad(a.latitude)
  const lat2 = rad(b.latitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function formatDistance(meters?: number) {
  if (meters === undefined || Number.isNaN(meters)) return '待定位'
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} 米`
  return `${(meters / 1000).toFixed(meters > 10000 ? 0 : 1)} 公里`
}

export function bearing(a: Point, b: Point) {
  const rad = (n: number) => n * Math.PI / 180
  const y = Math.sin(rad(b.longitude - a.longitude)) * Math.cos(rad(b.latitude))
  const x = Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) - Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(rad(b.longitude - a.longitude))
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

export function directionLabel(deg: number) {
  return ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(deg / 45) % 8]
}

// WGS-84 → GCJ-02。境外坐标不转换。
const pi = Math.PI
const a = 6378245.0
const ee = 0.006693421622965943
const outOfChina = (p: Point) => p.longitude < 72.004 || p.longitude > 137.8347 || p.latitude < 0.8293 || p.latitude > 55.8271
function transformLat(x: number, y: number) {
  let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += (20 * Math.sin(6 * x * pi) + 20 * Math.sin(2 * x * pi)) * 2 / 3
  ret += (20 * Math.sin(y * pi) + 40 * Math.sin(y / 3 * pi)) * 2 / 3
  ret += (160 * Math.sin(y / 12 * pi) + 320 * Math.sin(y * pi / 30)) * 2 / 3
  return ret
}
function transformLon(x: number, y: number) {
  let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += (20 * Math.sin(6 * x * pi) + 20 * Math.sin(2 * x * pi)) * 2 / 3
  ret += (20 * Math.sin(x * pi) + 40 * Math.sin(x / 3 * pi)) * 2 / 3
  ret += (150 * Math.sin(x / 12 * pi) + 300 * Math.sin(x / 30 * pi)) * 2 / 3
  return ret
}
export function wgs84ToGcj02(p: Point): Point {
  if (outOfChina(p)) return p
  let dLat = transformLat(p.longitude - 105, p.latitude - 35)
  let dLon = transformLon(p.longitude - 105, p.latitude - 35)
  const radLat = p.latitude / 180 * pi
  let magic = Math.sin(radLat)
  magic = 1 - ee * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180) / ((a * (1 - ee)) / (magic * sqrtMagic) * pi)
  dLon = (dLon * 180) / (a / sqrtMagic * Math.cos(radLat) * pi)
  return { ...p, latitude: p.latitude + dLat, longitude: p.longitude + dLon }
}

export async function locate(): Promise<Point> {
  const capsule = (window as unknown as { capsule?: { getLocation?: () => Promise<Point> } }).capsule
  if (capsule?.getLocation) return capsule.getLocation()
  if (!navigator.geolocation) throw new Error('这台设备不支持定位，请使用「我在现场」手动校准。')
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        heading: pos.coords.heading === null ? undefined : pos.coords.heading,
      }),
      () => reject(new Error('暂时拿不到位置。请允许定位，或点「我在现场」手动校准。')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  })
}

export async function requestOrientationPermission() {
  if (typeof DeviceOrientationEvent === 'undefined') return false
  const Orientation = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }
  if (typeof Orientation?.requestPermission === 'function') {
    try { return await Orientation.requestPermission() === 'granted' } catch { return false }
  }
  return true
}

export function headingFromOrientation(event: DeviceOrientationEvent): number | null {
  const iosEvent = event as DeviceOrientationEvent & { webkitCompassHeading?: number }
  if (Number.isFinite(iosEvent.webkitCompassHeading)) return iosEvent.webkitCompassHeading!
  if (event.alpha === null || !Number.isFinite(event.alpha)) return null
  return (360 - event.alpha) % 360
}
