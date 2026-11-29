import type { Poi } from './amap'
import { placeSearch } from './amap'
import type { Spot, TourStop } from '../data/spots'
import { distanceMeters, type Point } from './geo'

const poiKey = (id: string) => `fengwuzhi.poi.${id}`
const spotKey = (id: string) => `fengwuzhi.dynamic.v4.${id}`
const text = (value?: string | string[]) => Array.isArray(value) ? value.join('') : value || ''

export function cachePoi(poi: Poi) {
  sessionStorage.setItem(poiKey(poi.id), JSON.stringify(poi))
}
export function getCachedPoi(id: string): Poi | null {
  try { return JSON.parse(sessionStorage.getItem(poiKey(id)) || 'null') } catch { return null }
}
export function getCachedDynamicSpot(id: string): Spot | null {
  try { return JSON.parse(sessionStorage.getItem(spotKey(id)) || 'null') } catch { return null }
}

function parseLocation(poi: Poi): Point {
  const [longitude, latitude] = (poi.location || '').split(',').map(Number)
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) throw new Error('这个地点缺少有效坐标，暂时无法生成路线。')
  return { longitude, latitude }
}

const excluded = /停车场|停车点|厕所|洗手间|售票|检票|游客中心|服务中心|酒店|宾馆|餐厅|饭店|商店|便利店|超市|茶室|咖啡厅|办公|管理处|派出所|医务室|寄存|充电|公交站|地铁站|游船售票|接驳车/
const entranceName = /(?:^|[-—·\s])(东大门|南大门|西大门|北大门|东门|南门|西门|北门|正门|大门|入口|山门)$/
function isEntrance(name: string) {
  return entranceName.test(name)
}
function sharesScenicName(poi: Poi, main: Poi) {
  const normalize = (value: string) => value.replace(/[-—·\s]/g, '')
  const name = normalize(poi.name)
  const mainName = normalize(main.name)
  const scenicBase = mainName.replace(/(风景名胜区|风景区|景区|旅游区|度假区|公园)$/u, '')
  return name.includes(mainName) || (scenicBase.length >= 2 && name.includes(scenicBase))
}
function entranceScore(name: string) {
  if (/正门/.test(name)) return 0
  if (/南门|南大门/.test(name)) return 1
  if (/入口/.test(name)) return 2
  if (/大门/.test(name)) return 3
  if (/东门|东大门/.test(name)) return 4
  if (/西门|西大门/.test(name)) return 5
  if (/北门|北大门/.test(name)) return 6
  return 7
}
function pickEntrance(center: Point, main: Poi, pois: Poi[], requireRelatedName = true) {
  return pois
    .filter((poi) => isEntrance(poi.name) && poi.location && (!requireRelatedName || sharesScenicName(poi, main)))
    .filter((poi) => {
      try { return distanceMeters(center, parseLocation(poi)) <= 1800 } catch { return false }
    })
    .sort((a, b) => entranceScore(a.name) - entranceScore(b.name) || distanceMeters(center, parseLocation(a)) - distanceMeters(center, parseLocation(b)))[0]
}
function entranceShortName(name: string, spotName: string) {
  const normalize = (value: string) => value.replace(/[-—·\s]/g, '')
  let short = normalize(name)
  const main = normalize(spotName)
  if (main && short.startsWith(main)) short = short.slice(main.length)
  short = short.replace(/^(景区|公园)/, '')
  return short.length >= 2 ? short : name
}
function usablePoi(poi: Poi, main: Poi) {
  if (!poi.location || poi.id === main.id || poi.name === main.name) return false
  if (excluded.test(poi.name)) return false
  try { parseLocation(poi) } catch { return false }
  return poi.name.length >= 2 && poi.name.length <= 24
}

function nearestRoute(center: Point, pois: Poi[]) {
  const remaining = [...pois]
  const ordered: Poi[] = []
  let current = center
  while (remaining.length) {
    remaining.sort((a, b) => distanceMeters(current, parseLocation(a)) - distanceMeters(current, parseLocation(b)))
    const next = remaining.shift()!
    ordered.push(next)
    current = parseLocation(next)
  }
  return ordered
}

function dynamicStop(poi: Poi, index: number, spotName: string): TourStop {
  const point = parseLocation(poi)
  const address = text(poi.address)
  return {
    id: poi.id || `point-${index}`,
    name: poi.name,
    subtitle: address || `${spotName} · 园内一景`,
    ...point,
    radius: 45,
    story: `来到${poi.name}，可以先放慢一点脚步。看看现场导览牌上的介绍，再观察建筑外观、周边道路和来往游线，找到它在整座景区中的位置。${address ? `参考位置在${address}，到达后以附近标识为准。` : ''}更深入的历史和展陈内容，可以结合现场说明或景区官方讲解阅读。若只是短暂停留，确认下一站方向后即可继续出发。`,
    look: '看看现场导览牌与建筑细节，确认开放道路和下一站方向。',
    stay: '约15分钟',
    minutes: 15,
  }
}

function entranceStop(poi: Poi, spotName: string): TourStop {
  const point = parseLocation(poi)
  const shortName = entranceShortName(poi.name, spotName)
  return {
    id: `entrance-${poi.id}`,
    name: shortName,
    subtitle: `${spotName} · 入园起点`,
    ...point,
    radius: 60,
    story: `从${shortName}开始这一程，先别急着往里赶。请核对门票预约、开放时间和当天实际通行的方向，再看一眼园内导览牌，确认第一站与路线是否一致。入口的位置和开放安排可能随维护或活动调整，到达后仍以现场工作人员与标识为准。顺利入园后，后面的风景会沿着相邻道路依次展开，不必频繁回头找路。`,
    look: '确认当天开放的入园方向、预约要求和园内导览牌。',
    stay: '约10分钟',
    minutes: 10,
  }
}

export async function resolveDynamicSpot(id: string): Promise<Spot> {
  const cached = getCachedDynamicSpot(id)
  if (cached) return cached
  const poi = getCachedPoi(id)
  if (!poi) throw new Error('请重新搜索这个景区，再进入路线。')
  const center = parseLocation(poi)
  let nearby: Poi[] = []
  try {
    nearby = await placeSearch('around', center, { radius: 1500, offset: 25, types: '110000' })
  } catch {
    // 主 POI 仍可导航；动态园内点获取失败时明确降级，不输出请求配置。
  }
  const candidates = nearby.filter((item) => usablePoi(item, poi) && distanceMeters(center, parseLocation(item)) <= 1500)
  let entrance = pickEntrance(center, poi, candidates)
  if (!entrance) {
    try {
      const entranceResults = await placeSearch('text', `${poi.name} 入口`, { offset: 10, types: '110000' })
      entrance = pickEntrance(center, poi, entranceResults)
    } catch {
      // 没有可靠入口时保持降级，不凭景区名虚构大门坐标。
    }
  }
  const attractionCandidates = candidates.filter((item) => !isEntrance(item.name))
  const ordered = entrance
    ? [entrance, ...nearestRoute(parseLocation(entrance), attractionCandidates).slice(0, 9)]
    : nearestRoute(center, attractionCandidates).slice(0, 10)
  const stops = entrance && ordered.length
    ? [entranceStop(entrance, poi.name), ...ordered.slice(1).map((item, index) => dynamicStop(item, index, poi.name))]
    : ordered.length
      ? ordered.map((item, index) => dynamicStop(item, index, poi.name))
      : [dynamicStop({ ...poi, address: text(poi.address) }, 0, poi.name)]
  const city = poi.cityname || poi.pname || '全国'
  const address = text(poi.address) || `${city}${poi.adname || ''}${poi.name}`
  const routeChoices = stops.length > 6
    ? '想从容些可以选轻松短游，想多看几处就选深度游览'
    : stops.length > 3
      ? '时间紧的话，可以只走前半程'
      : '顺着推荐顺序慢慢走就好'
  const spot: Spot = {
    id: `dynamic-${poi.id}`,
    poiId: poi.id,
    dynamic: true,
    name: poi.name,
    city,
    area: poi.adname || '景区导览',
    category: '全国景区',
    summary: entrance
      ? '从景区入口开始，看清园内景点与步行方向，再按自己的时间选一条从容好走的路线。'
      : '先到达景区开放入口，再看清园内景点与步行方向，按自己的时间从容游览。',
    routeNote: entrance
      ? `从${entranceShortName(entrance.name, poi.name)}入园 · 沿途 ${ordered.length} 处风景 · 顺路而行，少折返`
      : '入口位置暂未确认 · 请先按景区当天开放的入口入园',
    address,
    ...center,
    cover: '/images/scenic-placeholder.svg',
    tel: text(poi.tel) || '未提供',
    sections: [
      `来到${poi.name}，${entrance ? '可以从入口开始一段不赶时间的步行' : '请先从当天开放的入口入园'}。先看沿途风景和道路怎样展开，再决定哪里值得久留。第一次到访，不必急着把所有景点一次走完；顺着清晰的路线，给自己留几次停下来回望的时间，往往比匆忙打卡更能记住这里。`,
      `这一程从${stops[0].name}开始，沿途共 ${stops.length} 处风景。顺序按入口与相邻景点的衔接安排，尽量少走回头路；${routeChoices}。走起来以后，会逐段沿着可通行的步行道路引导，不会把两处风景用直线相连。`,
      '到站后，先看现场导览牌、建筑细节和周边道路，再决定停留多久。更深入的历史与展陈介绍，请以现场说明和景区官方讲解为准。开放区域、预约要求和当日出入口请在出发前确认，遇到临时封闭时按现场指引调整。',
    ],
    highlights: [
      entrance ? `从${stops[0].name}入园，先把方向和开放规则确认清楚` : `从${stops[0].name}开始，先熟悉园区的游览节奏`,
      stops.length > 1 ? `沿途经过${stops.slice(1, 4).map((stop) => stop.name).join('、')}，一路顺行不必折返` : '先到达景区，再按现场导览安排后续行程',
      '不必赶完所有风景，把更多时间留给喜欢的地方',
    ],
    tips: [entrance ? '优先从路线标出的入口开始；临时关闭时改走当天开放入口' : '先确认景区当日入口与预约规则', '园内风景以现场导览牌和开放道路为准', '在开阔处开启高精度定位与语音权限'],
    stops,
  }
  sessionStorage.setItem(spotKey(poi.id), JSON.stringify(spot))
  return spot
}
