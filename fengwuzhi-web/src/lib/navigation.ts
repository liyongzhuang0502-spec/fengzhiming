import { distanceMeters, type Point } from './geo'
import type { WalkingLeg } from './walking'

export interface NavigationProgress {
  stepIndex: number
  totalSteps: number
  instruction: string
  action: string
  nextInstruction: string
  distanceToNextTurn: number
  remainingDistance: number
  remainingDuration: number
  offRouteDistance: number
  offRoute: boolean
  rerouteRecommended: boolean
  remainingPath: Point[]
  targetPoint: Point
}

interface Candidate {
  point: Point
  distance: number
  stepIndex: number
  segmentIndex: number
}

const pathDistance = (points: Point[]) => points.slice(1).reduce((sum, point, index) => sum + distanceMeters(points[index], point), 0)

function projectOnSegment(point: Point, start: Point, end: Point) {
  const lat0 = (start.latitude + end.latitude) * Math.PI / 360
  const x = (value: Point) => (value.longitude - start.longitude) * 111320 * Math.cos(lat0)
  const y = (value: Point) => (value.latitude - start.latitude) * 110540
  const px = x(point), py = y(point)
  const bx = x(end), by = y(end)
  const length2 = bx * bx + by * by
  const ratio = length2 ? Math.max(0, Math.min(1, (px * bx + py * by) / length2)) : 0
  return {
    longitude: start.longitude + (end.longitude - start.longitude) * ratio,
    latitude: start.latitude + (end.latitude - start.latitude) * ratio,
  }
}

/** Snap the GPS point to AMap's road geometry and derive turn-by-turn progress locally. */
export function resolveNavigationProgress(route: WalkingLeg, location: Point): NavigationProgress | null {
  if (!route.steps.length) return null
  let best: Candidate | null = null
  route.steps.forEach((step, stepIndex) => {
    step.path.slice(1).forEach((end, segmentIndex) => {
      const start = step.path[segmentIndex]
      const point = projectOnSegment(location, start, end)
      const distance = distanceMeters(location, point)
      if (!best || distance < best.distance) best = { point, distance, stepIndex, segmentIndex }
    })
  })
  if (!best) return null
  const nearest = best as Candidate
  const currentStep = route.steps[nearest.stepIndex]
  const remainingPath: Point[] = [nearest.point]
  currentStep.path.slice(nearest.segmentIndex + 1).forEach((point) => remainingPath.push(point))
  route.steps.slice(nearest.stepIndex + 1).forEach((step) => step.path.slice(1).forEach((point) => remainingPath.push(point)))
  const distanceToNextTurn = pathDistance(remainingPath.slice(0, currentStep.path.length - nearest.segmentIndex))
  const remainingDistance = pathDistance(remainingPath)
  const offRouteThreshold = Math.min(80, Math.max(30, (location.accuracy || 0) + 15))
  const rerouteThreshold = Math.min(140, Math.max(60, (location.accuracy || 0) + 30))
  const lastStep = nearest.stepIndex === route.steps.length - 1
  return {
    stepIndex: nearest.stepIndex,
    totalSteps: route.steps.length,
    instruction: currentStep.instruction,
    action: currentStep.action || currentStep.assistantAction || (lastStep ? '到达本站' : '按提示转向'),
    nextInstruction: route.steps[nearest.stepIndex + 1]?.instruction || `到达本站，剩余 ${Math.round(remainingDistance)} 米`,
    distanceToNextTurn,
    remainingDistance,
    remainingDuration: route.distance > 0 ? route.duration * Math.min(1, remainingDistance / route.distance) : 0,
    offRouteDistance: nearest.distance,
    offRoute: nearest.distance > offRouteThreshold,
    rerouteRecommended: nearest.distance > rerouteThreshold,
    remainingPath,
    targetPoint: remainingPath.find((point) => distanceMeters(location, point) > 10) || remainingPath[remainingPath.length - 1],
  }
}
