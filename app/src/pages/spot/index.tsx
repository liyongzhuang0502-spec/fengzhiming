import { useEffect, useMemo, useState } from 'react'
import { Image, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import RouteMap from '../../components/RouteMap'
import type { Spot } from '../../data/spots'
import { getSpotRoutes, stopsForRoute } from '../../data/routes'
import { resolveSpot } from '../../lib/spot'
import { formatDistance } from '../../lib/geo'
import { planWalking, type WalkingPlan } from '../../lib/walking'
import { assetUrl } from '../../lib/config'

const NUMERALS = ['壹', '贰', '叁']

export default function SpotPage() {
  const router = useRouter()
  const id = router.params.id || 'gugong'
  const [spot, setSpot] = useState<Spot | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [routeId, setRouteId] = useState('')
  const [openStop, setOpenStop] = useState('')
  const [walking, setWalking] = useState<WalkingPlan | null>(null)
  const [mapCaption, setMapCaption] = useState('正在获取步行道路…')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setRouteId('')
    setOpenStop('')
    resolveSpot(id)
      .then((result) => { if (active) setSpot(result) })
      .catch((reason) => { if (active) setError(reason.message || '这处景区的路线暂时打不开') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const routes = useMemo(() => (spot ? getSpotRoutes(spot) : []), [spot])
  const activeRoute = routes.find((item) => item.id === routeId) || routes[0]
  const stops = useMemo(() => (spot && activeRoute ? stopsForRoute(spot, activeRoute) : []), [spot, activeRoute])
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
    // signature 捕获路线选择与坐标修正
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  if (loading) {
    return (
      <View className='page state-page'>
        <Text className='state-title'>正在理顺这一程</Text>
        <Text className='state-sub'>把沿途风景和步行方向安排好，让这一程更好走。</Text>
      </View>
    )
  }
  if (!spot) {
    return (
      <View className='page state-page'>
        <Text className='state-title'>这处路线暂时打不开</Text>
        <Text className='state-sub'>{error}</Text>
        <View className='primary-button plain' onClick={() => Taro.navigateBack()}><Text>返回重新搜索</Text></View>
      </View>
    )
  }

  const totalStay = stops.reduce((sum, stop) => sum + stop.minutes, 0)
  const walkMinutes = walking?.complete && walking.duration > 0 ? Math.ceil(walking.duration / 60) : Math.max(15, stops.length * 8)
  const readingLabels = spot.dynamic ? ['这一程', '怎么逛', '在现场'] : ['来历', '形制', '看什么']
  const startWalk = () => {
    if (!activeRoute) return
    Taro.navigateTo({ url: `/pages/walk/index?spot=${spot.id}&route=${activeRoute.id}` })
  }

  return (
    <View className='page detail-page'>
      <View className='hero'>
        {assetUrl(spot.cover) ? <Image className='hero-image' src={assetUrl(spot.cover)} mode='aspectFill' lazyLoad /> : <View className='hero-image hero-fallback'><Text>{spot.name.slice(0, 1)}</Text></View>}
        <View className='hero-shade' />
        <View className='hero-copy'>
          <Text className='hero-meta'>{spot.city} / {spot.area}</Text>
          <Text className='hero-name'>{spot.name}</Text>
          <Text className='hero-summary'>{spot.summary}</Text>
        </View>
        <View className='hero-badge'><Text>{spot.dynamic ? '随行路线' : '风物精选 · 完整讲解'}</Text></View>
      </View>

      <View className='pill-group'>
        <Text className='pill'>{spot.city}</Text>
        <Text className='pill'>{spot.category}</Text>
        <Text className='pill'>{routes.length} 条路线可选</Text>
      </View>

      <View className='section-title'>
        <Text className='section-title-text'>{spot.dynamic ? '出发前，先看这一程' : '先读这一处'}</Text>
      </View>
      {readingLabels.map((label, index) => (
        <View className='reading-block' key={label}>
          <View className='reading-head'>
            <Text className='reading-numeral'>{NUMERALS[index]}</Text>
            <Text className='reading-label'>{label}</Text>
          </View>
          <Text className='reading-text'>{spot.sections[index]}</Text>
        </View>
      ))}

      <View className='section-title'>
        <Text className='section-title-text'>选一条适合你的路线</Text>
        <Text className='section-title-aside'>约 {(Math.round((totalStay + walkMinutes) / 60 * 10) / 10)} 小时</Text>
      </View>
      <ScrollView scrollX className='route-options' enhanced showScrollbar={false}>
        {routes.map((item, index) => (
          <View
            key={item.id}
            className={`route-option ${activeRoute && item.id === activeRoute.id ? 'active' : ''}`}
            onClick={() => { setRouteId(item.id); setOpenStop('') }}
          >
            <Text className='route-option-index'>路线 {String(index + 1).padStart(2, '0')}</Text>
            <Text className='route-option-name'>{item.name}</Text>
            <Text className='route-option-desc'>{item.description}</Text>
            <Text className='route-option-stops'>{item.stopIds.length} 站</Text>
          </View>
        ))}
      </ScrollView>
      {activeRoute && (
        <View className='route-rationale'>
          <Text className='route-rationale-title'>{activeRoute.name} · {spot.routeNote}</Text>
          <Text className='route-rationale-sub'>
            {mapCaption}{walking && walking.complete && walking.distance > 0 ? ` · 步行规划 ${formatDistance(walking.distance)}` : ''}
          </Text>
        </View>
      )}

      <RouteMap
        stops={stops}
        path={walking?.path || []}
        activeStopId={openStop || stops[0]?.id}
        onSelect={(stopId) => setOpenStop(openStop === stopId ? '' : stopId)}
        caption={mapCaption}
      />

      <View className='stop-list'>
        {stops.map((stop, index) => (
          <View className={`stop-item ${openStop === stop.id ? 'open' : ''}`} key={stop.id}>
            <View className='stop-head' onClick={() => setOpenStop(openStop === stop.id ? '' : stop.id)}>
              <Text className='stop-index'>{String(index + 1).padStart(2, '0')}</Text>
              <View className='stop-copy'>
                <Text className='stop-name'>{stop.name}</Text>
                <Text className='stop-subtitle'>{stop.subtitle}</Text>
              </View>
              <Text className='stop-stay'>{stop.stay}</Text>
            </View>
            {openStop === stop.id && (
              <View className='stop-expand'>
                <Text className='stop-story'>{stop.story}</Text>
                <View className='stop-look'>
                  <Text className='stop-look-title'>抬头看</Text>
                  <Text className='stop-look-text'>{stop.look}</Text>
                </View>
              </View>
            )}
          </View>
        ))}
      </View>

      <View className='notes-grid'>
        <View className='notes-column'>
          <View className='section-title'><Text className='section-title-text'>{spot.dynamic ? '这一程的亮点' : '三个看点'}</Text></View>
          {spot.highlights.map((item, index) => (
            <View className='note-row' key={item}>
              <Text className='note-index'>0{index + 1}</Text>
              <Text className='note-text'>{item}</Text>
            </View>
          ))}
        </View>
        <View className='notes-column green'>
          <View className='section-title'><Text className='section-title-text'>怎么游更好</Text></View>
          {spot.tips.map((item) => (
            <View className='note-row' key={item}>
              <Text className='note-check'>✓</Text>
              <Text className='note-text'>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='section-title'><Text className='section-title-text'>到达</Text></View>
      <View className='arrival'>
        <Text className='arrival-address'>{spot.address}</Text>
        <Text className='arrival-note'>到达后以现场标识为准 · 直线距离不代替导航里程</Text>
        <View className='arrival-meta'>
          <Text className='arrival-meta-item'>建议预留 {Math.ceil((totalStay + walkMinutes) / 60)} 小时</Text>
          <Text className='arrival-meta-item'>{spot.dynamic ? '以现场开放道路为准' : '园内步行为主'}</Text>
        </View>
      </View>

      <View className='dock'>
        <View className='dock-copy'>
          <Text className='dock-sub'>当前路线 · {stops.length} 站</Text>
          <Text className='dock-title'>{activeRoute?.name || ''}</Text>
        </View>
        <View className='dock-button' onClick={startWalk}><Text>开始随行</Text></View>
      </View>
    </View>
  )
}
