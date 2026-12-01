import { useEffect, useMemo, useState } from 'react'
import {
  Bookmark,
  Search,
  Database,
  Code2,
  Clock,
  Trash2,
  RefreshCw,
} from 'lucide-react'

function SavedQueries() {
  const [savedQueries, setSavedQueries] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState(null)

  const fetchSavedQueries = async () => {
    try {
      setLoading(true)
      setError('')

      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/saved`,
        {
          credentials: 'include',
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to load saved queries.')
      }

      setSavedQueries(result.savedQueries || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSavedQueries()
  }, [])

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this saved query?'
    )

    if (!confirmed) return

    try {
      setDeletingId(id)

      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/saved/${id}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to delete saved query.')
      }

      setSavedQueries((previous) =>
        previous.filter((item) => item.id !== id)
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setDeletingId(null)
    }
  }

  const filteredQueries = useMemo(() => {
    return savedQueries.filter((item) =>
      `${item.name} ${item.query} ${item.dataset_name}`
        .toLowerCase()
        .includes(search.toLowerCase())
    )
  }, [savedQueries, search])

  const formatDate = (date) => {
    if (!date) return 'Unknown date'

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) {
      return date
    }

    return parsedDate.toLocaleString()
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 bg-black pb-10 text-white">

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-5">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#38BDF8]">
            WORKSPACE / SAVED QUERIES
          </p>

          <h1 className="mt-1 text-2xl font-semibold text-white">
            Saved Queries
          </h1>

          <p className="mt-1 text-sm text-[#888888]">
            Access and manage your saved SQL queries.
          </p>
        </div>

        <button
          onClick={fetchSavedQueries}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#292929] bg-[#090909] px-3.5 py-2 text-xs font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#111111] disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Stat Card */}
      <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#36D9C5] to-[#818CF8]" />

        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#38BDF8]">
              SCRIPTS
            </p>
            <p className="mt-1 text-sm text-[#A3A3A3]">
              Total Saved Queries
            </p>
          </div>

          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-400/10 text-[#38BDF8]">
            <Bookmark size={18} />
          </div>
        </div>

        <p className="mt-4 font-mono text-3xl font-semibold text-white">
          {savedQueries.length}
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          size={18}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]"
        />

        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search saved queries..."
          className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#737373] focus:border-[#525252]"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-[#090909] p-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Saved Queries List */}
      {loading ? (
        <p className="py-10 text-center text-sm text-[#888888]">
          Loading saved queries...
        </p>
      ) : filteredQueries.length > 0 ? (
        <div className="space-y-4">
          {filteredQueries.map((item) => (
            <div
              key={item.id}
              className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition hover:border-[#3A3A3A]"
            >
              <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-[#38BDF8]/70" />

              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-white">
                    {item.name}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#888888]">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#292929] bg-black px-2.5 py-1 font-mono text-[#36D9C5]">
                      <Database size={13} />
                      {item.dataset_name}
                    </span>

                    <span className="flex items-center gap-1.5 font-mono">
                      <Clock size={13} className="text-[#818CF8]" />
                      {formatDate(item.created_at)}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleDelete(item.id)}
                  disabled={deletingId === item.id}
                  className="inline-flex items-center justify-center rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-red-400 transition hover:border-red-500/70 hover:bg-red-500/20 hover:text-red-300 disabled:opacity-50"
                  title="Delete saved query"
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="rounded-lg border border-[#242424] bg-black p-4">
                <div className="mb-3 flex items-center gap-2 font-mono text-xs text-[#FBBF24]">
                  <Code2 size={14} />
                  SQL Query
                </div>

                <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-sm text-white">
                  {item.query}
                </pre>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] px-5 py-16 text-center">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#36D9C5] to-[#818CF8]" />
          <Bookmark size={32} className="mx-auto text-[#38BDF8]" />

          <h3 className="mt-4 font-medium text-white">
            {search ? 'No matching queries found' : 'No saved queries yet'}
          </h3>

          <p className="mt-2 text-sm text-[#777777]">
            {search
              ? 'Try another search term.'
              : 'Save SQL queries from the SQL Editor to see them here.'}
          </p>
        </div>
      )}

    </div>
  )
}

export default SavedQueries