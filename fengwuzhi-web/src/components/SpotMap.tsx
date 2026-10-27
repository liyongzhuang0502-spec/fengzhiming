/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed, MapPin, Minus, Navigation, Plus, Scan } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Spot, TourStop } from '../data/spots'
import { loadAMap } from '../lib/amap'
import { distanceMeters, type Point } from '../lib/geo'

interface Props {
  spot: Spot
  stops?: TourStop[]
  activeStopId?: string
  visited?: string[]
  userLocation?: Point | null
  userHeading?: number | null
  walkingPath?: Point[]
  guidancePath?: Point[]
  guidanceMessage?: string
  routeMessage?: string
  routeLoading?: boolean
  followUser?: boolean
  recenterToken?: number
  onSelect?: (id: string) => void
  compact?: boolean
  immersive?: boolean
  onUserInteract?: () => void
}

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]!)

export default function SpotMap({ spot, stops, activeStopId, visited = [], userLocation, userHeading, walkingPath, guidancePath, guidanceMessage, routeMessage, routeLoading, followUser = false, recenterToken = 0, onSelect, compact = false, immersive = false, onUserInteract }: Props) {
  const routeStops = stops || spot.stops
  const signature = routeStops.map((stop) => `${stop.id}:${stop.longitude},${stop.latitude}`).join('|')
  const host = useRef<HTMLDivElement>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const mapRef = useRef<any>(null)
  const amapRef = useRef<any>(null)
  const markersRef = useRef<Map<string, any>>(new Map())
  const polylineRef = useRef<any>(null)
  const guidanceRef = useRef<any>(null)
  const userMarkerRef = useRef<any>(null)
  const accuracyRef = useRef<any>(null)
  const onUserInteractRef = useRef(onUserInteract)
  const followUserRef = useRef(followUser)
  const userLocationRef = useRef(userLocation)
  const lastCenterRef = useRef<Point | null>(null)
  const fittedWalkingRef = useRef('')
  const userInteractedRef = useRef(false)
  onUserInteractRef.current = onUserInteract
  followUserRef.current = followUser
  userLocationRef.current = userLocation
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    let timeout: ReturnType<typeof setTimeout> | undefined
    let onMapInteraction: (() => void) | undefined
    const mapElement = host.current
    setFailed(false); setLoading(true); setReady(false); setMessage('')
    markersRef.current.clear()
    const markers = markersRef.current
    loadAMap().then((AMap) => {
      if (cancelled || !host.current) return
      mapRef.current?.destroy()
      amapRef.current = AMap
      const map = new AMap.Map(host.current, {
        viewMode: '2D',
        zoom: 16,
        center: [spot.longitude, spot.latitude],
        mapStyle: 'amap://styles/whitesmoke',
        zoomEnable: true,
        dragEnable: true,
        doubleClickZoom: true,
      })
      mapRef.current = map
      fittedWalkingRef.current = ''
      lastCenterRef.current = null
      userInteractedRef.current = false
      onMapInteraction = () => {
        userInteractedRef.current = true
        if (followUserRef.current) onUserInteractRef.current?.()
      }
      map.on('dragstart', onMapInteraction)
      mapElement?.addEventListener('pointerdown', onMapInteraction, { passive: true })
      mapElement?.addEventListener('wheel', onMapInteraction, { passive: true })
      routeStops.forEach((stop, index) => {
        const marker = new AMap.Marker({
          position: [stop.longitude, stop.latitude],
          content: `<div class="amap-stop-wrap label-pos-${index % 4}"><button aria-label="第${index + 1}站 ${escapeHtml(stop.name)}" class="amap-marker-stop">${index + 1}</button><span class="amap-marker-label">${escapeHtml(stop.name)}</span></div>`,
          offset: new AMap.Pixel(-18, -18),
          title: `${index + 1}. ${stop.name}`,
          zIndex: 110,
        })
        marker.on('click', () => onSelectRef.current?.(stop.id))
        markersRef.current.set(stop.id, marker)
        map.add(marker)
      })
      map.on('complete', () => {
        if (cancelled) return
        setLoading(false); setReady(true)
        if (timeout) clearTimeout(timeout)
        if (!userInteractedRef.current) map.setFitView([...markersRef.current.values()], false, [72, 52, 74, 52], 17)
      })
      timeout = setTimeout(() => {
        if (!cancelled) { setFailed(true); setLoading(false); setMessage('地图加载超时，先为你展示站点示意图') }
      }, 10000)
    }).catch((error) => {
      if (!cancelled) { setFailed(true); setLoading(false); setMessage(error.message || '地图暂时不可用，先为你展示站点示意图') }
    })
    return () => {
      cancelled = true
      if (timeout) clearTimeout(timeout)
      if (onMapInteraction) {
        mapRef.current?.off('dragstart', onMapInteraction)
        mapElement?.removeEventListener('pointerdown', onMapInteraction)
        mapElement?.removeEventListener('wheel', onMapInteraction)
      }
      mapRef.current?.destroy()
      mapRef.current = null; amapRef.current = null
      markers.clear(); polylineRef.current = null; guidanceRef.current = null; userMarkerRef.current = null; accuracyRef.current = null
    }
    // Route identity is represented by signature; the current callback is intentionally captured per route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot.id, signature, compact, immersive])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!ready || !map || !AMap) return
    markersRef.current.forEach((marker, id) => {
      const index = routeStops.findIndex((stop) => stop.id === id)
      const stop = routeStops[index]
      const active = id === activeStopId
      marker.setContent(`<div class="amap-stop-wrap label-pos-${index % 4} ${active ? 'active' : ''}"><button aria-label="第${index + 1}站 ${escapeHtml(stop.name)}" class="amap-marker-stop ${active ? 'active' : ''} ${visited.includes(id) ? 'visited' : ''}">${index + 1}</button><span class="amap-marker-label">${escapeHtml(stop.name)}</span></div>`)
      marker.setzIndex(active ? 150 : 110)
    })
  }, [activeStopId, visited, ready, routeStops])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!ready || !map || !AMap) return
    const points = (walkingPath || []).map((point) => [point.longitude, point.latitude])
    if (points.length < 2) {
      if (polylineRef.current) { map.remove(polylineRef.current); polylineRef.current = null }
      return
    }
    const pathSignature = JSON.stringify(points)
    if (polylineRef.current) {
      polylineRef.current.setPath(points)
    } else {
      const line = new AMap.Polyline({
        path: points,
        strokeColor: '#8f3028',
        strokeWeight: immersive ? 6 : 5,
        strokeOpacity: 0.82,
        strokeStyle: 'solid',
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 80,
      })
      polylineRef.current = line
      map.add(line)
    }
    if (fittedWalkingRef.current !== pathSignature) {
      fittedWalkingRef.current = pathSignature
      if (!userInteractedRef.current) map.setFitView([polylineRef.current, ...markersRef.current.values()], false, [76, 52, 80, 52], 17)
    }
  }, [walkingPath, ready, immersive, routeStops])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!ready || !map || !AMap) return
    const points = (guidancePath || []).map((point) => [point.longitude, point.latitude])
    if (points.length < 2) {
      if (guidanceRef.current) { map.remove(guidanceRef.current); guidanceRef.current = null }
      return
    }
    if (guidanceRef.current) {
      guidanceRef.current.setPath(points)
    } else {
      const line = new AMap.Polyline({
        path: points,
        strokeColor: '#176b87',
        strokeWeight: 8,
        strokeOpacity: 0.96,
        strokeStyle: 'solid',
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 95,
        showDir: true,
      })
      guidanceRef.current = line
      map.add(line)
    }
    if (followUser && !userLocation) map.setFitView([guidanceRef.current], false, [78, 62, 86, 62], 18)
  }, [guidancePath, ready, followUser, userLocation])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!ready || !map || !AMap) return
    if (!userLocation) {
      if (userMarkerRef.current) { map.remove(userMarkerRef.current); userMarkerRef.current = null }
      if (accuracyRef.current) { map.remove(accuracyRef.current); accuracyRef.current = null }
      return
    }
    const position: [number, number] = [userLocation.longitude, userLocation.latitude]
    const heading = Number.isFinite(userHeading) ? userHeading : 0
    const content = `<div class="amap-user-location" aria-label="我的位置"><span style="transform:rotate(${heading}deg)">▲</span><i></i></div>`
    if (userMarkerRef.current) {
      userMarkerRef.current.setPosition(position)
      userMarkerRef.current.setContent(content)
    } else {
      const marker = new AMap.Marker({ position, content, offset: new AMap.Pixel(-18, -18), zIndex: 200 })
      userMarkerRef.current = marker
      map.add(marker)
    }
    if (userLocation.accuracy && userLocation.accuracy < 1000) {
      if (accuracyRef.current) {
        accuracyRef.current.setCenter(position)
        accuracyRef.current.setRadius(userLocation.accuracy)
      } else {
        const circle = new AMap.Circle({ center: position, radius: userLocation.accuracy, strokeColor: '#2775c9', strokeOpacity: 0.35, strokeWeight: 1, fillColor: '#2775c9', fillOpacity: 0.08, zIndex: 60 })
        accuracyRef.current = circle
        map.add(circle)
      }
    } else if (accuracyRef.current) {
      map.remove(accuracyRef.current)
      accuracyRef.current = null
    }
    if (followUser && (!lastCenterRef.current || distanceMeters(lastCenterRef.current, userLocation) > 2)) {
      map.setCenter(position, true)
      lastCenterRef.current = userLocation
    }
  }, [userLocation, userHeading, followUser, ready])

  useEffect(() => {
    const location = userLocationRef.current
    if (recenterToken > 0 && location && mapRef.current) {
      userInteractedRef.current = false
      mapRef.current.setCenter([location.longitude, location.latitude], true)
      lastCenterRef.current = location
    }
  }, [recenterToken])

  const projection = useMemo(() => {
    const lats = routeStops.map((s) => s.latitude)
    const lons = routeStops.map((s) => s.longitude)
    const minLat = Math.min(...lats), maxLat = Math.max(...lats)
    const minLon = Math.min(...lons), maxLon = Math.max(...lons)
    const latSpan = Math.max(maxLat - minLat, 0.001)
    const lonSpan = Math.max(maxLon - minLon, 0.001)
    const nodes = routeStops.map((s) => ({ ...s, x: 42 + (s.longitude - minLon) / lonSpan * 316, y: 230 - (s.latitude - minLat) / latSpan * 175 }))
    type Rect = { left: number; right: number; top: number; bottom: number }
    const placed: Rect[] = []
    const overlaps = (a: Rect, b: Rect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
    const labelled = new Map<string, { text: string; dx: number; dy: number; anchor: 'start' | 'middle' | 'end'; box: { x: number; y: number; width: number; height: number } }>()
    const candidates = [
      { dx: 0, dy: 29, anchor: 'middle' as const }, { dx: 22, dy: 4, anchor: 'start' as const },
      { dx: 0, dy: -18, anchor: 'middle' as const }, { dx: -22, dy: 4, anchor: 'end' as const },
      { dx: 0, dy: 44, anchor: 'middle' as const }, { dx: 26, dy: -12, anchor: 'start' as const },
      { dx: -26, dy: -12, anchor: 'end' as const }, { dx: 0, dy: -33, anchor: 'middle' as const },
    ]
    ;[...nodes].sort((a, b) => Number(b.id === activeStopId) - Number(a.id === activeStopId)).forEach((node) => {
      const text = node.name.length > 7 ? `${node.name.slice(0, 7)}…` : node.name
      const width = text.length * 10 + 8
      const choices = candidates.map((candidate, order) => {
        const left = node.x + candidate.dx - (candidate.anchor === 'middle' ? width / 2 : candidate.anchor === 'end' ? width : 0)
        const rect = { left, right: left + width, top: node.y + candidate.dy - 12, bottom: node.y + candidate.dy + 4 }
        const collisions = placed.filter((item) => overlaps(rect, item)).length
        const coversNode = nodes.some((other) => other.id !== node.id && other.x > rect.left - 13 && other.x < rect.right + 13 && other.y > rect.top - 13 && other.y < rect.bottom + 13)
        const outside = rect.left < 4 || rect.right > 396 || rect.top < 5 || rect.bottom > 248
        return { candidate, rect, score: collisions * 100 + (coversNode ? 30 : 0) + (outside ? 1000 : 0) + order }
      }).sort((a, b) => a.score - b.score)
      const chosen = choices[0]
      placed.push(chosen.rect)
      labelled.set(node.id, {
        text,
        ...chosen.candidate,
        box: { x: chosen.rect.left - node.x - 2, y: chosen.rect.top - node.y, width: width + 4, height: 17 },
      })
    })
    return nodes.map((node) => ({ ...node, label: labelled.get(node.id)! }))
  }, [routeStops, activeStopId])
  const manualMapAction = () => {
    userInteractedRef.current = true
    if (followUserRef.current) onUserInteractRef.current?.()
  }
  const fitRoute = () => {
    if (!mapRef.current) return
    manualMapAction()
    mapRef.current.setFitView([polylineRef.current, ...markersRef.current.values()].filter(Boolean), false, [76, 52, 80, 52], 17)
  }
  const recenterOnce = () => {
    if (!userLocation || !mapRef.current) return
    manualMapAction()
    mapRef.current.setCenter([userLocation.longitude, userLocation.latitude], true)
    lastCenterRef.current = userLocation
  }

  return <div className={`map-shell ${compact ? 'map-compact' : ''} ${immersive ? 'map-immersive' : ''}`}>
    <div ref={host} className={`amap-host ${failed ? 'is-hidden' : ''}`} aria-label={`${spot.name}高德地图`} />
    {loading && <div className="map-loading"><span className="loading-line" />正在铺开地图…</div>}
    {!failed && !loading && <div className="map-tools" aria-label="地图缩放控制">
      <button onClick={() => { manualMapAction(); mapRef.current?.zoomIn() }} aria-label="放大地图"><Plus size={18} /></button>
      <button onClick={() => { manualMapAction(); mapRef.current?.zoomOut() }} aria-label="缩小地图"><Minus size={18} /></button>
      <button onClick={fitRoute} aria-label="查看完整路线"><Scan size={18} /></button>
      {userLocation && <button className={followUser ? 'active' : ''} onClick={recenterOnce} aria-label="回到我的位置"><LocateFixed size={18} /></button>}
    </div>}
    {failed && <div className="offline-map">
      <svg viewBox="0 0 400 275" role="img" aria-label={`${spot.name}离线站点示意图，非导航地图`}>
        <path d="M0 55 C95 15 130 85 220 45 S340 30 400 75" className="map-contour" />
        <path d="M0 230 C110 175 160 265 270 205 S355 190 400 205" className="map-contour" />
        {projection.map((s, index) => <g key={s.id} transform={`translate(${s.x},${s.y})`} className={`map-node ${s.id === activeStopId ? 'active' : ''}`} onClick={() => onSelect?.(s.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onSelect?.(s.id)} aria-label={`${index + 1} ${s.name}`}>
          <line x1="0" y1="0" x2={s.label.dx} y2={s.label.dy} className="node-leader" />
          <rect x={s.label.box.x} y={s.label.box.y} width={s.label.box.width} height={s.label.box.height} rx="2" className="node-label-bg" />
          <circle r={s.id === activeStopId ? 15 : 12} className={visited.includes(s.id) ? 'visited' : ''} />
          <text textAnchor="middle" dy="4">{index + 1}</text>
          <text x={s.label.dx} y={s.label.dy} textAnchor={s.label.anchor} className="node-label">{s.label.text}</text>
        </g>)}
        <g transform="translate(354 34)" className="north"><path d="M0 20 L8 0 L16 20 L8 15 Z" /><text x="8" y="-5" textAnchor="middle">北</text></g>
      </svg>
      <div className="offline-note"><Navigation size={14} /><span>{message || '站点分布示意 · 步行道路以现场为准'}</span>{message.includes('地图设置') && <Link to="/settings/map">去设置</Link>}</div>
    </div>}
    {!failed && <div className="map-caption"><MapPin size={13} />{routeLoading ? '正在获取步行道路…' : guidanceMessage || routeMessage || '仅显示站点位置 · 不会用直线代替道路'}</div>}
  </div>
}
