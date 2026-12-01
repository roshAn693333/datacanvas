import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Pin,
  Trash2,
  Code2,
  Terminal,
  AlertCircle,
  LoaderCircle,
} from 'lucide-react'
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
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

const PIE_COLORS = ['#36D9C5', '#FFFFFF', '#9CA3AF', '#60A5FA', '#F59E0B', '#A78BFA']

function parseNumber(value) {
  if (value === null || value === undefined) return 0
  const cleaned = String(value)
    .trim()
    .replace(/^[$₹€£]\s*/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : 0
}

function LiveDashboardSection({
  widgets = [],
  loading = false,
  onDeleteWidget,
  onChangeWidgetType,
}) {
  const [openSqlId, setOpenSqlId] = useState(null)

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Pin size={16} className="text-[#36D9C5]" />
          <h2 className="text-sm font-semibold text-white">
            Live SQL Dashboard
          </h2>
          <span className="rounded border border-[#292929] bg-[#111111] px-2 py-0.5 text-[11px] text-[#999999]">
            {widgets.length} pinned
          </span>
        </div>

        <Link
          to="/sql-editor"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#0D0D0D] px-3 py-1.5 text-xs text-[#CCCCCC] transition hover:border-[#555555] hover:text-white"
        >
          <Terminal size={13} />
          Pin New Query from SQL Editor
        </Link>
      </div>

      {loading && widgets.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#242424] bg-[#090909] py-10 text-xs text-[#888888]">
          <LoaderCircle size={15} className="animate-spin" />
          Evaluating live SQL widgets...
        </div>
      ) : widgets.length === 0 ? (
        <div className="flex flex-col items-center justify-between gap-4 rounded-xl border border-dashed border-[#2C2C2C] bg-[#090909] p-6 sm:flex-row">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Build your custom Live SQL Dashboard
            </h3>
            <p className="mt-1 text-xs text-[#888888]">
              Run any query or cross-dataset JOIN in the <strong className="text-[#CCCCCC]">SQL Editor</strong> and click <strong className="text-white">Pin to Dashboard</strong> to track live KPI cards, charts, and tables right here.
            </p>
          </div>

          <Link
            to="/sql-editor"
            className="shrink-0 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-[#D4D4D4]"
          >
            Open SQL Editor →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {widgets.map((widget) => {
            const rows = Array.isArray(widget.rows) ? widget.rows : []
            const columns = Array.isArray(widget.columns) ? widget.columns : []
            const xKey = widget.x_key || columns[0] || ''
            const yKey = widget.y_key || columns[columns.length - 1] || ''

            const chartData = rows.slice(0, 40).map((row) => ({
              label: String(row[xKey] ?? 'N/A'),
              value: parseNumber(row[yKey]),
            }))

            const firstRow = rows[0] || {}
            const rawKpiValue = firstRow[yKey] ?? Object.values(firstRow)[0] ?? '0'
            const numericKpi = parseNumber(rawKpiValue)
            const formattedKpi = Number.isFinite(Number(String(rawKpiValue).replace(/,/g, '')))
              ? numericKpi.toLocaleString()
              : String(rawKpiValue)

            return (
              <div
                key={widget.id}
                className="flex flex-col justify-between rounded-xl border border-[#242424] bg-[#090909] p-6 shadow-xl"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E1E1E] pb-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <h3 className="truncate text-base font-semibold text-white">
                        {widget.title}
                      </h3>
                      <span className="shrink-0 rounded border border-[#262626] bg-[#121212] px-2 py-0.5 text-xs text-[#888888]">
                        {widget.dataset_name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#7E7E7E]">
                      Live SQL · {rows.length} row{rows.length === 1 ? '' : 's'} · Executed in {widget.executionTimeMs ?? 0} ms
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Widget format"
                      value={widget.widget_type}
                      onChange={(e) => onChangeWidgetType(widget.id, e.target.value)}
                      className="rounded-md border border-[#2A2A2A] bg-[#121212] px-2.5 py-1.5 text-xs text-[#BBBBBB] outline-none hover:border-[#4A4A4A]"
                    >
                      <option value="kpi">KPI Card</option>
                      <option value="bar">Bar Chart</option>
                      <option value="line">Line Chart</option>
                      <option value="area">Area Chart</option>
                      <option value="pie">Pie Chart</option>
                      <option value="table">Data Table</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenSqlId((prev) => (prev === widget.id ? null : widget.id))
                      }
                      title="View pinned SQL"
                      className="rounded-md border border-[#2A2A2A] bg-[#121212] p-2 text-[#999999] hover:border-[#4A4A4A] hover:text-white"
                    >
                      <Code2 size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteWidget(widget.id)}
                      title="Unpin widget"
                      className="rounded-md border border-[#2A2A2A] bg-[#121212] p-2 text-[#999999] hover:border-[#5A2A2A] hover:text-[#F5A3A3]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Optional SQL Preview Drawer */}
                {openSqlId === widget.id && (
                  <pre className="mt-3 overflow-x-auto rounded-lg border border-[#222222] bg-[#050505] p-3.5 font-mono text-xs text-[#A3A3A3]">
                    {widget.query}
                  </pre>
                )}

                {/* Widget Visualization Body */}
                <div className="mt-5 flex-1">
                  {widget.error ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#452222] bg-[#1A1111] p-4 text-sm text-[#F5A3A3]">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{widget.error}</span>
                    </div>
                  ) : rows.length === 0 ? (
                    <div className="py-14 text-center text-sm text-[#777777]">
                      Query returned 0 rows.
                    </div>
                  ) : widget.widget_type === 'kpi' ? (
                    <div className="flex flex-col justify-center py-10 text-center">
                      <p className="text-6xl font-bold tracking-tight text-white">
                        {widget.value_prefix}
                        {formattedKpi}
                        {widget.value_suffix}
                      </p>
                      <p className="mt-3 text-sm text-[#777777]">
                        Metric column: <span className="text-[#AAAAAA]">{yKey}</span>
                      </p>
                    </div>
                  ) : widget.widget_type === 'bar' ? (
                    <div className="h-[360px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 12, right: 12, left: -10, bottom: 24 }}>
                          <CartesianGrid stroke="#202020" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} dy={10} />
                          <YAxis tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#111111',
                              border: '1px solid #333333',
                              borderRadius: '8px',
                              color: '#FFFFFF',
                              fontSize: '13px',
                            }}
                          />
                          <Bar dataKey="value" fill="#36D9C5" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : widget.widget_type === 'line' ? (
                    <div className="h-[360px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 12, right: 12, left: -10, bottom: 24 }}>
                          <CartesianGrid stroke="#202020" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} dy={10} />
                          <YAxis tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#111111',
                              border: '1px solid #333333',
                              borderRadius: '8px',
                              color: '#FFFFFF',
                              fontSize: '13px',
                            }}
                          />
                          <Line type="monotone" dataKey="value" stroke="#36D9C5" strokeWidth={3} dot={{ r: 4, fill: '#36D9C5' }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : widget.widget_type === 'area' ? (
                    <div className="h-[360px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -10, bottom: 24 }}>
                          <CartesianGrid stroke="#202020" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} dy={10} />
                          <YAxis tick={{ fill: '#888888', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#111111',
                              border: '1px solid #333333',
                              borderRadius: '8px',
                              color: '#FFFFFF',
                              fontSize: '13px',
                            }}
                          />
                          <Area type="monotone" dataKey="value" stroke="#36D9C5" fill="#36D9C5" fillOpacity={0.25} strokeWidth={2.5} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : widget.widget_type === 'pie' ? (
                    <div className="h-[380px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartData}
                            dataKey="value"
                            nameKey="label"
                            cx="50%"
                            cy="50%"
                            outerRadius={130}
                            label={({ label, percent }) => `${label} (${(percent * 100).toFixed(0)}%)`}
                          >
                            {chartData.map((_, idx) => (
                              <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#111111',
                              border: '1px solid #333333',
                              borderRadius: '8px',
                              color: '#FFFFFF',
                              fontSize: '13px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="max-h-[420px] overflow-auto rounded-lg border border-[#222222]">
                      <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 bg-[#121212] text-[#A3A3A3]">
                          <tr>
                            {columns.map((col) => (
                              <th key={col} className="whitespace-nowrap px-5 py-3.5 font-medium">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1B1B1B]">
                          {rows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-[#141414]">
                              {columns.map((col) => (
                                <td key={col} className="whitespace-nowrap px-5 py-3 text-[#D4D4D4]">
                                  {row[col] ?? '-'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default LiveDashboardSection