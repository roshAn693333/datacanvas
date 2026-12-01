import { useEffect, useMemo, useState } from 'react'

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
  Legend,
} from 'recharts'

import {
  ChartNoAxesColumn,
  Download,
  History,
} from 'lucide-react'

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`
const HISTORY_URL = `${API_BASE}/queries/history`
const EXECUTE_URL = `${API_BASE}/queries/execute`

function isValidNumeric(value) {
  if (value === null || value === undefined) return false
  if (typeof value === 'boolean') return false
  const str = String(value).trim()
  if (str === '') return false
  return Number.isFinite(Number(str))
}

function Visualization({ queryResults, datasets = [] }) {
  const [chartType, setChartType] = useState('bar')
  const [categoryColumn, setCategoryColumn] = useState('')
  const [valueColumn, setValueColumn] = useState('')
  const [exporting, setExporting] = useState(false)

  // Query history state (optional query-based visualization source)
  const [queryHistory, setQueryHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadingQueryExec, setLoadingQueryExec] = useState(false)
  const [selectedHistoryId, setSelectedHistoryId] = useState('')
  const [historyRows, setHistoryRows] = useState(null)
  const [activeQueryMeta, setActiveQueryMeta] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function fetchHistory() {
      setLoadingHistory(true)
      try {
        const res = await fetch(HISTORY_URL, { credentials: 'include' })
        const data = await res.json()
        if (!cancelled && res.ok && data.success && Array.isArray(data.history)) {
          setQueryHistory(data.history)
        }
      } catch {
        // Ignore history fetch errors
      } finally {
        if (!cancelled) setLoadingHistory(false)
      }
    }

    fetchHistory()
    return () => {
      cancelled = true
    }
  }, [])

  // When fresh queryResults arrive from parent, clear any overridden history rows
  useEffect(() => {
    if (queryResults?.results) {
      setHistoryRows(null)
      setSelectedHistoryId('')
      setActiveQueryMeta(null)
    }
  }, [queryResults])

  const results = historyRows !== null ? historyRows : (queryResults?.results || [])
  const hasAnySource = Boolean(
    (queryResults && Array.isArray(queryResults.results) && queryResults.results.length > 0) ||
      (historyRows && historyRows.length > 0)
  )

  const columns = useMemo(() => {
    return results.length > 0 ? Object.keys(results[0]) : []
  }, [results])

  const numericColumns = useMemo(() => {
    return columns.filter((column) =>
      results.some((row) => isValidNumeric(row[column]))
    )
  }, [columns, results])

  useEffect(() => {
    setCategoryColumn((prev) => (columns.includes(prev) ? prev : (columns[0] || '')))
    setValueColumn((prev) =>
      numericColumns.includes(prev) ? prev : (numericColumns[0] || '')
    )
  }, [columns, numericColumns])

  async function handleSelectHistoryQuery(historyId) {
    setSelectedHistoryId(historyId)

    if (!historyId) {
      setHistoryRows(null)
      setActiveQueryMeta(null)
      return
    }

    const item = queryHistory.find((h) => String(h.id) === String(historyId))
    if (!item) return

    const dsId =
      item.dataset_id ||
      datasets.find(
        (d) => d.name === item.dataset_name || d.table_name === item.dataset_name
      )?.id ||
      queryResults?.datasetId ||
      datasets[0]?.id ||
      ''

    setActiveQueryMeta({
      datasetName: item.dataset_name || 'Query',
      query: item.query || '',
    })

    if (!dsId || !item.query) return

    setLoadingQueryExec(true)
    try {
      const res = await fetch(EXECUTE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          datasetId: Number(dsId),
          query: item.query,
        }),
      })
      const result = await res.json()
      if (res.ok && result.success && Array.isArray(result.results)) {
        setHistoryRows(result.results)
      }
    } catch {
      // Keep current rows on error
    } finally {
      setLoadingQueryExec(false)
    }
  }

  const chartData = useMemo(() => {
    if (!categoryColumn || !valueColumn) return []

    const groupedData = new Map()

    results.forEach((row) => {
      const rawCat = row[categoryColumn]
      const category =
        rawCat === null || rawCat === undefined || String(rawCat).trim() === ''
          ? 'NULL'
          : String(rawCat)

      if (!isValidNumeric(row[valueColumn])) return

      const value = Number(String(row[valueColumn]).trim())
      groupedData.set(category, (groupedData.get(category) || 0) + value)
    })

    return Array.from(groupedData, ([name, value]) => ({
      name,
      value,
    }))
  }, [results, categoryColumn, valueColumn])

  const colors = [
    '#3B82F6',
    '#22C55E',
    '#F59E0B',
    '#A855F7',
    '#EC4899',
  ]

  const tooltipStyle = {
    backgroundColor: '#111111',
    border: '1px solid #333333',
    borderRadius: '8px',
    color: '#FFFFFF',
  }

  // Export chart with readings as a high-resolution PNG
  const handleExportPNG = async () => {
    if (!chartData.length || exporting) return

    setExporting(true)

    try {
      const width = 1400
      const height = 900
      const scale = 2

      const canvas = document.createElement('canvas')
      canvas.width = width * scale
      canvas.height = height * scale

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Canvas is not supported.')
      }

      ctx.scale(scale, scale)
      ctx.textAlign = 'left'

      // Background
      ctx.fillStyle = '#0A0A0A'
      ctx.fillRect(0, 0, width, height)

      // Header
      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 30px Arial'
      ctx.fillText(`${valueColumn} by ${categoryColumn}`, 55, 65)

      ctx.fillStyle = '#A3A3A3'
      ctx.font = '16px Arial'
      ctx.fillText(
        `DataCanvas | ${chartType.toUpperCase()} CHART`,
        55,
        100
      )

      ctx.fillStyle = '#525252'
      ctx.fillRect(55, 125, 1290, 1)

      const formatValue = (value) => {
        return Number(value).toLocaleString('en-IN', {
          maximumFractionDigits: 2,
        })
      }

      const drawText = (
        text,
        x,
        y,
        color = '#D4D4D4',
        font = '15px Arial'
      ) => {
        ctx.fillStyle = color
        ctx.font = font
        ctx.fillText(String(text), x, y)
      }

      const drawReadings = (items, startY = 290) => {
        const panelX = 950
        const panelWidth = 395

        ctx.fillStyle = '#111111'
        ctx.fillRect(panelX, 160, panelWidth, 680)

        ctx.strokeStyle = '#262626'
        ctx.lineWidth = 1
        ctx.strokeRect(panelX, 160, panelWidth, 680)

        drawText('DATA READINGS', panelX + 25, 200, '#FFFFFF', 'bold 18px Arial')
        drawText('Category', panelX + 25, 245, '#737373', 'bold 13px Arial')
        drawText('Value', panelX + 275, 245, '#737373', 'bold 13px Arial')

        ctx.strokeStyle = '#333333'
        ctx.beginPath()
        ctx.moveTo(panelX + 20, 260)
        ctx.lineTo(panelX + panelWidth - 20, 260)
        ctx.stroke()

        const maxItems = 15
        const visibleItems = items.slice(0, maxItems)

        visibleItems.forEach((item, index) => {
          const y = startY + index * 35
          if (y > 790) return

          const label = String(item.name)
          const shortLabel =
            label.length > 22 ? `${label.substring(0, 19)}...` : label

          drawText(shortLabel, panelX + 25, y, '#D4D4D4', '14px Arial')
          drawText(
            formatValue(item.value),
            panelX + 275,
            y,
            '#FFFFFF',
            'bold 14px Arial'
          )
        })

        if (items.length > maxItems) {
          drawText(
            `+ ${items.length - maxItems} more readings`,
            panelX + 25,
            790,
            '#737373',
            '13px Arial'
          )
        }
      }

      // PIE CHART
      if (chartType === 'pie') {
        const positiveData = chartData.filter((item) => item.value > 0)
        const total = positiveData.reduce((sum, item) => sum + item.value, 0)

        if (total <= 0) {
          throw new Error('Pie chart requires at least one positive value.')
        }

        const centerX = 460
        const centerY = 490
        const radius = 250

        let startAngle = -Math.PI / 2

        positiveData.forEach((item, index) => {
          const sliceAngle = (item.value / total) * Math.PI * 2

          ctx.beginPath()
          ctx.moveTo(centerX, centerY)
          ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle)
          ctx.closePath()

          ctx.fillStyle = colors[index % colors.length]
          ctx.fill()

          ctx.strokeStyle = '#0A0A0A'
          ctx.lineWidth = 4
          ctx.stroke()

          startAngle += sliceAngle
        })

        // Center text
        ctx.fillStyle = '#0A0A0A'
        ctx.beginPath()
        ctx.arc(centerX, centerY, 115, 0, Math.PI * 2)
        ctx.fill()

        ctx.textAlign = 'center'
        drawText('TOTAL', centerX, centerY - 10, '#737373', 'bold 16px Arial')
        drawText(
          formatValue(total),
          centerX,
          centerY + 30,
          '#FFFFFF',
          'bold 26px Arial'
        )
        ctx.textAlign = 'left'

        const panelX = 950

        ctx.fillStyle = '#111111'
        ctx.fillRect(panelX, 160, 395, 680)

        ctx.strokeStyle = '#262626'
        ctx.strokeRect(panelX, 160, 395, 680)

        drawText('DATA READINGS', panelX + 25, 200, '#FFFFFF', 'bold 18px Arial')

        positiveData.forEach((item, index) => {
          const y = 245 + index * 55
          if (y > 790) return

          const percentage = ((item.value / total) * 100).toFixed(1)

          ctx.fillStyle = colors[index % colors.length]
          ctx.fillRect(panelX + 25, y - 13, 17, 17)

          const label = String(item.name)
          const shortLabel =
            label.length > 23 ? `${label.substring(0, 20)}...` : label

          drawText(shortLabel, panelX + 55, y, '#D4D4D4', '14px Arial')
          drawText(
            formatValue(item.value),
            panelX + 55,
            y + 21,
            '#FFFFFF',
            'bold 13px Arial'
          )
          drawText(`${percentage}%`, panelX + 280, y, '#A3A3A3', 'bold 14px Arial')
        })

        if (positiveData.length > 10) {
          drawText(
            `Total categories: ${positiveData.length}`,
            panelX + 25,
            790,
            '#737373',
            '13px Arial'
          )
        }
      } else {
        // BAR, LINE, AND AREA CHARTS
        const plotX = 95
        const plotY = 210
        const plotWidth = 790
        const plotHeight = 540

        const values = chartData.map((item) => item.value)

        let minValue = Math.min(0, ...values)
        let maxValue = Math.max(0, ...values)

        if (minValue === maxValue) {
          maxValue = minValue + 1
        }

        const range = maxValue - minValue
        const padding = range * 0.12

        minValue -= padding
        maxValue += padding

        const zeroY =
          plotY + ((maxValue - 0) / (maxValue - minValue)) * plotHeight

        // Grid and Y-axis labels
        for (let i = 0; i <= 5; i++) {
          const value = maxValue - ((maxValue - minValue) / 5) * i
          const y = plotY + (plotHeight / 5) * i

          ctx.strokeStyle = '#262626'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(plotX, y)
          ctx.lineTo(plotX + plotWidth, y)
          ctx.stroke()

          drawText(formatValue(value), 20, y + 5, '#A3A3A3', '12px Arial')
        }

        const getY = (value) => {
          return (
            plotY + ((maxValue - value) / (maxValue - minValue)) * plotHeight
          )
        }

        const count = chartData.length
        const slotWidth = plotWidth / count

        // BAR CHART
        if (chartType === 'bar') {
          chartData.forEach((item, index) => {
            const centerX = plotX + slotWidth * (index + 0.5)
            const barWidth = Math.min(55, slotWidth * 0.65)
            const valueY = getY(item.value)

            ctx.fillStyle = '#3B82F6'
            ctx.fillRect(
              centerX - barWidth / 2,
              Math.min(valueY, zeroY),
              barWidth,
              Math.max(1, Math.abs(zeroY - valueY))
            )

            drawText(
              formatValue(item.value),
              centerX - 25,
              Math.max(plotY + 15, valueY - 12),
              '#FFFFFF',
              'bold 12px Arial'
            )

            if (count <= 15 || index % Math.ceil(count / 15) === 0) {
              const label =
                String(item.name).length > 12
                  ? `${String(item.name).substring(0, 10)}..`
                  : String(item.name)

              drawText(
                label,
                centerX - 25,
                plotY + plotHeight + 30,
                '#A3A3A3',
                '12px Arial'
              )
            }
          })
        }

        // LINE & AREA CHARTS
        if (chartType === 'line' || chartType === 'area') {
          const points = chartData.map((item, index) => ({
            x: plotX + slotWidth * (index + 0.5),
            y: getY(item.value),
            item,
          }))

          const strokeColor = chartType === 'area' ? '#38BDF8' : '#22C55E'

          if (chartType === 'area' && points.length > 0) {
            const gradient = ctx.createLinearGradient(0, plotY, 0, plotY + plotHeight)
            gradient.addColorStop(0, 'rgba(56, 189, 248, 0.42)')
            gradient.addColorStop(1, 'rgba(56, 189, 248, 0.03)')

            ctx.beginPath()
            ctx.moveTo(points[0].x, zeroY)
            points.forEach((point) => {
              ctx.lineTo(point.x, point.y)
            })
            ctx.lineTo(points[points.length - 1].x, zeroY)
            ctx.closePath()
            ctx.fillStyle = gradient
            ctx.fill()
          }

          ctx.beginPath()
          points.forEach((point, index) => {
            if (index === 0) {
              ctx.moveTo(point.x, point.y)
            } else {
              ctx.lineTo(point.x, point.y)
            }
          })

          ctx.strokeStyle = strokeColor
          ctx.lineWidth = 4
          ctx.stroke()

          points.forEach((point, index) => {
            ctx.beginPath()
            ctx.arc(point.x, point.y, 6, 0, Math.PI * 2)
            ctx.fillStyle = strokeColor
            ctx.fill()
            ctx.strokeStyle = '#0A0A0A'
            ctx.lineWidth = 2
            ctx.stroke()

            drawText(
              formatValue(point.item.value),
              point.x - 25,
              point.y - 15,
              '#FFFFFF',
              'bold 12px Arial'
            )

            if (count <= 15 || index % Math.ceil(count / 15) === 0) {
              const label =
                String(point.item.name).length > 12
                  ? `${String(point.item.name).substring(0, 10)}..`
                  : String(point.item.name)

              drawText(
                label,
                point.x - 25,
                plotY + plotHeight + 30,
                '#A3A3A3',
                '12px Arial'
              )
            }
          })
        }

        drawReadings(chartData, 290)
      }

      // Footer
      ctx.fillStyle = '#737373'
      ctx.font = '13px Arial'
      ctx.fillText('DataCanvas | Your Data. Your Canvas.', 55, 865)

      // Create PNG
      const blob = await new Promise((resolve) => {
        canvas.toBlob(resolve, 'image/png')
      })

      if (!blob) {
        throw new Error('Unable to create PNG image.')
      }

      const pngUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = pngUrl
      link.download = `datacanvas_${chartType}_chart.png`

      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      setTimeout(() => URL.revokeObjectURL(pngUrl), 1000)
    } catch (error) {
      console.error('PNG export failed:', error)
      alert(error.message || 'Unable to export chart.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-[#262626] bg-[#0A0A0A]">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262626] px-5 py-4">

        <div className="flex items-center gap-3">
          <ChartNoAxesColumn size={21} className="text-white" />

          <div>
            <h2 className="text-sm font-semibold text-white">
              Data Visualization
            </h2>

            <p className="text-xs text-[#737373]">
              Visualize your SQL query results
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">

          {['bar', 'line', 'area', 'pie'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setChartType(type)}
              className={`rounded-lg px-3 py-2 text-xs font-medium capitalize transition-colors ${
                chartType === type
                  ? 'bg-white text-black'
                  : 'border border-[#333333] text-[#A3A3A3] hover:bg-[#171717]'
              }`}
            >
              {type}
            </button>
          ))}

          {hasAnySource &&
            results.length > 0 &&
            numericColumns.length > 0 && (
              <button
                type="button"
                onClick={handleExportPNG}
                disabled={exporting || chartData.length === 0}
                className="flex items-center gap-2 rounded-lg border border-[#444444] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={15} />
                {exporting ? 'Exporting...' : 'Download PNG'}
              </button>
            )}

        </div>
      </div>

      <div className="p-5">

        {/* Recent Query Executions Selector */}
        {queryHistory.length > 0 && (
          <div className="mb-6 rounded-lg border border-[#262626] bg-[#111111] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="viz-query-history"
                className="flex items-center gap-1.5 text-xs text-[#A3A3A3]"
              >
                <History size={14} className="text-[#A3A3A3]" />
                Recent Query Executions
              </label>

              {loadingQueryExec && (
                <span className="text-xs text-[#737373]">
                  Loading query results...
                </span>
              )}
            </div>

            <select
              id="viz-query-history"
              value={selectedHistoryId}
              onChange={(event) => handleSelectHistoryQuery(event.target.value)}
              disabled={loadingHistory || loadingQueryExec}
              className="mt-2 w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
            >
              <option value="">
                {queryResults?.results?.length
                  ? 'Current SQL query results'
                  : 'Select a recent query execution...'}
              </option>
              {queryHistory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.dataset_name || 'Query'} — {String(item.query || '').slice(0, 75)}
                </option>
              ))}
            </select>

            {activeQueryMeta?.query && (
              <pre className="mt-2.5 overflow-x-auto rounded border border-[#222222] bg-[#0A0A0A] p-2.5 font-mono text-xs text-[#A3A3A3]">
                {activeQueryMeta.query}
              </pre>
            )}
          </div>
        )}

        {!hasAnySource || results.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center text-center">
            <ChartNoAxesColumn size={38} className="mb-4 text-[#525252]" />

            <p className="text-sm font-medium text-white">
              No query results available
            </p>

            <p className="mt-2 text-xs text-[#737373]">
              Execute a SQL query or choose a recent query execution to create a visualization.
            </p>
          </div>
        ) : numericColumns.length === 0 ? (
          <div className="flex h-[320px] items-center justify-center text-sm text-[#A3A3A3]">
            Your query must return at least one numeric column.
          </div>
        ) : (
          <>

            {/* Chart Configuration */}
            <div className="mb-6 flex flex-wrap gap-4">

              <div className="flex flex-col gap-2">
                <label className="text-xs text-[#A3A3A3]">
                  Category Column
                </label>

                <select
                  value={categoryColumn}
                  onChange={(event) => setCategoryColumn(event.target.value)}
                  className="rounded-lg border border-[#333333] bg-[#111111] px-3 py-2 text-sm text-white outline-none"
                >
                  {columns.map((column) => (
                    <option key={column} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs text-[#A3A3A3]">
                  Value Column
                </label>

                <select
                  value={valueColumn}
                  onChange={(event) => setValueColumn(event.target.value)}
                  className="rounded-lg border border-[#333333] bg-[#111111] px-3 py-2 text-sm text-white outline-none"
                >
                  {numericColumns.map((column) => (
                    <option key={column} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </div>

            </div>

            {/* Chart Title */}
            <div className="mb-5">
              <h3 className="text-sm font-medium text-white">
                {valueColumn} by {categoryColumn}
              </h3>

              <p className="mt-1 text-xs text-[#737373]">
                Generated from your SQL query results
              </p>
            </div>

            {/* Chart */}
            <div className="h-[320px] w-full">

              <ResponsiveContainer width="100%" height="100%">

                {chartType === 'bar' ? (
                  <BarChart data={chartData}>
                    <CartesianGrid
                      stroke="#262626"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="name"
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip contentStyle={tooltipStyle} />

                    <Bar
                      dataKey="value"
                      name={valueColumn}
                      fill="#3B82F6"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>

                ) : chartType === 'line' ? (
                  <LineChart data={chartData}>
                    <CartesianGrid
                      stroke="#262626"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="name"
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip contentStyle={tooltipStyle} />

                    <Line
                      type="monotone"
                      dataKey="value"
                      name={valueColumn}
                      stroke="#22C55E"
                      strokeWidth={3}
                      dot={{ fill: '#22C55E', r: 5 }}
                    />
                  </LineChart>

                ) : chartType === 'area' ? (
                  <AreaChart data={chartData}>
                    <CartesianGrid
                      stroke="#262626"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="name"
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      stroke="#737373"
                      tick={{ fill: '#A3A3A3', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip contentStyle={tooltipStyle} />

                    <Area
                      type="monotone"
                      dataKey="value"
                      name={valueColumn}
                      stroke="#38BDF8"
                      fill="#38BDF8"
                      fillOpacity={0.25}
                      strokeWidth={3}
                      dot={{ fill: '#38BDF8', r: 4 }}
                    />
                  </AreaChart>

                ) : (
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={110}
                      innerRadius={55}
                      paddingAngle={3}
                    >
                      {chartData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={colors[index % colors.length]}
                        />
                      ))}
                    </Pie>

                    <Tooltip contentStyle={tooltipStyle} />

                    <Legend
                      formatter={(value) => (
                        <span style={{ color: '#A3A3A3', fontSize: 12 }}>
                          {value}
                        </span>
                      )}
                    />
                  </PieChart>
                )}

              </ResponsiveContainer>

            </div>

          </>
        )}

      </div>
    </section>
  )
}

export default Visualization