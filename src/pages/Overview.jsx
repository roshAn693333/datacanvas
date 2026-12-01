import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  Database,
  Rows3,
  Terminal,
  Bookmark,
  UploadCloud,
  ChartNoAxesCombined,
  ArrowUpRight,
  Activity,
  Clock3,
  FileCode2,
  LoaderCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

import DatasetAnalytics from '../components/DatasetAnalytics'
import UploadTrends from '../components/UploadTrends'
import DataInsights from '../components/DataInsights'
import QueryAnalytics from '../components/QueryAnalytics'
import LiveDashboardSection from '../components/LiveDashboardSection'

const API = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`

const quickLinks = [
  {
    title: 'SQL Editor',
    description: 'Write and execute SQL queries.',
    icon: Terminal,
    path: '/sql-editor',
    label: 'Explore editor',
    accent: '#36D9C5',
    badgeClass: 'border-[#36D9C5]/35 bg-[#36D9C5]/10 text-[#36D9C5]',
    hoverBorder: 'hover:border-[#36D9C5]/55',
  },
  {
    title: 'Import Data',
    description: 'Upload CSV, JSON and Excel files.',
    icon: UploadCloud,
    path: '/import',
    label: 'Import files',
    accent: '#38BDF8',
    badgeClass: 'border-sky-400/35 bg-sky-400/10 text-sky-400',
    hoverBorder: 'hover:border-sky-400/55',
  },
  {
    title: 'My Datasets',
    description: 'Manage your uploaded datasets.',
    icon: Database,
    path: '/datasets',
    label: 'View datasets',
    accent: '#818CF8',
    badgeClass: 'border-indigo-400/35 bg-indigo-400/10 text-indigo-400',
    hoverBorder: 'hover:border-indigo-400/55',
  },
  {
    title: 'Visualizations',
    description: 'Create charts from query results.',
    icon: ChartNoAxesCombined,
    path: '/visualizations',
    label: 'Explore charts',
    accent: '#FBBF24',
    badgeClass: 'border-amber-400/35 bg-amber-400/10 text-amber-400',
    hoverBorder: 'hover:border-amber-400/55',
  },
]

function getDateKey(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatDate(value) {
  if (!value) return 'Date unavailable'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function CustomActivityTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null

  const value = payload[0]?.value ?? 0
  const fullDate = payload[0]?.payload?.fullDate || label

  return (
    <div className="rounded-xl border border-[#36D9C5]/45 bg-[#0C1017]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md">
      <p className="text-[11px] font-medium uppercase tracking-wider text-[#8892A0]">
        {fullDate}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#36D9C5] shadow-[0_0_8px_#36D9C5]" />
        <span className="font-mono text-sm font-semibold text-white">
          {value} {value === 1 ? 'query' : 'queries'}
        </span>
      </div>
    </div>
  )
}

function Overview({ datasets = [] }) {
  const [queryHistory, setQueryHistory] = useState([])
  const [savedQueries, setSavedQueries] = useState([])
  const [pinnedWidgets, setPinnedWidgets] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingWidgets, setLoadingWidgets] = useState(true)
  const [apiError, setApiError] = useState(false)

  const fetchDashboardData = async () => {
    setLoading(true)
    setLoadingWidgets(true)
    setApiError(false)

    try {
      const [historyResponse, savedResponse, widgetsResponse] = await Promise.all([
        fetch(`${API}/queries/history`, {
          credentials: 'include',
        }),
        fetch(`${API}/queries/saved`, {
          credentials: 'include',
        }),
        fetch(`${API}/dashboards/widgets`, {
          credentials: 'include',
        }),
      ])

      if (!historyResponse.ok || !savedResponse.ok) {
        throw new Error('Unable to fetch dashboard data')
      }

      const historyData = await historyResponse.json()
      const savedData = await savedResponse.json()

      setQueryHistory(
        historyData.success ? historyData.history || [] : []
      )

      setSavedQueries(
        savedData.success ? savedData.savedQueries || [] : []
      )

      if (widgetsResponse.ok) {
        const widgetsData = await widgetsResponse.json()
        setPinnedWidgets(
          widgetsData.success ? widgetsData.widgets || [] : []
        )
      }
    } catch (error) {
      console.error('Dashboard data error:', error)
      setApiError(true)
    } finally {
      setLoading(false)
      setLoadingWidgets(false)
    }
  }

  useEffect(() => {
    fetchDashboardData()
  }, [])

  const handleDeleteWidget = async (widgetId) => {
    try {
      const response = await fetch(`${API}/dashboards/widgets/${widgetId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (response.ok) {
        setPinnedWidgets((prev) => prev.filter((w) => w.id !== widgetId))
      }
    } catch {
      // Ignore transient network failure
    }
  }

  const handleChangeWidgetType = async (widgetId, nextType) => {
    setPinnedWidgets((prev) =>
      prev.map((w) => (w.id === widgetId ? { ...w, widget_type: nextType } : w))
    )

    try {
      await fetch(`${API}/dashboards/widgets/${widgetId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ widgetType: nextType }),
      })
    } catch {
      // Revert on next full refresh if offline
    }
  }

  const totalRecords = datasets.reduce(
    (total, dataset) => total + Number(dataset.row_count || 0),
    0
  )

  const activityData = useMemo(() => {
    const days = []

    for (let i = 6; i >= 0; i--) {
      const date = new Date()
      date.setHours(0, 0, 0, 0)
      date.setDate(date.getDate() - i)

      const key = getDateKey(date)

      const count = queryHistory.filter(
        (item) => getDateKey(item.executed_at) === key
      ).length

      days.push({
        day: date.toLocaleDateString('en-US', {
          weekday: 'short',
        }),
        fullDate: date.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }),
        queries: count,
      })
    }

    return days
  }, [queryHistory])

  const activityStats = useMemo(() => {
    const total7d = activityData.reduce((sum, d) => sum + d.queries, 0)
    const peak = activityData.reduce((max, d) => Math.max(max, d.queries), 0)
    const avg = (total7d / 7).toFixed(1)
    return { total7d, peak, avg }
  }, [activityData])

  const recentActivity = useMemo(() => {
    const uploads = datasets.map((dataset) => ({
      id: `dataset-${dataset.id}`,
      type: 'INGEST',
      title: 'Dataset uploaded',
      description: `${dataset.name} · ${Number(
        dataset.row_count || 0
      ).toLocaleString()} records`,
      date: dataset.created_at,
      icon: UploadCloud,
      badgeClass: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
      iconClass: 'text-sky-400',
    }))

    const queries = queryHistory.map((query) => ({
      id: `query-${query.id}`,
      type: 'QUERY',
      title: 'SQL query executed',
      description: query.query,
      date: query.executed_at,
      icon: FileCode2,
      badgeClass: 'border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]',
      iconClass: 'text-[#36D9C5]',
    }))

    return [...uploads, ...queries]
      .filter((item) => item.date)
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5)
  }, [datasets, queryHistory])

  const statistics = [
    {
      title: 'Total Datasets',
      value: datasets.length.toLocaleString(),
      description: 'Uploaded data sources',
      icon: Database,
      accentLine: 'from-[#36D9C5] via-[#36D9C5]/40 to-transparent',
      iconBox: 'border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]',
      tag: 'SOURCES',
    },
    {
      title: 'Total Records',
      value: totalRecords.toLocaleString(),
      description: 'Records across datasets',
      icon: Rows3,
      accentLine: 'from-sky-400 via-sky-400/40 to-transparent',
      iconBox: 'border-sky-400/30 bg-sky-400/10 text-sky-400',
      tag: 'ROWS',
    },
    {
      title: 'Queries Executed',
      value: queryHistory.length.toLocaleString(),
      description: 'Total SQL executions',
      icon: Terminal,
      accentLine: 'from-indigo-400 via-indigo-400/40 to-transparent',
      iconBox: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-400',
      tag: 'ENGINE',
    },
    {
      title: 'Saved Queries',
      value: savedQueries.length.toLocaleString(),
      description: 'Your saved SQL scripts',
      icon: Bookmark,
      accentLine: 'from-amber-400 via-amber-400/40 to-transparent',
      iconBox: 'border-amber-400/30 bg-amber-400/10 text-amber-400',
      tag: 'SCRIPTS',
    },
  ]

  const summaryDenominator = Math.max(
    datasets.length,
    queryHistory.length,
    savedQueries.length,
    1
  )

  return (
    <div className="mx-auto max-w-[1600px] space-y-8 bg-black pb-8">

      {/* Welcome Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2.5">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#36D9C5]">
              WORKSPACE / OVERVIEW
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Engine Ready
            </span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Welcome to DataCanvas.
          </h1>

          <p className="mt-2 text-sm text-[#888888]">
            Your data. Your queries. Everything in one workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/import"
            className="flex w-fit items-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] via-[#2DD4BF] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_26px_rgba(54,217,197,0.32)] transition hover:brightness-110"
          >
            <UploadCloud size={16} />
            Import Data
          </Link>

          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="flex w-fit items-center gap-2 rounded-lg border border-[#292929] bg-[#090909] px-4 py-2.5 text-sm text-[#CCCCCC] transition hover:border-[#36D9C5]/50 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={loading ? 'animate-spin text-[#36D9C5]' : ''}
            />
            Refresh
          </button>
        </div>
      </section>

      {/* Statistics */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <Activity size={17} className="text-[#36D9C5]" />
          <h2 className="text-sm font-semibold text-white">
            Workspace Overview
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statistics.map((stat) => {
            const Icon = stat.icon

            return (
              <div
                key={stat.title}
                className="group relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#3A3A3A] hover:bg-[#0D0E11]"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${stat.accentLine} opacity-80 transition-opacity group-hover:opacity-100`}
                />

                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#666666]">
                      {stat.tag}
                    </span>
                    <p className="mt-0.5 text-sm text-[#B3B3B3]">
                      {stat.title}
                    </p>
                  </div>

                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${stat.iconBox}`}
                  >
                    <Icon size={18} />
                  </div>
                </div>

                <div className="mt-4 font-mono text-3xl font-semibold tabular-nums tracking-tight text-white">
                  {stat.value}
                </div>

                <p className="mt-2 text-xs text-[#777777]">
                  {stat.description}
                </p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Pinned Live SQL Dashboard Widgets */}
      <LiveDashboardSection
        widgets={pinnedWidgets}
        loading={loadingWidgets}
        onDeleteWidget={handleDeleteWidget}
        onChangeWidgetType={handleChangeWidgetType}
      />

      {/* Activity Chart */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">

        <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 xl:col-span-2">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#36D9C5] to-[#818CF8]" />

          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-white">
                  Query Activity
                </h2>
                <span className="rounded border border-[#36D9C5]/30 bg-[#36D9C5]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#36D9C5]">
                  TELEMETRY
                </span>
              </div>

              <p className="mt-1 text-xs text-[#888888]">
                SQL executions over the last seven days
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-lg border border-[#222222] bg-[#101216] px-2.5 py-1 text-right">
                <span className="block text-[10px] uppercase tracking-wider text-[#6E7785]">
                  Peak / Day
                </span>
                <span className="font-mono text-xs font-semibold text-sky-400">
                  {activityStats.peak}
                </span>
              </div>

              <div className="rounded-lg border border-[#222222] bg-[#101216] px-2.5 py-1 text-right">
                <span className="block text-[10px] uppercase tracking-wider text-[#6E7785]">
                  Daily Avg
                </span>
                <span className="font-mono text-xs font-semibold text-[#36D9C5]">
                  {activityStats.avg}
                </span>
              </div>

              <span className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 font-mono text-[11px] text-[#AAAAAA]">
                LAST 7 DAYS
              </span>
            </div>
          </div>

          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activityData}
                margin={{
                  top: 12,
                  right: 12,
                  left: -22,
                  bottom: 0,
                }}
              >
                <defs>
                  <linearGradient
                    id="queryStrokeGradient"
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="0"
                  >
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="55%" stopColor="#36D9C5" />
                    <stop offset="100%" stopColor="#818CF8" />
                  </linearGradient>

                  <linearGradient
                    id="queryGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#36D9C5"
                      stopOpacity={0.35}
                    />
                    <stop
                      offset="65%"
                      stopColor="#38BDF8"
                      stopOpacity={0.08}
                    />
                    <stop
                      offset="100%"
                      stopColor="#818CF8"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#1E222A"
                  strokeDasharray="3 5"
                  vertical={false}
                />

                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: '#8E96A4',
                    fontSize: 12,
                  }}
                  dy={10}
                />

                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: '#666E7A',
                    fontSize: 11,
                  }}
                />

                <Tooltip
                  cursor={{
                    stroke: '#36D9C5',
                    strokeWidth: 1,
                    strokeDasharray: '4 4',
                  }}
                  content={<CustomActivityTooltip />}
                />

                <Area
                  type="monotone"
                  dataKey="queries"
                  stroke="url(#queryStrokeGradient)"
                  strokeWidth={2.75}
                  fill="url(#queryGradient)"
                  dot={{
                    r: 3,
                    fill: '#090909',
                    stroke: '#36D9C5',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: '#36D9C5',
                    stroke: '#090909',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#242424] pt-4">
            <span className="text-xs text-[#888888]">
              Total queries executed (all time)
            </span>

            <span className="font-mono text-sm font-semibold text-[#36D9C5]">
              {queryHistory.length.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Workspace Summary */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-transparent" />

          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white">
                Workspace Summary
              </h2>
              <Sparkles size={15} className="text-indigo-400" />
            </div>

            <p className="mt-1 text-xs text-[#888888]">
              Your current data environment
            </p>

            <div className="mt-6 space-y-5">
              {[
                {
                  label: 'Datasets',
                  value: datasets.length,
                  icon: Database,
                  iconColor: 'text-[#36D9C5]',
                  barColor: 'bg-[#36D9C5]',
                },
                {
                  label: 'Query History',
                  value: queryHistory.length,
                  icon: FileCode2,
                  iconColor: 'text-sky-400',
                  barColor: 'bg-sky-400',
                },
                {
                  label: 'Saved Queries',
                  value: savedQueries.length,
                  icon: Bookmark,
                  iconColor: 'text-indigo-400',
                  barColor: 'bg-indigo-400',
                },
              ].map((item) => {
                const Icon = item.icon
                const pct =
                  item.value > 0
                    ? Math.max(12, Math.round((item.value / summaryDenominator) * 100))
                    : 4

                return (
                  <div key={item.label} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Icon size={16} className={item.iconColor} />
                        <span className="text-sm text-[#B8C0CC]">
                          {item.label}
                        </span>
                      </div>

                      <span className="font-mono text-sm font-semibold tabular-nums text-white">
                        {item.value.toLocaleString()}
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#17191E]">
                      <div
                        className={`h-full rounded-full ${item.barColor} transition-all duration-500`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-[#22252C] bg-[#0E1015] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#8892A0]">
                Total stored records
              </p>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#36D9C5]">
                SQLITE STORE
              </span>
            </div>

            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
              {totalRecords.toLocaleString()}
            </p>

            <p className="mt-1 text-xs text-[#6E7785]">
              Across all uploaded datasets
            </p>
          </div>
        </div>
      </section>

      {/* Dataset Analytics */}
      <DatasetAnalytics datasets={datasets} />

      {/* Upload Trends */}
      <UploadTrends datasets={datasets} />

      {/* Data Insights */}
      <DataInsights datasets={datasets} />

      {/* Advanced Query Analytics */}
      <QueryAnalytics
        queryHistory={queryHistory}
        datasets={datasets}
      />

      {/* Quick Access */}
      <section>
        <div className="mb-4">
          <h2 className="font-semibold text-white">
            Quick Access
          </h2>

          <p className="mt-1 text-xs text-[#888888]">
            Jump straight into your workspace
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {quickLinks.map((item) => {
            const Icon = item.icon

            return (
              <Link
                key={item.title}
                to={item.path}
                className={`group rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:bg-[#0D0F13] ${item.hoverBorder}`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border ${item.badgeClass}`}
                  >
                    <Icon size={20} />
                  </div>

                  <ArrowUpRight
                    size={18}
                    className="text-[#666666] transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-white"
                  />
                </div>

                <h3 className="mt-5 font-semibold text-white">
                  {item.title}
                </h3>

                <p className="mt-2 text-xs text-[#888888]">
                  {item.description}
                </p>

                <p
                  className="mt-4 text-xs font-medium transition group-hover:translate-x-0.5"
                  style={{ color: item.accent }}
                >
                  {item.label} →
                </p>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-sky-400 to-transparent" />

        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-white">
              Recent Activity
            </h2>

            <p className="mt-1 text-xs text-[#888888]">
              Your latest workspace operations
            </p>
          </div>

          <Clock3 size={19} className="text-[#36D9C5]" />
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#888888]">
            <LoaderCircle size={17} className="animate-spin text-[#36D9C5]" />
            Loading activity...
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="py-8 text-center">
            <Activity
              size={25}
              className="mx-auto text-[#36D9C5]/70"
            />

            <p className="mt-3 text-sm text-[#BBBBBB]">
              No recent activity yet.
            </p>

            <p className="mt-1 text-xs text-[#777777]">
              Import a dataset or execute your first SQL query.
            </p>

            <Link
              to="/import"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] via-[#2DD4BF] to-[#38BDF8] px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(54,217,197,0.25)] transition hover:brightness-110"
            >
              <UploadCloud size={14} />
              Import Data
            </Link>
          </div>
        ) : (
          <div className="space-y-1.5">
            {recentActivity.map((item) => {
              const Icon = item.icon

              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-transparent px-3 py-3 transition hover:border-[#242830] hover:bg-[#101217]"
                >
                  <Icon
                    size={17}
                    className={`shrink-0 ${item.iconClass}`}
                  />

                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${item.badgeClass}`}
                  >
                    {item.type}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      {item.title}
                    </p>

                    <p className="mt-0.5 truncate font-mono text-xs text-[#8892A0]">
                      {item.description}
                    </p>
                  </div>

                  <span className="shrink-0 font-mono text-xs text-[#6E7785]">
                    {formatDate(item.date)}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {apiError && (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Unable to load query history or saved queries.
            Check whether your backend is running and refresh.
          </div>
        )}
      </section>
    </div>
  )
}

export default Overview