import { useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { clearMapKey, getMapKey, hasMapKey, saveMapKey } from '../../lib/qqmap'
import { clearAssetBase, getAssetBase, saveAssetBase } from '../../lib/config'

export default function Settings() {
  const [key, setKey] = useState(getMapKey())
  const [base, setBase] = useState(getAssetBase())
  const [message, setMessage] = useState('')

  const save = () => {
    const value = key.trim()
    if (value && !/^[A-Za-z0-9_-]{20,}$/.test(value)) {
      setMessage('Key 格式看起来不完整，请核对后再保存。')
      return
    }
    if (value) saveMapKey(value)
    else clearMapKey()
    if (base.trim()) saveAssetBase(base.trim())
    else clearAssetBase()
    setMessage('已保存到本机。')
    setTimeout(() => setMessage(''), 2200)
  }

  const clear = () => {
    clearMapKey()
    clearAssetBase()
    setKey('')
    setBase('')
    setMessage('本机配置已清除，回到未配置状态。')
    setTimeout(() => setMessage(''), 2200)
  }

  return (
    <View className='page'>
      <View className='settings-intro'>
        <View className='settings-intro-icon'><Text>钥</Text></View>
        <View className='settings-intro-copy'>
          <Text className='settings-intro-title'>钥匙只留在本机</Text>
          <Text className='settings-intro-text'>
            填入自己的腾讯位置服务 Key。Key 仅保存于当前设备，不上传、不写进工程，也不会出现在日志里；清除即回到未配置状态。
          </Text>
        </View>
      </View>

      <View className='field'>
        <Text className='field-label'>腾讯位置服务 Key</Text>
        <Text className='field-hint'>用于关键词与附近搜索、步行道路规划</Text>
        <Input
          className='field-input'
          value={key}
          onInput={(event) => setKey(event.detail.value)}
          placeholder='输入你的 Key'
          password
        />
      </View>

      <View className='field'>
        <Text className='field-label'>讲解与图片服务地址</Text>
        <Text className='field-hint'>真机收听预录讲解时填写，例如 https://你的域名（H5 预览无需填写）</Text>
        <Input
          className='field-input'
          value={base}
          onInput={(event) => setBase(event.detail.value)}
          placeholder='https://…（可留空）'
        />
      </View>

      {message && <View className='settings-message'><Text>{message}</Text></View>}

      <View className='primary-button' onClick={save}><Text>保存到本机</Text></View>
      {(hasMapKey() || getAssetBase()) && (
        <View className='clear-button' onClick={clear}><Text>清除本机配置</Text></View>
      )}

      <View className='settings-help'>
        <Text className='settings-help-title'>配置后有什么变化？</Text>
        <View className='settings-help-row'>
          <Text className='settings-help-key'>景区搜索</Text>
          <Text className='settings-help-value'>全国景区关键词与附近搜索；没有 Key 时仍可浏览内置六大景区。</Text>
        </View>
        <View className='settings-help-row'>
          <Text className='settings-help-key'>步行道路</Text>
          <Text className='settings-help-value'>按真实步行道路绘制路线；道路数据缺失时不会用直线代替。</Text>
        </View>
        <View className='settings-help-row'>
          <Text className='settings-help-key'>距离与方向</Text>
          <Text className='settings-help-value'>由设备定位在本机计算；直线距离不会冒充导航里程。</Text>
        </View>
        <View className='settings-help-row'>
          <Text className='settings-help-key'>预录讲解</Text>
          <Text className='settings-help-value'>内置六大景区共 36 站有温暖女声录音；动态景区站点请先阅读文字。</Text>
        </View>
      </View>
    </View>
  )
}
