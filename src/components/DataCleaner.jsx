import { useEffect, useMemo, useState } from 'react'
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  Wand2,
  X,
  ListChecks,
  Table2,
  HelpCircle,
  ShieldCheck,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react'

const CLEANING_ACTIONS = [
  {
    value: 'trim_whitespace',
    label: 'Trim Extra Whitespace',
    description: 'Removes leading, trailing, and double internal spaces.',
    beforeExample: '"  Hyderabad   Tech  "',
    afterExample: '"Hyderabad Tech"',
    whenToUse: 'Run this first so GROUP BY and JOIN queries do not treat "Delhi" and "Delhi " as separate values.',
    tip: 'Safe to run across All Columns. Fixes invisible spaces at the start/end of text and collapses double spaces.',
  },
  {
    value: 'normalize_case',
    label: 'Standardize Text Case',
    description: 'Formats text consistently as Title Case, UPPERCASE, or lowercase.',
    beforeExample: '"hyderabad" / "HYDERABAD"',
    afterExample: '"Hyderabad"',
    whenToUse: 'Use on city names, categories, or statuses when inconsistent capitalization splits your chart groups.',
    tip: 'When "All Columns" is selected, ID columns (like customer_id) are automatically skipped so codes stay intact.',
  },
  {
    value: 'clean_numeric',
    label: 'Clean Currency & Number Symbols',
    description: 'Strips $, ₹, €, commas, and % so numbers sort and sum properly.',
    beforeExample: '"$1,250.00" / "45%"',
    afterExample: '"1250" / "45"',
    whenToUse: 'Required before running SUM(), AVG(), or numeric filters on prices, revenue, or percentages.',
    tip: 'Only modifies cells that contain currency/percent/comma symbols paired with valid numbers—regular text is untouched.',
  },
  {
    value: 'fill_missing',
    label: 'Fill Blank / Missing Cells',
    description: 'Replaces empty cells with a custom value, average, median, or most common value.',
    beforeExample: '"" (EMPTY)',
    afterExample: '"Unknown" or "42.5"',
    whenToUse: 'Use instead of dropping rows when you want to keep records and replace blanks with a fallback value.',
    tip: 'Use Custom ("Unknown" or "0") for text/categories, Mean for balanced numbers, Median when outliers exist, or Mode for most frequent values.',
  },
  {
    value: 'remove_duplicates',
    label: 'Remove Duplicate Rows',
    description: 'Deletes repeated records while keeping the first occurrence.',
    beforeExample: '2 identical rows',
    afterExample: '1 unique row',
    whenToUse: 'Select "All Columns" to remove exact row copies, or pick an ID column (like order_id) to deduplicate by key.',
    tip: 'Always keeps the earliest uploaded row and removes subsequent duplicates.',
  },
  {
    value: 'drop_missing',
    label: 'Drop Rows with Missing Values',
    description: 'Removes rows that have blank cells in the selected scope.',
    beforeExample: 'Row with EMPTY cell',
    afterExample: 'Row removed',
    whenToUse: 'Best when targeting a single critical column (such as customer_id or price) where incomplete rows cannot be used.',
    tip: 'Tip: Target a specific required column rather than "All Columns" so optional empty fields do not delete valid rows.',
  },
]

function DataCleaner({ dataset, onClose, onDatasetCleaned }) {
  const [auditData, setAuditData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [copiedSql, setCopiedSql] = useState(false)
  const [showGuide, setShowGuide] = useState(true)

  // Custom transformation builder state
  const [action, setAction] = useState('trim_whitespace')
  const [targetColumn, setTargetColumn] = useState('ALL')
  const [caseMode, setCaseMode] = useState('title')
  const [fillStrategy, setFillStrategy] = useState('custom')
  const [customFillValue, setCustomFillValue] = useState('Unknown')

  useEffect(() => {
    if (!dataset?.id) return

    let cancelled = false

    async function loadHealthAudit() {
      setLoading(true)
      setErrorMessage('')
      setStatusMessage('')

      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets/${dataset.id}/health`,
          {
            credentials: 'include',
          }
        )

        const result = await response.json()

        if (!cancelled) {
          if (!response.ok || !result.success) {
            throw new Error(result.message || 'Unable to inspect dataset health.')
          }
          setAuditData(result)
          // Collapse guide automatically if the user already has cleaning steps on this dataset
          if (Array.isArray(result.recipes) && result.recipes.length > 0) {
            setShowGuide(false)
          }
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error.message || 'Unable to load dataset health audit.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadHealthAudit()

    return () => {
      cancelled = true
    }
  }, [dataset?.id])

  // Build 1-click smart fixes based on detected dataset issues
  const quickFixes = useMemo(() => {
    if (!auditData?.summary) return []

    const fixes = []
    const { summary, columns = [] } = auditData

    if (summary.cellsWithWhitespace > 0) {
      fixes.push({
        id: 'fix-whitespace',
        label: `Trim ${summary.cellsWithWhitespace} messy whitespace cell${summary.cellsWithWhitespace === 1 ? '' : 's'}`,
        payload: { action: 'trim_whitespace', column: 'ALL', options: {} },
      })
    }

    if (summary.duplicateRows > 0) {
      fixes.push({
        id: 'fix-duplicates',
        label: `Remove ${summary.duplicateRows} duplicate row${summary.duplicateRows === 1 ? '' : 's'}`,
        payload: { action: 'remove_duplicates', column: 'ALL', options: {} },
      })
    }

    if (summary.unformattedNumericCells > 0) {
      fixes.push({
        id: 'fix-numeric',
        label: `Clean ${summary.unformattedNumericCells} currency/symbol number${summary.unformattedNumericCells === 1 ? '' : 's'}`,
        payload: { action: 'clean_numeric', column: 'ALL', options: {} },
      })
    }

    const colsWithMissing = columns.filter((c) => c.missingCount > 0)
    if (colsWithMissing.length > 0) {
      const topMissingCol = colsWithMissing[0]
      const isNum = topMissingCol.inferredType === 'numeric'
      fixes.push({
        id: `fix-missing-${topMissingCol.name}`,
        label: isNum
          ? `Fill ${topMissingCol.missingCount} blank "${topMissingCol.name}" cells with column average`
          : `Fill ${topMissingCol.missingCount} blank "${topMissingCol.name}" cells with "Unknown"`,
        payload: {
          action: 'fill_missing',
          column: topMissingCol.name,
          options: isNum
            ? { strategy: 'mean' }
            : { strategy: 'custom', customValue: 'Unknown' },
        },
      })
    }

    return fixes
  }, [auditData])

  async function executeClean(payload) {
    if (!dataset?.id) return

    setApplying(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets/${dataset.id}/clean`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to apply cleaning rule.')
      }

      setAuditData(result)
      setStatusMessage(result.message)

      if (result.dataset && onDatasetCleaned) {
        onDatasetCleaned(result.dataset)
      }
    } catch (error) {
      setErrorMessage(error.message || 'Failed to clean dataset.')
    } finally {
      setApplying(false)
    }
  }

  function handleCustomApply(event) {
    event.preventDefault()

    const options = {}
    if (action === 'normalize_case') {
      options.mode = caseMode
    } else if (action === 'fill_missing') {
      options.strategy = fillStrategy
      if (fillStrategy === 'custom') {
        options.customValue = customFillValue
      }
    }

    executeClean({
      action,
      column: targetColumn,
      options,
    })
  }

  async function handleRestoreOriginal() {
    if (!dataset?.id) return

    setApplying(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets/${dataset.id}/restore`,
        {
          method: 'POST',
          credentials: 'include',
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to restore original dataset.')
      }

      setAuditData(result)
      setStatusMessage(result.message)

      if (result.dataset && onDatasetCleaned) {
        onDatasetCleaned(result.dataset)
      }
    } catch (error) {
      setErrorMessage(error.message || 'Restore failed.')
    } finally {
      setApplying(false)
    }
  }

  async function handleCopyRecipeSql() {
    if (!auditData?.recipes?.length) return

    const script = auditData.recipes
      .map((step, idx) => `-- Step ${idx + 1}: ${step.summary}\n${step.sql_preview || ''}`)
      .join('\n\n')

    try {
      await navigator.clipboard.writeText(script)
      setCopiedSql(true)
      setTimeout(() => setCopiedSql(false), 2000)
    } catch {
      // Ignore clipboard failure silently
    }
  }

  function handleSelectPresetFromGuide(ruleValue) {
    setAction(ruleValue)
    setStatusMessage(
      `Selected "${CLEANING_ACTIONS.find((a) => a.value === ruleValue)?.label}" below — choose your target column and click Apply Cleaning Step.`
    )
  }

  if (!dataset) {
    return null
  }

  const activeActionMeta = CLEANING_ACTIONS.find((a) => a.value === action)
  const previewColumns = auditData?.columns?.map((c) => c.name) || []
  const previewRows = auditData?.previewRows || []

  return (
    <section className="rounded-xl border border-[#333333] bg-[#0A0A0A] p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#262626] pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-[#333333] bg-[#171717] p-2.5">
            <Wand2 size={18} className="text-white" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-white">
                Smart Data Cleaning — {dataset.name}
              </h2>

              {auditData && (
                <span className="rounded-md border border-[#333333] bg-[#141414] px-2.5 py-0.5 text-xs font-semibold text-white">
                  Health Score: {auditData.healthScore}%
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-[#737373]">
              Audit data quality, fix formatting issues in SQLite, and track a reproducible cleaning recipe
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              showGuide
                ? 'border-white bg-white text-black'
                : 'border-[#333333] bg-[#141414] text-[#D4D4D4] hover:border-[#525252] hover:text-white'
            }`}
          >
            <HelpCircle size={13} />
            How Cleaning Works & Guide
            {showGuide ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          {auditData?.hasBackup && (
            <button
              type="button"
              onClick={handleRestoreOriginal}
              disabled={applying}
              className="flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#141414] px-3 py-1.5 text-xs font-medium text-[#D4D4D4] transition hover:border-[#525252] hover:text-white disabled:opacity-50"
            >
              <RotateCcw size={13} />
              Restore Original
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#262626] bg-[#141414] p-1.5 text-[#A3A3A3] transition hover:border-[#454545] hover:text-white"
            aria-label="Close Data Cleaner"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Collapsible Help, Safety & Rule Examples Guide */}
      {showGuide && (
        <div className="mt-4 space-y-4 rounded-xl border border-[#262626] bg-[#0F0F0F] p-4">
          {/* 3-Step Workflow & Safety Pillars */}
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-[#222222] bg-[#141414] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <ShieldCheck size={14} className="text-[#D4D4D4]" />
                1. Safe & Reversible Backup
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#A3A3A3]">
                Before your very first change, DataCanvas automatically saves a backup of your raw upload. Click <strong className="text-white">Restore Original</strong> anytime to undo all edits.
              </p>
            </div>

            <div className="rounded-lg border border-[#222222] bg-[#141414] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Sparkles size={14} className="text-[#D4D4D4]" />
                2. Instant Live Table Sync
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#A3A3A3]">
                Every rule updates your SQLite table in place—so your <strong className="text-white">SQL Editor</strong>, <strong className="text-white">Visualizations</strong>, and <strong className="text-white">Reports</strong> immediately query the cleaned data.
              </p>
            </div>

            <div className="rounded-lg border border-[#222222] bg-[#141414] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <ListChecks size={14} className="text-[#D4D4D4]" />
                3. Health Score & SQL Recipe
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#A3A3A3]">
                Your <strong className="text-white">Health Score (0–100%)</strong> measures blank cells, duplicate rows, stray spaces, and currency symbols. Every step is logged as a reusable SQL pipeline.
              </p>
            </div>
          </div>

          {/* Rule-by-Rule Cheat Sheet */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-white">
                Cleaning Rules Cheat Sheet (Before → After Examples)
              </h3>
              <span className="text-[11px] text-[#737373]">
                Click any rule to load it into the builder below
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {CLEANING_ACTIONS.map((rule) => {
                const isSelected = action === rule.value
                return (
                  <button
                    key={rule.value}
                    type="button"
                    onClick={() => handleSelectPresetFromGuide(rule.value)}
                    className={`flex flex-col justify-between rounded-lg border p-3 text-left transition ${
                      isSelected
                        ? 'border-white bg-[#171717]'
                        : 'border-[#242424] bg-[#121212] hover:border-[#454545] hover:bg-[#161616]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          {rule.label}
                        </span>
                        {isSelected && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-bold text-black">
                            ACTIVE
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="rounded bg-[#1F1515] px-1.5 py-0.5 text-[#D48C8C]">
                          {rule.beforeExample}
                        </span>
                        <ArrowRight size={11} className="text-[#737373]" />
                        <span className="rounded bg-[#142218] px-1.5 py-0.5 text-[#8CE0A6]">
                          {rule.afterExample}
                        </span>
                      </div>

                      <p className="mt-2 text-[11px] leading-relaxed text-[#A3A3A3]">
                        {rule.whenToUse}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-[#A3A3A3]">
          Auditing columns, duplicates, and formatting in SQLite...
        </div>
      ) : (
        auditData && (
          <div className="mt-5 space-y-6">
            {/* Health Audit KPI Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[#222222] bg-[#111111] p-3.5">
                <p className="text-[11px] text-[#737373]">Missing Cells</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {auditData.summary.totalMissingCells}
                </p>
                <p className="mt-0.5 text-[11px] text-[#737373]">
                  across {auditData.summary.rowsWithMissing} rows
                </p>
              </div>

              <div className="rounded-lg border border-[#222222] bg-[#111111] p-3.5">
                <p className="text-[11px] text-[#737373]">Duplicate Rows</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {auditData.summary.duplicateRows}
                </p>
                <p className="mt-0.5 text-[11px] text-[#737373]">
                  of {auditData.summary.totalRows} total rows
                </p>
              </div>

              <div className="rounded-lg border border-[#222222] bg-[#111111] p-3.5">
                <p className="text-[11px] text-[#737373]">Extra Whitespace</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {auditData.summary.cellsWithWhitespace}
                </p>
                <p className="mt-0.5 text-[11px] text-[#737373]">
                  leading/trailing spaces
                </p>
              </div>

              <div className="rounded-lg border border-[#222222] bg-[#111111] p-3.5">
                <p className="text-[11px] text-[#737373]">Symbol Numbers</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {auditData.summary.unformattedNumericCells}
                </p>
                <p className="mt-0.5 text-[11px] text-[#737373]">
                  $, commas, or % signs
                </p>
              </div>
            </div>

            {/* 1-Click Smart Fix Suggestions */}
            {quickFixes.length > 0 ? (
              <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-white" />
                    <h3 className="text-xs font-semibold text-white">
                      Recommended 1-Click Fixes
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#737373]">
                    Auto-detected from your dataset audit
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {quickFixes.map((fix) => (
                    <button
                      key={fix.id}
                      type="button"
                      disabled={applying}
                      onClick={() => executeClean(fix.payload)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#171717] px-3 py-1.5 text-xs font-medium text-white transition hover:border-white hover:bg-[#222222] disabled:opacity-50"
                    >
                      <Wand2 size={12} />
                      {fix.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-[#262626] bg-[#111111] px-4 py-3 text-xs text-[#D4D4D4]">
                <CheckCircle2 size={15} className="text-white" />
                <span>
                  No obvious missing cells, duplicates, or spacing issues detected in this dataset.
                </span>
              </div>
            )}

            {/* Custom Cleaning Step Builder */}
            <form
              onSubmit={handleCustomApply}
              className="rounded-xl border border-[#262626] bg-[#111111] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-white">
                  Apply Custom Cleaning Rule
                </h3>
                {activeActionMeta && (
                  <span className="font-mono text-[11px] text-[#8E8E8E]">
                    Example: {activeActionMeta.beforeExample} → {activeActionMeta.afterExample}
                  </span>
                )}
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] text-[#8E8E8E]">
                    1. Choose Cleaning Operation
                  </label>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
                  >
                    {CLEANING_ACTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-[#8E8E8E]">
                    2. Select Target Column
                  </label>
                  <select
                    value={targetColumn}
                    onChange={(e) => setTargetColumn(e.target.value)}
                    className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
                  >
                    <option value="ALL">All Columns</option>
                    {auditData.columns.map((col) => (
                      <option key={col.name} value={col.name}>
                        {col.name} ({col.inferredType} · {col.missingCount} blank)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Contextual Parameter Input */}
                {action === 'normalize_case' ? (
                  <div>
                    <label className="mb-1 block text-[11px] text-[#8E8E8E]">
                      3. Choose Case Format
                    </label>
                    <select
                      value={caseMode}
                      onChange={(e) => setCaseMode(e.target.value)}
                      className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
                    >
                      <option value="title">Title Case (e.g. Hyderabad)</option>
                      <option value="upper">UPPERCASE (e.g. HYDERABAD)</option>
                      <option value="lower">lowercase (e.g. hyderabad)</option>
                    </select>
                  </div>
                ) : action === 'fill_missing' ? (
                  <div>
                    <label className="mb-1 block text-[11px] text-[#8E8E8E]">
                      3. Choose Replacement Method
                    </label>
                    <select
                      value={fillStrategy}
                      onChange={(e) => setFillStrategy(e.target.value)}
                      className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
                    >
                      <option value="custom">Custom Text / Number</option>
                      <option value="mean">Column Mean (Average)</option>
                      <option value="median">Column Median</option>
                      <option value="mode">Most Frequent Value (Mode)</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={applying}
                      className="w-full rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-[#D4D4D4] disabled:opacity-50"
                    >
                      {applying ? 'Applying...' : 'Apply Cleaning Step'}
                    </button>
                  </div>
                )}
              </div>

              {/* Extra row when Custom Fill Value or Normalize Case needs submit button */}
              {(action === 'normalize_case' || action === 'fill_missing') && (
                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  {action === 'fill_missing' && fillStrategy === 'custom' ? (
                    <div className="min-w-[200px] flex-1">
                      <label className="mb-1 block text-[11px] text-[#8E8E8E]">
                        4. Enter Replacement Value
                      </label>
                      <input
                        type="text"
                        value={customFillValue}
                        onChange={(e) => setCustomFillValue(e.target.value)}
                        placeholder="e.g., Unknown or 0"
                        className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-[#A3A3A3]">
                      {activeActionMeta?.description}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={applying}
                    className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-[#D4D4D4] disabled:opacity-50"
                  >
                    {applying ? 'Applying...' : 'Apply Cleaning Step'}
                  </button>
                </div>
              )}

              {/* Contextual Best-Practice Tip */}
              {activeActionMeta?.tip && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-[11px] text-[#A3A3A3]">
                  <Info size={13} className="mt-0.5 shrink-0 text-[#D4D4D4]" />
                  <span>{activeActionMeta.tip}</span>
                </div>
              )}
            </form>

            {/* Status / Error Banner */}
            {statusMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-[#2E2E2E] bg-[#141414] px-3.5 py-2.5 text-xs text-white">
                <CheckCircle2 size={14} className="shrink-0 text-white" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-[#452222] bg-[#1A1111] px-3.5 py-2.5 text-xs text-[#F5A3A3]">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Reproducible Cleaning Recipe History & Live Preview Grid */}
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Step-by-Step Cleaning Recipe */}
              <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <ListChecks size={14} className="text-[#A3A3A3]" />
                    Cleaning Recipe ({auditData.recipes?.length || 0} steps)
                  </span>

                  {auditData.recipes?.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyRecipeSql}
                      className="inline-flex items-center gap-1 rounded border border-[#2E2E2E] bg-[#0A0A0A] px-2 py-1 text-[11px] text-[#A3A3A3] transition hover:border-[#525252] hover:text-white"
                    >
                      {copiedSql ? (
                        <>
                          <Check size={11} />
                          Copied SQL
                        </>
                      ) : (
                        <>
                          <Copy size={11} />
                          Copy SQL Pipeline
                        </>
                      )}
                    </button>
                  )}
                </div>

                {auditData.recipes?.length > 0 ? (
                  <ol className="space-y-2">
                    {auditData.recipes.map((step, index) => (
                      <li
                        key={step.id}
                        className="rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            Step {index + 1}
                          </span>
                          <span className="text-[10px] text-[#737373]">
                            {step.rows_before} → {step.rows_after} rows
                          </span>
                        </div>
                        <p className="mt-1 text-[#D4D4D4]">{step.summary}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="py-6 text-center text-xs text-[#737373]">
                    No cleaning steps applied yet. Run a 1-click fix or custom rule to record your recipe.
                  </p>
                )}
              </div>

              {/* Live Sample Rows Preview */}
              <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Table2 size={14} className="text-[#A3A3A3]" />
                    Live Table Preview (First {previewRows.length} rows)
                  </span>
                </div>

                {previewRows.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-[#222222]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#222222] bg-[#0A0A0A] text-[#A3A3A3]">
                        <tr>
                          {previewColumns.map((col) => (
                            <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C1C1C] bg-[#0D0D0D]">
                        {previewRows.map((row, rowIdx) => (
                          <tr key={rowIdx}>
                            {previewColumns.map((col) => {
                              const val = String(row[col] ?? '')
                              const isBlank = val.trim() === ''
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-3 py-1.5 text-[#E5E5E5]"
                                >
                                  {isBlank ? (
                                    <span className="rounded bg-[#1F1515] px-1.5 py-0.5 text-[10px] text-[#D48C8C]">
                                      EMPTY
                                    </span>
                                  ) : (
                                    val
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-[#737373]">
                    No preview rows available.
                  </p>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </section>
  )
}

export default DataCleaner