import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Code2,
  Database,
  Upload,
  History,
  Bookmark,
  ChartNoAxesColumn,
  FileText,
  Box,
  ChevronUp,
  LogOut,
  UserRound,
} from 'lucide-react'

import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const CANVAS_FOUR_COLORS = [
  '#36D9C5', // Teal-Cyan
  '#38BDF8', // Sky Blue
  '#818CF8', // Indigo
  '#FBBF24', // Amber
]

function interpolateHexColor(hexA, hexB, factor) {
  const a = parseInt(hexA.replace('#', ''), 16)
  const b = parseInt(hexB.replace('#', ''), 16)

  const ar = (a >> 16) & 0xff
  const ag = (a >> 8) & 0xff
  const ab = a & 0xff

  const br = (b >> 16) & 0xff
  const bg = (b >> 8) & 0xff
  const bb = b & 0xff

  const rr = Math.round(ar + (br - ar) * factor)
  const rg = Math.round(ag + (bg - ag) * factor)
  const rb = Math.round(ab + (bb - ab) * factor)

  return `#${((1 << 24) + (rr << 16) + (rg << 8) + rb).toString(16).slice(1)}`
}

function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [accountOpen, setAccountOpen] = useState(false)
  const [canvasTextColor, setCanvasTextColor] = useState(CANVAS_FOUR_COLORS[0])

  useEffect(() => {
    let frameId
    let startTime = null
    let currentIndex = 0
    const cycleDurationMs = 25000 // 25 seconds per color transition

    const step = (timestamp) => {
      if (!startTime) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / cycleDurationMs, 1)

      const nextIndex = (currentIndex + 1) % CANVAS_FOUR_COLORS.length
      setCanvasTextColor(
        interpolateHexColor(
          CANVAS_FOUR_COLORS[currentIndex],
          CANVAS_FOUR_COLORS[nextIndex],
          progress
        )
      )

      if (progress >= 1) {
        startTime = timestamp
        currentIndex = nextIndex
      }

      frameId = requestAnimationFrame(step)
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [])

  const navigation = [
    { name: 'Overview', path: '/', icon: LayoutDashboard, accent: '#36D9C5' },
    { name: 'SQL Editor', path: '/sql-editor', icon: Code2, accent: '#38BDF8' },
    { name: 'My Datasets', path: '/datasets', icon: Database, accent: '#818CF8' },
    { name: 'Import Data', path: '/import', icon: Upload, accent: '#FBBF24' },
    { name: 'Query History', path: '/history', icon: History, accent: '#36D9C5' },
    { name: 'Saved Queries', path: '/saved-queries', icon: Bookmark, accent: '#38BDF8' },
    { name: 'Visualizations', path: '/visualizations', icon: ChartNoAxesColumn, accent: '#818CF8' },
    { name: 'Report Builder', path: '/report-builder', icon: FileText, accent: '#FBBF24' },
  ]

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U'

  return (
    <aside className="flex h-screen w-[260px] shrink-0 flex-col border-r border-[#262626] bg-black px-5 py-6 text-white">

      {/* Clickable Branding -> redirects to Overview (/) */}
      <Link
        to="/"
        onClick={() => setAccountOpen(false)}
        aria-label="Go to DataCanvas Overview"
        className="mb-12 flex items-center gap-3 rounded-xl px-2 py-1 transition-opacity hover:opacity-90 focus:outline-none"
      >
        <Box size={34} strokeWidth={1.6} className="shrink-0 text-white" />
        <span className="text-2xl font-bold tracking-tight">
          <span className="text-white">Data</span>
          <span style={{ color: canvasTextColor }}>Canvas</span>
        </span>
      </Link>

      {/* Workspace navigation */}
      <div className="mb-4 flex items-center justify-between px-2 text-xs font-semibold uppercase tracking-wider text-[#666666]">
        <span>Workspace</span>
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-[#36D9C5]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#818CF8]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
        </span>
      </div>

      <nav className="flex flex-col gap-2">
        {navigation.map((item) => {
          const Icon = item.icon

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `group relative flex items-center gap-4 rounded-xl px-4 py-3 text-sm transition-colors ${
                  isActive
                    ? 'bg-[#171717] font-semibold text-white'
                    : 'text-[#A3A3A3] hover:bg-[#121212] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      className="h-4 w-[3px] shrink-0 rounded-full"
                      style={{ backgroundColor: item.accent }}
                    />
                  )}
                  <Icon
                    size={20}
                    style={isActive ? { color: item.accent } : undefined}
                    className="shrink-0 transition-colors"
                  />
                  <span className="truncate">{item.name}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom account section */}
      <div className="relative mt-auto border-t border-[#262626] pt-5">

        {/* Account dropdown */}
        {accountOpen && (
          <div className="absolute bottom-[76px] left-0 z-50 w-full overflow-hidden rounded-xl border border-[#333333] bg-[#111111] p-2 shadow-2xl">

            <button
              onClick={() => {
                setAccountOpen(false)
                navigate('/profile')
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-[#A3A3A3] transition hover:bg-[#222222] hover:text-white"
            >
              <UserRound size={18} className="text-[#36D9C5]" />
              My Profile
            </button>

            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-[#A3A3A3] transition hover:bg-[#222222] hover:text-white"
            >
              <LogOut size={18} className="text-[#FBBF24]" />
              Sign Out
            </button>

          </div>
        )}

        {/* Clickable user card */}
        <button
          onClick={() => setAccountOpen(!accountOpen)}
          className={`flex w-full items-center gap-3 rounded-xl border px-2.5 py-3 text-left transition ${
            accountOpen
              ? 'border-[#333333] bg-[#171717]'
              : 'border-transparent hover:border-[#262626] hover:bg-[#141414]'
          }`}
        >
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-[2px] font-semibold"
            style={{
              background:
                'conic-gradient(from 135deg, #36D9C5, #38BDF8, #818CF8, #FBBF24, #36D9C5)',
            }}
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#141414] text-sm font-semibold text-white">
              {initial}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {user?.name || 'User'}
            </p>

            <p className="truncate text-xs text-[#737373]">
              @{user?.username || 'username'}
            </p>
          </div>

          <ChevronUp
            size={18}
            className={`text-[#737373] transition-transform ${
              accountOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

      </div>
    </aside>
  )
}

export default Sidebar