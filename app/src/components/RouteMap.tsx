import { useMemo } from 'react'
import { Map, Text, View } from '@tarojs/components'
import type { TourStop } from '../data/spots'
import type { Point } from '../lib/geo'
import transparentMarker from '../assets/transparent.png'

interface Props {
  stops: TourStop[]
  path?: Point[]
  activeStopId?: string
  visited?: string[]
  userLocation?: Point | null
  onSelect?: (id: string) => void
  caption?: string
  height?: number
}

/**
 * 路线地图：小程序端用原生 Map（站点序号 + 名称 + 步行道路 polyline）；
 * H5 预览端原生地图不可用，降级为站点顺序示意图。
 */
export default function RouteMap({ stops, path = [], activeStopId, visited = [], userLocation, onSelect, caption, height = 420 }: Props) {
  const center = useMemo(() => {
    const active = stops.find((stop) => stop.id === activeStopId)
    return active || stops[0]
  }, [stops, activeStopId])

  if (process.env.TARO_ENV === 'weapp') {
    const markers = stops.map((stop, index) => ({
      id: index,
      latitude: stop.latitude,
      longitude: stop.longitude,
      iconPath: transparentMarker,
      width: 1,
      height: 1,
      alpha: 0.1,
      label: {
        content: String(index + 1),
        color: '#f7f1e3',
        fontSize: 13,
        bgColor: visited.includes(stop.id) ? '#2f5241' : stop.id === activeStopId ? '#8f3028' : '#6f6557',
        borderRadius: 12,
        padding: 4,
        borderWidth: 0,
        borderColor: '#6f6557',
        textAlign: 'center' as const,
        anchorX: 0,
        anchorY: -26,
      },
      callout: {
        content: stop.name,
        color: '#2b2620',
        fontSize: 13,
        bgColor: '#f7f1e3',
        borderRadius: 6,
        padding: 6,
        display: 'ALWAYS' as const,
        anchorX: 0,
        anchorY: -12,
        borderWidth: 0,
        borderColor: '#f7f1e3',
        textAlign: 'center' as const,
      },
    }))
    return (
      <View className='routemap' style={{ height: `${height}px` }}>
        <Map
          id='route-map'
          style={{ width: '100%', height: '100%' }}
          latitude={center?.latitude || 39.9}
          longitude={center?.longitude || 116.4}
          scale={15}
          markers={markers}
          polyline={path.length > 1 ? [{
            points: path.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
            color: '#8f3028',
            width: 5,
            arrowLine: true,
          }] : []}
          showLocation={Boolean(userLocation)}
          onError={() => { /* 原生地图加载失败时仅隐藏底图，站点仍可通过列表查看 */ }}
          onMarkerTap={(event) => {
            const index = Number(event.detail.markerId)
            const stop = stops[index]
            if (stop) onSelect?.(stop.id)
          }}
        />
        {caption && <View className='routemap-caption'><Text>{caption}</Text></View>}
      </View>
    )
  }

  // H5 预览降级：站点顺序示意（非导航地图）
  return (
    <View className='routemap routemap-h5' style={{ height: 'auto' }}>
      <View className='routemap-h5-note'>
        <Text>站点顺序示意 · 真实地图与步行道路请在微信小程序中查看</Text>
      </View>
      <View className='routemap-h5-list'>
        {stops.map((stop, index) => (
          <View
            key={stop.id}
            className={`routemap-h5-stop ${stop.id === activeStopId ? 'active' : ''} ${visited.includes(stop.id) ? 'done' : ''}`}
            onClick={() => onSelect?.(stop.id)}
          >
            <Text className='routemap-h5-index'>{visited.includes(stop.id) ? '✓' : index + 1}</Text>
            <Text className='routemap-h5-name'>{stop.name}</Text>
          </View>
        ))}
      </View>
      {caption && <View className='routemap-caption'><Text>{caption}</Text></View>}
    </View>
  )
}
