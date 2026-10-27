import { useState } from 'react'
import { Image, Input, ScrollView, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { spots } from '../../data/spots'
import { cachePoi } from '../../lib/dynamicSpot'
import { locateUser, placeNearby, placeTextSearch, type Poi } from '../../lib/qqmap'
import { assetUrl } from '../../lib/config'

interface Row {
  id: string
  name: string
  address: string
  builtin: boolean
  poi?: Poi
}

export default function Index() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Row[]>([])
  const [message, setMessage] = useState('')
  const [searching, setSearching] = useState(false)
  const featured = spots[0]

  const search = async () => {
    const value = query.trim()
    if (!value) return
    setSearching(true)
    setMessage('')
    const local: Row[] = spots
      .filter((spot) => `${spot.name}${spot.city}${spot.category}`.includes(value))
      .map((spot) => ({ id: spot.id, name: spot.name, address: `${spot.city} · ${spot.summary}`, builtin: true }))
    try {
      const pois = await placeTextSearch(value)
      const remote: Row[] = pois
        .filter((poi) => !local.some((item) => item.name === poi.name))
        .map((poi) => ({ id: `dynamic-${poi.id}`, name: poi.name, address: poi.address || `${poi.city}${poi.district}`, builtin: false, poi }))
      setResults([...local, ...remote])
      if (!local.length && !remote.length) setMessage('没有找到相关地点，换个关键词试试。')
    } catch (error) {
      setResults(local)
      setMessage(local.length ? '已先给出内置景区结果；在线搜索暂不可用。' : (error as Error).message)
    } finally {
      setSearching(false)
    }
  }

  const nearby = async () => {
    setSearching(true)
    setMessage('正在获取位置…')
    setResults([])
    try {
      const point = await locateUser()
      const pois = await placeNearby(point, '景区')
      setResults(pois.map((poi) => ({ id: `dynamic-${poi.id}`, name: poi.name, address: poi.address || `${poi.city}${poi.district}`, builtin: false, poi })))
      setMessage(pois.length ? '已列出附近 5 公里内的景区。' : '附近没有找到景区，可试着搜索目的地。')
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setSearching(false)
    }
  }

  const openRow = (row: Row) => {
    if (row.builtin) {
      Taro.navigateTo({ url: `/pages/spot/index?id=${row.id}` })
    } else if (row.poi?.location) {
      cachePoi(row.poi)
      Taro.navigateTo({ url: `/pages/spot/index?id=${row.id}` })
    }
  }

  return (
    <View className='page'>
      <View className='brand-block'>
        <View className='brand-seal'><Text>风</Text></View>
        <View className='brand-copy'>
          <Text className='brand-en'>FIELD NOTES · 随行风物</Text>
          <Text className='brand-name'>风物志</Text>
          <Text className='brand-slogan'>走到哪一站，就讲哪一站。</Text>
        </View>
        <View className='brand-nearby' onClick={nearby}>
          <Text className='brand-nearby-icon'>◎</Text>
          <Text className='brand-nearby-text'>身边</Text>
        </View>
      </View>

      <View className='search-bar'>
        <Input
          className='search-input'
          value={query}
          onInput={(event) => setQuery(event.detail.value)}
          onConfirm={search}
          placeholder='搜全国景区、公园或目的地城市'
          placeholderClass='search-placeholder'
          confirmType='search'
        />
        <View className={`search-button ${searching ? 'disabled' : ''}`} onClick={searching ? undefined : search}>
          <Text>{searching ? '查找中' : '寻找'}</Text>
        </View>
      </View>

      {(message || results.length > 0) && (
        <View className='results'>
          {message && (
            <View className='results-message'>
              <Text>{message}</Text>
              {message.includes('地图与搜索') && (
                <Text className='results-link' onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}>去设置</Text>
              )}
            </View>
          )}
          {results.slice(0, 8).map((row, index) => (
            <View className='poi-row' key={`${row.id}-${index}`} onClick={() => openRow(row)}>
              <View className='poi-copy'>
                <Text className='poi-name'>{row.name}</Text>
                <Text className='poi-address'>{row.address || '查看可游览路线'}</Text>
              </View>
              <Text className='poi-cta'>看简介 ›</Text>
            </View>
          ))}
        </View>
      )}

      <View className='section-kicker'>
        <Text>本周主推</Text>
        <Text>北京 · 六百年宫城</Text>
      </View>
      <View className='featured-card' onClick={() => Taro.navigateTo({ url: `/pages/spot/index?id=${featured.id}` })}>
        {assetUrl(featured.cover) ? (
          <Image className='featured-image' src={assetUrl(featured.cover)} mode='aspectFill' lazyLoad />
        ) : null}
        <View className='featured-shade' />
        <View className='featured-copy'>
          <Text className='featured-pill'>{featured.category}</Text>
          <Text className='featured-name'>{featured.name}</Text>
          <Text className='featured-summary'>{featured.summary}</Text>
        </View>
      </View>

      <View className='section-title'>
        <Text className='section-title-text'>别处，也有故事</Text>
        <Text className='section-title-aside'>精选 {spots.length - 1} 处</Text>
      </View>
      <ScrollView scrollX className='spot-rail' enhanced showScrollbar={false}>
        {spots.slice(1).map((spot) => (
          <View className='spot-card' key={spot.id} onClick={() => Taro.navigateTo({ url: `/pages/spot/index?id=${spot.id}` })}>
            {assetUrl(spot.cover) ? (
              <Image className='spot-card-image' src={assetUrl(spot.cover)} mode='aspectFill' lazyLoad />
            ) : (
              <View className='spot-card-image spot-card-fallback'><Text>{spot.name.slice(0, 1)}</Text></View>
            )}
            <View className='spot-card-copy'>
              <Text className='spot-card-meta'>{spot.city} · {spot.category}</Text>
              <Text className='spot-card-name'>{spot.name}</Text>
              <Text className='spot-card-stops'>{spot.stops.length} 站随行</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View className='settings-link' onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}>
        <View className='settings-link-copy'>
          <Text className='settings-link-title'>地图与搜索</Text>
          <Text className='settings-link-sub'>真实地图、附近搜索与语音服务设置</Text>
        </View>
        <Text className='settings-link-cta'>去设置 ›</Text>
      </View>

      <View className='home-footer'>
        <Text>不急着打卡，先看清一处风物。</Text>
        <Text className='home-footer-mark'>风物志 · 壹</Text>
      </View>
    </View>
  )
}
