import { bearing, distanceMeters, type Point } from './geo'
import type { TourStop } from '../data/spots'

export interface PredictedStop {
  stop: TourStop
  /** 0..1, higher = more likely to be the next stop the user is heading for. */
  confidence: number
  distanceMeters: number
  bearingDegrees: number
  /** Why this stop was picked, in plain words for the UI. */
  reason: string
}

/**
 * Predict the next stop from the user's GPS trajectory and the route order.
 *
 * Scoring is deliberately transparent and testable (see predict.test notes in
 * docs/VERIFICATION.md):
 * - route order first: the first unvisited stop in route order is the base
 *   candidate, so prediction never jumps ahead of the route;
 * - distance: nearer unvisited stops score higher;
 * - heading: if the device reports a course, stops roughly in that direction
 *   score higher; without a heading this term is skipped, never invented.
 * - a stop already visited is never predicted.
 * Returns null when there is no location, no unvisited stop, or no route.
 */
export function predictNextStop(
  location: Point | null,
  routeStops: TourStop[],
  visitedIds: string[],
): PredictedStop | null {
  if (!location || routeStops.length === 0) return null
  const unvisited = routeStops.filter((stop) => !visitedIds.includes(stop.id))
  if (!unvisited.length) return null
  const firstUnvisited = unvisited[0]
  const scored = unvisited.map((stop) => {
    const distance = distanceMeters(location, stop)
    const orderIndex = routeStops.findIndex((s) => s.id === stop.id)
    // Route order dominates: the next stop in order starts at 0.55.
    const orderScore = stop.id === firstUnvisited.id ? 0.55 : Math.max(0, 0.35 - 0.08 * orderIndex)
    // Distance: full marks inside the stop radius, fading to 0 at 2 km.
    const distanceScore = distance <= stop.radius ? 0.3 : Math.max(0, 0.3 * (1 - distance / 2000))
    // Heading: only when the device actually reports one.
    let headingScore = 0
    let headingAligned = false
    if (location.heading !== undefined && Number.isFinite(location.heading)) {
      const toStop = bearing(location, stop)
      const diff = Math.abs(((toStop - location.heading + 540) % 360) - 180)
      headingAligned = diff <= 45
      headingScore = headingAligned ? 0.15 : 0
    }
    return { stop, confidence: orderScore + distanceScore + headingScore, distance, orderIndex, headingAligned }
  })
  scored.sort((a, b) => b.confidence - a.confidence || a.orderIndex - b.orderIndex)
  const best = scored[0]
  const reasons: string[] = []
  if (best.stop.id === firstUnvisited.id) reasons.push('路线上的下一站')
  else reasons.push('路线顺序靠前')
  if (best.distance <= best.stop.radius) reasons.push('已在到站范围内')
  else if (best.distance < 500) reasons.push(`距你约 ${Math.round(best.distance)} 米`)
  if (best.headingAligned) reasons.push('正朝着它的方向走')
  return {
    stop: best.stop,
    confidence: Math.min(1, Math.round(best.confidence * 100) / 100),
    distanceMeters: best.distance,
    bearingDegrees: bearing(location, best.stop),
    reason: reasons.join(' · '),
  }
}
