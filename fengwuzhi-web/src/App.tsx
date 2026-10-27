import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import SpotDetail from './pages/SpotDetail'
import Walk, { AutoWalk } from './pages/Walk'
import MapSettings from './pages/MapSettings'
import './App.css'

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])
  return <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/walk" element={<AutoWalk />} />
    <Route path="/walk/:spotId" element={<Walk />} />
    <Route path="/spot/:id" element={<SpotDetail />} />
    <Route path="/settings/map" element={<MapSettings />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
}
