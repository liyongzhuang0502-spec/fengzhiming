import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, Compass, Expand, LoaderCircle, LocateFixed, MapPin, Navigation, Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { spots, type Spot } from '../data/spots'
import { routeForSpot, stopsForRoute, getSpotRoutes } from '../data/routes'
import SpotMap from '../components/SpotMap'
import TourNavigator from '../components/TourNavigator'
import { StoryDialog, Toast, TopBar } from '../components/Chrome'
import { useSpot } from '../hooks/useSpot'
import { useWalkingRoute } from '../hooks/useWalkingRoute'
import { useGuidanceRoute } from '../hooks/useGuidanceRoute'
import { bearing, directionLabel, distanceMeters, formatDistance, headingFromOrientation, locate, requestOrientationPermission, wgs84ToGcj02, type Point } from '../lib/geo'
import { getStopHook } from '../data/spots'
import { predictNextStop } from '../lib/predict'
import { getVisited, resetVisited, setVisited } from '../lib/progress'
import { useNarration } from '../lib/narration'

export function AutoWalk() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  useEffect(() => {
    locate().then((raw) => {
      const point = wgs84ToGcj02(raw)
      const nearest = [...spots].sort((a, b) => distanceMeters(point, a) - distanceMeters(point, b))[0]
      navigate(`/walk/${nearest.id}`, { replace: true })
    }).catch(() => {
      // No silent fallback: picking 故宫 when location fails would pretend
      // it is the nearest spot. Stay here and let the user choose.
      setError('暂时拿不到位置，无法自动选最近的景区。请手动选一个，或检查定位权限后重试。')
    })
  }, [navigate])
  if (error) return <main className="page-shell auto-walk"><Compass size={38} /><h1>暂时无法自动选景区</h1><p>{error}</p><div className="auto-walk-list">{spots.map((spot) => <Link key={spot.id} className="secondary-button" to={`/walk/${spot.id}`}>{spot.city} · {spot.name}</Link>)}</div><Link className="primary-button" to="/">返回首页</Link></main>
  return <main className="page-shell auto-walk"><Compass size={38} /><h1>正在找身边的风景</h1><p>获取位置后，自动选择最近的内置景区。</p></main>
}

export default function Walk() {
  const { spotId } = useParams()
  const [searchParams] = useSearchParams()
  const { spot, loading, error } = useSpot(spotId)
  if (loading) return <main className="route-state page-shell"><LoaderCircle className="spinning" size={34} /><h1>正在准备随行路线</h1><p>安排好站点、进度与地图。</p></main>
  if (!spot) return <main className="route-state page-shell"><MapPin size={34} /><h1>无法打开这条路线</h1><p>{error || '没有找到对应景区。'}</p><Link className="primary-button" to="/">返回搜索</Link></main>
  const route = routeForSpot(spot, searchParams.get('route'))!
  return <WalkContent key={`${spot.id}-${route.id}`} spot={spot} routeId={route.id} autoStart={searchParams.get('autostart') === '1'} />
}

function WalkContent({ spot, routeId, autoStart }: { spot: Spot; routeId: string; autoStart: boolean }) {
  const navigate = useNavigate()
  const routes = useMemo(() => getSpotRoutes(spot), [spot])
  const route = routes.find((item) => item.id === routeId) || routes[0]
  const routeStops = useMemo(() => stopsForRoute(spot, route), [spot, route])
  const { route: walking, loading: routeLoading } = useWalkingRoute(routeStops)
  const narration = useNarration()
  const narrateStop = narration.narrate
  const announceNavigation = narration.announce
  const unlockNarration = narration.unlock
  const stopSpeech = narration.stop
  const [visited, setVisitedState] = useState<string[]>(() => getVisited(spot.id, route.id))
  const firstUnvisited = routeStops.find((stop) => !visited.includes(stop.id)) || routeStops[routeStops.length - 1]
  const [selectedId, setSelectedId] = useState(firstUnvisited.id)
  const [location, setLocation] = useState<Point | null>(null)
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null)
  const [locating, setLocating] = useState(false)
  const [locationMessage, setLocationMessage] = useState('定位后可显示距离与方向')
  const [toast, setToast] = useState('')
  const [storyOpen, setStoryOpen] = useState(false)
  const [storyExpanded, setStoryExpanded] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [immersive, setImmersive] = useState(false)
  const [mainlineActive, setMainlineActive] = useState(false)
  const [mainlineStage, setMainlineStage] = useState<'story' | 'walking'>('walking')
  const [mainlineStoryId, setMainlineStoryId] = useState<string | null>(firstUnvisited.id)
  const [storyDoneIds, setStoryDoneIds] = useState<string[]>([])
  const visitedRef = useRef(visited)
  const locatingRef = useRef(false)
  const mainlineActiveRef = useRef(false)
  const mainlineStageRef = useRef<'story' | 'walking'>('walking')
  const storyDoneRef = useRef<string[]>([])
  const storyQueueRef = useRef<string[]>([])
  const mainlineStoryIdRef = useRef<string | null>(firstUnvisited.id)
  useEffect(() => { mainlineStoryIdRef.current = mainlineStoryId }, [mainlineStoryId])
  const selected = routeStops.find((stop) => stop.id === selectedId) || firstUnvisited
  const next = routeStops.find((stop) => !visited.includes(stop.id))
  const prediction = useMemo(() => predictNextStop(location, routeStops, visited), [location, routeStops, visited])
  const selectedHook = getStopHook(selected.id)
  const currentIndex = routeStops.findIndex((stop) => stop.id === selected.id)
  const heading = location ? bearing(location, next || selected) : 0
  const guidance = useGuidanceRoute(location, next || selected, immersive)

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }, [])

  useEffect(() => {
    if (!mainlineActive || mainlineStage !== 'story' || !mainlineStoryId) return
    const stop = routeStops.find((item) => item.id === mainlineStoryId)
    if (!stop) return
    let cancelled = false
    void narrateStop(stop).then((completed) => {
      if (cancelled) return
      if (!completed) {
        mainlineActiveRef.current = false
        mainlineStageRef.current = 'walking'
        setMainlineActive(false); setMainlineStage('walking')
        return
      }
      if (!storyDoneRef.current.includes(stop.id)) {
        storyDoneRef.current = [...storyDoneRef.current, stop.id]
        setStoryDoneIds(storyDoneRef.current)
      }
      const queued = storyQueueRef.current.shift()
      if (queued && !storyDoneRef.current.includes(queued)) {
        setMainlineStoryId(queued)
      } else {
        mainlineStageRef.current = 'walking'
        setMainlineStage('walking')
      }
    })
    return () => { cancelled = true }
  }, [mainlineActive, mainlineStage, mainlineStoryId, narrateStop, routeStops])

  const pauseMainline = useCallback(() => {
    mainlineActiveRef.current = false
    mainlineStageRef.current = 'walking'
    storyQueueRef.current = []
    setMainlineActive(false); setMainlineStage('walking')
    stopSpeech()
  }, [stopSpeech])

  const startMainline = useCallback(() => {
    unlockNarration()
    void requestOrientationPermission()
    if (storyDoneRef.current.length >= routeStops.length) {
      storyDoneRef.current = []
      setStoryDoneIds([])
    }
    const target = routeStops.find((stop) => stop.id === selectedId && !storyDoneRef.current.includes(stop.id))
      || routeStops.find((stop) => !storyDoneRef.current.includes(stop.id)) || routeStops[0]
    storyQueueRef.current = []
    mainlineActiveRef.current = true
    mainlineStageRef.current = 'story'
    setMainlineStoryId(target.id)
    setMainlineActive(true); setMainlineStage('story'); setImmersive(true)
  }, [routeStops, selectedId, unlockNarration])

  const markVisited = useCallback((id: string, automatic = false) => {
    const stop = routeStops.find((item) => item.id === id)
    if (!stop) return
    if (visitedRef.current.includes(id)) { if (!automatic) notify(`${stop.name}已记为到过`); return }
    const updated = [...visitedRef.current, id]
    visitedRef.current = updated
    setVisitedState(updated); setVisited(spot.id, updated, route.id)
    const nextStop = routeStops.find((item) => !updated.includes(item.id))
    if (nextStop) {
      setSelectedId(nextStop.id)
      if (mainlineActiveRef.current && !storyDoneRef.current.includes(nextStop.id)) {
        if (mainlineStageRef.current === 'story') {
          if (nextStop.id !== mainlineStoryIdRef.current && !storyQueueRef.current.includes(nextStop.id)) storyQueueRef.current.push(nextStop.id)
        } else {
          mainlineStageRef.current = 'story'
          setMainlineStoryId(nextStop.id); setMainlineStage('story')
        }
      }
    }
    notify(automatic ? `已到「${stop.name}」，行程已更新` : `已校准「${stop.name}」`)
  }, [notify, route.id, routeStops, spot.id])

  const applyLocation = useCallback((raw: Point) => {
    const point = wgs84ToGcj02(raw)
    setLocation(point)
    setLocationMessage(`位置已更新 · ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}${point.accuracy ? ` · 精度约 ${Math.round(point.accuracy)} 米` : ''}`)
    const reached = routeStops.find((stop) => !visitedRef.current.includes(stop.id) && distanceMeters(point, stop) <= stop.radius)
    if (reached) {
      markVisited(reached.id, true)
      // Auto-play on arrival: works once the user has unlocked audio with one
      // tap (browser autoplay policy). narrate(..., automatic=true) returns
      // false without that unlock instead of pretending to play.
      if (!mainlineActiveRef.current) void narrateStop(reached, true)
    }
  }, [markVisited, narrateStop, routeStops])

  const refreshLocation = useCallback(async (silent = false) => {
    if (locatingRef.current) return
    locatingRef.current = true
    setLocating(true)
    if (!silent) setLocationMessage('正在获取高精度位置…')
    try { applyLocation(await locate()) }
    catch (error) { setLocationMessage((error as Error).message) }
    finally { locatingRef.current = false; setLocating(false) }
  }, [applyLocation])

  useEffect(() => { refreshLocation(true) }, [refreshLocation])
  useEffect(() => {
    const timer = window.setInterval(() => { if (!immersive && document.visibilityState === 'visible') refreshLocation(true) }, 60000)
    return () => window.clearInterval(timer)
  }, [refreshLocation, immersive])
  useEffect(() => {
    if (!immersive) return
    if (!navigator.geolocation) {
      const timer = window.setInterval(() => refreshLocation(true), 12000)
      refreshLocation(true)
      return () => window.clearInterval(timer)
    }
    const watchId = navigator.geolocation.watchPosition(
      (position) => applyLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, heading: position.coords.heading === null ? undefined : position.coords.heading }),
      () => setLocationMessage('持续定位暂不可用，请检查权限或手动校准到站。'),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [immersive, applyLocation, refreshLocation])
  useEffect(() => {
    if (!immersive) { setDeviceHeading(null); return }
    const update = (event: DeviceOrientationEvent) => {
      const value = headingFromOrientation(event)
      if (value !== null) setDeviceHeading(value)
    }
    window.addEventListener('deviceorientationabsolute', update)
    window.addEventListener('deviceorientation', update)
    return () => { window.removeEventListener('deviceorientationabsolute', update); window.removeEventListener('deviceorientation', update) }
  }, [immersive])
  const lastNavigationPrompt = useRef('')
  useEffect(() => {
    const progress = guidance.progress
    if (!immersive || !mainlineActive || mainlineStage !== 'walking' || !progress || progress.offRoute) return
    const key = `${next?.id || 'arrival'}:${progress.stepIndex}:${progress.instruction}`
    if (lastNavigationPrompt.current === key) return
    lastNavigationPrompt.current = key
    const distance = Math.max(1, Math.round(progress.distanceToNextTurn))
    void announceNavigation(`${progress.instruction}。${progress.action}前约${distance}米。`)
  }, [announceNavigation, guidance.progress, immersive, mainlineActive, mainlineStage, next?.id])
  useEffect(() => { if (narration.error) notify(narration.error) }, [narration.error, notify])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setStoryOpen(false); setConfirmReset(false); setImmersive(false) } }
    window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape)
  }, [])

  const progress = Math.round(visited.length / routeStops.length * 100)
  const reset = () => { pauseMainline(); storyDoneRef.current = []; setStoryDoneIds([]); resetVisited(spot.id, route.id); visitedRef.current = []; setVisitedState([]); setSelectedId(routeStops[0].id); setConfirmReset(false); notify('本路线已重置，从第一站重新出发') }
  const autoStarted = useRef(false)
  useEffect(() => {
    if (autoStart && !autoStarted.current) {
      autoStarted.current = true
      startMainline()
    }
  }, [autoStart, startMainline])
  const selectStop = (id: string) => {
    if (!mainlineActive) stopSpeech()
    setStoryExpanded(false)
    setSelectedId(id)
  }
  const playSelectedStory = () => {
    pauseMainline()
    void narrateStop(selected)
  }
  const step = (delta: number) => {
    const index = routeStops.findIndex((stop) => stop.id === selected.id)
    const target = routeStops[Math.min(routeStops.length - 1, Math.max(0, index + delta))]
    if (target) selectStop(target.id)
  }

  return <main className={`walk-page inner-page ${immersive ? 'is-immersive' : ''}`}>
    <TopBar title="随行讲解" right={<button className={`icon-button ${locating ? 'spinning' : ''}`} onClick={() => refreshLocation()} aria-label="刷新定位"><RefreshCw size={19} /></button>} />
    <div className="spot-chips" aria-label="切换景区">
      {spot.dynamic && <button className="active">{spot.name}</button>}
      {spots.map((item) => <button key={item.id} className={item.id === spot.id ? 'active' : ''} onClick={() => navigate(`/walk/${item.id}`)}>{item.name}</button>)}
    </div>

    <div className="walk-layout page-shell">
      <section className="walk-route-picker" aria-label="切换路线">
        <span>当前路线</span><div>{getSpotRoutes(spot).map((item) => <button key={item.id} className={item.id === route.id ? 'active' : ''} onClick={() => navigate(`/walk/${spot.id}?route=${item.id}`)}>{item.name}<small>{item.stopIds.length} 站</small></button>)}</div>
      </section>
      <section className="walk-navigation">
        <div className="next-status">
          <div className="compass-face"><Navigation size={28} style={{ transform: `rotate(${heading}deg)` }} /><span>{location ? directionLabel(heading) : '—'}</span></div>
          <div><p>{next ? '下一站到哪儿' : '这一程走完了'}</p><h1>{next?.name || '风物已收进心里'}</h1><span>{location ? `向${directionLabel(bearing(location, next || selected))}走 · 直线 ${formatDistance(location ? distanceMeters(location, next || selected) : undefined)}` : locationMessage}</span></div>
          <button onClick={() => refreshLocation()} disabled={locating} aria-label="重新定位"><LocateFixed size={20} /></button>
        </div>
        {!immersive && <SpotMap spot={spot} stops={routeStops} activeStopId={selected.id} visited={visited} userLocation={location} userHeading={deviceHeading ?? location?.heading} walkingPath={walking.path} routeMessage={walking.message} routeLoading={routeLoading} onSelect={setSelectedId} />}
        {prediction && <p className="prediction-card" aria-live="polite"><strong>按你的轨迹，下一站可能是「{prediction.stop.name}」</strong><span>{prediction.reason} · 直线 {formatDistance(prediction.distanceMeters)} · 置信度 {Math.round(prediction.confidence * 100)}%</span><small>按路线顺序、距离与行进方向推算；到站后自动播放讲解（首次需点一次“开始主线导航”解锁语音）。</small></p>}
        {!prediction && location && <p className="prediction-card"><strong>这一程的站点都走完了</strong><span>没有下一站可预测。</span></p>}
        <p className="location-note"><LocateFixed size={14} />{locationMessage}</p>
        <button className="primary-button immersive-start" onClick={startMainline}><Expand size={19} />开始主线导航 · 完整讲故事</button>
      </section>

      <section className="current-story">
        <div className="story-heading"><div><p>第 {String(currentIndex + 1).padStart(2, '0')} 站 / {routeStops.length}</p><h2>{selected.name}</h2><span>{selected.subtitle}</span></div>{visited.includes(selected.id) && <span className="visited-stamp"><Check size={15} />已到</span>}</div>
        {selectedHook && <p className="story-hook">“{selectedHook}”</p>}
        <p className={`story-text ${storyExpanded ? '' : 'clamped'}`}>{selected.story}</p>
        <button className="expand-toggle story-toggle" onClick={() => setStoryExpanded(!storyExpanded)} aria-expanded={storyExpanded}>{storyExpanded ? '收起讲稿' : '展开讲稿'}<ChevronDown size={16} /></button>
        <div className="look-note"><Navigation size={19} /><div><strong>此时，抬头看</strong><p>{selected.look}</p></div></div>
        <div className="story-actions"><button className="arrived-button" onClick={() => markVisited(selected.id)}><MapPin size={18} />{visited.includes(selected.id) ? '已在现场' : '我在现场'}</button><button className="read-button" onClick={() => narration.speakingId === selected.id ? pauseMainline() : playSelectedStory()}>{narration.speakingId === selected.id ? <Pause size={18} /> : <Play size={18} />}{narration.speakingId === selected.id ? '停止' : '听讲解'}</button><button className="read-button" onClick={() => setStoryOpen(true)}><BookOpen size={18} />读全文</button></div>
        <div className="stay-advice"><span>建议停留</span><strong>{selected.stay}</strong><button className={narration.enabled ? 'voice-setting on' : 'voice-setting'} onClick={() => narration.enabled ? (narration.stop(), narration.setEnabled(false)) : narration.setEnabled(true)}>{narration.enabled ? <Volume2 size={15} /> : <VolumeX size={15} />}到站语音{narration.enabled ? '开' : '关'}</button></div>
      </section>

      <section className="tour-progress">
        <div className="progress-head"><div><p>{route.name}</p><h2>已到 {visited.length}<span> / {routeStops.length}</span></h2></div><strong>{progress}%</strong></div>
        <div className="segment-progress" aria-label={`行程已完成${progress}%`}>{routeStops.map((stop) => <i key={stop.id} className={visited.includes(stop.id) ? 'done' : ''} />)}</div>
        <button className="reset-link" onClick={() => setConfirmReset(true)}><RotateCcw size={14} />重置本路线进度</button>
      </section>

      <section className="walk-route-list">
        <div className="section-title"><h2>{route.name}</h2><span>{walking.message}</span></div>
        <p className="route-rationale"><strong>{route.description}</strong><span>按所选顺序引导；道路数据缺失时以现场开放道路为准</span></p>
        {routeStops.map((stop, i) => <button key={stop.id} className={`walk-stop-row ${selected.id === stop.id ? 'selected' : ''}`} onClick={() => { selectStop(stop.id); document.querySelector('.current-story')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
          <span className={`route-number ${visited.includes(stop.id) ? 'done' : ''}`}>{visited.includes(stop.id) ? <Check size={17} /> : String(i + 1).padStart(2, '0')}</span>
          <span className="route-stop-name"><strong>{stop.name}</strong><small>{stop.stay} · {stop.subtitle}</small></span>
          <span className="route-distance">{location ? `直线 ${formatDistance(distanceMeters(location, stop))}` : '待定位'}<ArrowRight size={16} /></span>
        </button>)}
      </section>
      {visited.length === routeStops.length && <section className="journey-complete"><CheckCircle2 size={32} /><div><h2>{routeStops.length} 站，都走到了。</h2><p>风物不只在照片里，也在你刚刚走过的路上。</p></div><Link to={`/spot/${spot.id}`}>再读一次 <ArrowRight size={17} /></Link></section>}
    </div>

    {immersive && <TourNavigator spot={spot} route={route} stops={routeStops} selected={selected} visited={visited} location={location} deviceHeading={deviceHeading} locationMessage={locationMessage} walking={walking} guidance={guidance} routeLoading={routeLoading} voiceEnabled={narration.enabled} speakingId={narration.speakingId} speechProgress={narration.progress} mainline={{ active: mainlineActive, stage: mainlineStage, storyId: mainlineStoryId, doneIds: storyDoneIds }} onSelect={selectStop} onStep={step} onArrive={() => markVisited(selected.id)} onToggleMainline={() => mainlineActive ? pauseMainline() : startMainline()} onToggleVoice={() => narration.enabled ? (pauseMainline(), narration.setEnabled(false)) : narration.setEnabled(true)} onRelocate={() => refreshLocation()} onClose={() => { pauseMainline(); setImmersive(false) }} />}
    {storyOpen && <StoryDialog title={selected.name} subtitle={selected.subtitle} onClose={() => setStoryOpen(false)}>{selectedHook && <p className="story-hook">“{selectedHook}”</p>}<p>{selected.story}</p><div className="look-note"><Navigation size={19} /><div><strong>此时，抬头看</strong><p>{selected.look}</p></div></div></StoryDialog>}
    {confirmReset && <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setConfirmReset(false)}><section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="reset-title"><h2 id="reset-title">重新走这一程？</h2><p>将清除{spot.name}「{route.name}」的 {visited.length} 条到站记录，其他路线与地图 Key 不受影响。</p><div><button onClick={() => setConfirmReset(false)}>保留进度</button><button onClick={reset}>确认重置</button></div></section></div>}
    {toast && <Toast message={toast} />}
  </main>
}
