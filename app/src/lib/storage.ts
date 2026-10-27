// 本机存储的稳健读写：优先小程序存储，H5/预览环境回退到 localStorage。
import Taro from '@tarojs/taro'

export function storageGet(key: string): string {
  try {
    const value = Taro.getStorageSync(key)
    if (value) return typeof value === 'string' ? value : String(value)
  } catch { /* 继续回退 */ }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key)
      if (!raw) return ''
      try { return JSON.parse(raw) as string } catch { return raw }
    }
  } catch { /* 忽略 */ }
  return ''
}

export function storageSet(key: string, value: string) {
  try { Taro.setStorageSync(key, value) } catch { /* 忽略 */ }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value))
  } catch { /* 忽略 */ }
}

export function storageRemove(key: string) {
  try { Taro.removeStorageSync(key) } catch { /* 忽略 */ }
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key)
  } catch { /* 忽略 */ }
}
