import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, LocateFixed, MapPin, Navigation, Pause, Play, Route, Volume2, VolumeX, X } from 'lucide-react'
import type { RouteOption, Spot, TourStop } from '../data/spots'
import type { WalkingRoute } from '../lib/walking'
import type { GuidanceState } from '../hooks/useGuidanceRoute'
import { bearing, directionLabel, distanceMeters, formatDistance } from '../lib/geo'
import SpotMap from './SpotMap'

interface Props {
  spot: Spot
  route: RouteOption
  stops: TourStop[]
  selected: TourStop
  visited: string[]
  location: import('../lib/geo').Point | null
  deviceHeading: number | null
  locationMessage: string
  walking: WalkingRoute
  guidance: GuidanceState
  routeLoading: boolean
  voiceEnabled: boolean
  speakingId: string | null
  speechProgress: number | null
  mainline: { active: boolean; stage: 'story' | 'walking'; storyId: string | null; doneIds: string[] }
  onSelect: (id: string) => void
  onStep: (delta: number) => void
  onArrive: () => void
  onToggleMainline: () => void
  onToggleVoice: () => void
  onRelocate: () => void
  onClose: () => void
}

export default function TourNavigator({ spot, route, stops, selected, visited, location, deviceHeading, locationMessage, walking, guidance, routeLoading, voiceEnabled, speakingId, speechProgress, mainline, onSelect, onStep, onArrive, onToggleMainline, onToggleVoice, onRelocate, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [followUser, setFollowUser] = useState(true)
  const [recenterToken, setRecenterToken] = useState(0)
  const next = stops.find((stop) => !visited.includes(stop.id)) || selected
  const navigation = guidance.progress
  const pathTarget = location && navigation ? navigation.targetPoint : next
  const heading = location ? bearing(location, pathTarget) : 0
  const relativeHeading = deviceHeading === null ? heading : (heading - deviceHeading + 360) % 360
  const distance = location ? distanceMeters(location, next) : undefined
  const roadMinutes = navigation ? Math.max(1, Math.ceil(navigation.remainingDuration / 60)) : guidance.duration > 0 ? Math.max(1, Math.ceil(guidance.duration / 60)) : 0
  const selectedIndex = stops.findIndex((stop) => stop.id === selected.id)
  const progressText = useMemo(() => `${visited.length} / ${stops.length} 站已到`, [visited.length, stops.length])
  const story = stops.find((stop) => stop.id === mainline.storyId) || selected
  const storiesComplete = mainline.doneIds.length === stops.length
  const storyPlaying = speakingId === story.id
  const mainlineStatus = storiesComplete
    ? '主线已讲完 · 可从第一站重听'
    : mainline.active && mainline.stage === 'story'
      ? `正在讲述 · ${story.name}`
      : mainline.active
        ? '本章已讲完 · 到站继续'
        : '已暂停 · 从未讲完处继续'
  const progressPercent = storiesComplete ? 100 : Math.round((speechProgress || 0) * 100)

  useEffect(() => {
    const element = root.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element?.requestFullscreen?.().catch(() => { /* fixed-position fullscreen remains available */ })
    return () => {
      document.body.style.overflow = previousOverflow
      if (element && document.fullscreenElement === element) document.exitFullscreen?.().catch(() => undefined)
    }
  }, [])

  const close = () => {
    if (root.current && document.fullscreenElement === root.current) document.exitFullscreen?.().catch(() => undefined)
    onClose()
  }

  return <div ref={root} className="tour-navigator" role="dialog" aria-modal="true" aria-label={`${spot.name}全屏步行导航`}>
    <header className="tour-topbar">
      <div><span><Route size={14} />{spot.name}</span><strong>{route.name}</strong></div>
      <span className="tour-progress-label">{progressText}</span>
      <button className="tour-header-voice" onClick={onToggleVoice} aria-label={voiceEnabled ? '关闭自动语音' : '开启自动语音'}>{voiceEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
      <button onClick={close} aria-label="退出全屏导览"><X size={22} /></button>
    </header>

    <div className="tour-map-area">
      <SpotMap spot={spot} stops={stops} activeStopId={selected.id} visited={visited} userLocation={location} userHeading={deviceHeading ?? location?.heading} walkingPath={walking.path} guidancePath={navigation?.remainingPath || guidance.path} guidanceMessage={guidance.message} routeMessage={walking.message} routeLoading={routeLoading || guidance.loading} followUser={followUser} recenterToken={recenterToken} onSelect={onSelect} onUserInteract={() => setFollowUser(false)} immersive />
      <div className="tour-map-actions">
        <button className={followUser ? 'active' : ''} onClick={() => { setFollowUser(!followUser); setRecenterToken((value) => value + 1) }}><LocateFixed size={16} />{followUser ? '跟随中' : '跟随位置'}</button>
        <button onClick={() => setFollowUser(false)}><Navigation size={16} />看图</button>
      </div>
    </div>

    <section className="tour-guidance">
      <div className={`tour-direction ${navigation?.offRoute ? 'off-route' : ''}`} aria-live="polite">
        <div className="tour-arrow"><Navigation size={32} style={{ transform: `rotate(${relativeHeading}deg)` }} /></div>
        {location && navigation ? <div>
          <p>{navigation.offRoute ? '已偏离步行道路' : `${navigation.action} · ${navigation.stepIndex + 1}/${navigation.totalSteps} 段`}</p>
          <h1>{formatDistance(navigation.distanceToNextTurn)}</h1>
          <span>{navigation.instruction}</span>
        </div> : <div>
          <p>{visited.length === stops.length ? '路线已完成' : '下一站'}</p>
          <h1>{next.name}</h1>
          <span>{location ? guidance.loading ? '正在获取逐段步行导航…' : guidance.path.length > 1 ? guidance.instruction : `朝${directionLabel(heading)} · 直线约 ${formatDistance(distance)} · 步行道路待确认` : locationMessage}</span>
        </div>}
        <button className="tour-relocate" onClick={onRelocate} aria-label="刷新我的位置"><LocateFixed size={20} /></button>
      </div>

      <div className="tour-route-meta">
        <span>下一站</span><strong>{next.name}</strong>
        <small>{navigation ? `剩余 ${formatDistance(navigation.remainingDistance)}${navigation.remainingDuration > 0 ? ` · 约${roadMinutes}分钟` : ''}` : guidance.message}</small>
      </div>
      {navigation?.offRoute && <p className="off-route-note">偏离约 {Math.round(navigation.offRouteDistance)} 米，{guidance.loading ? '正在按当前位置重新规划…' : '即将重新规划，请稍候'}</p>}

      <div className={`mainline-player ${mainline.active ? 'active' : ''}`}>
        <BookOpen size={19} />
        <div className="mainline-copy"><span>{spot.dynamic ? '自然语音' : '温暖女声'} · 主线 {mainline.doneIds.length}/{stops.length}</span><strong>{mainlineStatus}</strong></div>
        <button onClick={onToggleMainline} aria-label={mainline.active ? '暂停主线讲解' : storiesComplete ? '重听主线故事' : '继续主线讲解'}>{mainline.active ? <Pause size={17} /> : <Play size={17} />}{mainline.active ? '暂停' : storiesComplete ? '重听' : '继续'}</button>
        <div className={`mainline-track ${storyPlaying && speechProgress === null ? 'indeterminate' : ''}`} aria-hidden="true"><i style={{ width: `${progressPercent}%` }} /></div>
      </div>

      <details className="tour-details">
        <summary><span>站点与定位</span><small>{visited.length}/{stops.length} 站</small><ChevronDown size={15} /></summary>
        <div className="tour-details-body">
          <div className="tour-coordinate">
            <span><i className={location ? 'online' : ''} />{location ? '我的坐标（已与地图对齐）' : '等待定位'}</span>
            <code>{location ? `${location.longitude.toFixed(6)}, ${location.latitude.toFixed(6)}` : '—'}</code>
            <small>{location?.accuracy ? `精度约 ±${Math.round(location.accuracy)} 米` : deviceHeading !== null ? `朝向 ${Math.round(deviceHeading)}°` : '方向以正北为基准'}</small>
          </div>
          <div className="tour-stop-strip" aria-label="切换导览站点">
            {stops.map((stop, index) => <button key={stop.id} className={`${stop.id === selected.id ? 'active' : ''} ${visited.includes(stop.id) ? 'done' : ''}`} onClick={() => onSelect(stop.id)}><span>{visited.includes(stop.id) ? <Check size={13} /> : index + 1}</span><em>{stop.name}</em></button>)}
          </div>
          <p className="tour-voice-note">到站自动记录，也可手动校准；转向提示不会打断正在讲述的故事。</p>
        </div>
      </details>

      <div className="tour-controls">
        <button onClick={() => onStep(-1)} disabled={selectedIndex <= 0} aria-label="上一站"><ArrowLeft size={20} /></button>
        <button className="tour-arrive" onClick={onArrive}><MapPin size={18} />{visited.includes(selected.id) ? '已在现场' : '我到站了'}</button>
        <button onClick={() => onStep(1)} disabled={selectedIndex >= stops.length - 1} aria-label="下一站"><ArrowRight size={20} /></button>
      </div>
    </section>
  </div>
}
