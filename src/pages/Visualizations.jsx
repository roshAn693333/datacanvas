import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  History,
  Database,
  FileText,
  LoaderCircle,
  Table2,
  Download,
  ChartNoAxesColumn,
} from 'lucide-react'
import QueryChartStage, { parseLooseNumber } from '../components/QueryChartStage'

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`
const HISTORY_URL = `${API_BASE}/queries/history`
const EXECUTE_URL = `${API_BASE}/queries/execute`
const DATASETS_URL = `${API_BASE}/datasets`

const CHART_MODES = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' },
]

function extractRowsFromPayload(payload) {
  if (!payload || typeof payload !== 'object') return []
  if (Array.isArray(payload.rows)) return payload.rows
  if (Array.isArray(payload.data)) return payload.data
  if (Array.isArray(payload.results)) return payload.results
  if (Array.isArray(payload.records)) return payload.records
  if (payload.dataset && typeof payload.dataset === 'object') {
    return extractRowsFromPayload(payload.dataset)
  }
  return []
}

function Visualizations({
  datasets: propDatasets = [],
  queryVisualization: propViz = null,
  queryResults = null,
}) {
  const location = useLocation()
  const navigate = useNavigate()

  const [fetchedDatasets, setFetchedDatasets] = useState([])
  const datasets = propDatasets.length > 0 ? propDatasets : fetchedDatasets

  const incomingViz = useMemo(() => {
    if (location.state?.queryVisualization) return location.state.queryVisualization
    if (propViz) return propViz
    if (queryResults?.results?.length) {
      return {
        title: 'SQL Query Visualization',
        sourceType: 'query',
        query: queryResults.executedQuery || '',
        datasetId: queryResults.datasetId || '',
        columns: Object.keys(queryResults.results[0]).map((k) => ({
          key: k,
          label: k,
        })),
        rows: queryResults.results,
      }
    }
    try {
      const raw = sessionStorage.getItem('datacanvas_active_viz')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }, [location.state, propViz, queryResults])

  const [historyList, setHistoryList] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [loadingSource, setLoadingSource] = useState(false)
  const [sourceMessage, setSourceMessage] = useState('')

  const [selectedDatasetId, setSelectedDatasetId] = useState(() => {
    if (incomingViz?.sourceType === 'dataset' && incomingViz?.datasetId) {
      return String(incomingViz.datasetId)
    }
    return ''
  })
  const [selectedHistoryId, setSelectedHistoryId] = useState('')
  const [exportingPng, setExportingPng] = useState(false)

  const [sourceTitle, setSourceTitle] = useState(
    incomingViz?.title || 'Data Visualization'
  )
  const [sqlQuery, setSqlQuery] = useState(incomingViz?.query || '')
  const [datasetId, setDatasetId] = useState(
    incomingViz?.datasetId || datasets[0]?.id || ''
  )
  const [columns, setColumns] = useState(() => {
    if (!Array.isArray(incomingViz?.columns)) return []
    return incomingViz.columns.map((c) =>
      typeof c === 'string'
        ? { key: c, label: c }
        : { key: c.key, label: c.label || c.key }
    )
  })
  const [rows, setRows] = useState(
    Array.isArray(incomingViz?.rows) ? incomingViz.rows : []
  )

  const [chartType, setChartType] = useState(incomingViz?.chartType || 'bar')
  const [xKey, setXKey] = useState(incomingViz?.xKey || '')
  const [yKey, setYKey] = useState(incomingViz?.yKey || '')

  useEffect(() => {
    if (propDatasets.length > 0) return
    let cancelled = false

    async function loadDatasets() {
      try {
        const res = await fetch(DATASETS_URL, { credentials: 'include' })
        const data = await res.json()
        const list = Array.isArray(data?.datasets)
          ? data.datasets
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data)
              ? data
              : []
        if (!cancelled && res.ok && list.length > 0) {
          setFetchedDatasets(list)
        }
      } catch {
        // Ignore network errors
      }
    }

    loadDatasets()
    return () => {
      cancelled = true
    }
  }, [propDatasets])

  useEffect(() => {
    if (!incomingViz) return
    if (incomingViz.title) setSourceTitle(incomingViz.title)
    if (typeof incomingViz.query === 'string') setSqlQuery(incomingViz.query)
    if (incomingViz.datasetId) setDatasetId(incomingViz.datasetId)
    if (incomingViz.sourceType === 'dataset' && incomingViz.datasetId) {
      setSelectedDatasetId(String(incomingViz.datasetId))
      setSelectedHistoryId('')
    }
    if (incomingViz.chartType) setChartType(incomingViz.chartType)
    if (incomingViz.xKey) setXKey(incomingViz.xKey)
    if (incomingViz.yKey) setYKey(incomingViz.yKey)

    if (Array.isArray(incomingViz.rows) && incomingViz.rows.length > 0) {
      setRows(incomingViz.rows)
      setSourceMessage('')
      const nextCols =
        Array.isArray(incomingViz.columns) && incomingViz.columns.length > 0
          ? incomingViz.columns.map((c) =>
              typeof c === 'string'
                ? { key: c, label: c }
                : { key: c.key, label: c.label || c.key }
            )
          : Object.keys(incomingViz.rows[0]).map((k) => ({ key: k, label: k }))
      setColumns(nextCols)
    }
  }, [incomingViz])

  useEffect(() => {
    let cancelled = false

    async function loadHistory() {
      setLoadingHistory(true)
      try {
        const res = await fetch(HISTORY_URL, { credentials: 'include' })
        const data = await res.json()
        if (!cancelled && res.ok && data.success && Array.isArray(data.history)) {
          setHistoryList(data.history)
        }
      } catch {
        // Ignore network errors
      } finally {
        if (!cancelled) setLoadingHistory(false)
      }
    }

    loadHistory()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!columns.length) {
      setXKey('')
      setYKey('')
      return
    }

    const numCol = columns.find((col) => {
      const vals = rows
        .slice(0, 25)
        .map((r) => r[col.key])
        .filter(
          (v) => v !== null && v !== undefined && String(v).trim() !== ''
        )
      return vals.length > 0 && vals.every((v) => parseLooseNumber(v) !== null)
    })

    const defaultY = numCol?.key || columns[columns.length - 1]?.key || ''
    const defaultX =
      columns.find((c) => c.key !== defaultY)?.key || columns[0]?.key || ''

    setXKey((prev) => (columns.some((c) => c.key === prev) ? prev : defaultX))
    setYKey((prev) => (columns.some((c) => c.key === prev) ? prev : defaultY))
  }, [columns, rows])

  const chartData = useMemo(() => {
    if (!xKey || !yKey || !rows.length) return []

    const groupedData = new Map()

    rows.forEach((row) => {
      const category = String(row[xKey] ?? 'NULL')
      const value = parseLooseNumber(row[yKey])

      if (value === null || !Number.isFinite(value)) return

      groupedData.set(category, (groupedData.get(category) || 0) + value)
    })

    return Array.from(groupedData, ([name, value]) => ({
      name,
      value,
    }))
  }, [rows, xKey, yKey])

  async function handleSelectDataset(dsId) {
    setSelectedDatasetId(dsId)
    setSelectedHistoryId('')
    setSqlQuery('')
    setSourceMessage('')

    if (!dsId) return

    const ds = datasets.find((d) => String(d.id) === String(dsId))
    if (!ds) return

    const dsLabel = ds.name || ds.table_name || `Dataset ${ds.id}`
    const targetTable = ds.table_name || ds.name
    setDatasetId(ds.id)
    setSourceTitle(`Data Source · ${dsLabel}`)

    const inlineRows = extractRowsFromPayload(ds)
    if (inlineRows.length > 0) {
      setRows(inlineRows)
      setColumns(Object.keys(inlineRows[0]).map((k) => ({ key: k, label: k })))
      return
    }

    setLoadingSource(true)
    try {
      let fetchedRows = []

      try {
        const rowsRes = await fetch(`${DATASETS_URL}/${ds.id}/rows?limit=500`, {
          credentials: 'include',
        })
        if (rowsRes.ok) {
          const rowsData = await rowsRes.json()
          fetchedRows = extractRowsFromPayload(rowsData)
        }
      } catch {
        // Continue to next fallback
      }

      if (fetchedRows.length === 0) {
        try {
          const detailRes = await fetch(`${DATASETS_URL}/${ds.id}`, {
            credentials: 'include',
          })
          if (detailRes.ok) {
            const detailData = await detailRes.json()
            fetchedRows = extractRowsFromPayload(detailData)
          }
        } catch {
          // Continue to next fallback
        }
      }

      if (fetchedRows.length === 0 && targetTable) {
        const candidates = [
          `SELECT * FROM "${targetTable}" LIMIT 500`,
          `SELECT * FROM \`${targetTable}\` LIMIT 500`,
          `SELECT * FROM ${targetTable} LIMIT 500`,
        ]

        for (const sql of candidates) {
          try {
            const execRes = await fetch(EXECUTE_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                datasetId: Number(ds.id),
                query: sql,
              }),
            })
            if (execRes.ok) {
              const execData = await execRes.json()
              const execRows = extractRowsFromPayload(execData)
              if (execRows.length > 0) {
                fetchedRows = execRows
                break
              }
            }
          } catch {
            // Try next SQL syntax variant
          }
        }
      }

      if (fetchedRows.length > 0) {
        setRows(fetchedRows)
        setColumns(
          Object.keys(fetchedRows[0]).map((k) => ({ key: k, label: k }))
        )
      } else {
        setRows([])
        setColumns([])
        setSourceMessage(
          `Could not load rows for "${dsLabel}". Verify the dataset table exists in your query engine.`
        )
      }
    } catch {
      setSourceMessage(`Could not load rows for "${dsLabel}".`)
    } finally {
      setLoadingSource(false)
    }
  }

  async function handleSelectHistory(historyId) {
    setSelectedHistoryId(historyId)
    setSelectedDatasetId('')
    setSourceMessage('')

    if (!historyId) {
      setSqlQuery('')
      return
    }

    const item = historyList.find((h) => String(h.id) === String(historyId))
    if (!item) return

    const resolvedDsId =
      item.dataset_id ||
      datasets.find(
        (d) =>
          d.name === item.dataset_name || d.table_name === item.dataset_name
      )?.id ||
      datasets[0]?.id ||
      ''

    setSqlQuery(item.query || '')
    setDatasetId(resolvedDsId)
    setSourceTitle(
      item.dataset_name
        ? `SQL Query · ${item.dataset_name}`
        : 'SQL Query Visualization'
    )

    if (!resolvedDsId || !item.query) return

    setLoadingSource(true)
    try {
      const res = await fetch(EXECUTE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          datasetId: Number(resolvedDsId),
          query: item.query,
        }),
      })
      const result = await res.json()
      const queryRows = extractRowsFromPayload(result)
      if (res.ok && queryRows.length > 0) {
        setRows(queryRows)
        setColumns(
          Object.keys(queryRows[0]).map((k) => ({ key: k, label: k }))
        )
      }
    } catch {
      // Keep current rows
    } finally {
      setLoadingSource(false)
    }
  }

  const handleDownloadPNG = async () => {
    if (!chartData.length || exportingPng) return

    setExportingPng(true)

    const colors = ['#36D9C5', '#38BDF8', '#818CF8', '#FBBF24', '#EC4899']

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

      ctx.fillStyle = '#090909'
      ctx.fillRect(0, 0, width, height)

      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 30px Arial'
      ctx.fillText(`${yKey} by ${xKey}`, 55, 65)

      ctx.fillStyle = '#888888'
      ctx.font = '16px Arial'
      ctx.fillText(
        `DataCanvas | ${chartType.toUpperCase()} CHART`,
        55,
        100
      )

      ctx.fillStyle = '#36D9C5'
      ctx.fillRect(55, 125, 1290, 2)

      const formatValue = (value) => {
        return Number(value).toLocaleString('en-IN', {
          maximumFractionDigits: 2,
        })
      }

      const drawText = (
        text,
        x,
        y,
        color = '#FFFFFF',
        font = '15px Arial'
      ) => {
        ctx.fillStyle = color
        ctx.font = font
        ctx.fillText(String(text), x, y)
      }

      const drawReadings = (items, startY = 290) => {
        const panelX = 950
        const panelWidth = 395

        ctx.fillStyle = '#0E1117'
        ctx.fillRect(panelX, 160, panelWidth, 680)

        ctx.strokeStyle = '#242424'
        ctx.lineWidth = 1
        ctx.strokeRect(panelX, 160, panelWidth, 680)

        drawText('DATA READINGS', panelX + 25, 200, '#FFFFFF', 'bold 18px Arial')
        drawText('Category', panelX + 25, 245, '#888888', 'bold 13px Arial')
        drawText('Value', panelX + 275, 245, '#888888', 'bold 13px Arial')

        ctx.strokeStyle = '#292929'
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

          drawText(shortLabel, panelX + 25, y, '#FFFFFF', '14px Arial')
          drawText(
            formatValue(item.value),
            panelX + 275,
            y,
            '#36D9C5',
            'bold 14px Arial'
          )
        })

        if (items.length > maxItems) {
          drawText(
            `+ ${items.length - maxItems} more readings`,
            panelX + 25,
            790,
            '#888888',
            '13px Arial'
          )
        }
      }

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

          ctx.strokeStyle = '#090909'
          ctx.lineWidth = 4
          ctx.stroke()

          startAngle += sliceAngle
        })

        ctx.fillStyle = '#090909'
        ctx.beginPath()
        ctx.arc(centerX, centerY, 115, 0, Math.PI * 2)
        ctx.fill()

        ctx.textAlign = 'center'
        drawText('TOTAL', centerX, centerY - 10, '#888888', 'bold 16px Arial')
        drawText(
          formatValue(total),
          centerX,
          centerY + 30,
          '#FFFFFF',
          'bold 26px Arial'
        )
        ctx.textAlign = 'left'

        const panelX = 950

        ctx.fillStyle = '#0E1117'
        ctx.fillRect(panelX, 160, panelWidth, 680)

        ctx.strokeStyle = '#242424'
        ctx.strokeRect(panelX, 160, panelWidth, 680)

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

          drawText(shortLabel, panelX + 55, y, '#FFFFFF', '14px Arial')
          drawText(
            formatValue(item.value),
            panelX + 55,
            y + 21,
            '#36D9C5',
            'bold 13px Arial'
          )
          drawText(`${percentage}%`, panelX + 280, y, '#FFFFFF', 'bold 14px Arial')
        })

        if (positiveData.length > 10) {
          drawText(
            `Total categories: ${positiveData.length}`,
            panelX + 25,
            790,
            '#888888',
            '13px Arial'
          )
        }
      } else {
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

        for (let i = 0; i <= 5; i++) {
          const value = maxValue - ((maxValue - minValue) / 5) * i
          const y = plotY + (plotHeight / 5) * i

          ctx.strokeStyle = '#242424'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(plotX, y)
          ctx.lineTo(plotX + plotWidth, y)
          ctx.stroke()

          drawText(formatValue(value), 20, y + 5, '#FFFFFF', '12px Arial')
        }

        const getY = (value) => {
          return (
            plotY + ((maxValue - value) / (maxValue - minValue)) * plotHeight
          )
        }

        const count = chartData.length
        const slotWidth = plotWidth / count

        if (chartType === 'bar') {
          chartData.forEach((item, index) => {
            const centerX = plotX + slotWidth * (index + 0.5)
            const barWidth = Math.min(55, slotWidth * 0.65)
            const valueY = getY(item.value)

            ctx.fillStyle = '#818CF8'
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
                '#FFFFFF',
                '12px Arial'
              )
            }
          })
        }

        if (chartType === 'line' || chartType === 'area') {
          const points = chartData.map((item, index) => ({
            x: plotX + slotWidth * (index + 0.5),
            y: getY(item.value),
            item,
          }))

          const strokeColor = chartType === 'area' ? '#38BDF8' : '#36D9C5'

          if (chartType === 'area' && points.length > 0) {
            const gradient = ctx.createLinearGradient(
              0,
              plotY,
              0,
              plotY + plotHeight
            )
            gradient.addColorStop(0, 'rgba(56, 189, 248, 0.4)')
            gradient.addColorStop(1, 'rgba(56, 189, 248, 0.04)')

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
            ctx.strokeStyle = '#090909'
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
                '#FFFFFF',
                '12px Arial'
              )
            }
          })
        }

        drawReadings(chartData, 290)
      }

      ctx.fillStyle = '#888888'
      ctx.font = '13px Arial'
      ctx.fillText('DataCanvas | Your Data. Your Canvas.', 55, 865)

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
      setExportingPng(false)
    }
  }

  function handleSendToReportBuilder() {
    const payload = {
      title: sourceTitle || 'Data Visualization Report',
      query: sqlQuery,
      datasetId,
      columns,
      rows,
      chartType,
      xKey,
      yKey,
      generatedAt: new Date().toISOString(),
    }
    try {
      sessionStorage.setItem(
        'datacanvas_active_query_report',
        JSON.stringify(payload)
      )
    } catch {
      // Ignore storage quota errors
    }
    navigate('/report-builder', { state: { queryReport: payload } })
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 bg-black pb-10 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-5">
        <div>
          <div className="mb-2 flex items-center gap-2.5">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#818CF8]">
              WORKSPACE / VISUALIZATIONS
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#818CF8]">
              <ChartNoAxesColumn size={11} />
              Chart Studio
            </span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Visualizations
          </h1>
          <p className="mt-2 text-sm text-[#888888]">
            Visualize any imported data source directly or pick a recent SQL query separately.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSendToReportBuilder}
          disabled={!rows.length && !sqlQuery.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(54,217,197,0.22)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileText size={16} />
          Build Report
        </button>
      </div>

      <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">
            Data Source & SQL Queries
          </h2>

          {loadingSource && (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#36D9C5]">
              <LoaderCircle size={14} className="animate-spin" />
              Loading data...
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3.5">
            <label
              htmlFor="viz-datasource-select"
              className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-medium text-[#36D9C5]"
            >
              <Database size={14} />
              Data Source (Imported Datasets)
            </label>
            <select
              id="viz-datasource-select"
              value={selectedDatasetId}
              onChange={(e) => handleSelectDataset(e.target.value)}
              disabled={loadingSource}
              className="w-full rounded-lg border border-[#292929] bg-[#090909] px-3 py-2 text-xs text-white outline-none transition focus:border-[#36D9C5]"
            >
              <option value="">
                {datasets.length > 0
                  ? 'Select an imported data source...'
                  : 'No imported datasets available'}
              </option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name || ds.table_name} (
                  {Number(ds.row_count || ds.rows?.length || 0).toLocaleString()}{' '}
                  rows)
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-[#888888]">
              Visualize every imported dataset directly without writing SQL.
            </p>
          </div>

          <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3.5">
            <label
              htmlFor="viz-query-select"
              className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-medium text-[#38BDF8]"
            >
              <History size={14} />
              SQL Queries
            </label>
            <select
              id="viz-query-select"
              value={selectedHistoryId}
              onChange={(e) => handleSelectHistory(e.target.value)}
              disabled={loadingHistory || loadingSource}
              className="w-full rounded-lg border border-[#292929] bg-[#090909] px-3 py-2 text-xs text-white outline-none transition focus:border-[#38BDF8]"
            >
              <option value="">
                {loadingHistory
                  ? 'Loading SQL query history...'
                  : 'Select a recent SQL query...'}
              </option>
              {historyList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.dataset_name || 'Query'} —{' '}
                  {String(item.query || '').slice(0, 75)}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-[#888888]">
              Run and visualize filtered or aggregated SQL query results.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block font-mono text-xs text-[#818CF8]">
              X-Axis Column
            </label>
            <select
              value={xKey}
              onChange={(e) => setXKey(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2 text-xs text-white outline-none transition focus:border-[#818CF8]"
            >
              {columns.map((col) => (
                <option key={col.key} value={col.key}>
                  {col.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-xs text-[#FBBF24]">
              Y-Axis Column
            </label>
            <select
              value={yKey}
              onChange={(e) => setYKey(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#0E1117] px-3 py-2 text-xs text-white outline-none transition focus:border-[#FBBF24]"
            >
              {columns.map((col) => (
                <option key={col.key} value={col.key}>
                  {col.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {sqlQuery && (
          <pre className="mt-4 overflow-x-auto rounded-lg border border-[#242424] bg-black p-3 font-mono text-xs text-white">
            {sqlQuery}
          </pre>
        )}

        {sourceMessage && (
          <div className="mt-4 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5 text-xs text-[#FBBF24]">
            {sourceMessage}
          </div>
        )}
      </section>

      <QueryChartStage
        columns={columns}
        rows={rows}
        chartType={chartType}
        xKey={xKey}
        yKey={yKey}
        heightClass="h-[380px]"
        title={sourceTitle}
        subtitle={`${rows.length} rows · ${columns.length} columns`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {CHART_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setChartType(m.value)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  chartType === m.value
                    ? 'border-[#36D9C5] bg-[#36D9C5] font-semibold text-slate-950'
                    : 'border-[#292929] bg-[#111318] text-white hover:border-[#36D9C5]/40'
                }`}
              >
                {m.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleDownloadPNG}
              disabled={!chartData.length || exportingPng}
              className="ml-1 flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#111318] px-3 py-1.5 text-xs font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#171B22] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download size={14} className="text-[#38BDF8]" />
              {exportingPng ? 'Exporting...' : 'Download PNG'}
            </button>
          </div>
        }
      />

      <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

        <div className="flex items-center gap-2.5 border-b border-[#242424] px-5 py-3.5">
          <Table2 size={16} className="text-[#36D9C5]" />
          <h2 className="text-sm font-semibold text-white">
            Source Data{' '}
            <span className="font-mono text-[#36D9C5]">({rows.length} rows)</span>
          </h2>
        </div>

        {rows.length > 0 ? (
          <div className="max-h-[300px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-[#242424] bg-[#0E1015] font-mono text-[#8892A0]">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className="whitespace-nowrap px-4 py-2.5 font-medium"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242424]">
                {rows.slice(0, 30).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#11141B]">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className="whitespace-nowrap px-4 py-2.5 text-white"
                      >
                        {row[col.key] ?? '-'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#888888]">
            <Database size={22} className="mx-auto mb-2 text-[#818CF8]" />
            Pick a Data Source or SQL Query above to inspect its rows and chart.
          </div>
        )}
      </section>
    </div>
  )
}

export default Visualizations