import { useMemo } from 'react'

import {
  BarChart,
  Bar,
  XAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

function UploadTrends({ datasets = [] }) {
  const chartData = useMemo(() => {
    const days = []

    for (let i = 6; i >= 0; i--) {
      const date = new Date()
      date.setHours(0, 0, 0, 0)
      date.setDate(date.getDate() - i)

      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')

      const dateKey = `${year}-${month}-${day}`

      const uploads = datasets.filter((dataset) => {
        if (!dataset.created_at) return false

        const uploadDate = new Date(dataset.created_at)

        if (Number.isNaN(uploadDate.getTime())) return false

        const uploadYear = uploadDate.getFullYear()
        const uploadMonth = String(
          uploadDate.getMonth() + 1
        ).padStart(2, '0')
        const uploadDay = String(
          uploadDate.getDate()
        ).padStart(2, '0')

        const uploadDateKey = `${uploadYear}-${uploadMonth}-${uploadDay}`

        return uploadDateKey === dateKey
      }).length

      days.push({
        day: date.toLocaleDateString('en-US', {
          weekday: 'short',
        }),
        uploads,
      })
    }

    return days
  }, [datasets])

  const totalUploads = chartData.reduce(
    (total, day) => total + day.uploads,
    0
  )

  const hasUploads = totalUploads > 0

  return (
    <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-sky-400/40">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#818CF8]/60 to-transparent" />

      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">
            Upload Trends
          </h2>

          <p className="mt-1 text-xs text-[#888888]">
            Dataset uploads over the last seven days
          </p>
        </div>

        <span className="rounded border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] font-medium text-sky-400">
          7D STREAM
        </span>
      </div>

      {!hasUploads ? (
        <div className="flex h-[230px] flex-col items-center justify-center text-center">
          <p className="text-sm text-[#BBBBBB]">
            No recent uploads.
          </p>

          <p className="mt-1 text-xs text-[#777777]">
            Upload datasets to see your upload trends here.
          </p>
        </div>
      ) : (
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{
                top: 5,
                right: 10,
                left: -20,
                bottom: 5,
              }}
            >
              <defs>
                <linearGradient id="uploadBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity={1} />
                  <stop offset="100%" stopColor="#818CF8" stopOpacity={0.55} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="#1E232B"
                strokeDasharray="3 5"
                vertical={false}
              />

              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: '#8E96A4',
                  fontSize: 11,
                }}
              />

              <Tooltip
                cursor={{ fill: '#12161E' }}
                contentStyle={{
                  backgroundColor: '#0D1117',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  borderRadius: '10px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                }}
                formatter={(value) => [
                  value,
                  'Datasets uploaded',
                ]}
              />

              <Bar
                dataKey="uploads"
                name="Uploads"
                fill="url(#uploadBarGrad)"
                radius={[6, 6, 0, 0]}
                barSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-[#242424] pt-4">
        <span className="text-xs text-[#888888]">
          Uploads in the last 7 days
        </span>

        <span className="font-mono text-sm font-semibold text-sky-400">
          {totalUploads}
        </span>
      </div>
    </section>
  )
}

export default UploadTrends