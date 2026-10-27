import { useEffect, useState } from 'react'
import type { TourStop } from '../data/spots'
import { planWalkingRoute, type WalkingRoute } from '../lib/walking'

const emptyRoute = (stops: TourStop[]): WalkingRoute => ({
  path: [],
  distance: 0,
  duration: 0,
  plannedLegs: 0,
  totalLegs: Math.max(0, stops.length - 1),
  message: '正在等待步行道路…',
})

export function useWalkingRoute(stops: TourStop[]) {
  const signature = stops.map((stop) => `${stop.id}:${stop.longitude},${stop.latitude}`).join('|')
  const [route, setRoute] = useState<WalkingRoute>(() => emptyRoute(stops))
  const [loading, setLoading] = useState(stops.length > 1)
  useEffect(() => {
    let active = true
    setRoute(emptyRoute(stops))
    setLoading(stops.length > 1)
    planWalkingRoute(stops).then((result) => {
      if (active) { setRoute(result); setLoading(false) }
    }).catch(() => {
      if (active) { setRoute({ ...emptyRoute(stops), message: '步行道路暂不可用 · 仅显示站点位置，不会用直线代替' }); setLoading(false) }
    })
    return () => { active = false }
    // signature captures both route selection and coordinate corrections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])
  return { route, loading }
}
