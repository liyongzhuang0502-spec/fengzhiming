import type { TourStop } from '../data/spots'
import { getMapConfig, loadAMap } from './amap'
import type { Point } from './geo'

export interface WalkingStep {
  /** Road geometry for this maneuver, returned by AMap. */
  path: Point[]
  instruction: string
  distance: number
  duration: number
  road?: string
  orientation?: string
  action?: string
  assistantAction?: string
}

export interface WalkingLeg {
  /** Only road geometry returned by AMap. Never a point-to-point fallback. */
  path: Point[]
  steps: WalkingStep[]
  distance: number
  duration: number
  instruction?: string
}

export interface WalkingRoute {
  /** Only road geometry returned by AMap. Never a point-to-point fallback. */
  path: Point[]
  distance: number
  duration: number
  plannedLegs: number
  totalLegs: number
  message: string
}

interface ServiceStep {
  polyline?: string
  instruction?: string
  distance?: string
  duration?: string
  road?: string | string[]
  orientation?: string | string[]
  action?: string | string[]
  assistant_action?: string | string[]
}

interface WalkingResponse {
  status?: string
  info?: string
  route?: { paths?: Array<{ distance?: string; duration?: string; steps?: ServiceStep[] }> }
}

interface JsApiPoint {
  lng?: number | string
  lat?: number | string
  longitude?: number | string
  latitude?: number | string
}

interface JsApiWalkingResult {
  routes?: Array<{
    distance?: number | string
    time?: number | string
    steps?: Array<{
      path?: JsApiPoint[]
      instruction?: string
      distance?: number | string
      time?: number | string
      road?: string
      orientation?: string
      action?: string
      assistant_action?: string
    }>
  }>
}

const text = (value?: string | string[]) => Array.isArray(value) ? value.join('') : value || undefined
const samePoint = (a: Point, b: Point) => Math.abs(a.longitude - b.longitude) < 1e-8 && Math.abs(a.latitude - b.latitude) < 1e-8

function joinSteps(steps: WalkingStep[]) {
  const path: Point[] = []
  steps.forEach((step) => step.path.forEach((point) => {
    if (!path.length || !samePoint(path[path.length - 1], point)) path.push(point)
  }))
  return path
}

function parsePath(polyline = ''): Point[] {
  return polyline.split(';').map((pair) => {
    const [longitude, latitude] = pair.split(',').map(Number)
    return { longitude, latitude }
  }).filter((point) => Number.isFinite(point.longitude) && Number.isFinite(point.latitude))
}

async function walkingLegByService(from: Point, to: Point): Promise<WalkingLeg> {
  const config = getMapConfig()
  const params = new URLSearchParams({
    key: config.webServiceKey,
    origin: `${from.longitude},${from.latitude}`,
    destination: `${to.longitude},${to.latitude}`,
    output: 'json',
    show_fields: 'polyline,cost',
  })
  const base = config.serviceHost ? config.serviceHost.replace(/\/$/, '') : 'https://restapi.amap.com'
  const response = await fetch(`${base}/v5/direction/walking?${params}`)
  if (!response.ok) throw new Error('步行规划服务暂时不可用')
  const data = await response.json() as WalkingResponse
  if (data.status !== '1') throw new Error(data.info || '未获得步行道路')
  const leg = data.route?.paths?.[0]
  const steps = (leg?.steps || []).map((step): WalkingStep => ({
    path: parsePath(step.polyline),
    instruction: step.instruction || '沿步行道路前行',
    distance: Number(step.distance || 0),
    duration: Number(step.duration || 0),
    road: text(step.road),
    orientation: text(step.orientation),
    action: text(step.action),
    assistantAction: text(step.assistant_action),
  })).filter((step) => step.path.length >= 2)
  const path = joinSteps(steps)
  if (path.length < 2 || !steps.length) throw new Error('这一站之间暂无步行道路数据')
  return {
    path,
    steps,
    distance: Number(leg?.distance || 0),
    duration: Number(leg?.duration || 0),
    instruction: steps[0]?.instruction,
  }
}

async function walkingLegByJsApi(from: Point, to: Point): Promise<WalkingLeg> {
  const AMap = await loadAMap()
  return new Promise<WalkingLeg>((resolve, reject) => {
    const walking = new AMap.Walking({})
    const timer = window.setTimeout(() => reject(new Error('步行规划响应超时')), 12000)
    walking.search([from.longitude, from.latitude], [to.longitude, to.latitude], (status: string, result: JsApiWalkingResult) => {
      window.clearTimeout(timer)
      if (status !== 'complete') { reject(new Error('未获得这段步行道路')); return }
      const leg = result?.routes?.[0]
      const steps = (leg?.steps || []).map((step): WalkingStep => ({
        path: (step.path || []).map((point) => ({
          longitude: Number(point.lng ?? point.longitude),
          latitude: Number(point.lat ?? point.latitude),
        })).filter((point) => Number.isFinite(point.longitude) && Number.isFinite(point.latitude)),
        instruction: step.instruction || '沿步行道路前行',
        distance: Number(step.distance || 0),
        duration: Number(step.time || 0),
        road: step.road,
        orientation: step.orientation,
        action: step.action,
        assistantAction: step.assistant_action,
      })).filter((step) => step.path.length >= 2)
      const path = joinSteps(steps)
      if (!leg || path.length < 2 || !steps.length) { reject(new Error('步行道路数据不完整')); return }
      resolve({
        path,
        steps,
        distance: Number(leg.distance || 0),
        duration: Number(leg.time || 0),
        instruction: steps[0]?.instruction,
      })
    })
  })
}

export async function planWalkingLeg(from: Point, to: Point): Promise<WalkingLeg> {
  const config = getMapConfig()
  if (config.webServiceKey || config.serviceHost) {
    try { return await walkingLegByService(from, to) } catch { /* try the JS API below */ }
  }
  return walkingLegByJsApi(from, to)
}

export async function planWalkingRoute(stops: TourStop[]): Promise<WalkingRoute> {
  const empty = (message: string, plannedLegs = 0): WalkingRoute => ({ path: [], distance: 0, duration: 0, plannedLegs, totalLegs: Math.max(0, stops.length - 1), message })
  if (stops.length < 2) return empty('只有一个站点，无需规划步行道路')
  const config = getMapConfig()
  if (!config.webServiceKey && !config.serviceHost && (!config.jsapiKey || !config.securityJsCode)) {
    return empty('步行道路暂未开启 · 仅显示站点位置，不会用直线代替道路')
  }
  const settled = await Promise.allSettled(stops.slice(0, -1).map((stop, index) => planWalkingLeg(stop, stops[index + 1])))
  const legs = settled.filter((result): result is PromiseFulfilledResult<WalkingLeg> => result.status === 'fulfilled').map((result) => result.value)
  const complete = legs.length === stops.length - 1
  if (!complete) return empty('部分步行道路暂未拿到数据，请以现场开放道路为准；这里不会用直线代替', legs.length)
  const path = legs.flatMap((leg, index) => index ? leg.path.slice(1) : leg.path)
  return {
    path,
    distance: legs.reduce((sum, leg) => sum + leg.distance, 0),
    duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
    plannedLegs: legs.length,
    totalLegs: stops.length - 1,
    message: '已按步行道路规划',
  }
}
