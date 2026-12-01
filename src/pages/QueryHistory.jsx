import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  History,
  Trash2,
  Play,
  ChartNoAxesCombined,
  LoaderCircle,
  AlertCircle,
  RotateCcw,
} from 'lucide-react'

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`
const HISTORY_URL = `${API_BASE}/queries/history`
const EXECUTE_URL = `${API_BASE}/queries/execute`

const EDITOR_HANDOFF_KEY = 'datacanvas_editor_handoff'
const ACTIVE_VIZ_KEY = 'datacanvas_active_viz'

function getItemId(item) {
  return item?.id ?? item?._id
}

function formatExecutedAt(value) {
  if (!value) return 'Just now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function QueryHistory({ datasets = [], onRunQuery, onVisualizeQuery }) {
  const navigate = useNavigate()

  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState(null)
  const [visualizingId, setVisualizingId] = useState(null)
  const [clearingAll, setClearingAll] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const resolveDatasetId = (item) => {
    if (item?.dataset_id) return String(item.dataset_id)
    if (item?.datasetName) {
      const match = datasets.find(
        (d) => d.name === item.datasetName || d.table_name === item.datasetName
      )
      if (match?.id) return String(match.id)
    }
    if (item?.dataset_name) {
      const match = datasets.find(
        (d) =>
          d.name === item.dataset_name || d.table_name === item.dataset_name
      )
      if (match?.id) return String(match.id)
    }
    return datasets[0]?.id ? String(datasets[0].id) : ''
  }

  const fetchHistory = async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await fetch(HISTORY_URL, {
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to load query history')
      }
      const list = Array.isArray(data?.history)
        ? data.history
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data)
            ? data
            : []
      setHistory(list)
    } catch (err) {
      console.error('Fetch query history error:', err)
      setErrorMsg(err.message || 'Unable to load query history')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [])

  const handleDeleteItem = async (item) => {
    const id = getItemId(item)
    if (!id || deletingId !== null) return

    setDeletingId(id)
    setErrorMsg('')

    try {
      const res = await fetch(`${HISTORY_URL}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      let data = null
      try {
        data = await res.json()
      } catch {
        data = null
      }

      if (!res.ok || (data && data.success === false)) {
        throw new Error(data?.message || 'Could not delete query from history')
      }

      setHistory((prev) =>
        prev.filter((entry) => String(getItemId(entry)) !== String(id))
      )
    } catch (err) {
      console.error('Delete query history item failed:', err)
      setErrorMsg(err.message || 'Failed to delete query history item')
    } finally {
      setDeletingId(null)
    }
  }

  const handleClearAll = async () => {
    if (history.length === 0 || clearingAll) return

    const confirmed = window.confirm(
      'Delete all items from your query history? This cannot be undone.'
    )
    if (!confirmed) return

    setClearingAll(true)
    setErrorMsg('')

    try {
      const res = await fetch(HISTORY_URL, {
        method: 'DELETE',
        credentials: 'include',
      })

      let data = null
      try {
        data = await res.json()
      } catch {
        data = null
      }

      if (!res.ok || (data && data.success === false)) {
        throw new Error(data?.message || 'Could not clear query history')
      }

      setHistory([])
    } catch (err) {
      console.error('Clear query history failed:', err)
      setErrorMsg(err.message || 'Failed to clear query history')
    } finally {
      setClearingAll(false)
    }
  }

  const handleOpenInEditor = (item) => {
    const resolvedDsId = resolveDatasetId(item)
    const payload = {
      query: item.query || '',
      datasetId: resolvedDsId,
      datasetName: item.dataset_name || '',
      loadedAt: new Date().toISOString(),
    }

    try {
      sessionStorage.setItem(EDITOR_HANDOFF_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage errors
    }

    if (typeof onRunQuery === 'function') {
      onRunQuery(payload)
    }

    navigate('/sql-editor', {
      state: {
        initialQuery: payload.query,
        query: payload.query,
        datasetId: payload.datasetId,
        datasetName: payload.datasetName,
      },
    })
  }

  const handleVisualize = async (item) => {
    const id = getItemId(item)
    const resolvedDsId = resolveDatasetId(item)
    const cleanSql = String(item.query || '').trim()

    let rows = []
    let columns = []

    if (resolvedDsId && cleanSql) {
      setVisualizingId(id ?? 'active')
      setErrorMsg('')
      try {
        const res = await fetch(EXECUTE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            datasetId: Number(resolvedDsId),
            query: cleanSql,
          }),
        })
        const data = await res.json()
        const fetchedRows = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data?.rows)
            ? data.rows
            : []
        if (res.ok && fetchedRows.length > 0) {
          rows = fetchedRows
          columns = Object.keys(fetchedRows[0]).map((k) => ({
            key: k,
            label: k,
          }))
        }
      } catch {
        // Visualizations page will still execute using query + datasetId
      } finally {
        setVisualizingId(null)
      }
    }

    const vizPayload = {
      title: item.dataset_name
        ? `SQL Query · ${item.dataset_name}`
        : 'SQL Query Visualization',
      sourceType: 'query',
      historyId: id,
      query: cleanSql,
      datasetId: resolvedDsId,
      datasetName: item.dataset_name || '',
      columns,
      rows,
      generatedAt: new Date().toISOString(),
    }

    try {
      sessionStorage.setItem(ACTIVE_VIZ_KEY, JSON.stringify(vizPayload))
    } catch {
      // Ignore storage errors
    }

    if (typeof onVisualizeQuery === 'function') {
      onVisualizeQuery(vizPayload)
    }

    navigate('/visualizations', {
      state: { queryVisualization: vizPayload },
    })
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 bg-black pb-10 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-5">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#36D9C5]">
            WORKSPACE / QUERY HISTORY
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Query History
          </h1>
          <p className="mt-1 text-sm text-[#888888]">
            Review, re-run, visualize, or remove past SQL executions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading || clearingAll}
            className="inline-flex items-center gap-2 rounded-lg border border-[#292929] bg-[#090909] px-3.5 py-2 text-xs font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#111111] disabled:opacity-50"
          >
            <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={loading || clearingAll || history.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-400 transition hover:border-red-500/70 hover:bg-red-500/20 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {clearingAll ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Trash2 size={14} />
            )}
            {clearingAll ? 'Clearing...' : 'Clear All'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-[#090909] px-4 py-3 text-xs text-red-300">
          <AlertCircle size={16} className="shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

        <div className="mb-4 flex items-center justify-between border-b border-[#242424] pb-3.5">
          <div className="flex items-center gap-2.5">
            <History size={17} className="text-[#36D9C5]" />
            <h2 className="text-sm font-semibold text-white">
              Executed Queries{' '}
              <span className="font-mono text-[#38BDF8]">({history.length})</span>
            </h2>
          </div>

          <span className="hidden font-mono text-[11px] text-[#777777] sm:inline">
            SQLite Execution Log
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#888888]">
            <LoaderCircle size={18} className="animate-spin text-[#36D9C5]" />
            Loading query history...
          </div>
        ) : history.length === 0 ? (
          <div className="py-12 text-center">
            <History size={24} className="mx-auto text-[#818CF8]" />
            <p className="mt-3 text-sm text-white">No query history yet.</p>
            <p className="mt-1 text-xs text-[#777777]">
              Run a SQL query in the SQL Editor and it will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item, idx) => {
              const id = getItemId(item) ?? idx
              const isDeleting =
                deletingId !== null && String(deletingId) === String(id)
              const isVisualizing =
                visualizingId !== null && String(visualizingId) === String(id)

              return (
                <div
                  key={id}
                  className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#0E0E0E] p-4 transition hover:border-[#3A3A3A]"
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-[#36D9C5]/70" />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="rounded-md border border-[#292929] bg-black px-2.5 py-1 font-mono font-medium text-[#36D9C5]">
                        {item.dataset_name ||
                          `Dataset #${item.dataset_id || 'N/A'}`}
                      </span>
                      <span className="font-mono text-[#888888]">
                        {formatExecutedAt(item.executed_at || item.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenInEditor(item)}
                        disabled={isDeleting || isVisualizing || clearingAll}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#151515] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#222222] disabled:opacity-40"
                      >
                        <Play size={13} />
                        Run in Editor
                      </button>

                      <button
                        type="button"
                        onClick={() => handleVisualize(item)}
                        disabled={isDeleting || isVisualizing || clearingAll}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#151515] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#222222] disabled:opacity-40"
                      >
                        {isVisualizing ? (
                          <LoaderCircle size={13} className="animate-spin" />
                        ) : (
                          <ChartNoAxesCombined size={13} />
                        )}
                        {isVisualizing ? 'Loading...' : 'Visualize'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        disabled={isDeleting || isVisualizing || clearingAll}
                        aria-label="Delete query history entry"
                        title="Delete from history"
                        className="inline-flex items-center justify-center rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-red-400 transition hover:border-red-500/70 hover:bg-red-500/20 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isDeleting ? (
                          <LoaderCircle size={14} className="animate-spin" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  </div>

                  <pre className="mt-3 overflow-x-auto rounded-lg border border-[#242424] bg-black p-3 font-mono text-xs text-white">
                    {item.query}
                  </pre>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

export default QueryHistory