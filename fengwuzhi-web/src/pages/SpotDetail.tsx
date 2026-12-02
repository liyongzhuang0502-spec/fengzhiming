import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clipboard, Clock3, ExternalLink, Footprints, LoaderCircle, MapPin, Navigation, Route, ScrollText } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import SpotMap from '../components/SpotMap'
import { SectionTitle, Toast, TopBar } from '../components/Chrome'
import { useSpot } from '../hooks/useSpot'
import { useWalkingRoute } from '../hooks/useWalkingRoute'
import { getSpotRoutes, stopsForRoute } from '../data/routes'
import { getStopHook } from '../data/spots'
import type { Spot } from '../data/spots'
import { formatDistance, requestOrientationPermission } from '../lib/geo'

export default function SpotDetail() {
  const { id } = useParams()
  const { spot, loading, error } = useSpot(id)
  if (loading) return <main className="route-state page-shell"><LoaderCircle className="spinning" size={34} /><h1>正在理顺这一程</h1><p>把沿途风景和步行方向安排好，让这一程更好走。</p></main>
  if (!spot) return <main className="route-state page-shell"><MapPin size={34} /><h1>这处路线暂时打不开</h1><p>{error || '没有找到对应景区。'}</p><div><Link className="primary-button" to="/"><ArrowLeft size={18} />重新搜索</Link>{error.includes('重新搜索') === false && <Link className="secondary-button" to="/settings/map">检查地图设置</Link>}</div></main>
  return <SpotDetailContent key={spot.id} spot={spot} />
}

function SpotDetailContent({ spot }: { spot: Spot }) {
  const navigate = useNavigate()
  const routes = useMemo(() => getSpotRoutes(spot), [spot])
  const [routeId, setRouteId] = useState(routes[0]?.id || 'classic')
  const [openStop, setOpenStop] = useState<string | null>(null)
  const [readingOpen, setReadingOpen] = useState(false)
  const [toast, setToast] = useState('')
  const activeRoute = routes.find((item) => item.id === routeId) || routes[0]
  const stops = useMemo(() => stopsForRoute(spot, activeRoute), [spot, activeRoute])
  const { route: walking, loading: routeLoading } = useWalkingRoute(stops)
  const totalStay = stops.reduce((sum, stop) => sum + stop.minutes, 0)
  // Real walking time only exists when AMap returned road data for every leg.
  // Otherwise there is NO walking time to show — an estimate must never be
  // presented as a measured total.
  const hasWalkingData = walking.plannedLegs === walking.totalLegs && walking.duration > 0
  const walkMinutes = hasWalkingData ? Math.ceil(walking.duration / 60) : null
  const maxStay = Math.max(...stops.map((stop) => stop.minutes), 1)
  const walkUrl = `/walk/${spot.id}?route=${encodeURIComponent(activeRoute.id)}`
  const startGuidance = () => { void requestOrientationPermission(); navigate(`${walkUrl}&autostart=1`) }
  const readingLabels = spot.dynamic ? ['这一程', '怎么逛', '在现场'] : ['来历', '形制', '看什么']
  const copyAddress = async () => {
    try { await navigator.clipboard.writeText(spot.address); setToast('地址已复制') } catch { setToast('请长按地址手动复制') }
    setTimeout(() => setToast(''), 2200)
  }
  const openMap = () => window.open(`https://uri.amap.com/marker?position=${spot.longitude},${spot.latitude}&name=${encodeURIComponent(spot.name)}&src=fengwuzhi&callnative=1`, '_blank', 'noopener')

  return <main className="detail-page page-shell inner-page">
    <TopBar title="景区风物" right={<button className="text-action" onClick={startGuidance}>开始讲解</button>} />
    <section className="detail-hero">
      <img src={spot.cover} alt={`${spot.name}风物`} />
      <div className="detail-hero-shade" />
      <div className="detail-hero-copy"><p>{spot.city} / {spot.area}</p><h1>{spot.name}</h1><span>{spot.summary}</span></div>
      <span className="rating"><ScrollText size={14} />{spot.dynamic ? '在线景区 · 内容未核实' : '风物精选 · 完整讲解'}</span>
    </section>
    <div className="pill-group"><span>{spot.city}</span><span>{spot.category}</span><span>{routes.length} 条路线可选</span>{spot.dynamic && <span>讲解以现场导览牌为准</span>}</div>

    <section className="reading-section">
      <SectionTitle>{spot.dynamic ? '出发前，先看这一程' : '先读这一处'}</SectionTitle>
      <button className="expand-toggle" onClick={() => setReadingOpen(!readingOpen)} aria-expanded={readingOpen}>{readingOpen ? '收起详细介绍' : '展开详细介绍'}<ChevronDown size={16} /></button>
      {readingOpen && readingLabels.map((label, i) => <article className="reading-block" key={label}><h3><span>{['壹', '贰', '叁'][i]}</span>{label}</h3><p>{spot.sections[i]}</p></article>)}
    </section>

    <section className="route-section">
      <SectionTitle aside={<span className="muted-label">{hasWalkingData ? `约 ${Math.round((totalStay + (walkMinutes || 0)) / 60 * 10) / 10} 小时` : `停留 ${totalStay} 分钟 · 步行待道路数据`}</span>}>选一条适合你的路线</SectionTitle>
      <div className="route-options" role="group" aria-label="选择推荐路线">
        {routes.map((item, index) => <button key={item.id} className={item.id === activeRoute.id ? 'active' : ''} onClick={() => { setRouteId(item.id); setOpenStop(null) }} aria-pressed={item.id === activeRoute.id}>
          <span><Route size={17} /><small>路线 {String(index + 1).padStart(2, '0')}</small></span>
          <strong>{item.name}</strong><p>{item.description}</p><em>{item.stopIds.length} 站</em>
        </button>)}
      </div>
      <p className="route-rationale"><strong>{activeRoute.name} · {spot.routeNote}</strong><span>{walking.message}{walking.distance > 0 ? ` · 步行规划 ${formatDistance(walking.distance)}` : ''}</span></p>
      <SpotMap spot={spot} stops={stops} walkingPath={walking.path} routeMessage={walking.message} routeLoading={routeLoading} compact onSelect={(stopId) => setOpenStop(openStop === stopId ? null : stopId)} />
      <div className="time-chart" aria-label="时间分配">
        <div className="time-chart-head"><span>时间怎么花</span><span>停留 {totalStay} 分钟 / {hasWalkingData ? `步行约 ${walkMinutes} 分钟` : '步行时间待道路数据（需高德 Key）'}</span></div>
        <div className="time-track"><span style={{ width: `${hasWalkingData ? totalStay / (totalStay + (walkMinutes || 0)) * 100 : 100}%` }} />{hasWalkingData && <i style={{ width: `${(walkMinutes || 0) / (totalStay + (walkMinutes || 0)) * 100}%` }} />}</div>
        <div className="time-legend"><span><i />站点停留</span><span><i />{hasWalkingData ? '步行规划' : '步行时间未测出，不作估算'}</span></div>
      </div>
      <div className="stay-bars">
        {stops.map((stop, i) => <div className="stay-row" key={stop.id}><span>{String(i + 1).padStart(2, '0')}</span><label>{stop.name}</label><div><i style={{ width: `${stop.minutes / maxStay * 100}%` }} /></div><small>{stop.minutes}′</small></div>)}
      </div>
      <div className="detail-stop-list">
        {stops.map((stop, i) => <article className={`detail-stop ${openStop === stop.id ? 'open' : ''}`} key={stop.id}>
          <button onClick={() => setOpenStop(openStop === stop.id ? null : stop.id)} aria-expanded={openStop === stop.id}>
            <span className="stop-index">{String(i + 1).padStart(2, '0')}</span><span><strong>{stop.name}</strong><small className="stop-hook-line">{getStopHook(stop.id) ? `“${getStopHook(stop.id)}”` : stop.subtitle}</small></span><span className="stop-time">{stop.stay}<ChevronDown size={17} /></span>
          </button>
          {openStop === stop.id && <div className="stop-expand">{getStopHook(stop.id) && <p className="story-hook">“{getStopHook(stop.id)}”</p>}<p>{stop.story}</p><div><Navigation size={16} /><span><strong>抬头看</strong>{stop.look}</span></div></div>}
        </article>)}
      </div>
      <button onClick={startGuidance} className="primary-button start-walk">开始{activeRoute.name} <ArrowRight size={20} /></button>
    </section>

    <section className="notes-section">
      <div className="notes-column"><SectionTitle>{spot.dynamic ? '这一程的亮点' : '三个看点'}</SectionTitle><ul className="highlight-chips">{spot.highlights.map((item) => <li key={item}>{item}</li>)}</ul></div>
      <details className="tips-fold">
        <summary>怎么游更好 · {spot.tips.length} 条<ChevronDown size={16} /></summary>
        <ol>{spot.tips.map((item) => <li key={item}><Check size={17} />{item}</li>)}</ol>
      </details>
    </section>

    <section className="arrival-section">
      <SectionTitle>到达</SectionTitle>
      <div className="address-row"><MapPin size={21} /><div><strong>{spot.address}</strong><span>到达后以现场标识为准 · 直线距离不代替导航里程</span></div></div>
      <div className="arrival-actions"><button onClick={copyAddress}><Clipboard size={17} />复制地址</button><button onClick={openMap}><ExternalLink size={17} />在高德地图中打开</button></div>
      <div className="arrival-meta"><span><Clock3 size={16} />{hasWalkingData ? `建议预留 ${Math.ceil((totalStay + (walkMinutes || 0)) / 60)} 小时` : `建议预留 ${Math.ceil(totalStay / 60)} 小时（仅停留，步行待道路数据）`}</span><span><Footprints size={16} />{spot.dynamic ? '以现场开放道路为准' : '园内步行为主'}</span></div>
    </section>
    <div className="detail-start-dock"><div><small>当前路线 · {stops.length} 站</small><strong>{activeRoute.name}</strong></div><button className="primary-button" onClick={startGuidance}><Navigation size={18} />开始讲解</button></div>
    {toast && <Toast message={toast} />}
  </main>
}
