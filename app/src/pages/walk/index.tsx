import { useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import RouteMap from '../../components/RouteMap'
import type { Spot, TourStop } from '../../data/spots'
import { getSpotRoutes, stopsForRoute } from '../../data/routes'
import { resolveSpot } from '../../lib/spot'
import { bearing, directionLabel, distanceMeters, formatDistance, type Point } from '../../lib/geo'
import { locateUser } from '../../lib/qqmap'
import { planWalking, type WalkingPlan } from '../../lib/walking'
import { hasRecording, playStop, playingStopId, stopAudio } from '../../lib/narration'
import { clearVisited, loadVisited, saveVisited } from '../../lib/progress'

export default function WalkPage() {
  const router = useRouter()
  const spotId = router.params.spot || 'gugong'
  const routeId = router.params.route || 'classic'
  const [spot, setSpot] = useState<Spot | null>(null)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [visited, setVisited] = useState<string[]>([])
  const [location, setLocation] = useState<Point | null>(null)
  const [locationMessage, setLocationMessage] = useState('开启定位后，能看到到下一站的直线距离')
  const [walking, setWalking] = useState<WalkingPlan | null>(null)
  const [mapCaption, setMapCaption] = useState('')
  const [speakingId, setSpeakingId] = useState('')
  const [mainlineActive, setMainlineActive] = useState(false)
  const mainlineRef = useRef(false)
  const visitedRef = useRef<string[]>([])

  useEffect(() => {
    let active = true
    resolveSpot(spotId)
      .then((result) => {
        if (!active) return
        setSpot(result)
        const saved = loadVisited(result.id, routeId)
        setVisited(saved)
        visitedRef.current = saved
        const route = getSpotRoutes(result).find((item) => item.id === routeId) || getSpotRoutes(result)[0]
        const stops = route ? stopsForRoute(result, route) : result.stops
        const firstUnvisited = stops.find((stop) => !saved.includes(stop.id)) || stops[0]
        if (firstUnvisited) setSelectedId(firstUnvisited.id)
      })
      .catch((reason) => { if (active) setError(reason.message || '这处景区的路线暂时打不开') })
    return () => { active = false; stopAudio() }
  }, [spotId, routeId])

  const routes = useMemo(() => (spot ? getSpotRoutes(spot) : []), [spot])
  const route = routes.find((item) => item.id === routeId) || routes[0]
  const stops = useMemo(() => (spot && route ? stopsForRoute(spot, route) : []), [spot, route])
  const signature = stops.map((stop) => `${stop.id}:${stop.longitude},${stop.latitude}`).join('|')

  useEffect(() => {
    if (!stops.length) return
    let active = true
    setWalking(null)
    setMapCaption('正在获取步行道路…')
    planWalking(stops)
      .then((plan) => { if (active) { setWalking(plan); setMapCaption(plan.message) } })
      .catch(() => { if (active) setMapCaption('步行道路暂不可用 · 仅显示站点位置，不会用直线代替') })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  const selected: TourStop | undefined = stops.find((stop) => stop.id === selectedId) || stops[0]
  const next = stops.find((stop) => !visited.includes(stop.id)) || selected
  const done = stops.length > 0 && visited.length === stops.length

  const notify = (title: string) => Taro.showToast({ title, icon: 'none', duration: 2200 })

  const markVisited = (stop: TourStop) => {
    const current = visitedRef.current.includes(stop.id)
      ? visitedRef.current.filter((id) => id !== stop.id)
      : [...visitedRef.current, stop.id]
    visitedRef.current = current
    setVisited(current)
    if (spot && route) saveVisited(spot.id, route.id, current)
  }

  const refreshLocation = () => {
    setLocationMessage('正在获取位置…')
    locateUser()
      .then((point) => { setLocation(point); setLocationMessage('') })
      .catch((reason) => { setLocation(null); setLocationMessage(reason.message || '暂时拿不到位置') })
  }

  const step = (delta: number) => {
    if (!selected) return
    const index = stops.findIndex((stop) => stop.id === selected.id)
    const target = stops[Math.min(stops.length - 1, Math.max(0, index + delta))]
    if (target) { stopAudio(); setSpeakingId(''); setSelectedId(target.id) }
  }

  const playQueue = (queue: TourStop[]) => {
    if (!mainlineRef.current || !queue.length) {
      setMainlineActive(false)
      mainlineRef.current = false
      setSpeakingId('')
      return
    }
    const [head, ...rest] = queue
    setSelectedId(head.id)
    setSpeakingId(head.id)
    const started = playStop(
      head,
      () => {
        if (!mainlineRef.current) return
        const current = visitedRef.current.includes(head.id) ? visitedRef.current : [...visitedRef.current, head.id]
        visitedRef.current = current
        setVisited(current)
        if (spot && route) saveVisited(spot.id, route.id, current)
        if (rest.length) {
          playQueue(rest.filter((stop) => !current.includes(stop.id)))
        } else {
          setMainlineActive(false)
          mainlineRef.current = false
          setSpeakingId('')
          notify('主线已讲完，风物已收进心里')
        }
      },
      (message) => {
        setMainlineActive(false)
        mainlineRef.current = false
        setSpeakingId('')
        notify(message)
      },
    )
    if (!started) return
  }

  const toggleMainline = () => {
    if (mainlineRef.current) {
      mainlineRef.current = false
      setMainlineActive(false)
      stopAudio()
      setSpeakingId('')
      return
    }
    const queue = done ? stops : stops.filter((stop) => !visitedRef.current.includes(stop.id))
    if (!queue.length) return
    if (!queue.some(hasRecording)) {
      notify('这条路线暂无预录讲解，请先阅读文字。')
      return
    }
    mainlineRef.current = true
    setMainlineActive(true)
    playQueue(queue)
  }

  const playSelected = () => {
    if (playingStopId() === selected?.id) {
      stopAudio()
      setSpeakingId('')
      return
    }
    mainlineRef.current = false
    setMainlineActive(false)
    if (!selected) return
    setSpeakingId(selected.id)
    playStop(selected, () => setSpeakingId(''), (message) => { setSpeakingId(''); notify(message) })
  }

  if (error) {
    return (
      <View className='page state-page'>
        <Text className='state-title'>这处路线暂时打不开</Text>
        <Text className='state-sub'>{error}</Text>
        <View className='primary-button plain' onClick={() => Taro.navigateBack()}><Text>返回</Text></View>
      </View>
    )
  }
  if (!spot || !route || !selected) {
    return (
      <View className='page state-page'>
        <Text className='state-title'>正在准备随行路线</Text>
        <Text className='state-sub'>安排好站点、进度与地图。</Text>
      </View>
    )
  }

  const progress = Math.round(visited.length / stops.length * 100)
  const distance = location && next ? distanceMeters(location, next) : undefined
  const heading = location && next ? bearing(location, next) : 0

  return (
    <View className='page walk-page'>
      <View className='walk-route-picker'>
        <Text className='walk-route-label'>当前路线</Text>
        <View className='walk-route-options'>
          {routes.map((item) => (
            <View
              key={item.id}
              className={`walk-route-chip ${item.id === route.id ? 'active' : ''}`}
              onClick={() => Taro.redirectTo({ url: `/pages/walk/index?spot=${spot.id}&route=${item.id}` })}
            >
              <Text>{item.name} · {item.stopIds.length} 站</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='walk-status'>
        <View className='walk-status-copy'>
          <Text className='walk-status-label'>{done ? '这一程走完了' : '下一站'}</Text>
          <Text className='walk-status-name'>{done ? '风物已收进心里' : next?.name}</Text>
          <Text className='walk-status-sub'>
            {location
              ? done ? '可以回头慢慢补看喜欢的地方' : `向${directionLabel(heading)}走 · 直线 ${formatDistance(distance)}`
              : locationMessage}
          </Text>
        </View>
        <View className='walk-locate' onClick={refreshLocation}><Text>◎</Text></View>
      </View>

      <RouteMap
        stops={stops}
        path={walking?.path || []}
        activeStopId={selected.id}
        visited={visited}
        userLocation={location}
        onSelect={(stopId) => { stopAudio(); setSpeakingId(''); setSelectedId(stopId) }}
        caption={mapCaption}
      />

      <View className='story-card'>
        <View className='story-head'>
          <Text className='story-index'>第 {String(stops.findIndex((stop) => stop.id === selected.id) + 1).padStart(2, '0')} 站 / {stops.length}</Text>
          {visited.includes(selected.id) && <Text className='story-stamp'>已到</Text>}
        </View>
        <Text className='story-name'>{selected.name}</Text>
        <Text className='story-subtitle'>{selected.subtitle}</Text>
        <Text className='story-text'>{selected.story}</Text>
        <View className='story-look'>
          <Text className='story-look-title'>此时，抬头看</Text>
          <Text className='story-look-text'>{selected.look}</Text>
        </View>
        <View className='story-actions'>
          <View className={`story-button arrival ${visited.includes(selected.id) ? 'done' : ''}`} onClick={() => markVisited(selected)}>
            <Text>{visited.includes(selected.id) ? '已在现场' : '我在现场'}</Text>
          </View>
          <View className='story-button' onClick={playSelected}>
            <Text>{speakingId === selected.id ? '停止' : '听讲解'}</Text>
          </View>
        </View>
        <View className='story-meta'>
          <Text className='story-stay'>建议停留 {selected.stay}</Text>
          <View className='story-nav'>
            <Text className={`story-nav-item ${stops[0]?.id === selected.id ? 'disabled' : ''}`} onClick={() => step(-1)}>上一站</Text>
            <Text className={`story-nav-item ${stops[stops.length - 1]?.id === selected.id ? 'disabled' : ''}`} onClick={() => step(1)}>下一站</Text>
          </View>
        </View>
      </View>

      <View className='walk-progress'>
        <View className='walk-progress-head'>
          <Text className='walk-progress-title'>{route.name}</Text>
          <Text className='walk-progress-value'>已到 {visited.length} / {stops.length} · {progress}%</Text>
        </View>
        <View className='walk-segments'>
          {stops.map((stop) => <View key={stop.id} className={`walk-segment ${visited.includes(stop.id) ? 'done' : ''}`} />)}
        </View>
        <Text className='walk-reset' onClick={() => {
          clearVisited(spot.id, route.id)
          visitedRef.current = []
          setVisited([])
          if (stops[0]) setSelectedId(stops[0].id)
          notify('本路线已重置，从第一站重新出发')
        }}>重置本路线进度</Text>
      </View>

      {done && (
        <View className='journey-complete'>
          <Text className='journey-title'>{stops.length} 站，都走到了。</Text>
          <Text className='journey-sub'>风物不只在照片里，也在你刚刚走过的路上。</Text>
        </View>
      )}

      <View className='dock'>
        <View className='dock-copy'>
          <Text className='dock-sub'>{mainlineActive ? `正在讲述 · ${speakingId ? stops.find((s) => s.id === speakingId)?.name || '' : ''}` : done ? '主线已讲完 · 可重听' : '温暖女声 · 主线讲解'}</Text>
          <Text className='dock-title'>{spot.name} · {route.name}</Text>
        </View>
        <View className={`dock-button ${mainlineActive ? 'pause' : ''}`} onClick={toggleMainline}>
          <Text>{mainlineActive ? '暂停' : done ? '重听主线' : '开始主线'}</Text>
        </View>
      </View>
    </View>
  )
}
