import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileSpreadsheet,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Terminal,
  ChartNoAxesCombined,
  Table2,
  X,
} from 'lucide-react'
import CSVUpload from '../components/CSVUpload'

const IMPORT_ANALYSIS_STORAGE_KEY = 'datacanvas_import_analysis'
const ACTIVE_VIZ_STORAGE_KEY = 'datacanvas_active_viz'

function isNumericValue(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return false
  const cleaned = String(val)
    .trim()
    .replace(/^[$₹€£]\s*/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
  return cleaned !== '' && Number.isFinite(Number(cleaned))
}

function isDateValue(val) {
  if (val === null || val === undefined) return false
  const str = String(val).trim()
  if (!str || /^\d+(\.\d+)?$/.test(str)) return false
  const ts = Date.parse(str)
  return (
    Number.isFinite(ts) &&
    (str.includes('-') || str.includes('/') || /[a-zA-Z]{3}/.test(str))
  )
}

function analyzeTable(rows = [], explicitColumns = [], fileName = '') {
  if (!Array.isArray(rows) || rows.length === 0) return null

  const columns =
    Array.isArray(explicitColumns) && explicitColumns.length > 0
      ? explicitColumns.map((c) =>
          typeof c === 'string' ? c : c.key || c.label
        )
      : Object.keys(rows[0] || {})

  if (columns.length === 0) return null

  const rowCount = rows.length
  const colProfiles = columns.map((col) => {
    let missing = 0
    let numericCount = 0
    let dateCount = 0
    const uniqueSet = new Set()

    rows.forEach((row) => {
      const raw = row?.[col]
      const isEmpty =
        raw === null || raw === undefined || String(raw).trim() === ''
      if (isEmpty) {
        missing += 1
        return
      }
      const str = String(raw).trim()
      uniqueSet.add(str)
      if (isNumericValue(raw)) numericCount += 1
      else if (isDateValue(raw)) dateCount += 1
    })

    const nonEmpty = rowCount - missing
    let inferredType = 'Text / Category'
    if (nonEmpty > 0 && numericCount / nonEmpty >= 0.8) {
      inferredType = 'Numeric'
    } else if (nonEmpty > 0 && dateCount / nonEmpty >= 0.75) {
      inferredType = 'Date / Time'
    }

    return {
      name: col,
      inferredType,
      missing,
      missingPct:
        rowCount > 0 ? ((missing / rowCount) * 100).toFixed(1) : '0.0',
      uniqueCount: uniqueSet.size,
    }
  })

  const numericCols = colProfiles.filter((c) => c.inferredType === 'Numeric')
  const categoryCols = colProfiles.filter(
    (c) => c.inferredType === 'Text / Category'
  )
  const dateCols = colProfiles.filter((c) => c.inferredType === 'Date / Time')

  const totalCells = rowCount * columns.length
  const totalMissing = colProfiles.reduce((acc, c) => acc + c.missing, 0)
  const missingRate = totalCells > 0 ? (totalMissing / totalCells) * 100 : 0

  const seenRowSignatures = new Set()
  let duplicateRows = 0
  rows.forEach((row) => {
    const sig = JSON.stringify(columns.map((c) => row?.[c] ?? null))
    if (seenRowSignatures.has(sig)) duplicateRows += 1
    else seenRowSignatures.add(sig)
  })

  const cleanName = (fileName || 'this dataset')
    .replace(/\.(csv|xlsx|xls|json)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()

  const summaryParts = [
    `This table ("${cleanName}") contains ${rowCount.toLocaleString()} rows across ${columns.length} columns`,
  ]
  if (numericCols.length > 0) {
    summaryParts.push(
      `with ${numericCols.length} numeric measure${numericCols.length > 1 ? 's' : ''} (${numericCols
        .slice(0, 3)
        .map((c) => c.name)
        .join(', ')})`
    )
  }
  if (categoryCols.length > 0) {
    summaryParts.push(
      `and ${categoryCols.length} categorical/label field${categoryCols.length > 1 ? 's' : ''} (${categoryCols
        .slice(0, 3)
        .map((c) => c.name)
        .join(', ')})`
    )
  }
  if (dateCols.length > 0) {
    summaryParts.push(`plus time/date tracking on ${dateCols[0].name}`)
  }

  const aboutText = `${summaryParts.join(' ')}.`

  const awareness = []
  if (totalMissing === 0 && duplicateRows === 0) {
    awareness.push({
      tone: 'good',
      text: 'Clean structure: 0 missing cells and 0 exact duplicate rows detected in the parsed data.',
    })
  } else {
    if (totalMissing > 0) {
      const topMissing = [...colProfiles]
        .filter((c) => c.missing > 0)
        .sort((a, b) => b.missing - a.missing)[0]
      awareness.push({
        tone: missingRate > 10 ? 'warn' : 'info',
        text: `${totalMissing.toLocaleString()} empty/null cells (${missingRate.toFixed(1)}% of all cells) — highest in "${topMissing.name}" (${topMissing.missing} missing).`,
      })
    }
    if (duplicateRows > 0) {
      awareness.push({
        tone: 'warn',
        text: `${duplicateRows.toLocaleString()} duplicate row${duplicateRows > 1 ? 's' : ''} found across all columns.`,
      })
    }
  }

  if (numericCols.length === 0) {
    awareness.push({
      tone: 'info',
      text: 'No numeric columns detected — best suited for filtering, counting records, and text/category exploration.',
    })
  }

  const suggestions = []
  const firstCat = categoryCols[0]?.name || columns[0]
  const firstNum = numericCols[0]?.name
  const firstDate = dateCols[0]?.name

  suggestions.push({
    title: 'Preview & Filter Sample Rows',
    detail: `Inspect top rows and check non-empty values in ${firstCat}.`,
    sql: `SELECT * FROM dataset LIMIT 25;`,
  })

  if (firstCat && firstNum) {
    suggestions.push({
      title: `Aggregate ${firstNum} by ${firstCat}`,
      detail: `Great for a Bar or Pie chart comparing totals across ${firstCat}.`,
      sql: `SELECT ${firstCat}, SUM(${firstNum}) AS total_${firstNum} FROM dataset GROUP BY ${firstCat} ORDER BY total_${firstNum} DESC LIMIT 15;`,
    })
  }

  if (firstDate && firstNum) {
    suggestions.push({
      title: `Trend ${firstNum} Over ${firstDate}`,
      detail: `Ideal for a Line or Area chart to spot changes over time.`,
      sql: `SELECT ${firstDate}, SUM(${firstNum}) AS total_${firstNum} FROM dataset GROUP BY ${firstDate} ORDER BY ${firstDate} ASC;`,
    })
  } else if (firstCat) {
    suggestions.push({
      title: `Category Distribution for ${firstCat}`,
      detail: `Count how many records fall into each ${firstCat} value.`,
      sql: `SELECT ${firstCat}, COUNT(*) AS record_count FROM dataset GROUP BY ${firstCat} ORDER BY record_count DESC LIMIT 15;`,
    })
  }

  const defaultY = firstNum || columns[columns.length - 1] || ''
  const defaultX =
    columns.find((c) => c !== defaultY) || columns[0] || ''

  return {
    cleanName,
    rowCount,
    colCount: columns.length,
    numericCount: numericCols.length,
    categoryCount: categoryCols.length,
    dateCount: dateCols.length,
    colProfiles,
    aboutText,
    awareness,
    suggestions,
    previewRows: rows.slice(0, 8),
    columns,
    rows,
    defaultX,
    defaultY,
  }
}

function readStoredImportAnalysis() {
  try {
    const raw = sessionStorage.getItem(IMPORT_ANALYSIS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed?.rows) && parsed.rows.length > 0) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

function ImportData({ onUploaded }) {
  const navigate = useNavigate()
  const [parsedInfo, setParsedInfo] = useState(() => readStoredImportAnalysis())

  useEffect(() => {
    try {
      if (parsedInfo?.rows?.length) {
        sessionStorage.setItem(
          IMPORT_ANALYSIS_STORAGE_KEY,
          JSON.stringify(parsedInfo)
        )
      } else {
        sessionStorage.removeItem(IMPORT_ANALYSIS_STORAGE_KEY)
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }, [parsedInfo])

  const handleDismissAnalysis = () => {
    setParsedInfo(null)
    try {
      sessionStorage.removeItem(IMPORT_ANALYSIS_STORAGE_KEY)
    } catch {
      // Ignore sessionStorage errors
    }
  }

  const handleParsed = (payload) => {
    if (!payload) return

    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.rows)
        ? payload.rows
        : Array.isArray(payload.data)
          ? payload.data
          : []

    if (!rows.length) return

    const cols = !Array.isArray(payload)
      ? payload.columns || payload.headers || []
      : []

    const fileName = !Array.isArray(payload)
      ? payload.fileName || payload.name || payload.file?.name || ''
      : ''

    setParsedInfo({ rows, cols, fileName })
  }

  const handleUploaded = (dataset) => {
    if (dataset && Array.isArray(dataset.rows) && dataset.rows.length > 0) {
      setParsedInfo((prev) => ({
        rows: dataset.rows,
        cols: dataset.columns || prev?.cols || [],
        fileName: dataset.name || dataset.fileName || prev?.fileName || '',
        datasetId: dataset.id || prev?.datasetId || '',
      }))
    }
    if (typeof onUploaded === 'function') {
      onUploaded(dataset)
    }
  }

  const analysis = useMemo(() => {
    if (!parsedInfo?.rows?.length) return null
    return analyzeTable(parsedInfo.rows, parsedInfo.cols, parsedInfo.fileName)
  }, [parsedInfo])

  const handleVisualizeData = () => {
    if (!analysis?.rows?.length) return

    const vizPayload = {
      title: analysis.cleanName
        ? `Dataset Visualization · ${analysis.cleanName}`
        : 'Dataset Visualization',
      sourceType: 'dataset',
      datasetId: parsedInfo?.datasetId || '',
      datasetName: analysis.cleanName || 'Imported Dataset',
      query: '',
      columns: analysis.columns.map((col) => ({ key: col, label: col })),
      rows: analysis.rows,
      chartType: 'bar',
      xKey: analysis.defaultX,
      yKey: analysis.defaultY,
      generatedAt: new Date().toISOString(),
    }

    try {
      sessionStorage.setItem(ACTIVE_VIZ_STORAGE_KEY, JSON.stringify(vizPayload))
    } catch {
      // Ignore storage errors
    }

    navigate('/visualizations', { state: { queryVisualization: vizPayload } })
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 bg-black pb-10 text-white">
      <div>
        <div className="mb-2 flex items-center gap-2.5">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#FBBF24]">
            WORKSPACE / IMPORT DATA
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#FBBF24]">
            <FileSpreadsheet size={11} />
            Ingestion Pipeline
          </span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-white">
          Import Data
        </h1>
        <p className="mt-2 text-sm text-[#888888]">
          Bring CSV, JSON, or Excel files into DataCanvas and get instant table analysis.
        </p>
      </div>

      <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#FBBF24]/40">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FBBF24] via-[#36D9C5] to-[#38BDF8]" />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-[#FBBF24]">
              <FileSpreadsheet size={18} />
            </div>
            <h2 className="text-sm font-semibold text-white">
              Select or Drop File
            </h2>
          </div>
          <span className="rounded-md border border-[#292929] bg-[#111318] px-3 py-1 font-mono text-xs text-white">
            CSV, JSON, XLSX · Max 10 MB
          </span>
        </div>

        <CSVUpload
          onParsed={handleParsed}
          onUploaded={handleUploaded}
        />
      </section>

      {analysis && (
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]">
                  <Sparkles size={16} />
                </div>
                <h2 className="text-sm font-semibold text-white">
                  What This Table Is About
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/sql-editor')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-[#38BDF8] transition hover:border-sky-400 hover:bg-sky-400/20"
                >
                  <Terminal size={13} />
                  Open SQL Editor
                </button>

                <button
                  type="button"
                  onClick={handleVisualizeData}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                >
                  <ChartNoAxesCombined size={13} />
                  Visualize Data
                </button>

                <button
                  type="button"
                  onClick={handleDismissAnalysis}
                  aria-label="Dismiss table awareness"
                  title="Close table analysis"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#292929] bg-[#111318] text-[#A3A3A3] transition hover:border-[#444444] hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-white">
              {analysis.aboutText}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3">
                <p className="font-mono text-[11px] text-[#38BDF8]">Rows</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  {analysis.rowCount.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3">
                <p className="font-mono text-[11px] text-[#818CF8]">Columns</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  {analysis.colCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3">
                <p className="font-mono text-[11px] text-[#36D9C5]">Numeric Fields</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  {analysis.numericCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#242424] bg-[#0E1117] p-3">
                <p className="font-mono text-[11px] text-[#FBBF24]">Text / Date Fields</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  {analysis.categoryCount + analysis.dateCount}
                </p>
              </div>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FBBF24] via-[#818CF8] to-transparent" />

              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-[#FBBF24]">
                  <AlertTriangle size={16} />
                </div>
                <h2 className="text-sm font-semibold text-white">
                  Data Awareness & Quality Checks
                </h2>
              </div>

              <div className="space-y-2.5">
                {analysis.awareness.map((note, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg border border-[#242424] bg-[#0E1117] p-3 text-xs text-white"
                  >
                    {note.tone === 'good' ? (
                      <CheckCircle2
                        size={15}
                        className="mt-0.5 shrink-0 text-[#36D9C5]"
                      />
                    ) : (
                      <AlertTriangle
                        size={15}
                        className={`mt-0.5 shrink-0 ${
                          note.tone === 'warn'
                            ? 'text-[#FBBF24]'
                            : 'text-[#38BDF8]'
                        }`}
                      />
                    )}
                    <span>{note.text}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 max-h-52 overflow-auto rounded-lg border border-[#242424]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#0E1015] font-mono text-[#8892A0]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Column</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                      <th className="px-3 py-2 font-medium">Unique</th>
                      <th className="px-3 py-2 font-medium">Nulls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]">
                    {analysis.colProfiles.map((col) => (
                      <tr key={col.name} className="hover:bg-[#11141B]">
                        <td className="px-3 py-2 font-medium text-white">
                          {col.name}
                        </td>
                        <td className="px-3 py-2 text-[#818CF8]">
                          {col.inferredType}
                        </td>
                        <td className="px-3 py-2 font-mono text-white">
                          {col.uniqueCount}
                        </td>
                        <td className="px-3 py-2 font-mono text-white">
                          {col.missing} <span className="text-[#888888]">({col.missingPct}%)</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-transparent" />

              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]">
                  <Lightbulb size={16} />
                </div>
                <h2 className="text-sm font-semibold text-white">
                  Suggested Next Steps & Queries
                </h2>
              </div>

              <div className="space-y-3">
                {analysis.suggestions.map((sug, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#242424] bg-[#0E1117] p-3.5"
                  >
                    <p className="text-xs font-semibold text-white">
                      {sug.title}
                    </p>
                    <p className="mt-1 text-xs text-[#888888]">{sug.detail}</p>
                    <pre className="mt-2.5 overflow-x-auto rounded border border-[#242424] bg-black p-2.5 font-mono text-[11px] text-white">
                      {sug.sql}
                    </pre>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-[#242424] bg-[#090909]">
            <div className="flex items-center gap-2.5 border-b border-[#242424] px-5 py-3.5">
              <Table2 size={16} className="text-[#36D9C5]" />
              <h2 className="text-sm font-semibold text-white">
                Sample Rows (First{' '}
                <span className="font-mono text-[#36D9C5]">{analysis.previewRows.length}</span>{' '}
                of{' '}
                <span className="font-mono text-white">{analysis.rowCount.toLocaleString()}</span>)
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#242424] bg-[#0E1015] font-mono text-[#8892A0]">
                  <tr>
                    {analysis.columns.map((col) => (
                      <th
                        key={col}
                        className="whitespace-nowrap px-4 py-2.5 font-medium"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {analysis.previewRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#11141B]">
                      {analysis.columns.map((col) => (
                        <td
                          key={col}
                          className="whitespace-nowrap px-4 py-2.5 text-white"
                        >
                          {row?.[col] ?? '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default ImportData