import { useEffect, useMemo, useRef, useState } from 'react'
import type { TourStop } from '../data/spots'
import { distanceMeters, type Point } from '../lib/geo'
import { resolveNavigationProgress, type NavigationProgress } from '../lib/navigation'
import { planWalkingLeg } from '../lib/walking'

export interface GuidanceState {
  path: Point[]
  steps: import('../lib/walking').WalkingStep[]
  distance: number
  duration: number
  instruction?: string
  message: string
  loading: boolean
  progress: NavigationProgress | null
}

type RouteState = Omit<GuidanceState, 'progress'>
const empty: RouteState = { path: [], steps: [], distance: 0, duration: 0, message: '等待当前位置', loading: false }

export function useGuidanceRoute(location: Point | null, target: TourStop | undefined, active: boolean) {
  const [state, setState] = useState<RouteState>(empty)
  const lastPlanned = useRef<{ point: Point; targetId: string; time: number } | null>(null)
  const progress = useMemo(() => location && state.path.length > 1 ? resolveNavigationProgress(state, location) : null, [state, location])
  const rerouteRecommended = Boolean(progress?.rerouteRecommended)

  useEffect(() => {
    let cancelled = false
    if (!active || !location || !target) {
      const resetTimer = window.setTimeout(() => { if (!cancelled) setState(empty) }, 0)
      return () => { cancelled = true; window.clearTimeout(resetTimer) }
    }
    const previous = lastPlanned.current
    const sameTarget = previous?.targetId === target.id
    const moved = previous ? distanceMeters(previous.point, location) : Infinity
    const shouldReroute = Boolean(sameTarget && rerouteRecommended && previous && Date.now() - previous.time > 8000)
    if (sameTarget && moved < 35 && !shouldReroute) return () => { cancelled = true }
    const timer = window.setTimeout(() => {
      setState((current) => ({
        ...(sameTarget ? current : empty),
        loading: true,
        message: shouldReroute ? '检测到偏航，正在按当前位置重新规划' : '正在规划到下一站的步行道路',
      }))
      planWalkingLeg(location, target).then((route) => {
        if (cancelled) return
        lastPlanned.current = { point: location, targetId: target.id, time: Date.now() }
        setState({ ...route, loading: false, message: shouldReroute ? '已按当前位置重新规划' : '步行导航中' })
      }).catch(() => {
        if (cancelled) return
        lastPlanned.current = { point: location, targetId: target.id, time: Date.now() }
        setState({ ...empty, loading: false, message: '这一段步行道路暂未拿到 · 不会用直线代替' })
      })
    }, 500)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [active, location, target, rerouteRecommended])

  return { ...state, progress }
}
