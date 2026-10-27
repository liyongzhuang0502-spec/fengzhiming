import { useEffect, useState } from 'react'
import { getSpot, type Spot } from '../data/spots'
import { resolveDynamicSpot } from '../lib/dynamicSpot'

export function useSpot(id?: string) {
  const builtIn = getSpot(id)
  const [result, setResult] = useState<{ id: string; spot: Spot | null; error: string } | null>(null)
  useEffect(() => {
    let active = true
    if (!id?.startsWith('dynamic-')) return () => { active = false }
    resolveDynamicSpot(id.slice(8)).then((spot) => {
      if (active) setResult({ id, spot, error: '' })
    }).catch((reason) => {
      if (active) setResult({ id, spot: null, error: reason.message || '这处景区的路线暂时打不开' })
    })
    return () => { active = false }
  }, [id])
  if (builtIn) return { spot: builtIn, loading: false, error: '' }
  if (id?.startsWith('dynamic-')) {
    if (result?.id !== id) return { spot: null, loading: true, error: '' }
    return { spot: result.spot, loading: false, error: result.error }
  }
  return { spot: null, loading: false, error: '没有找到对应景区。' }
}
