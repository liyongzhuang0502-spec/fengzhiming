import { spots } from '../data/spots'
import type { Spot } from '../data/spots'
import { getCachedDynamicSpot, resolveDynamicSpot } from './dynamicSpot'

export async function resolveSpot(id: string): Promise<Spot> {
  const builtin = spots.find((spot) => spot.id === id)
  if (builtin) return builtin
  if (id.startsWith('dynamic-')) {
    const poiId = id.replace(/^dynamic-/, '')
    const cached = getCachedDynamicSpot(poiId)
    if (cached) return cached
    return resolveDynamicSpot(poiId)
  }
  throw new Error('没有找到对应景区。')
}
