// 步行道路规划：只使用腾讯返回的道路几何，绝不生成点位直线兜底。
import type { TourStop } from '../data/spots'
import type { Point } from './geo'
import { hasMapKey, walkingDirection } from './qqmap'

export interface WalkingPlan {
  path: Point[]
  distance: number
  duration: number
  complete: boolean
  message: string
}

export async function planWalking(stops: TourStop[]): Promise<WalkingPlan> {
  if (stops.length < 2) {
    return { path: [], distance: 0, duration: 0, complete: true, message: '只有一个站点，无需规划步行道路' }
  }
  if (!hasMapKey()) {
    return { path: [], distance: 0, duration: 0, complete: false, message: '填写腾讯位置服务 Key 后，按真实步行道路展示路线' }
  }
  const settled = await Promise.allSettled(stops.slice(0, -1).map((stop, index) => walkingDirection(stop, stops[index + 1])))
  const legs = settled
    .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof walkingDirection>>> => result.status === 'fulfilled')
    .map((result) => result.value)
  if (legs.length !== stops.length - 1) {
    return { path: [], distance: 0, duration: 0, complete: false, message: '部分步行道路暂未拿到数据，请以现场开放道路为准；这里不会用直线代替' }
  }
  return {
    path: legs.flatMap((leg, index) => (index ? leg.path.slice(1) : leg.path)),
    distance: legs.reduce((sum, leg) => sum + leg.distance, 0),
    duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
    complete: true,
    message: '已按步行道路规划',
  }
}
