import type { RouteOption, Spot, TourStop } from './spots'

const route = (id: string, name: string, description: string, stopIds: string[]): RouteOption => ({ id, name, description, stopIds })

const builtInRoutes: Record<string, RouteOption[]> = {
  gugong: [
    route('classic', '中轴全线', '午门进，过内金水桥与三大殿，沿中轴到御花园、神武门', ['wumen', 'taihemen', 'taihedian', 'zhongbao', 'qianging', 'yuhuayuan']),
    route('essence', '宫殿精华', '保留午门、太和门、太和殿与内廷，跳过中和殿、保和殿停留', ['wumen', 'taihemen', 'taihedian', 'qianging', 'yuhuayuan']),
    route('easy', '轻松四站', '只看中轴主要节点，适合时间较紧的游览', ['wumen', 'taihedian', 'qianging', 'yuhuayuan']),
  ],
  zhuozhengyuan: [
    route('classic', '中西园全线', '兰雪堂入园，远香堂后先看香洲，再经小飞虹进入西园', ['lanxuetang', 'yuanxiangtang', 'xiangzhou', 'xiaofeihong', 'sanyuan', 'yushuitongzuo']),
    route('central', '中园水景', '从东部入园到中部主池，以远香堂、香洲和小飞虹为主', ['lanxuetang', 'yuanxiangtang', 'xiangzhou', 'xiaofeihong']),
    route('west', '西园窗景', '入园后沿中部南侧游道前往西园，重点看鸳鸯馆与扇形轩', ['lanxuetang', 'sanyuan', 'yushuitongzuo']),
  ],
  xihu: [
    route('classic', '湖岸人文全线', '断桥接白堤，经平湖秋月、文澜阁与西泠印社，最后过西泠桥', ['duanqiao', 'baiti', 'pinghu', 'wenlange', 'xiling', 'xilingqiao']),
    route('easy', '白堤轻松线', '不进入孤山深处，以开阔湖景为主', ['duanqiao', 'baiti', 'pinghu']),
    route('culture', '孤山人文线', '从平湖秋月接续藏书楼、印社与西泠桥', ['pinghu', 'wenlange', 'xiling', 'xilingqiao']),
  ],
  pingyao: [
    route('classic', '古城全线', '迎薰门登城，县衙后沿南大街向北，经市楼再转西大街日昇昌', ['chengqiang', 'xianya', 'nanmen', 'xieqing', 'shilou', 'rishengchang']),
    route('finance', '晋商票号线', '沿南大街看协同庆与市楼，再向西到日昇昌，减少折返', ['nanmen', 'xieqing', 'shilou', 'rishengchang']),
    route('easy', '城墙县衙线', '先登城再读县治，减少票号院落停留', ['chengqiang', 'xianya', 'nanmen', 'shilou']),
  ],
  hongcun: [
    route('classic', '村落全线', '南湖画桥入村，书院后沿水圳入巷，经月沼、乐叙堂到承志堂', ['nanhu', 'nanhushuyuan', 'shuizhen', 'yuezhao', 'lexutang', 'chengzhi']),
    route('water', '水系精华线', '重点理解南湖、水圳与月沼如何相连', ['nanhu', 'shuizhen', 'yuezhao', 'lexutang']),
    route('houses', '书院民居线', '减少重复湖岸步行，重点看书院与承志堂', ['nanhushuyuan', 'yuezhao', 'chengzhi']),
  ],
  gulangyu: [
    route('classic', '山海全线', '三丘田经最美转角、八卦楼到日光岩，下山接菽庄花园与港仔后', ['sanqiutian', 'zuimeizhuanjiao', 'bagualou', 'riguangyan', 'shuzhuang', 'gangzaihou']),
    route('architecture', '建筑登高线', '以老建筑、八卦楼和日光岩为主', ['sanqiutian', 'zuimeizhuanjiao', 'bagualou', 'riguangyan']),
    route('coast', '花园海岸轻松线', '从日光岩下行走菽庄花园与港仔后', ['riguangyan', 'shuzhuang', 'gangzaihou']),
  ],
}

export function getSpotRoutes(spot: Spot): RouteOption[] {
  const custom = builtInRoutes[spot.id]
  if (custom) return custom
  if (!spot.stops.length) return []
  const startsAtEntrance = spot.stops[0].subtitle.includes('入园起点')
  return [
    route('classic', '推荐串联', startsAtEntrance ? '从入园起点出发，顺着相邻景点一路向前，适合第一次到访' : '从当前起点出发，顺着相邻景点一路向前，适合第一次到访', spot.stops.slice(0, 6).map((s) => s.id)),
    ...(spot.stops.length > 3 ? [route('easy', '轻松短游', '只走前三处风景，少步行，把时间留给喜欢的地方', spot.stops.slice(0, 3).map((s) => s.id))] : []),
    ...(spot.stops.length > 6 ? [route('deep', '深度游览', '走遍园内更多风景，适合留足时间慢慢看', spot.stops.map((s) => s.id))] : []),
  ]
}

export function stopsForRoute(spot: Spot, routeOption: RouteOption): TourStop[] {
  return routeOption.stopIds.map((id) => spot.stops.find((stop) => stop.id === id)).filter((stop): stop is TourStop => Boolean(stop))
}

export function routeForSpot(spot: Spot, routeId?: string | null) {
  const routes = getSpotRoutes(spot)
  return routes.find((item) => item.id === routeId) || routes[0]
}
