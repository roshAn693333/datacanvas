import { useEffect, useMemo, useState } from 'react'
import {
  Database,
  Search,
  FileSpreadsheet,
  FileJson,
  FileText,
  Rows3,
  Columns3,
  Wand2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Activity,
  X,
} from 'lucide-react'
import DataCleaner from '../components/DataCleaner'

function Datasets({ datasets = [], onDatasetsUpdated }) {
  const [search, setSearch] = useState('')
  const [localDatasets, setLocalDatasets] = useState(datasets)
  const [isCleanerModalOpen, setIsCleanerModalOpen] = useState(false)
  const [cleaningDatasetId, setCleaningDatasetId] = useState(null)

  useEffect(() => {
    setLocalDatasets(datasets)
  }, [datasets])

  // Fetch enriched dataset health scores directly so badges are always up to date
  useEffect(() => {
    let cancelled = false

    async function fetchEnrichedDatasets() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets`, {
          credentials: 'include',
        })
        const result = await response.json()
        if (!cancelled && response.ok && result.success && Array.isArray(result.datasets)) {
          setLocalDatasets(result.datasets)
        }
      } catch {
        // Keep prop datasets on transient error
      }
    }

    fetchEnrichedDatasets()

    return () => {
      cancelled = true
    }
  }, [datasets])

  // Close modal with Escape key and lock background scroll while open
  useEffect(() => {
    if (!isCleanerModalOpen) return

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsCleanerModalOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isCleanerModalOpen])

  const totalRecords = localDatasets.reduce(
    (total, dataset) => total + Number(dataset.row_count || 0),
    0
  )

  const healthStats = useMemo(() => {
    const scored = localDatasets.filter(
      (d) => typeof d.healthScore === 'number'
    )
    if (scored.length === 0) {
      return { avgHealth: null, datasetsWithIssues: 0, totalIssues: 0 }
    }
    const avgHealth = Math.round(
      scored.reduce((sum, d) => sum + d.healthScore, 0) / scored.length
    )
    const datasetsWithIssues = scored.filter((d) => (d.issueCount || 0) > 0).length
    const totalIssues = scored.reduce((sum, d) => sum + (d.issueCount || 0), 0)
    return { avgHealth, datasetsWithIssues, totalIssues }
  }, [localDatasets])

  const filteredDatasets = useMemo(() => {
    return localDatasets.filter((dataset) =>
      `${dataset.name} ${dataset.original_filename}`
        .toLowerCase()
        .includes(search.toLowerCase())
    )
  }, [localDatasets, search])

  const activeCleaningDataset = useMemo(
    () => localDatasets.find((d) => d.id === cleaningDatasetId) || null,
    [localDatasets, cleaningDatasetId]
  )

  // Open the modal to choose a dataset (used by top banner button)
  const openCleanerChooserModal = () => {
    setCleaningDatasetId(null)
    setIsCleanerModalOpen(true)
  }

  // Open the modal directly on a specific dataset (used by card buttons or chooser)
  const openCleanerForDataset = (id) => {
    setCleaningDatasetId(id)
    setIsCleanerModalOpen(true)
  }

  const closeCleanerModal = () => {
    setIsCleanerModalOpen(false)
    setCleaningDatasetId(null)
  }

  const handleDatasetCleaned = (updatedDataset) => {
    setLocalDatasets((prev) =>
      prev.map((item) =>
        item.id === updatedDataset.id
          ? { ...item, ...updatedDataset }
          : item
      )
    )

    if (typeof onDatasetsUpdated === 'function') {
      onDatasetsUpdated()
    }
  }

  const getFileDetails = (filename = '') => {
    const extension = filename.split('.').pop().toLowerCase()

    if (extension === 'xlsx') {
      return { label: 'Excel', icon: FileSpreadsheet }
    }

    if (extension === 'json') {
      return { label: 'JSON', icon: FileJson }
    }

    return { label: 'CSV', icon: FileText }
  }

  const formatIssueBreakdown = (dataset) => {
    const s = dataset.healthSummary
    if (!s) return []
    const parts = []
    if (s.totalMissingCells > 0) parts.push(`${s.totalMissingCells} blank`)
    if (s.duplicateRows > 0) parts.push(`${s.duplicateRows} duplicate`)
    if (s.cellsWithWhitespace > 0) parts.push(`${s.cellsWithWhitespace} spacing`)
    if (s.unformattedNumericCells > 0) parts.push(`${s.unformattedNumericCells} currency/symbol`)
    return parts
  }

  const statistics = [
    {
      title: 'Total Datasets',
      value: localDatasets.length.toLocaleString(),
      tag: 'SOURCES',
      icon: Database,
      accentLine: 'from-[#818CF8] via-[#818CF8]/40 to-transparent',
      iconBox: 'border-indigo-400/30 bg-indigo-400/10 text-[#818CF8]',
    },
    {
      title: 'Total Records',
      value: totalRecords.toLocaleString(),
      tag: 'ROWS',
      icon: Rows3,
      accentLine: 'from-[#38BDF8] via-[#38BDF8]/40 to-transparent',
      iconBox: 'border-sky-400/30 bg-sky-400/10 text-[#38BDF8]',
    },
    {
      title: 'Avg. Data Health',
      value: healthStats.avgHealth !== null ? `${healthStats.avgHealth}%` : '—',
      tag: 'QUALITY',
      icon: Activity,
      accentLine: 'from-[#36D9C5] via-[#36D9C5]/40 to-transparent',
      iconBox: 'border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]',
      issueNote:
        healthStats.totalIssues > 0
          ? `${healthStats.totalIssues} issue${healthStats.totalIssues === 1 ? '' : 's'} across ${healthStats.datasetsWithIssues} table${healthStats.datasetsWithIssues === 1 ? '' : 's'}`
          : null,
    },
  ]

  return (
    <div className="mx-auto max-w-[1600px] space-y-8 bg-black pb-8 text-white">
      {/* Page Header */}
      <div>
        <div className="mb-2 flex items-center gap-2.5">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#818CF8]">
            WORKSPACE / MY DATASETS
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#818CF8]">
            <Database size={11} />
            {localDatasets.length} Tables
          </span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-white">
          My Datasets
        </h1>

        <p className="mt-2 text-sm text-[#888888]">
          Manage your uploaded tables, inspect data quality health, and clean messy records before querying or building charts.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        {statistics.map((stat) => {
          const Icon = stat.icon
          return (
            <div
              key={stat.title}
              className="group relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#3A3A3A] hover:bg-[#0D0E11]"
            >
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${stat.accentLine} opacity-85 transition-opacity group-hover:opacity-100`}
              />

              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#666666]">
                    {stat.tag}
                  </span>
                  <p className="mt-0.5 text-sm text-[#B3B3B3]">
                    {stat.title}
                  </p>
                </div>

                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border ${stat.iconBox}`}
                >
                  <Icon size={18} />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
                <p className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-white">
                  {stat.value}
                </p>
                {stat.issueNote && (
                  <span className="font-mono text-xs text-[#FBBF24]">
                    {stat.issueNote}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Smart Data Cleaning Feature Spotlight & Awareness Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#36D9C5]/35 bg-[#36D9C5]/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#36D9C5]">
                <Wand2 size={12} />
                SMART DATA CLEANING & HEALTH AUDIT
              </span>

              <span className="inline-flex items-center gap-1 text-xs text-[#CCCCCC]">
                <ShieldCheck size={13} className="text-[#36D9C5]" />
                Non-destructive · Auto-backup before first edit
              </span>
            </div>

            <h2 className="text-base font-semibold text-white">
              Clean messy CSV, Excel, and JSON files right inside SQLite—no spreadsheet re-uploads needed
            </h2>

            <p className="max-w-3xl text-xs leading-relaxed text-[#888888]">
              Unformatted currency symbols (<code className="font-mono text-white">$1,250</code>), stray spaces, duplicate rows, and blank cells can skew <strong className="text-white">SQL aggregations</strong>, <strong className="text-white">JOIN matches</strong>, and <strong className="text-white">Charts</strong>. Run 1-click fixes, track a step-by-step SQL recipe, or restore your original upload anytime.
            </p>

            <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-white">
              <span className="rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1">
                1. Trim Spaces & Standardize Case
              </span>
              <span className="rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1">
                2. Strip $ / % / Commas
              </span>
              <span className="rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1">
                3. Fill Blanks (Mean / Median / Custom)
              </span>
              <span className="rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1">
                4. Deduplicate Rows
              </span>
            </div>
          </div>

          {localDatasets.length > 0 && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={openCleanerChooserModal}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(54,217,197,0.25)] transition hover:brightness-110"
              >
                <Wand2 size={14} />
                Audit & Clean Datasets
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          size={18}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-[#36D9C5]"
        />

        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search datasets..."
          className="w-full rounded-xl border border-[#242424] bg-[#090909] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-[#737373] transition focus:border-[#818CF8]"
        />
      </div>

      {/* Dataset List */}
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">
            Uploaded Datasets
          </h2>
          <span className="text-xs text-[#888888]">
            Click <strong className="text-[#36D9C5]">Audit & Clean</strong> on any card to inspect columns and fix data issues
          </span>
        </div>

        {filteredDatasets.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredDatasets.map((dataset) => {
              const file = getFileDetails(dataset.original_filename)
              const FileIcon = file.icon
              const hasHealth = typeof dataset.healthScore === 'number'
              const issueCount = Number(dataset.issueCount || 0)
              const issueParts = formatIssueBreakdown(dataset)

              return (
                <div
                  key={dataset.id}
                  className="group relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#818CF8]/50 hover:bg-[#0D0E12]"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#38BDF8] to-transparent opacity-80 transition-opacity group-hover:opacity-100" />

                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-400/10 text-[#818CF8]">
                      <FileIcon size={22} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold text-white">
                        {dataset.name}
                      </h3>

                      <p className="mt-1 truncate font-mono text-xs text-[#888888]">
                        {dataset.original_filename}
                      </p>
                    </div>

                    <span className="rounded-md border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 font-mono text-xs font-medium text-[#38BDF8]">
                      {file.label}
                    </span>
                  </div>

                  {/* Live Data Health Status Strip */}
                  {hasHealth && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#242424] bg-[#0E1117] px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        {issueCount > 0 ? (
                          <AlertCircle size={14} className="shrink-0 text-[#FBBF24]" />
                        ) : (
                          <CheckCircle2 size={14} className="shrink-0 text-[#36D9C5]" />
                        )}

                        <span className="font-mono font-semibold text-white">
                          Health: {dataset.healthScore}%
                        </span>

                        {issueCount > 0 ? (
                          <span className="font-mono text-[11px] text-[#FBBF24]">
                            · {issueParts.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#36D9C5]">
                            · Clean & ready for SQL / Charts
                          </span>
                        )}
                      </div>

                      {dataset.hasBackup && (
                        <span className="rounded border border-[#36D9C5]/30 bg-[#36D9C5]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#36D9C5]">
                          Backup saved
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#242424] pt-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#888888]">
                        <Rows3 size={15} className="text-[#38BDF8]" />
                        Total Rows
                      </div>

                      <p className="mt-2 font-mono text-base font-semibold text-white">
                        {Number(dataset.row_count || 0).toLocaleString()}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#888888]">
                        <Columns3 size={15} className="text-[#818CF8]" />
                        Total Columns
                      </div>

                      <p className="mt-2 font-mono text-base font-semibold text-white">
                        {Number(dataset.column_count || 0).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#242424] pt-4">
                    <span className="font-mono text-xs text-[#888888]">
                      {dataset.created_at
                        ? `Uploaded: ${dataset.created_at}`
                        : `Dataset ID: ${dataset.id}`}
                    </span>

                    <button
                      type="button"
                      onClick={() => openCleanerForDataset(dataset.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition ${
                        issueCount > 0
                          ? 'border-amber-400/40 bg-amber-400/10 text-[#FBBF24] hover:border-amber-400 hover:bg-amber-400/20'
                          : 'border-[#36D9C5]/40 bg-[#36D9C5]/10 text-[#36D9C5] hover:border-[#36D9C5] hover:bg-[#36D9C5]/20'
                      }`}
                    >
                      <Wand2 size={13} />
                      {issueCount > 0
                        ? `Fix ${issueCount} Issue${issueCount === 1 ? '' : 's'}`
                        : 'Audit & Clean'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[#242424] bg-[#090909] px-5 py-16 text-center">
            <Database
              size={32}
              className="mx-auto text-[#818CF8]"
            />

            <h3 className="mt-4 font-medium text-white">
              {search ? 'No datasets found' : 'No datasets uploaded yet'}
            </h3>

            <p className="mt-2 text-sm text-[#888888]">
              {search
                ? 'Try searching with another name.'
                : 'Import your first dataset to run automatic health audits and smart cleaning.'}
            </p>
          </div>
        )}
      </div>

      {/* Focused Full-Screen Modal for Dataset Selection & Smart Cleaning */}
      {isCleanerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm sm:p-6 md:p-10"
          onClick={closeCleanerModal}
        >
          <div
            className="my-auto w-full max-w-5xl"
            onClick={(event) => event.stopPropagation()}
          >
            {!activeCleaningDataset ? (
              <section className="relative overflow-hidden rounded-2xl border border-[#292929] bg-[#090909] p-6 text-white shadow-2xl">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#36D9C5] to-[#38BDF8]" />

                <div className="flex items-start justify-between gap-4 border-b border-[#242424] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#36D9C5]/35 bg-[#36D9C5]/10 text-[#36D9C5]">
                      <Wand2 size={18} />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white">
                        Choose a Dataset to Audit & Clean
                      </h2>
                      <p className="mt-1 text-xs text-[#888888]">
                        Select which uploaded dataset you want to inspect and clean
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeCleanerModal}
                    className="rounded-lg border border-[#292929] bg-[#111318] p-1.5 text-[#A3A3A3] transition hover:border-[#454545] hover:text-white"
                    aria-label="Close Modal"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {localDatasets.map((ds) => {
                    const file = getFileDetails(ds.original_filename)
                    const FileIcon = file.icon
                    const hasHealth = typeof ds.healthScore === 'number'
                    const issueCount = Number(ds.issueCount || 0)

                    return (
                      <button
                        key={ds.id}
                        type="button"
                        onClick={() => setCleaningDatasetId(ds.id)}
                        className="flex flex-col justify-between rounded-xl border border-[#242424] bg-[#0E1117] p-4 text-left transition hover:border-[#36D9C5]/60 hover:bg-[#131720]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-400/10 text-[#818CF8]">
                              <FileIcon size={16} />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">
                                {ds.name}
                              </p>
                              <p className="truncate font-mono text-[11px] text-[#888888]">
                                {Number(ds.row_count || 0).toLocaleString()} rows · {Number(ds.column_count || 0)} cols
                              </p>
                            </div>
                          </div>

                          <ArrowRight size={14} className="mt-1 shrink-0 text-[#36D9C5]" />
                        </div>

                        {hasHealth && (
                          <div className="mt-3 flex items-center justify-between border-t border-[#242424] pt-2.5 font-mono text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-medium text-white">
                              {issueCount > 0 ? (
                                <AlertCircle size={12} className="text-[#FBBF24]" />
                              ) : (
                                <CheckCircle2 size={12} className="text-[#36D9C5]" />
                              )}
                              Health: {ds.healthScore}%
                            </span>

                            <span className={issueCount > 0 ? 'text-[#FBBF24]' : 'text-[#36D9C5]'}>
                              {issueCount > 0
                                ? `${issueCount} issue${issueCount === 1 ? '' : 's'}`
                                : 'No issues'}
                            </span>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : (
              <div className="space-y-3">
                {/* Quick Switcher Bar to Jump Between Datasets Inside the Modal */}
                {localDatasets.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#292929] bg-[#090909] px-4 py-2.5 shadow-xl">
                    <div className="flex items-center gap-2 text-xs text-[#A3ABB8]">
                      <span>Active Dataset:</span>
                      <select
                        value={cleaningDatasetId}
                        onChange={(e) => setCleaningDatasetId(Number(e.target.value))}
                        className="rounded-lg border border-[#292929] bg-[#111318] px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-[#36D9C5]"
                      >
                        {localDatasets.map((ds) => (
                          <option key={ds.id} value={ds.id}>
                            {ds.name} ({typeof ds.healthScore === 'number' ? `${ds.healthScore}% health` : `${ds.row_count} rows`})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCleaningDatasetId(null)}
                      className="text-xs font-medium text-[#36D9C5] underline-offset-4 hover:text-white hover:underline"
                    >
                      View all datasets
                    </button>
                  </div>
                )}

                <DataCleaner
                  dataset={activeCleaningDataset}
                  onClose={closeCleanerModal}
                  onDatasetCleaned={handleDatasetCleaned}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default Datasets