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

const BAR_COLORS = ['#36D9C5', '#38BDF8', '#818CF8', '#2DD4BF', '#A78BFA']

function DatasetAnalytics({ datasets = [] }) {
  const chartData = [...datasets]
    .map((dataset) => ({
      name: dataset.name || 'Untitled dataset',
      records: Number(dataset.row_count || 0),
    }))
    .sort((a, b) => b.records - a.records)
    .slice(0, 5)

  const hasData = chartData.length > 0

  return (
    <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#36D9C5]/40">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8]/60 to-transparent" />

      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">
            Dataset Analytics
          </h2>

          <p className="mt-1 text-xs text-[#888888]">
            Record distribution across your largest datasets
          </p>
        </div>

        <span className="rounded border border-[#36D9C5]/30 bg-[#36D9C5]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#36D9C5]">
          TOP 5
        </span>
      </div>

      {!hasData ? (
        <div className="flex h-[230px] flex-col items-center justify-center text-center">
          <p className="text-sm text-[#BBBBBB]">
            No datasets available yet.
          </p>

          <p className="mt-1 text-xs text-[#777777]">
            Import a dataset to see its analytics here.
          </p>
        </div>
      ) : (
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{
                top: 5,
                right: 20,
                left: 15,
                bottom: 5,
              }}
            >
              <defs>
                <linearGradient id="datasetBarGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.85} />
                  <stop offset="100%" stopColor="#36D9C5" stopOpacity={1} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="#1E232B"
                strokeDasharray="3 5"
                horizontal={false}
              />

              <XAxis
                type="number"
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
                width={100}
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
                  border: '1px solid rgba(54, 217, 197, 0.4)',
                  borderRadius: '10px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                }}
                formatter={(value) => [
                  Number(value).toLocaleString(),
                  'Records',
                ]}
              />

              <Bar
                dataKey="records"
                name="Records"
                fill="url(#datasetBarGrad)"
                radius={[0, 6, 6, 0]}
                barSize={22}
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`cell-${entry.name}-${idx}`}
                    fill={BAR_COLORS[idx % BAR_COLORS.length]}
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

        <span className="font-mono text-sm font-semibold text-[#36D9C5]">
          {chartData.length} / {datasets.length}
        </span>
      </div>
    </section>
  )
}

export default DatasetAnalytics