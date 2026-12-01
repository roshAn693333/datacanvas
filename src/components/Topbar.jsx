import { useState, useEffect, useRef } from 'react'
import {
  Search,
  Bell,
  UserRound,
  LogOut,
  Database,
  Code2,
  X,
  Loader2,
  ChevronRight,
} from 'lucide-react'

import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function Topbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [accountOpen, setAccountOpen] = useState(false)

  // Global search states
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [datasets, setDatasets] = useState([])
  const [savedQueries, setSavedQueries] = useState([])
  const [searchError, setSearchError] = useState('')

  const searchRef = useRef(null)
  const accountRef = useRef(null)

  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U'

  // Close search or account dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false)
      }
      if (accountRef.current && !accountRef.current.contains(event.target)) {
        setAccountOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Fetch matching datasets and saved queries
  useEffect(() => {
    const term = search.trim()

    if (term.length < 2) {
      setDatasets([])
      setSavedQueries([])
      setSearchLoading(false)
      setSearchError('')
      return
    }

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        setSearchLoading(true)
        setSearchError('')

        const [datasetResponse, queryResponse] = await Promise.all([
          fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets`, {
            credentials: 'include',
            signal: controller.signal,
          }),

          fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/queries/saved`, {
            credentials: 'include',
            signal: controller.signal,
          }),
        ])

        const [datasetResult, queryResult] = await Promise.all([
          datasetResponse.json(),
          queryResponse.json(),
        ])

        if (!datasetResponse.ok || !datasetResult.success) {
          throw new Error(
            datasetResult.message || 'Unable to search datasets.'
          )
        }

        if (!queryResponse.ok || !queryResult.success) {
          throw new Error(
            queryResult.message || 'Unable to search saved queries.'
          )
        }

        const normalizedTerm = term.toLowerCase()

        const matchingDatasets = (datasetResult.datasets || [])
          .filter((item) =>
            `${item.name || ''} ${item.table_name || ''}`
              .toLowerCase()
              .includes(normalizedTerm)
          )
          .slice(0, 5)

        const matchingQueries = (queryResult.savedQueries || [])
          .filter((item) =>
            `${item.name || ''} ${item.query || ''} ${item.dataset_name || ''}`
              .toLowerCase()
              .includes(normalizedTerm)
          )
          .slice(0, 5)

        setDatasets(matchingDatasets)
        setSavedQueries(matchingQueries)
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Global search error:', error)
          setSearchError('Unable to perform search. Please try again.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false)
        }
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [search])

  const closeSearch = () => {
    setSearchOpen(false)
    setSearch('')
    setDatasets([])
    setSavedQueries([])
    setSearchError('')
  }

  const openSearchResult = (path) => {
    closeSearch()
    navigate(path)
  }

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  const hasResults = datasets.length > 0 || savedQueries.length > 0
  const showSearchDropdown = searchOpen && search.trim().length > 0

  return (
    <header className="relative z-40 flex h-[82px] w-full shrink-0 items-center justify-between border-b border-[#242424] bg-black px-8">

      {/* Global Search */}
      <div
        ref={searchRef}
        className="relative w-full max-w-[590px]"
      >
        <div
          className={`flex items-center gap-3 rounded-full border px-5 py-3 transition ${
            searchOpen
              ? 'border-[#525252] bg-[#0A0A0A]'
              : 'border-[#333333] bg-transparent'
          }`}
        >
          <Search size={21} className="shrink-0 text-[#A3A3A3]" />

          <input
            type="text"
            value={search}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeSearch()
              }

              if (event.key === 'Enter' && datasets.length > 0) {
                openSearchResult('/datasets')
              }
            }}
            placeholder="Search datasets, queries..."
            aria-label="Search datasets and saved queries"
            aria-expanded={showSearchDropdown}
            className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[#737373]"
          />

          {searchLoading && (
            <Loader2
              size={18}
              className="shrink-0 animate-spin text-[#A3A3A3]"
            />
          )}

          {search.length > 0 && !searchLoading && (
            <button
              onClick={closeSearch}
              aria-label="Clear search"
              className="text-[#737373] transition hover:text-white"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Search Results Dropdown */}
        {showSearchDropdown && (
          <div className="absolute left-0 top-[calc(100%+12px)] z-[60] max-h-[440px] w-full overflow-hidden overflow-y-auto rounded-xl border border-[#292929] bg-[#090909] p-3 shadow-2xl">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

            {search.trim().length < 2 ? (
              <p className="px-3 py-5 text-center text-sm text-[#737373]">
                Type at least 2 characters to search.
              </p>
            ) : searchLoading ? (
              <div className="flex items-center justify-center gap-3 py-8 text-sm text-[#888888]">
                <Loader2 size={18} className="animate-spin text-[#36D9C5]" />
                Searching your workspace...
              </div>
            ) : searchError ? (
              <p className="px-3 py-5 text-center text-sm text-[#FBBF24]">
                {searchError}
              </p>
            ) : hasResults ? (
              <div className="space-y-4">

                {/* Dataset Results */}
                {datasets.length > 0 && (
                  <section>
                    <div className="mb-2 flex items-center justify-between px-3">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#818CF8]">
                        Datasets
                      </p>

                      <span className="font-mono text-xs text-[#666666]">
                        {datasets.length} found
                      </span>
                    </div>

                    <div className="space-y-1">
                      {datasets.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => openSearchResult('/datasets')}
                          className="group flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left transition hover:border-indigo-400/30 hover:bg-[#12141A]"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-400/10 text-indigo-400">
                            <Database size={17} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-white">
                              {item.name || 'Unnamed dataset'}
                            </p>

                            <p className="mt-0.5 font-mono text-xs text-[#888888]">
                              {Number(item.row_count ?? 0).toLocaleString()} rows
                            </p>
                          </div>

                          <ChevronRight
                            size={17}
                            className="shrink-0 text-[#525252] transition group-hover:translate-x-0.5 group-hover:text-indigo-400"
                          />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Saved Query Results */}
                {savedQueries.length > 0 && (
                  <section>
                    <div className="mb-2 flex items-center justify-between px-3">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                        Saved Queries
                      </p>

                      <span className="font-mono text-xs text-[#666666]">
                        {savedQueries.length} found
                      </span>
                    </div>

                    <div className="space-y-1">
                      {savedQueries.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => openSearchResult('/saved-queries')}
                          className="group flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left transition hover:border-sky-400/30 hover:bg-[#12141A]"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-400/10 text-sky-400">
                            <Code2 size={17} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-white">
                              {item.name || 'Unnamed query'}
                            </p>

                            <p className="mt-0.5 truncate font-mono text-xs text-[#888888]">
                              {item.dataset_name || 'Unknown dataset'}
                            </p>
                          </div>

                          <ChevronRight
                            size={17}
                            className="shrink-0 text-[#525252] transition group-hover:translate-x-0.5 group-hover:text-sky-400"
                          />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

              </div>
            ) : (
              <div className="py-8 text-center">
                <Search
                  size={25}
                  className="mx-auto text-[#36D9C5]/60"
                />

                <p className="mt-3 text-sm font-medium text-white">
                  No results found
                </p>

                <p className="mt-1 text-xs text-[#737373]">
                  Try a different dataset name or SQL keyword.
                </p>
              </div>
            )}

          </div>
        )}
      </div>

      {/* Right Actions */}
      <div className="ml-6 flex shrink-0 items-center gap-5">

        {/* Notifications */}
        <button
          className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-[#CCCCCC] transition hover:border-[#292929] hover:bg-[#111111] hover:text-[#36D9C5]"
          aria-label="Notifications"
        >
          <Bell size={20} />
        </button>

        {/* Account Menu */}
        <div ref={accountRef} className="relative">

          <button
            onClick={() => setAccountOpen(!accountOpen)}
            aria-label="Open account menu"
            aria-expanded={accountOpen}
            className={`flex h-10 w-10 items-center justify-center rounded-full p-[2px] font-semibold transition ${
              accountOpen ? 'scale-105 ring-1 ring-white/30' : 'hover:scale-105'
            }`}
            style={{
              background:
                'conic-gradient(from 135deg, #36D9C5, #38BDF8, #818CF8, #FBBF24, #36D9C5)',
            }}
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#141414] text-sm font-semibold text-white">
              {initial}
            </span>
          </button>

          {accountOpen && (
            <div className="absolute right-0 top-14 z-50 w-56 overflow-hidden rounded-xl border border-[#292929] bg-[#090909] p-2 shadow-2xl">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

              <div className="border-b border-[#242424] px-3 py-3">
                <p className="truncate text-sm font-semibold text-white">
                  {user?.name || 'User'}
                </p>

                <p className="truncate text-xs text-[#737373]">
                  @{user?.username || 'username'}
                </p>
              </div>

              <button
                onClick={() => {
                  setAccountOpen(false)
                  navigate('/profile')
                }}
                className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[#A3A3A3] transition hover:bg-[#171717] hover:text-white"
              >
                <UserRound size={18} className="text-[#36D9C5]" />
                My Profile
              </button>

              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[#A3A3A3] transition hover:bg-[#171717] hover:text-white"
              >
                <LogOut size={18} className="text-[#FBBF24]" />
                Sign Out
              </button>

            </div>
          )}

        </div>
      </div>

    </header>
  )
}

export default Topbar