import type { ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export function TopBar({ title, right }: { title: string; right?: ReactNode }) {
  const navigate = useNavigate()
  return <header className="topbar">
    <button className="icon-button" onClick={() => navigate(-1)} aria-label="返回"><ArrowLeft size={21} /></button>
    <h1>{title}</h1>
    <div className="topbar-right">{right}</div>
  </header>
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="section-title"><h2>{children}</h2>{aside}</div>
}

export function StoryDialog({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <section className="story-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <button className="dialog-close icon-button" onClick={onClose} aria-label="关闭"><X size={20} /></button>
      <p className="eyebrow">风物志 · 全文</p>
      <h2 id="dialog-title">{title}</h2>
      {subtitle && <p className="dialog-subtitle">{subtitle}</p>}
      <div className="dialog-content">{children}</div>
      <button className="primary-button" onClick={onClose}>读完了，继续走</button>
    </section>
  </div>
}

export function Toast({ message }: { message: string }) {
  return <div className="toast" role="status">{message}</div>
}
