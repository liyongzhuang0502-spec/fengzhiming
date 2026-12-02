import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, KeyRound, LocateFixed, Map, MapPin, Search, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { spots } from '../data/spots'
import { hasLocalKeys, placeSearch, type Poi } from '../lib/amap'
import { locate, wgs84ToGcj02 } from '../lib/geo'
import { cachePoi } from '../lib/dynamicSpot'
import { Toast } from '../components/Chrome'

const poiAddress = (poi: Poi) => Array.isArray(poi.address) ? poi.address.join('') : poi.address || ''

export default function Home() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Poi[]>([])
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')
  const [localMode, setLocalMode] = useState(hasLocalKeys())
  const navigate = useNavigate()
  const searchRef = useRef<HTMLInputElement>(null)
  // Featured spot rotates by calendar day so the home page does not pretend
  // 故宫 is a weekly editorial pick every day.
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000)
  const featured = spots[dayOfYear % spots.length]
  const featuredStart = featured.stops[0]?.name || ''
  const capabilityReady = localMode

  useEffect(() => { const handler = () => setLocalMode(hasLocalKeys()); window.addEventListener('focus', handler); return () => window.removeEventListener('focus', handler) }, [])

  const search = async (event?: FormEvent) => {
    event?.preventDefault()
    const value = query.trim()
    if (!value) { searchRef.current?.focus(); return }
    setSearching(true); setMessage('')
    const local = spots.filter((s) => `${s.name}${s.city}${s.category}`.includes(value)).map((s) => ({ id: s.id, name: s.name, address: `${s.city} · ${s.summary}` }))
    try {
      const pois = await placeSearch('text', value)
      setResults([...local, ...pois.filter((p: Poi) => !local.some((l) => l.name === p.name))])
      if (!local.length && !pois.length) setMessage('没有找到相关地点，换个关键词试试。')
    } catch (error) {
      setResults(local)
      setMessage(local.length ? '已先给出内置景区结果；在线搜索暂不可用。' : (error as Error).message)
    } finally { setSearching(false) }
  }

  const nearby = async () => {
    setSearching(true); setMessage('正在获取位置…'); setResults([])
    try {
      const point = wgs84ToGcj02(await locate())
      const pois = await placeSearch('around', point)
      setResults(pois)
      setMessage(pois.length ? '已列出附近 5 公里内的景区。' : '附近没有找到景区，可试着搜索目的地。')
    } catch (error) { setMessage((error as Error).message) } finally { setSearching(false) }
  }

  const openPoi = (poi: Poi) => {
    if (spots.some((s) => s.id === poi.id)) navigate(`/spot/${poi.id}`)
    else if (poi.location) {
      cachePoi(poi)
      navigate(`/spot/dynamic-${poi.id}`)
    }
  }

  return <main className="home page-shell">
    <section className="brand-block">
      <div className="brand-seal" aria-hidden="true">风</div>
      <div><p className="brand-en">FIELD NOTES · 随行风物</p><h1>风物志</h1><p>走到哪一站，就讲哪一站。</p></div>
      <button className="round-action" onClick={nearby} aria-label="看身边的风景"><LocateFixed size={22} /></button>
    </section>

    <form className="search-bar" onSubmit={search} role="search">
      <Search size={19} aria-hidden="true" />
      <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜全国景区、公园或目的地城市" aria-label="搜索景区" />
      {query && <button type="button" className="clear-search" onClick={() => { setQuery(''); setResults([]); setMessage('') }} aria-label="清空搜索"><X size={17} /></button>}
      <button type="submit" disabled={searching}>{searching ? '查找中' : '寻找'}</button>
    </form>

    {(message || results.length > 0) && <section className="search-results" aria-live="polite">
      <div className="results-heading"><span>{results.length ? `${results.length} 处结果` : '身边的风景'}</span><button onClick={() => { setResults([]); setMessage('') }} aria-label="关闭结果"><X size={17} /></button></div>
      {message && <p className="config-empty">{message}{message.includes('地图设置') && <Link to="/settings/map">去设置 <ArrowRight size={14} /></Link>}</p>}
      {results.slice(0, 8).map((poi, i) => <button className="poi-row" key={`${poi.id}-${i}`} onClick={() => openPoi(poi)}><MapPin size={18} /><span><strong>{poi.name}</strong><small>{poiAddress(poi) || '查看可游览路线'}</small></span><em>看简介</em><ChevronRight size={17} /></button>)}
    </section>}

    <section className="featured-section">
      <div className="section-kicker"><span>今日主推 · 每天轮换</span><span>{featured.city} · {featured.stops.length} 站随行</span></div>
      <Link to={`/spot/${featured.id}`} className="featured-card">
        <img src={featured.cover} alt={`${featured.name}风物`} />
        <div className="featured-scrim" />
        <div className="featured-copy"><span className="light-pill">{featured.category}</span><h2>{featured.name}</h2><p>{featured.summary}</p><span className="image-link">先读风物 <ArrowRight size={18} /></span></div>
        <span className="vertical-mark">{featured.name}<br />随行{featured.stops.length}站</span>
      </Link>
      <Link to={`/walk/${featured.id}`} className="walk-cta"><span><small>从{featuredStart}出发</small>{featured.stops.length} 站 · 随行讲解</span><span className="cta-arrow"><ArrowRight size={22} /></span></Link>
    </section>

    <details className="capability-fold" aria-label="功能状态">
      <summary><span>现在能用什么</span><span className="capability-chips"><i>内置 {spots.length} 景区可用</i><i>{capabilityReady ? '地图已配' : '地图未配'}</i></span><ChevronDown size={15} /></summary>
      <ul className="capability-list">
        <li><strong>可用</strong><span>内置 {spots.length} 景区浏览、路线、文字讲解与预录音频、到站打卡、离线示意图</span></li>
        <li><strong>{capabilityReady ? '可用' : '未配置'}</strong><span>真实底图、全国搜索、步行道路与逐段导航——{capabilityReady ? '本机 Key 已配置' : '需要本机高德 Key，见地图设置'}</span></li>
        <li><strong>未核实</strong><span>非内置景区：有 Key 才可搜索生成路线，讲解内容以现场导览牌为准，不会凭空编造</span></li>
      </ul>
    </details>

    <section className="selection-section">
      <div className="section-title"><h2>别处，也有故事</h2><span>精选 {spots.filter((s) => s.id !== featured.id).length} 处</span></div>
      <div className="spot-rail">
        {spots.filter((s) => s.id !== featured.id).map((spot, index) => <Link to={`/spot/${spot.id}`} className="spot-card" key={spot.id}>
          <div className="spot-image"><img src={spot.cover} alt={spot.name} loading="lazy" /><span>0{index + 2}</span></div>
          <div className="spot-card-copy"><p>{spot.city} · {spot.category}</p><h3>{spot.name}</h3><span>{spot.stops.length} 站随行 <ArrowRight size={15} /></span></div>
        </Link>)}
      </div>
    </section>

    <Link to="/settings/map" className="map-settings-link"><span className="settings-icon"><Map size={20} /></span><span><strong>地图与搜索</strong><small>真实底图、附近搜索与坐标设置</small></span><span className="key-state"><KeyRound size={14} />{localMode ? '本机 Key' : '填自己的 Key'}<ChevronRight size={17} /></span></Link>
    <footer className="home-footer">不急着打卡，先看清一处风物。<span>风物志 · 壹</span></footer>
    {searching && message === '正在获取位置…' && <Toast message={message} />}
  </main>
}
