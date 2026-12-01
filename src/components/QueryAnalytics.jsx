import { useMemo } from 'react'

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'

import {
  Terminal,
  Database,
  TrendingUp,
} from 'lucide-react'

const USAGE_COLORS = ['#818CF8', '#36D9C5', '#38BDF8', '#A78BFA', '#2DD4BF']

function QueryAnalytics({
  queryHistory = [],
  datasets = [],
}) {
  const analytics = useMemo(() => {
    const usageMap = new Map()

    queryHistory.forEach((item) => {
      const datasetId = Number(item.dataset_id)

      if (!Number.isInteger(datasetId)) return

      const existing = usageMap.get(datasetId)

      if (existing) {
        existing.queries += 1
      } else {
        usageMap.set(datasetId, {
          id: datasetId,
          name: item.dataset_name || 'Unknown dataset',
          queries: 1,
        })
      }
    })

    const datasetUsage = Array.from(usageMap.values())
      .sort((a, b) => b.queries - a.queries)
      .slice(0, 5)

    const datasetsUsed = usageMap.size

    const mostUsedDataset = datasetUsage.length > 0
      ? datasetUsage[0]
      : null

    return {
      totalQueries: queryHistory.length,
      datasetsUsed,
      mostUsedDataset,
      datasetUsage,
    }
  }, [queryHistory])

  const summaryCards = [
    {
      title: 'Successful Queries',
      value: analytics.totalQueries.toLocaleString(),
      description: 'Queries in execution history',
      icon: Terminal,
      accentLine: 'from-[#36D9C5] via-[#36D9C5]/40 to-transparent',
      iconBox: 'border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]',
    },
    {
      title: 'Datasets Used',
      value: analytics.datasetsUsed.toLocaleString(),
      description: 'Distinct datasets queried',
      icon: Database,
      accentLine: 'from-sky-400 via-sky-400/40 to-transparent',
      iconBox: 'border-sky-400/30 bg-sky-400/10 text-sky-400',
    },
    {
      title: 'Most Used Dataset',
      value: analytics.mostUsedDataset
        ? analytics.mostUsedDataset.name
        : 'N/A',
      description: analytics.mostUsedDataset
        ? `${analytics.mostUsedDataset.queries} queries executed`
        : 'No query activity yet',
      icon: TrendingUp,
      accentLine: 'from-indigo-400 via-indigo-400/40 to-transparent',
      iconBox: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-400',
    },
  ]

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-white">
            Advanced Query Analytics
          </h2>

          <p className="mt-1 text-xs text-[#888888]">
            Understand how you interact with your datasets
          </p>
        </div>

        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-400">
          QUERY ENGINE
        </span>
      </div>

      {/* Query Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {summaryCards.map((item) => {
          const Icon = item.icon

          return (
            <div
              key={item.title}
              className="group relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#3E4554] hover:bg-[#0D0F14]"
            >
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${item.accentLine} opacity-80 transition-opacity group-hover:opacity-100`}
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-[#A3ABB8]">
                  {item.title}
                </span>

                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border ${item.iconBox}`}
                >
                  <Icon
                    size={16}
                    className="shrink-0"
                  />
                </div>
              </div>

              <div
                className="mt-5 truncate font-mono text-2xl font-semibold tracking-tight text-white"
                title={String(item.value)}
              >
                {item.value}
              </div>

              <p className="mt-2 text-xs text-[#777777]">
                {item.description}
              </p>
            </div>
          )
        })}
      </div>

      {/* Frequently Used Datasets */}
      <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-indigo-400/40">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5]/60 to-transparent" />

        <div className="mb-6">
          <h3 className="font-semibold text-white">
            Frequently Used Datasets
          </h3>

          <p className="mt-1 text-xs text-[#888888]">
            Top five datasets ranked by successful SQL executions
          </p>
        </div>

        {analytics.datasetUsage.length === 0 ? (
          <div className="flex h-[230px] flex-col items-center justify-center text-center">
            <p className="text-sm text-[#BBBBBB]">
              No query activity available.
            </p>

            <p className="mt-1 text-xs text-[#777777]">
              Execute SQL queries to see dataset usage analytics.
            </p>
          </div>
        ) : (
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.datasetUsage}
                layout="vertical"
                margin={{
                  top: 5,
                  right: 20,
                  left: 15,
                  bottom: 5,
                }}
              >
                <CartesianGrid
                  stroke="#1E232B"
                  strokeDasharray="3 5"
                  horizontal={false}
                />

                <XAxis
                  type="number"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: '#8E96A4',
                    fontSize: 11,
                  }}
                />

                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: '#C4CCD6',
                    fontSize: 11,
                  }}
                />

                <Tooltip
                  cursor={{ fill: '#12161E' }}
                  contentStyle={{
                    backgroundColor: '#0D1117',
                    border: '1px solid rgba(129, 140, 248, 0.45)',
                    borderRadius: '10px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [
                    value,
                    'Successful queries',
                  ]}
                />

                <Bar
                  dataKey="queries"
                  name="Queries"
                  fill="#818CF8"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                >
                  {analytics.datasetUsage.map((entry, idx) => (
                    <Cell
                      key={`usage-${entry.id}-${idx}`}
                      fill={USAGE_COLORS[idx % USAGE_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-[#242424] pt-4">
          <span className="text-xs text-[#888888]">
            Datasets displayed
          </span>

          <span className="font-mono text-sm font-semibold text-indigo-400">
            {analytics.datasetUsage.length} / {analytics.datasetsUsed}
          </span>
        </div>
      </div>
    </section>
  )
}

export default QueryAnalytics