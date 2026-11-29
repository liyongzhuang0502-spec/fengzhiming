import { useState } from 'react'
import { Check, Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { TopBar, Toast } from '../components/Chrome'
import { clearLocalKeys, getMapConfig, hasLocalKeys, saveLocalKeys, type MapConfig } from '../lib/amap'

type Field = 'jsapiKey' | 'securityJsCode' | 'webServiceKey'
const fields: { key: Field; label: string; hint: string }[] = [
  { key: 'jsapiKey', label: 'JS API Key', hint: '用于显示高德底图' },
  { key: 'securityJsCode', label: '安全密钥', hint: '与 JS API Key 配套使用' },
  { key: 'webServiceKey', label: 'Web 服务 Key', hint: '用于关键词与附近搜索' },
]
const empty = { jsapiKey: '', securityJsCode: '', webServiceKey: '' }

export default function MapSettings() {
  const existing = getMapConfig()
  const [config, setConfig] = useState<MapConfig>(hasLocalKeys() ? existing : { ...empty, serviceHost: existing.serviceHost })
  const [visible, setVisible] = useState<Record<Field, boolean>>({ jsapiKey: false, securityJsCode: false, webServiceKey: false })
  const [bulk, setBulk] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [toast, setToast] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const recognize = () => {
    const tokens = bulk.match(/[A-Za-z0-9]{32}/g) || []
    if (!tokens.length) { setMessage('没有识别到 32 位 Key，请检查是否复制完整。'); return }
    const next = { ...config }
    const lines = bulk.split(/\n|；|;/)
    lines.forEach((line) => {
      const token = line.match(/[A-Za-z0-9]{32}/)?.[0]
      if (!token) return
      if (/安全|security|jscode/i.test(line)) next.securityJsCode = token
      else if (/web|服务/i.test(line)) next.webServiceKey = token
      else if (/js\s*api|jsapi|javascript/i.test(line)) next.jsapiKey = token
    })
    const unassigned = tokens.filter((t) => !Object.values(next).includes(t))
    ;(['jsapiKey', 'securityJsCode', 'webServiceKey'] as Field[]).forEach((field) => { if (!next[field] && unassigned.length) next[field] = unassigned.shift()! })
    setConfig(next); setMessage(`已识别 ${tokens.length} 项。未带名称的 Key 按 JS API、安全密钥、Web 服务顺序填入，请核对后再保存。`); setErrors({})
  }

  const validate = () => {
    const next: Partial<Record<Field, string>> = {}
    fields.forEach(({ key, label }) => { if (!/^[A-Za-z0-9]{32}$/.test(config[key])) next[key] = `${label} 应为 32 位字母或数字` })
    setErrors(next)
    return Object.keys(next).length === 0
  }
  const save = () => {
    if (!validate()) { setMessage('还有项目需要检查，保存前请修正标红内容。'); return }
    saveLocalKeys(config)
    setToast('已保存到本机，正在重新载入')
    setTimeout(() => window.location.reload(), 650)
  }
  const clear = () => {
    clearLocalKeys(); setConfig({ ...empty, serviceHost: existing.serviceHost }); setBulk(''); setErrors({}); setConfirmClear(false)
    setMessage('本机 Key 已清除，真实底图、搜索与步行规划将不可用，直到重新填写。'); setToast('已清除本机配置')
    setTimeout(() => setToast(''), 2200)
  }

  return <main className="settings-page page-shell inner-page">
    <TopBar title="地图与搜索" />
    <section className="settings-intro"><span><KeyRound size={25} /></span><div><h1>钥匙只留在本机</h1><p>填入自己的高德开发者配置。Key 仅保存于当前浏览器，不上传、不写进工程，也不会出现在日志里。</p></div></section>
    <div className="privacy-note"><ShieldCheck size={18} /><p>底图与搜索是两条独立链路：一项配置失败，另一项仍可使用。清除浏览器数据会同时清除本机 Key 和随行进度。</p></div>

    <section className="bulk-section">
      <div className="section-title"><h2>整段粘贴，自动分辨</h2><span>三项可一次填入</span></div>
      <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'例如：\nJS API Key：xxxxxxxx…\n安全密钥：xxxxxxxx…\nWeb 服务 Key：xxxxxxxx…'} rows={5} />
      <button className="secondary-button" onClick={recognize}><Sparkles size={17} />识别并填入</button>
    </section>

    <section className="key-fields">
      {fields.map((field) => <label className="key-field" key={field.key}>
        <span><strong>{field.label}</strong><small>{field.hint}</small></span>
        <div className={errors[field.key] ? 'input-wrap has-error' : 'input-wrap'}>
          <input type={visible[field.key] ? 'text' : 'password'} value={config[field.key]} onChange={(e) => { setConfig({ ...config, [field.key]: e.target.value.trim() }); setErrors({ ...errors, [field.key]: undefined }) }} placeholder="输入 32 位配置" autoComplete="off" spellCheck={false} maxLength={32} aria-invalid={Boolean(errors[field.key])} />
          <span className="char-count">{config[field.key].length}/32</span>
          <button type="button" onClick={() => setVisible({ ...visible, [field.key]: !visible[field.key] })} aria-label={`${visible[field.key] ? '隐藏' : '显示'}${field.label}`}>{visible[field.key] ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
        {errors[field.key] && <em>{errors[field.key]}</em>}
      </label>)}
    </section>
    {message && <p className="settings-message" role="status">{message}</p>}
    <button className="primary-button save-keys" onClick={save}><Check size={19} />保存到本机并重载</button>
    {hasLocalKeys() && <button className="clear-keys" onClick={() => setConfirmClear(true)}><Trash2 size={17} />清除本机 Key，回到平台配置</button>}
    <section className="settings-help"><h2>配置后有什么变化？</h2><dl><div><dt>真实底图</dt><dd>读取 JS API Key 与安全密钥；8 秒未出图会自动回落为离线站点示意图。</dd></div><div><dt>景区搜索</dt><dd>使用 Web 服务 Key 请求关键词与附近搜索；本机模式下由浏览器直连高德。</dd></div><div><dt>距离与方向</dt><dd>由设备定位在本地计算，坐标先转为 GCJ-02；直线距离不会冒充导航里程。</dd></div></dl></section>
    {confirmClear && <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setConfirmClear(false)}><section className="confirm-dialog" role="alertdialog" aria-modal="true"><h2>清除本机 Key？</h2><p>清除后会回到平台配置，已经记录的随行进度不会受影响。</p><div><button onClick={() => setConfirmClear(false)}>取消</button><button onClick={clear}>确认清除</button></div></section></div>}
    {toast && <Toast message={toast} />}
  </main>
}
