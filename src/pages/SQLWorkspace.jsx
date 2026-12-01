import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { Terminal } from 'lucide-react'
import QueryEditor from '../components/QueryEditor'
import ResultsTable from '../components/ResultsTable'

const EDITOR_HANDOFF_KEY = 'datacanvas_editor_handoff'

function SQLWorkspace({ datasets, queryResults, setQueryResults }) {
  const location = useLocation()

  const handoff = useMemo(() => {
    const state = location.state
    if (state?.initialQuery || state?.query || state?.datasetId) {
      return {
        query: state.initialQuery ?? state.query ?? '',
        datasetId: state.datasetId ? String(state.datasetId) : '',
        datasetName: state.datasetName || '',
      }
    }

    try {
      const raw = sessionStorage.getItem(EDITOR_HANDOFF_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (parsed?.query || parsed?.datasetId) {
        return {
          query: parsed.query ?? '',
          datasetId: parsed.datasetId ? String(parsed.datasetId) : '',
          datasetName: parsed.datasetName || '',
        }
      }
    } catch {
      // Ignore storage errors
    }

    return null
  }, [location.state])

  useEffect(() => {
    if (!handoff) return
    try {
      sessionStorage.removeItem(EDITOR_HANDOFF_KEY)
    } catch {
      // Ignore storage errors
    }
  }, [handoff])

  const rows = queryResults?.results || []

  const columns =
    rows.length > 0
      ? Object.keys(rows[0]).map((key) => ({
          key,
          label: key,
        }))
      : []

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-8 text-white">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2.5">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#38BDF8]">
              WORKSPACE / SQL EDITOR
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-sky-300">
              <Terminal size={11} />
              SQLite Engine
            </span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-white">
            SQL Editor
          </h1>

          <p className="mt-2 text-sm text-[#888888]">
            Write SQL queries, explore your data and analyze results.
          </p>
        </div>
      </div>

      <QueryEditor
        datasets={datasets}
        onQueryResults={setQueryResults}
        initialQuery={handoff?.query || ''}
        initialDatasetId={handoff?.datasetId || ''}
      />

      <ResultsTable
        columns={columns}
        rows={rows}
        executedQuery={queryResults?.executedQuery}
        datasetId={queryResults?.datasetId}
      />
    </div>
  )
}

export default SQLWorkspace