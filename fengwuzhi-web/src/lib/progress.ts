const legacyKey = (spotId: string) => `fengwuzhi.progress.${spotId}`
const key = (spotId: string, routeId: string) => `fengwuzhi.progress.${spotId}.${routeId}`

export function getVisited(spotId: string, routeId = 'classic'): string[] {
  try {
    const saved = localStorage.getItem(key(spotId, routeId))
    if (saved !== null) return JSON.parse(saved)
    return routeId === 'classic' ? JSON.parse(localStorage.getItem(legacyKey(spotId)) || '[]') : []
  } catch { return [] }
}

export function setVisited(spotId: string, stopIds: string[], routeId = 'classic') {
  localStorage.setItem(key(spotId, routeId), JSON.stringify([...new Set(stopIds)]))
}

export function resetVisited(spotId: string, routeId = 'classic') {
  localStorage.removeItem(key(spotId, routeId))
  if (routeId === 'classic') localStorage.removeItem(legacyKey(spotId))
}
