// 到站进度：按 景区+路线 隔离，只存本机。
import Taro from '@tarojs/taro'

const key = (spotId: string, routeId: string) => `fengwuzhi.progress.${spotId}.${routeId}`

export function loadVisited(spotId: string, routeId: string): string[] {
  try {
    const value = Taro.getStorageSync(key(spotId, routeId))
    return Array.isArray(value) ? value : JSON.parse(value || '[]')
  } catch {
    return []
  }
}

export function saveVisited(spotId: string, routeId: string, visited: string[]) {
  Taro.setStorageSync(key(spotId, routeId), visited)
}

export function clearVisited(spotId: string, routeId: string) {
  Taro.removeStorageSync(key(spotId, routeId))
}
