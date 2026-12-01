import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table2,
  Download,
  FileSpreadsheet,
  Pin,
  CheckCircle2,
  X,
  BarChart3,
  PieChart,
  Hash,
  FileText,
  ExternalLink,
} from 'lucide-react'
import * as XLSX from 'xlsx'
import QueryChartStage, { parseLooseNumber } from './QueryChartStage'

const WIDGET_OPTIONS = [
  { value: 'kpi', label: 'KPI Metric Card', icon: Hash },
  { value: 'bar', label: 'Bar Chart', icon: BarChart3 },
  { value: 'line', label: 'Line Chart', icon: BarChart3 },
  { value: 'area', label: 'Area Chart', icon: BarChart3 },
  { value: 'pie', label: 'Pie Chart', icon: PieChart },
  { value: 'table', label: 'Data Table', icon: Table2 },
]

const INLINE_CHART_TYPES = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' },
]

function ResultsTable({
  columns = [],
  rows = [],
  executedQuery = '',
  datasetId = null,
  onCreateQueryReport,
}) {
  const navigate = useNavigate()

  // Inline chart state
  const [showInlineChart, setShowInlineChart] = useState(false)
  const [inlineChartType, setInlineChartType] = useState('bar')
  const [inlineXKey, setInlineXKey] = useState('')
  const [inlineYKey, setInlineYKey] = useState('')

  // Pin to dashboard modal state
  const [isPinModalOpen, setIsPinModalOpen] = useState(false)
  const [widgetTitle, setWidgetTitle] = useState('')
  const [widgetType, setWidgetType] = useState('bar')
  const [xKey, setXKey] = useState('')
  const [yKey, setYKey] = useState('')
  const [valuePrefix, setValuePrefix] = useState('')
  const [valueSuffix, setValueSuffix] = useState('')
  const [pinning, setPinning] = useState(false)
  const [pinError, setPinError] = useState('')
  const [pinSuccess, setPinSuccess] = useState('')

  // Classify result columns into numeric vs label columns
  const { numericColumns, labelColumns } = useMemo(() => {
    const numCols = []
    const lblCols = []

    columns.forEach((col) => {
      const sampleValues = rows
        .slice(0, 30)
        .map((r) => r[col.key])
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')

      const isNum =
        sampleValues.length > 0 && sampleValues.every((v) => parseLooseNumber(v) !== null)

      if (isNum) {
        numCols.push(col)
      } else {
        lblCols.push(col)
      }
    })

    return { numericColumns: numCols, labelColumns: lblCols }
  }, [columns, rows])

  // Sync default inline chart axes whenever columns/rows update
  useEffect(() => {
    if (!columns.length) {
      setInlineXKey('')
      setInlineYKey('')
      setShowInlineChart(false)
      return
    }

    const defaultY = numericColumns[0]?.key || columns[columns.length - 1]?.key || ''
    const defaultX =
      labelColumns[0]?.key ||
      columns.find((c) => c.key !== defaultY)?.key ||
      columns[0]?.key ||
      ''

    setInlineXKey((prev) => (columns.some((c) => c.key === prev) ? prev : defaultX))
    setInlineYKey((prev) => (columns.some((c) => c.key === prev) ? prev : defaultY))
  }, [columns, numericColumns, labelColumns])

  const buildQueryPayload = () => ({
    title: 'SQL Query Report',
    query: executedQuery,
    datasetId,
    columns,
    rows,
    chartType: inlineChartType,
    xKey: inlineXKey,
    yKey: inlineYKey,
    generatedAt: new Date().toISOString(),
  })

  // Jump directly to /visualizations with active query results & chart settings
  const handleOpenVisualizationsPage = () => {
    const payload = buildQueryPayload()
    try {
      sessionStorage.setItem('datacanvas_active_viz', JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors
    }
    navigate('/visualizations', { state: { queryVisualization: payload } })
  }

  // Redirect directly to /report-builder with active query results
  const handleRedirectToReportBuilder = () => {
    const payload = buildQueryPayload()
    if (typeof onCreateQueryReport === 'function') {
      onCreateQueryReport(payload)
    }
    try {
      sessionStorage.setItem('datacanvas_active_query_report', JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors
    }
    navigate('/report-builder', { state: { queryReport: payload } })
  }

  const openPinModal = () => {
    setPinError('')
    setPinSuccess('')

    const defaultY = numericColumns[0]?.key || columns[columns.length - 1]?.key || ''
    const defaultX =
      labelColumns[0]?.key ||
      columns.find((c) => c.key !== defaultY)?.key ||
      columns[0]?.key ||
      ''

    if (rows.length === 1 && numericColumns.length >= 1) {
      setWidgetType('kpi')
      setWidgetTitle(
        String(defaultY)
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
      )
    } else if (labelColumns.length >= 1 && numericColumns.length >= 1) {
      setWidgetType('bar')
      setWidgetTitle(
        `${String(defaultY).replace(/_/g, ' ')} by ${String(defaultX).replace(/_/g, ' ')}`.replace(
          /\b\w/g,
          (c) => c.toUpperCase()
        )
      )
    } else {
      setWidgetType('table')
      setWidgetTitle('Live SQL Query Results')
    }

    setXKey(defaultX)
    setYKey(defaultY)
    setValuePrefix('')
    setValueSuffix('')
    setIsPinModalOpen(true)
  }

  const handleConfirmPin = async (event) => {
    event.preventDefault()

    if (!datasetId || !executedQuery.trim()) {
      setPinError('Run a query on a selected dataset before pinning.')
      return
    }

    if (!widgetTitle.trim()) {
      setPinError('Please enter a title for this dashboard card.')
      return
    }

    setPinning(true)
    setPinError('')

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/dashboards/widgets`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: widgetTitle.trim(),
            datasetId: Number(datasetId),
            query: executedQuery.trim(),
            widgetType,
            xKey,
            yKey,
            valuePrefix,
            valueSuffix,
          }),
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to pin query to dashboard.')
      }

      setIsPinModalOpen(false)
      setPinSuccess('Pinned to Overview Dashboard!')
      setTimeout(() => setPinSuccess(''), 4000)
    } catch (error) {
      setPinError(error.message || 'Failed to pin widget.')
    } finally {
      setPinning(false)
    }
  }

  const handleExportCSV = () => {
    if (!columns.length || !rows.length) return

    const escapeCSV = (value) => {
      const text = String(value ?? '')
      return `"${text.replace(/"/g, '""')}"`
    }

    const headers = columns.map((column) => escapeCSV(column.label))
    const csvRows = rows.map((row) =>
      columns.map((column) => escapeCSV(row[column.key])).join(',')
    )

    const csvContent = [headers.join(','), ...csvRows].join('\n')
    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'datacanvas_query_results.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleExportExcel = () => {
    if (!columns.length || !rows.length) return

    const workbook = XLSX.utils.book_new()
    const headers = columns.map((column) => column.label)
    const data = rows.map((row) =>
      columns.map((column) => row[column.key] ?? '')
    )

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...data])
    worksheet['!cols'] = columns.map((column, index) => {
      const headerLength = String(column.label).length
      const maxDataLength = Math.max(
        0,
        ...data.map((row) => String(row[index] ?? '').length)
      )
      return {
        wch: Math.min(Math.max(headerLength, maxDataLength) + 3, 40),
      }
    })

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Query Results')
    XLSX.writeFile(workbook, 'datacanvas_query_results.xlsx')
  }

  const canPin = Boolean(rows.length > 0 && executedQuery && datasetId)

  return (
    <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] transition duration-300 hover:border-[#36D9C5]/40">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]">
            <Table2 size={18} />
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">
              Query Results
            </h2>

            <p className="text-xs text-[#888888]">
              Output from SQL execution · Inspect charts or build a query report
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pinSuccess && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#36D9C5]/35 bg-[#36D9C5]/10 px-2.5 py-1 font-mono text-xs font-medium text-[#36D9C5]">
              <CheckCircle2 size={13} />
              {pinSuccess}
            </span>
          )}

          <span className="rounded-md border border-[#292929] bg-[#111318] px-3 py-1.5 font-mono text-xs font-semibold text-white">
            {rows.length} Rows
          </span>

          {rows.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowInlineChart((prev) => !prev)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  showInlineChart
                    ? 'border-[#36D9C5] bg-[#36D9C5]/15 text-[#36D9C5]'
                    : 'border-[#292929] bg-[#111318] text-white hover:border-[#36D9C5]/50 hover:bg-[#161A22]'
                }`}
              >
                <BarChart3 size={14} className="text-[#36D9C5]" />
                {showInlineChart ? 'Hide Chart' : 'Visualize'}
              </button>

              <button
                type="button"
                onClick={handleRedirectToReportBuilder}
                className="flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs font-medium text-white transition hover:border-[#818CF8]/50 hover:bg-[#161A22]"
              >
                <FileText size={14} className="text-[#818CF8]" />
                Report Builder
              </button>

              {canPin && (
                <button
                  type="button"
                  onClick={openPinModal}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-3 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                >
                  <Pin size={14} />
                  Pin to Dashboard
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#38BDF8]/50 hover:bg-[#161A22]"
              >
                <Download size={14} className="text-[#38BDF8]" />
                CSV
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#FBBF24]/50 hover:bg-[#161A22]"
              >
                <FileSpreadsheet size={14} className="text-[#FBBF24]" />
                Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Instant Chart + Direct Jump to Visualizations Page */}
      {showInlineChart && rows.length > 0 && (
        <div className="border-b border-[#242424] bg-[#0B0D11] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {INLINE_CHART_TYPES.map((typeOpt) => {
                const active = inlineChartType === typeOpt.value
                return (
                  <button
                    key={typeOpt.value}
                    type="button"
                    onClick={() => setInlineChartType(typeOpt.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-[#36D9C5] bg-[#36D9C5] text-slate-950 font-semibold'
                        : 'border-[#292929] bg-[#111318] text-[#CCCCCC] hover:border-[#36D9C5]/40 hover:text-white'
                    }`}
                  >
                    {typeOpt.label}
                  </button>
                )
              })}

              <button
                type="button"
                onClick={handleOpenVisualizationsPage}
                className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-[#36D9C5]/40 bg-[#36D9C5]/10 px-3 py-1.5 text-xs font-medium text-[#36D9C5] transition hover:border-[#36D9C5]"
              >
                <ExternalLink size={13} />
                Inspect in Visualizations
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[#888888]">X-Axis:</span>
                <select
                  value={inlineXKey}
                  onChange={(e) => setInlineXKey(e.target.value)}
                  className="rounded-lg border border-[#292929] bg-[#111318] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38BDF8]"
                >
                  {columns.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#888888]">Y-Axis:</span>
                <select
                  value={inlineYKey}
                  onChange={(e) => setInlineYKey(e.target.value)}
                  className="rounded-lg border border-[#292929] bg-[#111318] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#818CF8]"
                >
                  {columns.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <QueryChartStage
            columns={columns}
            rows={rows}
            chartType={inlineChartType}
            xKey={inlineXKey}
            yKey={inlineYKey}
            heightClass="h-[280px]"
          />
        </div>
      )}

      {/* Table */}
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#242424] bg-[#0E1015] font-mono text-xs uppercase text-[#8892A0]">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className="whitespace-nowrap px-5 py-4 font-medium"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={index}
                  className="border-t border-[#242424] transition-colors hover:bg-[#11141B]"
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className="whitespace-nowrap px-5 py-4 text-white"
                    >
                      {row[column.key] ?? '-'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-12">
          <Table2 size={32} className="mb-3 text-[#36D9C5]/70" />

          <p className="text-sm font-medium text-white">
            No results available
          </p>

          <p className="mt-1 text-xs text-[#737373]">
            Execute a query to display records here.
          </p>
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-[#242424] bg-[#0B0D11] px-5 py-3">
        <p className="font-mono text-xs text-[#888888]">
          Showing <span className="font-semibold text-white">{rows.length}</span> records
        </p>
      </div>

      {/* Pin to Live SQL Dashboard Modal */}
      {isPinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setIsPinModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmPin}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#292929] bg-[#090909] p-6 text-white shadow-2xl"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

            <div className="flex items-start justify-between gap-3 border-b border-[#242424] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]">
                  <Pin size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Pin Live SQL Widget to Overview
                  </h3>
                  <p className="mt-0.5 text-xs text-[#888888]">
                    This query will re-run automatically whenever you open or refresh Overview
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="rounded-lg border border-[#292929] bg-[#111318] p-1.5 text-[#A3A3A3] transition hover:text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[#A3ABB8]">
                  Card Title
                </label>
                <input
                  type="text"
                  value={widgetTitle}
                  onChange={(e) => setWidgetTitle(e.target.value)}
                  placeholder="e.g., Revenue by Product Category"
                  className="w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-sm text-white outline-none transition focus:border-[#36D9C5]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[#A3ABB8]">
                  Visualization Format
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {WIDGET_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const active = widgetType === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWidgetType(opt.value)}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          active
                            ? 'border-[#36D9C5] bg-[#36D9C5] text-slate-950 font-semibold'
                            : 'border-[#292929] bg-[#111318] text-[#CCCCCC] hover:border-[#36D9C5]/40 hover:text-white'
                        }`}
                      >
                        <Icon size={14} />
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {widgetType !== 'table' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {widgetType !== 'kpi' && (
                    <div>
                      <label className="mb-1 block text-xs text-[#A3ABB8]">
                        Label / X-Axis Column
                      </label>
                      <select
                        value={xKey}
                        onChange={(e) => setXKey(e.target.value)}
                        className="w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs text-white outline-none focus:border-[#38BDF8]"
                      >
                        {columns.map((col) => (
                          <option key={col.key} value={col.key}>
                            {col.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={widgetType === 'kpi' ? 'sm:col-span-2' : ''}>
                    <label className="mb-1 block text-xs text-[#A3ABB8]">
                      {widgetType === 'kpi' ? 'Metric Value Column' : 'Numeric Value / Y-Axis Column'}
                    </label>
                    <select
                      value={yKey}
                      onChange={(e) => setYKey(e.target.value)}
                      className="w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs text-white outline-none focus:border-[#818CF8]"
                    >
                      {columns.map((col) => (
                        <option key={col.key} value={col.key}>
                          {col.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {widgetType === 'kpi' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#A3ABB8]">
                      Prefix (optional)
                    </label>
                    <input
                      type="text"
                      value={valuePrefix}
                      onChange={(e) => setValuePrefix(e.target.value)}
                      placeholder="e.g., ₹ or $"
                      className="w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs text-white outline-none focus:border-[#FBBF24]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A3ABB8]">
                      Suffix (optional)
                    </label>
                    <input
                      type="text"
                      value={valueSuffix}
                      onChange={(e) => setValueSuffix(e.target.value)}
                      placeholder="e.g., % or orders"
                      className="w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs text-white outline-none focus:border-[#FBBF24]"
                    />
                  </div>
                </div>
              )}

              {pinError && (
                <p className="rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-[#FBBF24]">
                  {pinError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-[#242424] pt-4">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="rounded-lg border border-[#292929] bg-[#111318] px-4 py-2 text-xs text-[#CCCCCC] transition hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pinning}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                >
                  <Pin size={13} />
                  {pinning ? 'Pinning...' : 'Pin to Overview'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}

export default ResultsTable