// 静态资源（封面图与预录讲解音频）由预览/自建服务托管。
// H5 预览默认同源相对路径；真机小程序请在「地图与搜索」里填写服务地址。
import { storageGet, storageRemove, storageSet } from './storage'

const ASSET_BASE_KEY = 'fengwuzhi.asset.base'

export const getAssetBase = (): string => storageGet(ASSET_BASE_KEY).replace(/\/$/, '')
export const saveAssetBase = (base: string) => storageSet(ASSET_BASE_KEY, base.trim())
export const clearAssetBase = () => storageRemove(ASSET_BASE_KEY)

/** 返回可用资源地址；小程序里未配置服务地址时返回空串，由调用方降级。 */
export function assetUrl(path: string): string {
  const base = getAssetBase()
  if (base) return `${base}${path}`
  return process.env.TARO_ENV === 'h5' ? path : ''
}
