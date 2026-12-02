import { useEffect, useRef, useState } from 'react'
import Editor from '@monaco-editor/react'
import {
  Play,
  Trash2,
  Code2,
  Save,
  Copy,
  GitMerge,
} from 'lucide-react'
import SQLAssistant from './SQLAssistant'
import JoinBuilder from './JoinBuilder'
import QueryPlanPanel from './QueryPlanPanel'
import { inferDatasetSchema } from '../utils/sqlAssistant'

function QueryEditor({
  datasets,
  onQueryResults,
  initialQuery = '',
  initialDatasetId = '',
}) {
  const [query, setQuery] = useState('')
  const [datasetId, setDatasetId] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [saveName, setSaveName] = useState('')
  const [queryPlan, setQueryPlan] = useState(null)
  const [showJoinBuilder, setShowJoinBuilder] = useState(false)

  const [datasetSchema, setDatasetSchema] = useState([])
  const [loadingSchema, setLoadingSchema] = useState(false)

  const lastAutoQueryRef = useRef('')
  const appliedHandoffKeyRef = useRef('')

  // Find the selected dataset
  const selectedDataset = datasets.find(
    (dataset) => String(dataset.id) === datasetId
  )

  // Apply incoming query & dataset when navigated from Query History ("Run in Editor")
  useEffect(() => {
    const cleanInitialQuery = typeof initialQuery === 'string' ? initialQuery.trim() : ''
    const cleanInitialDsId = initialDatasetId ? String(initialDatasetId) : ''

    if (!cleanInitialQuery && !cleanInitialDsId) return

    const handoffKey = `${cleanInitialDsId}::${cleanInitialQuery}`
    if (appliedHandoffKeyRef.current === handoffKey) return

    const matchingDataset = cleanInitialDsId
      ? datasets.find((dataset) => String(dataset.id) === cleanInitialDsId)
      : null

    if (matchingDataset) {
      setDatasetId(String(matchingDataset.id))
    } else if (cleanInitialDsId && datasets.length === 0) {
      setDatasetId(cleanInitialDsId)
    }

    if (cleanInitialQuery) {
      setQuery(cleanInitialQuery)
      lastAutoQueryRef.current = cleanInitialQuery
    }

    setMessage('')
    setQueryPlan(null)
    appliedHandoffKeyRef.current = handoffKey
  }, [initialQuery, initialDatasetId, datasets])

  // Automatically select the first dataset and generate a starter query
  useEffect(() => {
    if (datasets.length === 0) return

    if (!datasetId) {
      setDatasetId(String(datasets[0].id))
      return
    }

    const currentDataset = datasets.find(
      (dataset) => String(dataset.id) === datasetId
    )

    if (!currentDataset?.table_name) return

    const autoQuery = `SELECT * FROM "${currentDataset.table_name}" LIMIT 10;`

    // Preserve custom or handoff SQL when changing or refreshing datasets
    if (
      !query.trim() ||
      query === lastAutoQueryRef.current ||
      query === 'SELECT * FROM customers LIMIT 10;'
    ) {
      if (!initialQuery.trim() || appliedHandoffKeyRef.current === '') {
        setQuery(autoQuery)
        lastAutoQueryRef.current = autoQuery
      }
    }
  }, [datasets, datasetId, initialQuery])

  // Fetch columns & sample rows for the active dataset to power SQL suggestions
  useEffect(() => {
    const numericId = Number(datasetId)
    if (!numericId || !selectedDataset?.table_name) {
      setDatasetSchema([])
      return
    }

    let cancelled = false
    const safeTable = `"${String(selectedDataset.table_name).replace(/"/g, '""')}"`
    const previewQuery = `SELECT * FROM ${safeTable} LIMIT 25`

    async function fetchSchema() {
      setLoadingSchema(true)

      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/execute`,
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              datasetId: numericId,
              query: previewQuery,
            }),
          }
        )

        const result = await response.json()

        if (!cancelled && response.ok && result.success) {
          const rows = Array.isArray(result.results) ? result.results : []
          const columns = rows.length > 0 ? Object.keys(rows[0]) : []
          setDatasetSchema(inferDatasetSchema(columns, rows))
        } else if (!cancelled) {
          setDatasetSchema([])
        }
      } catch {
        if (!cancelled) {
          setDatasetSchema([])
        }
      } finally {
        if (!cancelled) {
          setLoadingSchema(false)
        }
      }
    }

    fetchSchema()

    return () => {
      cancelled = true
    }
  }, [datasetId, selectedDataset?.table_name])

  // Copy table name
  const handleCopyTableName = async () => {
    if (!selectedDataset?.table_name) {
      setMessage('Unable to find the selected dataset table name.')
      return
    }

    try {
      await navigator.clipboard.writeText(selectedDataset.table_name)
      setMessage('Table name copied successfully!')
    } catch {
      setMessage('Unable to copy table name. Please copy it manually.')
    }
  }

  // Execute SQL query (supports single-table and multi-table JOIN queries)
  const handleRun = async (sqlOverride, extraDatasetIds = []) => {
    const sqlToExecute =
      typeof sqlOverride === 'string' ? sqlOverride : query

    if (!datasetId) {
      setMessage('Please upload and select a dataset first.')
      return
    }

    if (!sqlToExecute.trim()) {
      setMessage('Please enter a SQL query.')
      return
    }

    setLoading(true)
    setMessage('')
    setQueryPlan(null)
    onQueryResults(null)

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/execute`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            datasetId: Number(datasetId),
            datasetIds: extraDatasetIds,
            query: sqlToExecute,
          }),
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Query execution failed.')
      }

      // Attach executedQuery and datasetId so ResultsTable can pin it to the dashboard
      const enrichedResult = {
        ...result,
        executedQuery: sqlToExecute,
        datasetId: Number(datasetId),
      }

      onQueryResults(enrichedResult)
      setQueryPlan(result.queryPlan || null)

      const timeLabel =
        result.queryPlan?.executionTimeMs !== undefined
          ? ` in ${result.queryPlan.executionTimeMs} ms`
          : ''

      setMessage(
        `Query executed successfully${timeLabel}. ${result.rowCount} rows returned.`
      )
    } catch (error) {
      onQueryResults(null)
      setQueryPlan(null)
      setMessage(error.message || 'Unable to connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  // Apply a query generated by SQLAssistant (and optionally run it immediately)
  const handleAssistantQuery = (generatedSql, shouldRun = false) => {
    setQuery(generatedSql)
    lastAutoQueryRef.current = generatedSql
    setMessage('')

    if (shouldRun) {
      handleRun(generatedSql)
    }
  }

  // Apply a JOIN query generated by JoinBuilder
  const handleJoinQuery = (joinSql, shouldRun = false, joinedIds = []) => {
    setQuery(joinSql)
    lastAutoQueryRef.current = joinSql
    setMessage('')

    if (shouldRun) {
      handleRun(joinSql, joinedIds)
    }
  }

  // Clear SQL editor and results
  const handleClear = () => {
    setQuery('')
    setMessage('')
    setQueryPlan(null)
    onQueryResults(null)
  }

  // Save SQL query
  const handleSaveQuery = async () => {
    if (!datasetId) {
      setMessage('Please select a dataset first.')
      return
    }

    if (!query.trim()) {
      setMessage('Please enter a SQL query.')
      return
    }

    if (!saveName.trim()) {
      setMessage('Please enter a name for your saved query.')
      return
    }

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/saved`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: saveName.trim(),
            datasetId: Number(datasetId),
            query,
          }),
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to save query.')
      }

      setSaveName('')
      setMessage('Query saved successfully!')
    } catch (error) {
      setMessage(error.message || 'Unable to save query.')
    }
  }

  return (
    <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] transition duration-300 hover:border-[#38BDF8]/40">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#36D9C5] to-[#818CF8]" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-400/10 text-[#38BDF8]">
            <Code2 size={18} />
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">
              SQL Editor
            </h2>

            <p className="text-xs text-[#888888]">
              Write and execute SQL queries
            </p>
          </div>
        </div>

        <span className="rounded-md border border-sky-400/30 bg-sky-400/10 px-3 py-1 font-mono text-[11px] font-medium text-[#38BDF8]">
          SQLite
        </span>
      </div>

      {/* Dataset Selector & Join Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] bg-[#0B0D11] px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="dataset-select" className="text-xs font-medium text-[#A3ABB8]">
            Select Dataset
          </label>

          <select
            id="dataset-select"
            value={datasetId}
            onChange={(event) => {
              setDatasetId(event.target.value)
              onQueryResults(null)
              setQueryPlan(null)
              setMessage('')
            }}
            className="max-w-full rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-sm text-white outline-none transition focus:border-[#38BDF8]"
          >
            <option value="">Choose a dataset</option>

            {datasets.map((dataset) => (
              <option key={dataset.id} value={dataset.id}>
                {dataset.name} (ID: {dataset.id})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCopyTableName}
            disabled={!selectedDataset?.table_name}
            className="flex items-center gap-2 rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-xs text-white transition-colors hover:border-[#38BDF8]/50 hover:bg-[#171B22] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Copy size={14} className="text-[#38BDF8]" />
            Copy Table Name
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowJoinBuilder((prev) => !prev)}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            showJoinBuilder
              ? 'border-[#818CF8] bg-[#818CF8] text-slate-950 font-semibold'
              : 'border-[#292929] bg-[#111318] text-white hover:border-[#818CF8]/50 hover:bg-[#171B22]'
          }`}
        >
          <GitMerge size={14} className={showJoinBuilder ? 'text-slate-950' : 'text-[#818CF8]'} />
          Join Datasets
          {datasets.length > 1 && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                showJoinBuilder
                  ? 'bg-black/15 text-slate-950'
                  : 'border border-indigo-400/30 bg-indigo-400/10 text-[#818CF8]'
              }`}
            >
              {datasets.length} tables
            </span>
          )}
        </button>
      </div>

      {/* Cross-Dataset Join Builder */}
      <JoinBuilder
        isOpen={showJoinBuilder}
        onClose={() => setShowJoinBuilder(false)}
        datasets={datasets}
        primaryDatasetId={datasetId}
        onApplyJoinQuery={handleJoinQuery}
      />

      {/* Schema-Aware SQL Query Assistant */}
      <SQLAssistant
        dataset={selectedDataset}
        schema={datasetSchema}
        loadingSchema={loadingSchema}
        onApplyQuery={handleAssistantQuery}
      />

      {/* Monaco SQL Editor */}
      <div className="border-t border-[#242424] bg-black py-3">
        <Editor
          height="280px"
          language="sql"
          value={query}
          onChange={(value) => setQuery(value || '')}
          theme="vs-dark"
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 16 },
          }}
        />
      </div>

      {/* Save Query */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#242424] px-5 py-4">
        <input
          type="text"
          value={saveName}
          onChange={(event) => setSaveName(event.target.value)}
          placeholder="Enter a name for your query..."
          className="min-w-0 flex-1 rounded-lg border border-[#292929] bg-[#111318] px-3 py-2 text-sm text-white outline-none placeholder:text-[#737373] transition focus:border-[#FBBF24]"
        />

        <button
          type="button"
          onClick={handleSaveQuery}
          className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-400/10 px-4 py-2 text-sm font-medium text-[#FBBF24] transition-colors hover:border-amber-400/60 hover:bg-amber-400/20"
        >
          <Save size={15} />
          Save Query
        </button>
      </div>

      {/* Editor Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#242424] bg-[#0B0D11] px-5 py-4">
        <span className="font-mono text-xs text-[#737373]">
          SQL Workspace
        </span>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleClear}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-[#292929] bg-[#111318] px-4 py-2 text-sm text-[#CCCCCC] transition hover:border-[#444444] hover:text-white disabled:opacity-50"
          >
            <Trash2 size={16} />
            Clear
          </button>

          <button
            type="button"
            onClick={() => handleRun()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.22)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play size={16} />
            {loading ? 'Running...' : 'Run Query'}
          </button>
        </div>
      </div>

      {/* Execution Status */}
      {message && (
        <div className="border-t border-[#242424] bg-[#0E1117] px-5 py-3">
          <p className="font-mono text-xs text-white">
            {message}
          </p>
        </div>
      )}

      {/* SQLite Query Plan & Execution Breakdown */}
      <QueryPlanPanel plan={queryPlan} />
    </section>
  )
}

export default QueryEditor