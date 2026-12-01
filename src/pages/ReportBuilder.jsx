import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  FileText,
  Database,
  BarChart3,
  Table2,
  Lightbulb,
  FileDown,
  RefreshCw,
  Check,
  ChevronDown,
  AlertCircle,
  TrendingUp,
  Hash,
  Eye,
  Settings2,
  History,
  Terminal,
} from 'lucide-react'

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts'

import { analyzeDatasets } from '../utils/reportAnalyzer'

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`
const API_URL = `${API_BASE}/datasets/report-data`
const HISTORY_URL = `${API_BASE}/queries/history`
const EXECUTE_URL = `${API_BASE}/queries/execute`

const CHART_COLORS = [
  '#36D9C5',
  '#38BDF8',
  '#818CF8',
  '#FBBF24',
  '#10B981',
  '#8B5CF6',
  '#F97316',
  '#14B8A6',
  '#EF4444',
  '#3B82F6',
]

const DEFAULT_MAX_CHARTS_PER_DATASET = 6

const DEFAULT_SECTIONS = {
  executiveSummary: true,
  datasetStatistics: true,
  keyMetrics: true,
  dataTables: true,
  charts: true,
  insights: true,
  recommendations: true,
}

function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString()
}

function formatValue(value) {
  if (typeof value === 'number') {
    return Number(value.toFixed(2)).toLocaleString()
  }

  return value === null || value === undefined || value === ''
    ? '—'
    : String(value)
}

function parseLooseNumber(val) {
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

function isIdentifierChart(chart) {
  const title = String(chart?.title || '').trim()
  return /^id\b/i.test(title) || /\bby\s+id$/i.test(title)
}

function buildPieChartSvgDataUrl(chart, dataKey) {
  const items = (chart?.data || [])
    .map((item, index) => ({
      name: String(item.name ?? `Item ${index + 1}`),
      value: Number(item[dataKey] ?? 0),
      color: CHART_COLORS[index % CHART_COLORS.length],
    }))
    .filter(item => Number.isFinite(item.value) && item.value > 0)

  const total = items.reduce((sum, item) => sum + item.value, 0)

  if (items.length === 0 || total <= 0) {
    return null
  }

  const size = 280
  const cx = size / 2
  const cy = size / 2
  const outerRadius = 112
  const innerRadius = 44
  let currentAngle = -Math.PI / 2

  const shapes = items.map(item => {
    const ratio = item.value / total

    if (ratio >= 0.9999) {
      return `
        <circle cx="${cx}" cy="${cy}" r="${outerRadius}" fill="${item.color}" />
        <circle cx="${cx}" cy="${cy}" r="${innerRadius}" fill="#ffffff" />
      `
    }

    const sliceAngle = ratio * Math.PI * 2
    const endAngle = currentAngle + sliceAngle
    const largeArc = sliceAngle > Math.PI ? 1 : 0

    const x1Outer = cx + outerRadius * Math.cos(currentAngle)
    const y1Outer = cy + outerRadius * Math.sin(currentAngle)
    const x2Outer = cx + outerRadius * Math.cos(endAngle)
    const y2Outer = cy + outerRadius * Math.sin(endAngle)

    const x1Inner = cx + innerRadius * Math.cos(endAngle)
    const y1Inner = cy + innerRadius * Math.sin(endAngle)
    const x2Inner = cx + innerRadius * Math.cos(currentAngle)
    const y2Inner = cy + innerRadius * Math.sin(currentAngle)

    const d = [
      `M ${x1Outer.toFixed(2)} ${y1Outer.toFixed(2)}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${x2Outer.toFixed(2)} ${y2Outer.toFixed(2)}`,
      `L ${x1Inner.toFixed(2)} ${y1Inner.toFixed(2)}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${x2Inner.toFixed(2)} ${y2Inner.toFixed(2)}`,
      'Z',
    ].join(' ')

    currentAngle = endAngle

    return `<path d="${d}" fill="${item.color}" stroke="#ffffff" stroke-width="2" />`
  })

  const svgMarkup = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      ${shapes.join('')}
    </svg>
  `.trim()

  const encoded = window.btoa(unescape(encodeURIComponent(svgMarkup)))
  return `data:image/svg+xml;base64,${encoded}`
}

function SectionHeading({ icon: Icon, title, description, accent = '#36D9C5' }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#292929] bg-[#0E1117]"
        style={{ color: accent }}
      >
        <Icon size={18} />
      </div>

      <div>
        <h2 className="font-semibold text-white">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-[#888888]">{description}</p>
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, icon: Icon, accent = '#36D9C5' }) {
  return (
    <div className="rounded-xl border border-[#242424] bg-[#0E1117] p-4">
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs" style={{ color: accent }}>
          {label}
        </p>
        <Icon size={16} style={{ color: accent }} />
      </div>

      <p className="mt-3 font-mono text-2xl font-semibold text-white">
        {formatNumber(value)}
      </p>
    </div>
  )
}

function CustomChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) {
    return null
  }

  return (
    <div
      style={{
        backgroundColor: '#0E1117',
        border: '1px solid #38BDF8',
        borderRadius: '8px',
        padding: '10px 14px',
        color: '#FFFFFF',
        boxShadow: '0 4px 15px rgba(0, 0, 0, 0.5)',
      }}
    >
      {label !== undefined && label !== null && (
        <p
          style={{
            color: '#FFFFFF',
            fontWeight: 600,
            margin: '0 0 6px',
          }}
        >
          {label}
        </p>
      )}

      {payload.map((entry, index) => (
        <p
          key={`${entry.dataKey || entry.name || 'value'}-${index}`}
          style={{
            color: '#FFFFFF',
            fontSize: '12px',
            margin: '3px 0 0',
          }}
        >
          {entry.name || entry.dataKey}: {entry.value}
        </p>
      ))}
    </div>
  )
}

function ChartPreview({ chart }) {
  const dataKey = chart.data?.[0]?.count !== undefined
    ? 'count'
    : 'value'

  const chartType = chart.type || 'bar'

  const axisStyle = {
    fill: '#FFFFFF',
    fontSize: 11,
  }

  return (
    <div
      className="h-[280px] w-full"
      data-report-chart-id={chart.id}
    >
      <ResponsiveContainer width="100%" height="100%">
        {chartType === 'pie' ? (
          <PieChart>
            <Pie
              data={chart.data}
              dataKey={dataKey}
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={90}
              innerRadius={35}
              paddingAngle={3}
              stroke="#090909"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {chart.data.map((entry, index) => (
                <Cell
                  key={`${entry.name}-${index}`}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </Pie>

            <Tooltip
              content={<CustomChartTooltip />}
              cursor={{ stroke: '#38BDF8', strokeWidth: 1 }}
            />

            <Legend
              wrapperStyle={{
                color: '#FFFFFF',
                fontSize: '11px',
              }}
            />
          </PieChart>
        ) : chartType === 'line' ? (
          <LineChart data={chart.data}>
            <CartesianGrid
              stroke="#242424"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="name"
              stroke="#292929"
              tick={axisStyle}
            />

            <YAxis
              stroke="#292929"
              tick={axisStyle}
            />

            <Tooltip
              content={<CustomChartTooltip />}
              cursor={{ stroke: '#38BDF8', strokeWidth: 1 }}
            />

            <Line
              type="monotone"
              dataKey={dataKey}
              stroke="#36D9C5"
              strokeWidth={3}
              isAnimationActive={false}
              dot={{
                fill: '#818CF8',
                stroke: '#36D9C5',
                strokeWidth: 2,
                r: 4,
              }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        ) : (
          <BarChart data={chart.data}>
            <CartesianGrid
              stroke="#242424"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="name"
              stroke="#292929"
              tick={axisStyle}
            />

            <YAxis
              stroke="#292929"
              tick={axisStyle}
            />

            <Tooltip
              content={<CustomChartTooltip />}
              cursor={{ stroke: '#38BDF8', strokeWidth: 1 }}
            />

            <Bar
              dataKey={dataKey}
              radius={[5, 5, 0, 0]}
              isAnimationActive={false}
            >
              {chart.data.map((entry, index) => (
                <Cell
                  key={`${entry.name}-${index}`}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

function ReportBuilder({ datasets = [], queryReport: propQueryReport = null }) {
  const location = useLocation()

  const incomingQueryReport = useMemo(() => {
    if (location.state?.queryReport) return location.state.queryReport
    if (propQueryReport) return propQueryReport
    try {
      const raw = sessionStorage.getItem('datacanvas_active_query_report')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }, [location.state, propQueryReport])

  const hasIncomingQuery = Boolean(
    incomingQueryReport &&
      ((Array.isArray(incomingQueryReport.rows) && incomingQueryReport.rows.length > 0) ||
        incomingQueryReport.query)
  )

  const [reportMode, setReportMode] = useState(
    hasIncomingQuery ? 'query' : 'dataset'
  )

  // Dataset report state
  const [selectedIds, setSelectedIds] = useState([])
  const [title, setTitle] = useState(
    hasIncomingQuery
      ? incomingQueryReport.title || 'SQL Query Report'
      : 'Data Analysis Report'
  )
  const [description, setDescription] = useState(
    hasIncomingQuery
      ? 'Report generated from SQL query execution results.'
      : 'An automatically generated analysis of the selected datasets.'
  )
  const [reportType, setReportType] = useState('Analytics')
  const [sections, setSections] = useState(DEFAULT_SECTIONS)

  const [analyses, setAnalyses] = useState([])
  const [reportGenerated, setReportGenerated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [chartSelections, setChartSelections] = useState({})
  const [chartTypes, setChartTypes] = useState({})
  const [activeTab, setActiveTab] = useState(hasIncomingQuery ? 'preview' : 'setup')

  // Query-based report state
  const [queryHistory, setQueryHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadingQueryExec, setLoadingQueryExec] = useState(false)
  const [selectedHistoryId, setSelectedHistoryId] = useState('')
  const [sqlQueryText, setSqlQueryText] = useState(incomingQueryReport?.query || '')
  const [queryDatasetId, setQueryDatasetId] = useState(
    incomingQueryReport?.datasetId || datasets[0]?.id || ''
  )
  const [queryColumns, setQueryColumns] = useState(() => {
    if (!Array.isArray(incomingQueryReport?.columns)) return []
    return incomingQueryReport.columns.map(c =>
      typeof c === 'string'
        ? { key: c, label: c }
        : { key: c.key, label: c.label || c.key }
    )
  })
  const [queryRows, setQueryRows] = useState(
    Array.isArray(incomingQueryReport?.rows) ? incomingQueryReport.rows : []
  )
  const [queryChartType, setQueryChartType] = useState(
    incomingQueryReport?.chartType || 'bar'
  )
  const [queryXKey, setQueryXKey] = useState(incomingQueryReport?.xKey || '')
  const [queryYKey, setQueryYKey] = useState(incomingQueryReport?.yKey || '')
  const [queryReportReady, setQueryReportReady] = useState(
    Boolean(
      Array.isArray(incomingQueryReport?.rows) &&
        incomingQueryReport.rows.length > 0
    )
  )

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
        // Ignore network errors
      } finally {
        if (!cancelled) setLoadingHistory(false)
      }
    }

    fetchHistory()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!queryColumns.length) {
      setQueryXKey('')
      setQueryYKey('')
      return
    }

    const numCol = queryColumns.find(col => {
      const vals = queryRows
        .slice(0, 25)
        .map(r => r[col.key])
        .filter(v => v !== null && v !== undefined && String(v).trim() !== '')
      return vals.length > 0 && vals.every(v => parseLooseNumber(v) !== null)
    })

    const defaultY = numCol?.key || queryColumns[queryColumns.length - 1]?.key || ''
    const defaultX =
      queryColumns.find(c => c.key !== defaultY)?.key ||
      queryColumns[0]?.key ||
      ''

    setQueryXKey(prev =>
      queryColumns.some(c => c.key === prev) ? prev : defaultX
    )
    setQueryYKey(prev =>
      queryColumns.some(c => c.key === prev) ? prev : defaultY
    )
  }, [queryColumns, queryRows])

  async function handleSelectHistoryQuery(historyId) {
    setSelectedHistoryId(historyId)
    setError('')
    if (!historyId) return

    const item = queryHistory.find(h => String(h.id) === String(historyId))
    if (!item) return

    const dsId =
      item.dataset_id ||
      datasets.find(
        d => d.name === item.dataset_name || d.table_name === item.dataset_name
      )?.id ||
      datasets[0]?.id ||
      ''

    setSqlQueryText(item.query || '')
    setQueryDatasetId(dsId)
    setTitle(
      item.dataset_name
        ? `Query Report · ${item.dataset_name}`
        : 'SQL Query Report'
    )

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
        setQueryRows(result.results)
        const cols =
          result.results.length > 0
            ? Object.keys(result.results[0]).map(k => ({ key: k, label: k }))
            : []
        setQueryColumns(cols)
        setQueryReportReady(result.results.length > 0)
      }
    } catch (err) {
      setError(err.message || 'Failed to load query execution results.')
    } finally {
      setLoadingQueryExec(false)
    }
  }

  const queryChartData = useMemo(() => {
    if (!queryRows.length || !queryXKey || !queryYKey) return []
    return queryRows.slice(0, 30).map(row => ({
      name: String(row[queryXKey] ?? 'N/A'),
      value: parseLooseNumber(row[queryYKey]) ?? 0,
    }))
  }, [queryRows, queryXKey, queryYKey])

  const queryNumericStats = useMemo(() => {
    if (!queryRows.length || !queryColumns.length) return []
    return queryColumns
      .map(col => {
        const vals = queryRows
          .map(r => r[col.key])
          .filter(v => v !== null && v !== undefined && String(v).trim() !== '')
        if (!vals.length) return null
        const nums = vals.map(parseLooseNumber)
        if (!nums.every(n => n !== null)) return null
        const sum = nums.reduce((a, b) => a + b, 0)
        return {
          column: col.label,
          average: sum / nums.length,
          minimum: Math.min(...nums),
          maximum: Math.max(...nums),
        }
      })
      .filter(Boolean)
  }, [queryColumns, queryRows])

  const allCharts = useMemo(
    () => analyses.flatMap(analysis =>
      analysis.charts.map(chart => ({
        ...chart,
        datasetId: analysis.id,
        datasetName: analysis.name,
        id: `${analysis.id}-${chart.id}`,
      }))
    ),
    [analyses]
  )

  const selectedCharts = useMemo(
    () => allCharts.filter(
      chart => chartSelections[chart.id] !== false
    ),
    [allCharts, chartSelections]
  )

  const totals = useMemo(() => ({
    datasets: analyses.length,
    records: analyses.reduce(
      (sum, item) => sum + item.totalRows,
      0
    ),
    columns: analyses.reduce(
      (sum, item) => sum + item.columnCount,
      0
    ),
    charts: selectedCharts.length,
  }), [analyses, selectedCharts])

  function toggleDataset(id) {
    setSelectedIds(previous => {
      if (previous.includes(id)) {
        return previous.filter(item => item !== id)
      }

      if (previous.length >= 5) {
        setError('You can select a maximum of 5 datasets.')
        return previous
      }

      setError('')
      return [...previous, id]
    })
  }

  function toggleSection(key) {
    setSections(previous => ({
      ...previous,
      [key]: !previous[key],
    }))
  }

  function toggleChart(id) {
    setChartSelections(previous => ({
      ...previous,
      [id]: previous[id] === false,
    }))
  }

  function changeChartType(id, type) {
    setChartTypes(previous => ({
      ...previous,
      [id]: type,
    }))
  }

  async function generateReport() {
    if (!title.trim()) {
      setError('Please enter a report title.')
      return
    }

    if (reportMode === 'query') {
      if (!queryRows.length && !sqlQueryText.trim()) {
        setError('Select a recent query execution or provide query results.')
        return
      }
      setError('')
      setQueryReportReady(true)
      setActiveTab('preview')
      return
    }

    if (selectedIds.length === 0) {
      setError('Please select at least one dataset.')
      return
    }

    setLoading(true)
    setError('')
    setReportGenerated(false)
    setAnalyses([])
    setActiveTab('setup')

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          datasetIds: selectedIds,
        }),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to generate the report.'
        )
      }

      const analyzed = analyzeDatasets(result.datasets || [])

      setAnalyses(analyzed)

      const initialSelections = {}

      analyzed.forEach(analysis => {
        let selectedCount = 0

        analysis.charts.forEach(chart => {
          const fullId = `${analysis.id}-${chart.id}`
          const shouldSelect =
            !isIdentifierChart(chart) &&
            selectedCount < DEFAULT_MAX_CHARTS_PER_DATASET

          initialSelections[fullId] = shouldSelect
          if (shouldSelect) {
            selectedCount += 1
          }
        })
      })

      setChartSelections(initialSelections)
      setChartTypes({})
      setReportGenerated(true)
      setActiveTab('preview')
    } catch (err) {
      console.error('Report generation error:', err)

      setError(
        err.message || 'Something went wrong while generating the report.'
      )
    } finally {
      setLoading(false)
    }
  }

  function getFinalChart(chart) {
    return {
      ...chart,
      type: chartTypes[chart.id] || chart.type,
    }
  }

  function captureRenderedSvgDataUrl(chartId, chartObj, dataKey) {
    if (chartObj.type === 'pie') {
      return buildPieChartSvgDataUrl(chartObj, dataKey)
    }

    const chartContainer = Array.from(
      document.querySelectorAll('[data-report-chart-id]')
    ).find(element =>
      element.getAttribute('data-report-chart-id') === chartId
    )

    const sourceSvg = chartContainer?.querySelector('svg')
    if (!sourceSvg) return null

    const svg = sourceSvg.cloneNode(true)
    const bounds = sourceSvg.getBoundingClientRect()
    const width = Math.max(1, Math.round(bounds.width))
    const height = Math.max(1, Math.round(bounds.height))

    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    svg.setAttribute('width', String(width))
    svg.setAttribute('height', String(height))
    if (!svg.getAttribute('viewBox')) {
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    }

    const serializedSvg = new XMLSerializer().serializeToString(svg)
    const encodedSvg = window.btoa(
      unescape(encodeURIComponent(serializedSvg))
    )

    return `data:image/svg+xml;base64,${encodedSvg}`
  }

  function exportQueryReportPDF() {
    const reportWindow = window.open('', '_blank')
    if (!reportWindow) {
      setError('Please allow pop-ups to export your report.')
      return
    }

    const qChartObj = {
      id: 'query-report-chart',
      title: `${queryYKey || 'Value'} by ${queryXKey || 'Category'}`,
      type: queryChartType,
      data: queryChartData,
    }

    const chartImg =
      sections.charts && queryChartData.length > 0
        ? captureRenderedSvgDataUrl('query-report-chart', qChartObj, 'value')
        : null

    const statsRowsHtml = queryNumericStats
      .map(
        s => `
          <tr>
            <td>${escapeHTML(s.column)}</td>
            <td>${formatValue(s.average)}</td>
            <td>${formatValue(s.minimum)}</td>
            <td>${formatValue(s.maximum)}</td>
          </tr>
        `
      )
      .join('')

    const previewTableRows = queryRows.slice(0, 100)
    const resultHeaders = queryColumns
      .map(c => `<th>${escapeHTML(c.label)}</th>`)
      .join('')
    const resultBody = previewTableRows
      .map(
        r =>
          `<tr>${queryColumns
            .map(c => `<td>${escapeHTML(r[c.key])}</td>`)
            .join('')}</tr>`
      )
      .join('')

    reportWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${escapeHTML(title)}</title>
        <style>
          * { box-sizing: border-box; }
          @page { size: A4 portrait; margin: 0; }
          body {
            margin: 0;
            padding: 16mm 14mm;
            color: #171717;
            background: #ffffff;
            font-family: Arial, sans-serif;
            font-size: 12px;
            line-height: 1.6;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .header { border-bottom: 2px solid #262626; padding-bottom: 18px; margin-bottom: 24px; }
          .brand { font-size: 11px; font-weight: bold; letter-spacing: 2px; color: #525252; }
          h1 { font-size: 26px; margin: 10px 0 4px; }
          h2 { font-size: 17px; margin: 0 0 8px; }
          h3 { font-size: 14px; margin-top: 18px; }
          p { color: #525252; margin: 0 0 10px; }
          .section { margin-bottom: 26px; }
          .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 16px 0; }
          .stat { background: #f5f5f5; border: 1px solid #e5e5e5; padding: 12px; }
          .stat span { display: block; color: #737373; font-size: 10px; }
          .stat strong { display: block; font-size: 18px; margin-top: 4px; }
          pre.sql { background: #f5f5f5; border: 1px solid #e5e5e5; border-left: 3px solid #262626; padding: 12px; font-family: "Courier New", monospace; font-size: 11px; white-space: pre-wrap; word-break: break-word; }
          table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10px; }
          th, td { border: 1px solid #e5e5e5; padding: 7px; text-align: left; }
          th { background: #f5f5f5; }
          .chart-image { margin: 12px 0; padding: 12px; border: 1px solid #e5e5e5; background: #ffffff; }
          .chart-image img { display: block; width: 100%; max-height: 290px; height: auto; object-fit: contain; margin: 0 auto; }
          .footer { border-top: 1px solid #e5e5e5; padding-top: 12px; margin-top: 24px; color: #737373; font-size: 10px; }
        </style>
      </head>
      <body>
        <header class="header">
          <div class="brand">DATACANVAS · QUERY RESULTS REPORT</div>
          <h1>${escapeHTML(title)}</h1>
          <p>${escapeHTML(reportType)} Report · Generated ${new Date().toLocaleDateString()}</p>
        </header>

        ${
          sections.executiveSummary
            ? `
              <section class="section">
                <h2>Executive Summary</h2>
                <p>${escapeHTML(description)}</p>
                <div class="stats">
                  <div class="stat"><span>Rows Returned</span><strong>${formatNumber(queryRows.length)}</strong></div>
                  <div class="stat"><span>Columns</span><strong>${formatNumber(queryColumns.length)}</strong></div>
                  <div class="stat"><span>Dataset ID</span><strong>${escapeHTML(queryDatasetId || '—')}</strong></div>
                </div>
              </section>
            `
            : ''
        }

        ${
          sqlQueryText.trim()
            ? `
              <section class="section">
                <h2>Executed SQL Query</h2>
                <pre class="sql">${escapeHTML(sqlQueryText.trim())}</pre>
              </section>
            `
            : ''
        }

        ${
          sections.charts && chartImg
            ? `
              <section class="section">
                <h2>Visualization (${escapeHTML(queryChartType.toUpperCase())})</h2>
                <div class="chart-image">
                  <img src="${chartImg}" alt="Query visualization" />
                </div>
              </section>
            `
            : ''
        }

        ${
          sections.keyMetrics && queryNumericStats.length > 0
            ? `
              <section class="section">
                <h2>Numeric Statistics</h2>
                <table>
                  <thead><tr><th>Column</th><th>Average</th><th>Minimum</th><th>Maximum</th></tr></thead>
                  <tbody>${statsRowsHtml}</tbody>
                </table>
              </section>
            `
            : ''
        }

        ${
          sections.dataTables && queryRows.length > 0
            ? `
              <section class="section">
                <h2>Query Results (${formatNumber(previewTableRows.length)} of ${formatNumber(queryRows.length)} rows)</h2>
                <table>
                  <thead><tr>${resultHeaders}</tr></thead>
                  <tbody>${resultBody}</tbody>
                </table>
              </section>
            `
            : ''
        }

        <div class="footer">Generated with DataCanvas · Your Data. Your Canvas.</div>
        <script>window.onload = () => setTimeout(() => window.print(), 150)</script>
      </body>
      </html>
    `)
    reportWindow.document.close()
    setError('')
  }

  function exportPDF() {
    if (reportMode === 'query') {
      exportQueryReportPDF()
      return
    }

    if (!reportGenerated || analyses.length === 0) return

    const reportWindow = window.open('', '_blank')

    if (!reportWindow) {
      setError('Please allow pop-ups to export your report.')
      return
    }

    const datasetSections = sections.datasetStatistics
      ? analyses.map(analysis => {
          const stats = Object.entries(analysis.numericStats)

          return `
            <section class="section">
              <h2>${escapeHTML(analysis.name)}</h2>

              <div class="stats">
                <div class="stat">
                  <span>Total records</span>
                  <strong>${formatNumber(analysis.totalRows)}</strong>
                </div>

                <div class="stat">
                  <span>Columns</span>
                  <strong>${formatNumber(analysis.columnCount)}</strong>
                </div>

                <div class="stat">
                  <span>Numeric columns</span>
                  <strong>${formatNumber(analysis.numericColumns.length)}</strong>
                </div>

                <div class="stat">
                  <span>Duplicate sample rows</span>
                  <strong>${formatNumber(analysis.duplicateRows)}</strong>
                </div>
              </div>

              ${analysis.truncated ? `
                <p class="note">
                  Analysis is based on a returned sample of
                  ${formatNumber(analysis.sampleRows)} records.
                  The dataset contains ${formatNumber(analysis.totalRows)} records.
                </p>
              ` : ''}

              ${sections.keyMetrics && stats.length ? `
                <h3>Numeric Statistics</h3>

                <table>
                  <thead>
                    <tr>
                      <th>Column</th>
                      <th>Average</th>
                      <th>Minimum</th>
                      <th>Maximum</th>
                      <th>Median</th>
                    </tr>
                  </thead>

                  <tbody>
                    ${stats.map(([column, value]) => `
                      <tr>
                        <td>${escapeHTML(column)}</td>
                        <td>${formatValue(value.average)}</td>
                        <td>${formatValue(value.minimum)}</td>
                        <td>${formatValue(value.maximum)}</td>
                        <td>${formatValue(value.median)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : ''}

              ${sections.insights ? `
                <h3>Key Insights</h3>
                <ul>
                  ${analysis.insights.map(item => `
                    <li>${escapeHTML(item)}</li>
                  `).join('')}
                </ul>
              ` : ''}

              ${sections.dataTables ? `
                <h3>Data Preview</h3>

                <table>
                  <thead>
                    <tr>
                      ${analysis.columns.map(column => `
                        <th>${escapeHTML(column)}</th>
                      `).join('')}
                    </tr>
                  </thead>

                  <tbody>
                    ${analysis.previewRows.map(row => `
                      <tr>
                        ${analysis.columns.map(column => `
                          <td>${escapeHTML(row[column])}</td>
                        `).join('')}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : ''}
            </section>
          `
        }).join('')
      : ''

    const chartImages = {}

    if (sections.charts) {
      selectedCharts.forEach(chart => {
        const finalChart = getFinalChart(chart)
        const dataKey = finalChart.data?.[0]?.count !== undefined
          ? 'count'
          : 'value'

        const imgUrl = captureRenderedSvgDataUrl(chart.id, finalChart, dataKey)
        if (imgUrl) {
          chartImages[chart.id] = imgUrl
        }
      })
    }

    const chartSections = sections.charts
      ? selectedCharts.map(chart => {
          const finalChart = getFinalChart(chart)

          const dataKey = finalChart.data?.[0]?.count !== undefined
            ? 'count'
            : 'value'

          const totalValue = finalChart.type === 'pie'
            ? finalChart.data.reduce(
                (sum, item) => sum + Number(item[dataKey] ?? 0),
                0
              )
            : 0

          return `
            <section class="section chart-section">
              <div class="chart-keep-together">
                <h2>${escapeHTML(finalChart.title)}</h2>

                <p class="chart-subtitle">
                  ${escapeHTML(finalChart.datasetName)}
                  · ${escapeHTML(finalChart.description)}
                </p>

                ${
                  chartImages[chart.id]
                    ? `
                      <div class="chart-image ${finalChart.type === 'pie' ? 'chart-image-pie' : ''}">
                        <img
                          src="${chartImages[chart.id]}"
                          alt="${escapeHTML(finalChart.title)} chart"
                        />
                      </div>
                    `
                    : `
                      <p class="note">
                        The chart image could not be captured in this export.
                        The supporting chart data is provided below.
                      </p>
                    `
                }

                <div class="chart-legend">
                  ${finalChart.data.map((item, index) => {
                    const val = Number(item[dataKey] ?? 0)
                    const pct = totalValue > 0
                      ? ` (${((val / totalValue) * 100).toFixed(1)}%)`
                      : ''

                    return `
                      <span>
                        <i style="background:${CHART_COLORS[index % CHART_COLORS.length]}"></i>
                        ${escapeHTML(item.name)}${escapeHTML(pct)}
                      </span>
                    `
                  }).join('')}
                </div>
              </div>

              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Value</th>
                  </tr>
                </thead>

                <tbody>
                  ${finalChart.data.map(item => `
                    <tr>
                      <td>${escapeHTML(item.name)}</td>
                      <td>${formatValue(item[dataKey])}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </section>
          `
        }).join('')
      : ''

    const summary = `
      <section class="section">
        <h2>Executive Summary</h2>
        <p>${escapeHTML(description)}</p>

        <div class="stats">
          <div class="stat">
            <span>Datasets</span>
            <strong>${totals.datasets}</strong>
          </div>

          <div class="stat">
            <span>Total records</span>
            <strong>${formatNumber(totals.records)}</strong>
          </div>

          <div class="stat">
            <span>Total columns</span>
            <strong>${formatNumber(totals.columns)}</strong>
          </div>

          <div class="stat">
            <span>Charts</span>
            <strong>${totals.charts}</strong>
          </div>
        </div>
      </section>
    `

    const recommendations = sections.recommendations
      ? `
        <section class="section">
          <h2>Recommendations</h2>

          <ul>
            ${analyses.map(analysis => {
              const missing = Object.values(analysis.missingValues)
                .reduce((sum, count) => sum + count, 0)

              if (missing > 0 || analysis.duplicateRows > 0) {
                return `
                  <li>
                    Review ${escapeHTML(analysis.name)} for
                    ${formatNumber(missing)} missing values and
                    ${formatNumber(analysis.duplicateRows)} duplicate records
                    in the analyzed sample.
                  </li>
                `
              }

              return `
                <li>
                  Data quality check passed for ${escapeHTML(analysis.name)}:
                  0 missing values and 0 duplicate records found in the analyzed sample.
                </li>
              `
            }).join('')}

            <li>
              Review the generated statistics and charts before making
              business decisions.
            </li>

            <li>
              For datasets with sampled records, analyze the full dataset
              before drawing final conclusions.
            </li>
          </ul>
        </section>
      `
      : ''

    reportWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${escapeHTML(title)}</title>

        <style>
          * {
            box-sizing: border-box;
          }

          @page {
            size: A4 portrait;
            margin: 0;
          }

          body {
            margin: 0;
            padding: 16mm 14mm;
            color: #171717;
            background: #ffffff;
            font-family: Arial, sans-serif;
            font-size: 12px;
            line-height: 1.6;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .header {
            border-bottom: 2px solid #262626;
            padding-bottom: 18px;
            margin-bottom: 24px;
          }

          .brand {
            font-size: 11px;
            font-weight: bold;
            letter-spacing: 2px;
            color: #525252;
          }

          h1 {
            font-size: 26px;
            margin: 10px 0 4px;
          }

          h2 {
            font-size: 17px;
            margin: 0 0 8px;
            break-after: avoid;
            page-break-after: avoid;
          }

          h3 {
            font-size: 14px;
            margin-top: 20px;
            break-after: avoid;
            page-break-after: avoid;
          }

          p {
            color: #525252;
            margin: 0 0 10px;
          }

          .section {
            margin-bottom: 26px;
          }

          .chart-keep-together {
            break-inside: avoid;
            page-break-inside: avoid;
            margin-bottom: 12px;
          }

          .chart-subtitle {
            break-after: avoid;
            page-break-after: avoid;
          }

          .stats {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            margin: 16px 0;
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .stat {
            background: #f5f5f5;
            border: 1px solid #e5e5e5;
            padding: 12px;
          }

          .stat span {
            display: block;
            color: #737373;
            font-size: 10px;
          }

          .stat strong {
            display: block;
            font-size: 18px;
            margin-top: 4px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin: 10px 0;
            font-size: 10px;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          th, td {
            border: 1px solid #e5e5e5;
            padding: 7px;
            text-align: left;
            overflow-wrap: anywhere;
          }

          th {
            background: #f5f5f5;
          }

          ul {
            margin: 8px 0;
            padding-left: 18px;
          }

          li {
            margin-bottom: 6px;
          }

          .note {
            background: #f5f5f5;
            padding: 10px;
            border-left: 3px solid #737373;
          }

          .chart-image {
            margin: 12px 0;
            padding: 12px;
            border: 1px solid #e5e5e5;
            background: #ffffff;
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .chart-image img {
            display: block;
            width: 100%;
            max-height: 290px;
            height: auto;
            object-fit: contain;
            margin: 0 auto;
          }

          .chart-image-pie img {
            max-width: 240px;
            max-height: 240px;
          }

          .chart-legend {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            margin: 10px 0 4px;
            font-size: 11px;
          }

          .chart-legend span {
            display: inline-flex;
            align-items: center;
            gap: 6px;
          }

          .chart-legend i {
            width: 10px;
            height: 10px;
            border-radius: 3px;
            display: inline-block;
            flex-shrink: 0;
          }

          .footer {
            border-top: 1px solid #e5e5e5;
            padding-top: 12px;
            margin-top: 24px;
            color: #737373;
            font-size: 10px;
            break-inside: avoid;
            page-break-inside: avoid;
          }
        </style>
      </head>

      <body>
        <header class="header">
          <div class="brand">
            DATACANVAS · YOUR DATA. YOUR CANVAS.
          </div>

          <h1>${escapeHTML(title)}</h1>

          <p>
            ${escapeHTML(reportType)} Report ·
            Generated ${new Date().toLocaleDateString()}
          </p>
        </header>

        ${sections.executiveSummary ? summary : ''}
        ${datasetSections}
        ${chartSections}
        ${recommendations}

        <div class="footer">
          Generated with DataCanvas · Your Data. Your Canvas.
        </div>

        <script>
          window.onload = () => setTimeout(() => window.print(), 150)
        </script>
      </body>
      </html>
    `)

    reportWindow.document.close()
    setError('')
  }

  const canExport =
    reportMode === 'query'
      ? queryRows.length > 0 || Boolean(sqlQueryText.trim())
      : reportGenerated && analyses.length > 0

  const canPreview =
    reportMode === 'query'
      ? queryRows.length > 0 || queryReportReady
      : reportGenerated

  const sectionOptions = [
    [
      'executiveSummary',
      'Executive Summary',
      'A quick overview of the report.',
    ],
    [
      'datasetStatistics',
      'Dataset Statistics',
      'Record counts, columns and dataset details.',
    ],
    [
      'keyMetrics',
      'Key Metrics',
      'Average, median, minimum and maximum values.',
    ],
    [
      'dataTables',
      'Data Tables',
      'A preview of the selected dataset or query records.',
    ],
    [
      'charts',
      'Charts & Visualizations',
      'Automatically generated or query-based charts.',
    ],
    [
      'insights',
      'Key Insights',
      'Findings detected from the data.',
    ],
    [
      'recommendations',
      'Recommendations',
      'Data-quality checks and suggested next steps.',
    ],
  ]

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 bg-black pb-10 text-white">

      {/* PAGE HEADER — Amber reserved here as the main heading accent */}

      <div className="flex flex-col justify-between gap-4 border-b border-[#242424] pb-5 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2.5">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#FBBF24]">
              WORKSPACE / REPORT BUILDER
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#FBBF24]">
              <FileText size={11} />
              PDF Exporter
            </span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Report Builder
          </h1>

          <p className="mt-2 text-sm text-[#888888]">
            Build reports from your SQL query executions or analyze datasets with charts and exports.
          </p>
        </div>

        {canExport && (
          <button
            onClick={exportPDF}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
          >
            <FileDown size={17} />
            Export PDF
          </button>
        )}
      </div>

      {/* SOURCE MODE SWITCHER */}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setReportMode('query')
            setError('')
            if (queryRows.length > 0) setActiveTab('preview')
          }}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition ${
            reportMode === 'query'
              ? 'border-[#38BDF8] bg-[#38BDF8] font-semibold text-slate-950'
              : 'border-[#292929] bg-[#090909] text-white hover:border-[#38BDF8]/50'
          }`}
        >
          <Terminal size={14} />
          Query Results Report
        </button>

        <button
          type="button"
          onClick={() => {
            setReportMode('dataset')
            setError('')
            setActiveTab('setup')
          }}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition ${
            reportMode === 'dataset'
              ? 'border-[#36D9C5] bg-[#36D9C5] font-semibold text-slate-950'
              : 'border-[#292929] bg-[#090909] text-white hover:border-[#36D9C5]/50'
          }`}
        >
          <Database size={14} />
          Dataset Analysis Report
        </button>
      </div>

      {/* TABS */}

      <div className="flex gap-2 border-b border-[#242424]">
        <button
          onClick={() => setActiveTab('setup')}
          className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
            activeTab === 'setup'
              ? 'border-[#36D9C5] text-white'
              : 'border-transparent text-[#888888] hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2">
            <Settings2 size={16} className={activeTab === 'setup' ? 'text-[#36D9C5]' : ''} />
            Report Setup
          </span>
        </button>

        <button
          onClick={() => setActiveTab('preview')}
          disabled={!canPreview}
          className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
            activeTab === 'preview'
              ? 'border-[#38BDF8] text-white'
              : 'border-transparent text-[#888888] hover:text-white disabled:cursor-not-allowed disabled:opacity-40'
          }`}
        >
          <span className="flex items-center gap-2">
            <Eye size={16} className={activeTab === 'preview' ? 'text-[#38BDF8]' : ''} />
            Report Preview
          </span>
        </button>
      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-[#090909] p-3.5 text-sm text-white">
          <AlertCircle size={17} className="shrink-0 text-[#FBBF24]" />
          {error}
        </div>
      )}

      {/* REPORT SETUP */}

      {activeTab === 'setup' && (
        <div className="space-y-6">

          {/* REPORT DETAILS */}

          <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

            <SectionHeading
              icon={FileText}
              title="Report Details"
              description="Give your report a title and choose its format."
              accent="#36D9C5"
            />

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block font-mono text-xs text-[#36D9C5]">
                  Report Title
                </label>

                <input
                  value={title}
                  onChange={event => setTitle(event.target.value)}
                  placeholder="Enter report title"
                  className="w-full rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2.5 text-sm text-white outline-none transition focus:border-[#36D9C5]"
                />
              </div>

              <div>
                <label className="mb-2 block font-mono text-xs text-[#38BDF8]">
                  Report Type
                </label>

                <div className="relative">
                  <select
                    value={reportType}
                    onChange={event => setReportType(event.target.value)}
                    className="w-full appearance-none rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2.5 text-sm text-white outline-none transition focus:border-[#38BDF8]"
                  >
                    <option>Overview</option>
                    <option>Analytics</option>
                    <option>Detailed Report</option>
                    <option>Custom</option>
                  </select>

                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3 top-3 text-[#888888]"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block font-mono text-xs text-[#818CF8]">
                  Description
                </label>

                <textarea
                  value={description}
                  onChange={event => setDescription(event.target.value)}
                  rows={3}
                  placeholder="Describe what this report covers..."
                  className="w-full resize-y rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2.5 text-sm text-white outline-none transition focus:border-[#818CF8]"
                />
              </div>
            </div>
          </div>

          {/* QUERY HISTORY SELECTOR (WHEN IN QUERY MODE) */}

          {reportMode === 'query' ? (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 space-y-4">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-transparent" />

              <SectionHeading
                icon={History}
                title="Recent Query Executions"
                description="Select a query from your execution history or keep your active SQL query results."
                accent="#38BDF8"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-mono text-xs text-[#38BDF8]">
                  Choose from Query History
                </label>
                {loadingQueryExec && (
                  <span className="font-mono text-xs text-[#36D9C5]">
                    Executing query...
                  </span>
                )}
              </div>

              <select
                value={selectedHistoryId}
                onChange={e => handleSelectHistoryQuery(e.target.value)}
                disabled={loadingHistory}
                className="w-full rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2.5 text-xs text-white outline-none transition focus:border-[#38BDF8]"
              >
                <option value="">
                  {loadingHistory
                    ? 'Loading recent query executions...'
                    : 'Select a recent query execution...'}
                </option>
                {queryHistory.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.dataset_name || 'Query'} — {String(item.query || '').slice(0, 75)}
                  </option>
                ))}
              </select>

              {sqlQueryText && (
                <div>
                  <p className="mb-1.5 font-mono text-xs text-[#818CF8]">Active SQL Query</p>
                  <pre className="overflow-x-auto rounded-lg border border-[#242424] bg-black p-3 font-mono text-xs text-white">
                    {sqlQueryText}
                  </pre>
                </div>
              )}

              <p className="font-mono text-xs text-[#888888]">
                <span className="text-[#36D9C5]">{formatNumber(queryRows.length)}</span> result rows loaded
              </p>
            </div>
          ) : (
            /* DATASET SELECTION */

            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#38BDF8] to-[#36D9C5]" />

              <SectionHeading
                icon={Database}
                title="Select Datasets"
                description="Choose up to 5 datasets. DataCanvas will analyze them automatically."
                accent="#818CF8"
              />

              {datasets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#292929] py-10 text-center">
                  <Database size={28} className="mx-auto text-[#818CF8]" />

                  <p className="mt-3 text-sm text-[#888888]">
                    No datasets found. Import a dataset before creating a report.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {datasets.map(dataset => {
                    const selected = selectedIds.includes(dataset.id)

                    return (
                      <button
                        key={dataset.id}
                        onClick={() => toggleDataset(dataset.id)}
                        className={`flex items-center justify-between rounded-lg border p-4 text-left transition ${
                          selected
                            ? 'border-[#36D9C5] bg-[#0E1117]'
                            : 'border-[#242424] bg-[#0E1117] hover:border-[#38BDF8]/50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#292929] bg-black text-[#38BDF8]">
                            <Database size={17} />
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {dataset.name}
                            </p>

                            <p className="mt-1 font-mono text-xs text-[#888888]">
                              <span className="text-white">{formatNumber(dataset.row_count)}</span> records ·{' '}
                              <span className="text-white">{formatNumber(dataset.column_count)}</span> columns
                            </p>
                          </div>
                        </div>

                        <div className={`ml-3 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          selected
                            ? 'border-[#36D9C5] bg-[#36D9C5] text-slate-950'
                            : 'border-[#525252] text-transparent'
                        }`}>
                          <Check size={13} />
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              <p className="mt-4 font-mono text-xs text-[#888888]">
                <span className="text-[#38BDF8]">{selectedIds.length}</span> of 5 datasets selected
              </p>
            </div>
          )}

          {/* REPORT CONTENTS */}

          <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-[#36D9C5]" />

            <SectionHeading
              icon={Table2}
              title="Report Contents"
              description="Choose which sections should appear in your report."
              accent="#36D9C5"
            />

            <div className="grid gap-3 md:grid-cols-2">
              {sectionOptions.map(([key, label, help]) => (
                <button
                  key={key}
                  onClick={() => toggleSection(key)}
                  className={`flex items-start gap-3 rounded-lg border p-4 text-left transition ${
                    sections[key]
                      ? 'border-[#38BDF8]/45 bg-[#0E1117]'
                      : 'border-[#242424] bg-[#090909] opacity-65'
                  }`}
                >
                  <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                    sections[key]
                      ? 'border-[#36D9C5] bg-[#36D9C5] text-slate-950'
                      : 'border-[#525252] text-transparent'
                  }`}>
                    <Check size={13} />
                  </div>

                  <div>
                    <p className="text-sm font-medium text-white">
                      {label}
                    </p>

                    <p className="mt-1 text-xs text-[#888888]">
                      {help}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* GENERATE BUTTON */}

          <button
            onClick={generateReport}
            disabled={
              reportMode === 'query'
                ? !queryRows.length && !sqlQueryText.trim()
                : loading || selectedIds.length === 0 || datasets.length === 0
            }
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-5 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? (
              <>
                <RefreshCw size={17} className="animate-spin" />
                Analyzing Datasets...
              </>
            ) : (
              <>
                <BarChart3 size={17} />
                {reportMode === 'query'
                  ? 'Build Query Report Preview'
                  : 'Generate Automatic Report'}
              </>
            )}
          </button>
        </div>
      )}

      {/* QUERY REPORT PREVIEW */}

      {activeTab === 'preview' && reportMode === 'query' && (
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-3 border-b border-[#242424] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold text-white">{title}</h2>
              <p className="mt-1 font-mono text-xs text-[#888888]">
                Query Results Report · <span className="text-[#38BDF8]">{formatNumber(queryRows.length)}</span> rows
              </p>
            </div>

            <button
              onClick={exportPDF}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
            >
              <FileDown size={17} />
              Export PDF
            </button>
          </div>

          {sections.executiveSummary && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />
              <SectionHeading
                icon={FileText}
                title="Executive Summary"
                description={description}
                accent="#36D9C5"
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label="Rows Returned" value={queryRows.length} icon={Hash} accent="#36D9C5" />
                <StatCard label="Columns" value={queryColumns.length} icon={Table2} accent="#38BDF8" />
                <StatCard label="Chart Series" value={queryChartData.length} icon={BarChart3} accent="#818CF8" />
              </div>
            </div>
          )}

          {sqlQueryText && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#38BDF8] to-transparent" />
              <SectionHeading
                icon={Terminal}
                title="Executed SQL Query"
                description="SQL statement that produced these results."
                accent="#818CF8"
              />
              <pre className="overflow-x-auto rounded-lg border border-[#242424] bg-black p-3.5 font-mono text-xs text-white">
                {sqlQueryText}
              </pre>
            </div>
          )}

          {sections.charts && queryRows.length > 0 && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#36D9C5] to-[#818CF8]" />
              <SectionHeading
                icon={BarChart3}
                title="Query Visualization"
                description="Included directly in your report preview and PDF export."
                accent="#38BDF8"
              />

              <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
                <select
                  value={queryChartType}
                  onChange={e => setQueryChartType(e.target.value)}
                  className="rounded-md border border-[#292929] bg-[#0E1117] px-2.5 py-1.5 text-white outline-none focus:border-[#36D9C5]"
                >
                  <option value="bar">Bar</option>
                  <option value="line">Line</option>
                  <option value="pie">Pie</option>
                </select>

                <select
                  value={queryXKey}
                  onChange={e => setQueryXKey(e.target.value)}
                  className="rounded-md border border-[#292929] bg-[#0E1117] px-2.5 py-1.5 text-white outline-none focus:border-[#38BDF8]"
                >
                  {queryColumns.map(col => (
                    <option key={col.key} value={col.key}>
                      X: {col.label}
                    </option>
                  ))}
                </select>

                <select
                  value={queryYKey}
                  onChange={e => setQueryYKey(e.target.value)}
                  className="rounded-md border border-[#292929] bg-[#0E1117] px-2.5 py-1.5 text-white outline-none focus:border-[#818CF8]"
                >
                  {queryColumns.map(col => (
                    <option key={col.key} value={col.key}>
                      Y: {col.label}
                    </option>
                  ))}
                </select>
              </div>

              <ChartPreview
                chart={{
                  id: 'query-report-chart',
                  type: queryChartType,
                  data: queryChartData,
                }}
              />
            </div>
          )}

          {sections.dataTables && queryRows.length > 0 && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />
              <SectionHeading
                icon={Table2}
                title="Query Result Table"
                description={`Showing up to ${formatNumber(Math.min(queryRows.length, 25))} preview rows.`}
                accent="#36D9C5"
              />
              <div className="overflow-x-auto rounded-lg border border-[#242424]">
                <table className="w-full min-w-[500px] text-left text-xs">
                  <thead className="border-b border-[#242424] bg-[#0E1015] font-mono text-[#8892A0]">
                    <tr>
                      {queryColumns.map(col => (
                        <th key={col.key} className="whitespace-nowrap p-3 font-medium">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]">
                    {queryRows.slice(0, 25).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#11141B]">
                        {queryColumns.map(col => (
                          <td key={col.key} className="whitespace-nowrap p-3 text-white">
                            {formatValue(row[col.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => setActiveTab('setup')}
              className="flex-1 rounded-lg border border-[#292929] bg-[#090909] px-4 py-3 text-sm font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#111111]"
            >
              Back to Report Setup
            </button>

            <button
              onClick={exportPDF}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110"
            >
              <FileDown size={17} />
              Export Report as PDF
            </button>
          </div>
        </div>
      )}

      {/* DATASET REPORT PREVIEW */}

      {activeTab === 'preview' && reportMode === 'dataset' && reportGenerated && (
        <div className="space-y-6">

          <div className="flex flex-col justify-between gap-3 border-b border-[#242424] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold text-white">
                {title}
              </h2>

              <p className="mt-1 font-mono text-xs text-[#36D9C5]">
                {reportType} Report
              </p>
            </div>

            <button
              onClick={exportPDF}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
            >
              <FileDown size={17} />
              Export PDF
            </button>
          </div>

          {/* EXECUTIVE SUMMARY */}

          {sections.executiveSummary && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

              <SectionHeading
                icon={FileText}
                title="Executive Summary"
                description={description}
                accent="#36D9C5"
              />

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Datasets"
                  value={totals.datasets}
                  icon={Database}
                  accent="#36D9C5"
                />

                <StatCard
                  label="Total Records"
                  value={totals.records}
                  icon={Hash}
                  accent="#38BDF8"
                />

                <StatCard
                  label="Total Columns"
                  value={totals.columns}
                  icon={Table2}
                  accent="#818CF8"
                />

                <StatCard
                  label="Selected Charts"
                  value={totals.charts}
                  icon={BarChart3}
                  accent="#FBBF24"
                />
              </div>
            </div>
          )}

          {/* DATASET STATISTICS */}

          {sections.datasetStatistics && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-transparent" />

              <SectionHeading
                icon={Database}
                title="Dataset Statistics"
                description="A summary of the selected datasets."
                accent="#38BDF8"
              />

              <div className="space-y-3">
                {analyses.map(analysis => (
                  <div
                    key={analysis.id}
                    className="rounded-lg border border-[#242424] bg-[#0E1117] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-medium text-white">
                        {analysis.name}
                      </h3>

                      {analysis.truncated && (
                        <span className="rounded-md border border-amber-400/35 bg-amber-400/10 px-2 py-1 font-mono text-[10px] text-[#FBBF24]">
                          Sampled data
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <p className="font-mono text-xs text-[#36D9C5]">Total records</p>
                        <p className="mt-1 font-mono font-semibold text-white">
                          {formatNumber(analysis.totalRows)}
                        </p>
                      </div>

                      <div>
                        <p className="font-mono text-xs text-[#38BDF8]">Columns</p>
                        <p className="mt-1 font-mono font-semibold text-white">
                          {formatNumber(analysis.columnCount)}
                        </p>
                      </div>

                      <div>
                        <p className="font-mono text-xs text-[#818CF8]">Numeric columns</p>
                        <p className="mt-1 font-mono font-semibold text-white">
                          {formatNumber(analysis.numericColumns.length)}
                        </p>
                      </div>

                      <div>
                        <p className="font-mono text-xs text-[#FBBF24]">Duplicate sample rows</p>
                        <p className="mt-1 font-mono font-semibold text-white">
                          {formatNumber(analysis.duplicateRows)}
                        </p>
                      </div>
                    </div>

                    {analysis.truncated && (
                      <p className="mt-3 text-xs text-[#888888]">
                        Statistics and insights are based on {formatNumber(analysis.sampleRows)} returned records, not the full dataset.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* KEY METRICS */}

          {sections.keyMetrics && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

              <SectionHeading
                icon={TrendingUp}
                title="Key Metrics"
                description="Automatically calculated numeric statistics."
                accent="#818CF8"
              />

              {analyses.map(analysis => {
                const entries = Object.entries(analysis.numericStats)

                if (!entries.length) return null

                return (
                  <div key={analysis.id} className="mb-6 last:mb-0">
                    <h3 className="mb-3 text-sm font-medium text-white">
                      {analysis.name}
                    </h3>

                    <div className="overflow-x-auto rounded-lg border border-[#242424]">
                      <table className="w-full min-w-[600px] text-left text-xs">
                        <thead className="border-b border-[#242424] bg-[#0E1015] font-mono text-[#8892A0]">
                          <tr>
                            <th className="p-3 font-medium">Column</th>
                            <th className="p-3 font-medium">Average</th>
                            <th className="p-3 font-medium">Median</th>
                            <th className="p-3 font-medium">Minimum</th>
                            <th className="p-3 font-medium">Maximum</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-[#242424]">
                          {entries.map(([column, stats]) => (
                            <tr
                              key={column}
                              className="hover:bg-[#11141B]"
                            >
                              <td className="p-3 font-medium text-white">
                                {column}
                              </td>

                              <td className="p-3 font-mono text-white">{formatValue(stats.average)}</td>
                              <td className="p-3 font-mono text-white">{formatValue(stats.median)}</td>
                              <td className="p-3 font-mono text-white">{formatValue(stats.minimum)}</td>
                              <td className="p-3 font-mono text-white">{formatValue(stats.maximum)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}

              {!analyses.some(
                item => Object.keys(item.numericStats).length > 0
              ) && (
                <p className="text-sm text-[#888888]">
                  No numeric columns were found in the selected datasets.
                </p>
              )}
            </div>
          )}

          {/* DATA TABLES */}

          {sections.dataTables && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

              <SectionHeading
                icon={Table2}
                title="Data Tables"
                description="A preview of the returned records."
                accent="#36D9C5"
              />

              {analyses.map(analysis => (
                <div key={analysis.id} className="mb-6 last:mb-0">
                  <h3 className="mb-3 text-sm font-medium text-white">
                    {analysis.name}
                  </h3>

                  <div className="overflow-x-auto rounded-lg border border-[#242424]">
                    <table className="w-full min-w-[500px] text-left text-xs">
                      <thead className="border-b border-[#242424] bg-[#0E1015] font-mono text-[#8892A0]">
                        <tr>
                          {analysis.columns.map(column => (
                            <th key={column} className="whitespace-nowrap p-3 font-medium">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#242424]">
                        {analysis.previewRows.map((row, index) => (
                          <tr
                            key={index}
                            className="hover:bg-[#11141B]"
                          >
                            {analysis.columns.map(column => (
                              <td
                                key={column}
                                className="max-w-[220px] truncate p-3 text-white"
                              >
                                {formatValue(row[column])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <p className="mt-2 font-mono text-xs text-[#888888]">
                    Showing <span className="text-[#36D9C5]">{formatNumber(analysis.previewRows.length)}</span> preview records.
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* CHARTS */}

          {sections.charts && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

              <SectionHeading
                icon={BarChart3}
                title="Charts & Visualizations"
                description="Choose the automatically suggested charts to include in your report."
                accent="#818CF8"
              />

              {allCharts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#292929] p-8 text-center text-sm text-[#888888]">
                  No suitable charts could be generated from these datasets.
                </p>
              ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                  {allCharts.map(chart => {
                    const included = chartSelections[chart.id] !== false
                    const finalChart = getFinalChart(chart)

                    return (
                      <div
                        key={chart.id}
                        className={`rounded-lg border p-4 transition ${
                          included
                            ? 'border-[#38BDF8]/45 bg-[#0E1117]'
                            : 'border-[#242424] bg-[#090909] opacity-60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium text-white">
                              {chart.title}
                            </h3>

                            <p className="mt-1 font-mono text-xs text-[#36D9C5]">
                              {chart.datasetName}
                            </p>
                          </div>

                          <button
                            onClick={() => toggleChart(chart.id)}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              included
                                ? 'border-[#36D9C5] bg-[#36D9C5] text-slate-950'
                                : 'border-[#525252] text-transparent'
                            }`}
                            aria-label={included ? 'Remove chart' : 'Include chart'}
                          >
                            <Check size={13} />
                          </button>
                        </div>

                        <p className="mt-2 text-xs text-[#888888]">
                          {chart.description}
                        </p>

                        <div className="my-3 flex items-center justify-between">
                          <label className="font-mono text-xs text-[#888888]">
                            Chart style
                          </label>

                          <select
                            value={finalChart.type}
                            onChange={event =>
                              changeChartType(chart.id, event.target.value)
                            }
                            className="rounded-md border border-[#292929] bg-[#090909] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38BDF8]"
                          >
                            <option value="bar">Bar</option>
                            <option value="line">Line</option>
                            <option value="pie">Pie</option>
                          </select>
                        </div>

                        {included && (
                          <ChartPreview chart={finalChart} />
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* KEY INSIGHTS */}

          {sections.insights && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

              <SectionHeading
                icon={Lightbulb}
                title="Key Insights"
                description="Findings automatically identified from the selected data."
                accent="#38BDF8"
              />

              <div className="space-y-4">
                {analyses.map(analysis => (
                  <div key={analysis.id}>
                    <h3 className="mb-2 text-sm font-medium text-white">
                      {analysis.name}
                    </h3>

                    <div className="space-y-2">
                      {analysis.insights.map((insight, index) => (
                        <div
                          key={index}
                          className="flex gap-3 rounded-lg border border-[#242424] bg-[#0E1117] p-3"
                        >
                          <span className="mt-0.5 font-mono text-[#36D9C5]">•</span>

                          <p className="text-sm text-white">
                            {insight}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* RECOMMENDATIONS */}

          {sections.recommendations && (
            <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

              <SectionHeading
                icon={Lightbulb}
                title="Recommendations"
                description="Suggested checks based on the analysis results."
                accent="#36D9C5"
              />

              <div className="space-y-3">
                {analyses.map(analysis => {
                  const missingCount = Object.values(analysis.missingValues)
                    .reduce((sum, count) => sum + count, 0)

                  return (
                    <div
                      key={analysis.id}
                      className="rounded-lg border border-[#242424] bg-[#0E1117] p-4"
                    >
                      <h3 className="text-sm font-medium text-white">
                        {analysis.name}
                      </h3>

                      <p className="mt-2 text-sm text-white">
                        {missingCount > 0 || analysis.duplicateRows > 0
                          ? `Review ${formatNumber(missingCount)} missing values and ${formatNumber(analysis.duplicateRows)} duplicate records in the analyzed sample.`
                          : 'Data quality check passed: 0 missing values and 0 duplicate records found in the analyzed sample.'}
                      </p>

                      {analysis.truncated && (
                        <p className="mt-2 text-xs text-[#888888]">
                          This dataset was sampled. Run a full-data quality check
                          before making final decisions.
                        </p>
                      )}
                    </div>
                  )
                })}

                <p className="text-xs text-[#888888]">
                  These are automated observations, not a substitute for domain-specific review.
                </p>
              </div>
            </div>
          )}

          {/* BOTTOM ACTIONS */}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => setActiveTab('setup')}
              className="flex-1 rounded-lg border border-[#292929] bg-[#090909] px-4 py-3 text-sm font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#111111]"
            >
              Back to Report Setup
            </button>

            <button
              onClick={exportPDF}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110"
            >
              <FileDown size={17} />
              Export Report as PDF
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default ReportBuilder