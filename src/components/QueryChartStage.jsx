import { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts'
import { BarChart3 } from 'lucide-react'

export const CHART_COLORS = [
  '#36D9C5',
  '#6366F1',
  '#06B6D4',
  '#F59E0B',
  '#EC4899',
  '#10B981',
  '#A78BFA',
  '#60A5FA',
]

export function parseLooseNumber(val) {
  if (val === null || val === undefined) return null
  const str = String(val).trim()
  if (!str) return null
  const cleaned = str
    .replace(/^[$₹€£]\s*/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
    .trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null

  return (
    <div className="rounded-lg border border-[#333333] bg-[#111111] px-3.5 py-2.5 text-xs text-white shadow-xl">
      {label !== undefined && label !== null && (
        <p className="mb-1 font-semibold text-white">{label}</p>
      )}
      {payload.map((entry, index) => (
        <p
          key={`${entry.name || entry.dataKey || 'val'}-${index}`}
          className="mt-0.5 text-[#D4D4D4]"
          style={{ color: entry.color || '#36D9C5' }}
        >
          {entry.name || entry.dataKey}:{' '}
          <strong className="text-white">
            {Number(entry.value || 0).toLocaleString()}
          </strong>
        </p>
      ))}
    </div>
  )
}

function QueryChartStage({
  columns = [],
  rows = [],
  chartType = 'bar',
  xKey = '',
  yKey = '',
  heightClass = 'h-[320px]',
  title = '',
  subtitle = '',
  rightSlot = null,
}) {
  const xLabel =
    columns.find((c) => (typeof c === 'string' ? c : c.key) === xKey)?.label ||
    xKey ||
    'Category'
  const yLabel =
    columns.find((c) => (typeof c === 'string' ? c : c.key) === yKey)?.label ||
    yKey ||
    'Value'

  const chartData = useMemo(() => {
    if (!Array.isArray(rows) || !rows.length || !xKey || !yKey) return []
    return rows.slice(0, 35).map((row) => ({
      name: String(row[xKey] ?? 'N/A'),
      value: parseLooseNumber(row[yKey]) ?? 0,
    }))
  }, [rows, xKey, yKey])

  const axisStyle = { fill: '#888888', fontSize: 11 }

  return (
    <div className="rounded-xl border border-[#242424] bg-[#090909] p-5">
      {(title || subtitle || rightSlot) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1E1E1E] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg border border-[#2B2B2B] bg-[#141414] p-2">
              <BarChart3 size={16} className="text-[#36D9C5]" />
            </div>
            <div>
              {title && (
                <h3 className="text-sm font-semibold text-white">{title}</h3>
              )}
              {subtitle && (
                <p className="mt-0.5 text-xs text-[#7E7E7E]">{subtitle}</p>
              )}
            </div>
          </div>

          {rightSlot && <div>{rightSlot}</div>}
        </div>
      )}

      {chartData.length === 0 ? (
        <div className="flex h-[240px] items-center justify-center rounded-lg border border-dashed border-[#262626] bg-[#0D0D0D] text-xs text-[#777777]">
          Select X and Y columns from query results to render visualization.
        </div>
      ) : (
        <div className={`${heightClass} w-full rounded-xl border border-[#202020] bg-[#070707] p-3`}>
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'pie' ? (
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="48%"
                  outerRadius={95}
                  innerRadius={36}
                  paddingAngle={2}
                  stroke="#070707"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`${entry.name}-${idx}`}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  wrapperStyle={{ color: '#A3A3A3', fontSize: '11px' }}
                />
              </PieChart>
            ) : chartType === 'line' ? (
              <LineChart
                data={chartData}
                margin={{ top: 12, right: 16, left: -8, bottom: 16 }}
              >
                <CartesianGrid stroke="#1E1E1E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={yLabel}
                  stroke="#36D9C5"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                  dot={{ r: 3.5, fill: '#36D9C5' }}
                  activeDot={{ r: 5.5 }}
                />
              </LineChart>
            ) : chartType === 'area' ? (
              <AreaChart
                data={chartData}
                margin={{ top: 12, right: 16, left: -8, bottom: 16 }}
              >
                <CartesianGrid stroke="#1E1E1E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  name={`${yLabel} (${xLabel})`}
                  stroke="#36D9C5"
                  fill="#36D9C5"
                  fillOpacity={0.22}
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 16, left: -8, bottom: 16 }}
              >
                <CartesianGrid stroke="#1E1E1E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  stroke="#333333"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="value"
                  name={yLabel}
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`${entry.name}-${idx}`}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

export default QueryChartStage