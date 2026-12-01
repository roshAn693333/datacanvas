import { useMemo, useRef, useState } from 'react'
import {
  Sparkles,
  Play,
  CornerDownLeft,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  HelpCircle,
  Copy,
  Check,
  AlertTriangle,
  Columns3,
} from 'lucide-react'
import {
  buildPromptExamples,
  buildPromptGuide,
  buildSuggestedQueries,
  generateSqlFromPrompt,
} from '../utils/sqlAssistant'

function SQLAssistant({ dataset, schema = [], loadingSchema = false, onApplyQuery }) {
  const [expanded, setExpanded] = useState(true)
  const [showGuide, setShowGuide] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [generatedInfo, setGeneratedInfo] = useState(null)
  const [copiedSql, setCopiedSql] = useState(false)

  const inputRef = useRef(null)

  const tableName = dataset?.table_name || ''

  const suggestions = useMemo(
    () => buildSuggestedQueries(tableName, schema),
    [tableName, schema]
  )

  const promptExamples = useMemo(
    () => buildPromptExamples(schema),
    [schema]
  )

  const promptGuide = useMemo(
    () => buildPromptGuide(schema),
    [schema]
  )

  function handleGenerate(shouldRun = false, customPrompt = null) {
    const activePrompt = customPrompt !== null ? customPrompt : prompt
    if (!activePrompt.trim() || !tableName) return

    if (customPrompt !== null) {
      setPrompt(customPrompt)
    }

    const result = generateSqlFromPrompt(activePrompt, tableName, schema)
    if (!result) return

    setGeneratedInfo(result)
    setCopiedSql(false)
    onApplyQuery(result.sql, shouldRun)
  }

  function handleInsertColumn(columnName) {
    setPrompt((prev) => {
      const trimmed = prev.trim()
      return trimmed ? `${trimmed} ${columnName}` : columnName
    })
    inputRef.current?.focus()
  }

  function handleSuggestionClick(suggestion, shouldRun = false) {
    setGeneratedInfo({
      sql: suggestion.sql,
      explanation: suggestion.description,
      pills: [
        { label: 'Preset', value: suggestion.category },
        { label: 'Action', value: suggestion.label },
      ],
      isFallback: false,
    })
    setCopiedSql(false)
    onApplyQuery(suggestion.sql, shouldRun)
  }

  async function handleCopyGeneratedSql() {
    if (!generatedInfo?.sql) return
    try {
      await navigator.clipboard.writeText(generatedInfo.sql)
      setCopiedSql(true)
      setTimeout(() => setCopiedSql(false), 2000)
    } catch {
      // Ignore clipboard failure silently
    }
  }

  if (!dataset) {
    return null
  }

  return (
    <div className="border-b border-[#242424] bg-[#0B0D11] px-5 py-4">
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-400/10 text-[#818CF8]">
            <Sparkles size={15} />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-white">
                SQL Query Assistant
              </h3>

              {schema.length > 0 && (
                <span className="rounded border border-[#36D9C5]/30 bg-[#36D9C5]/10 px-2 py-0.5 font-mono text-[10px] text-[#36D9C5]">
                  {schema.length} columns ready
                </span>
              )}
            </div>

            <p className="text-[11px] text-[#888888]">
              Type what you need in plain English, click columns to build a prompt, or choose a suggestion
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExpanded(true)
              setShowGuide((prev) => !prev)
            }}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              showGuide
                ? 'border-[#38BDF8] bg-[#38BDF8] text-slate-950 font-semibold'
                : 'border-[#292929] bg-[#111318] text-[#E5E5E5] hover:border-[#38BDF8]/50 hover:text-white'
            }`}
          >
            <HelpCircle size={13} />
            {showGuide ? 'Hide Prompt Help' : 'Prompt Help & Examples'}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="flex items-center gap-1 rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1 text-xs text-[#A3A3A3] transition hover:border-[#444444] hover:text-white"
          >
            {expanded ? (
              <>
                Minimize
                <ChevronUp size={14} />
              </>
            ) : (
              <>
                Expand
                <ChevronDown size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4">
          {/* Visible Dataset Columns Bar (Click any column to insert into prompt) */}
          {schema.length > 0 && (
            <div className="rounded-lg border border-[#242424] bg-[#090909] px-3 py-2.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#B8C0CC]">
                  <Columns3 size={13} className="text-[#36D9C5]" />
                  Available Columns in <span className="text-white">{dataset.name}</span>
                </span>

                <span className="text-[10px] text-[#777777]">
                  Click a column to insert it · Hover to preview values
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {schema.map((col) => {
                  const typeLabel =
                    col.type === 'numeric'
                      ? 'Number'
                      : col.type === 'identifier'
                        ? 'ID'
                        : 'Text'

                  const badgeTone =
                    col.type === 'numeric'
                      ? 'border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]'
                      : col.type === 'identifier'
                        ? 'border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FBBF24]'
                        : 'border-[#818CF8]/30 bg-[#818CF8]/10 text-[#818CF8]'

                  const sampleHint =
                    col.sampleValues?.length > 0
                      ? `Sample values: ${col.sampleValues.slice(0, 4).join(', ')}`
                      : `Column type: ${typeLabel}`

                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => handleInsertColumn(col.name)}
                      title={`${sampleHint} — Click to add "${col.name}" to your prompt`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#292929] bg-[#111318] px-2.5 py-1 text-xs text-white transition hover:border-[#36D9C5]/50 hover:bg-[#161A22]"
                    >
                      <span className="font-medium text-white">{col.name}</span>
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeTone}`}>
                        {typeLabel}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Plain-English Prompt Input Bar */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={inputRef}
              type="text"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  handleGenerate(false)
                }
              }}
              placeholder={
                promptExamples[0]
                  ? `Ask in plain English — e.g., "${promptExamples[0]}"`
                  : 'Ask in plain English — e.g., "Top 5 rows" or "Count records"...'
              }
              className="min-w-0 flex-1 rounded-lg border border-[#292929] bg-[#090909] px-3.5 py-2.5 text-xs text-white outline-none placeholder:text-[#737373] transition focus:border-[#36D9C5]"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleGenerate(false)}
                disabled={!prompt.trim() || loadingSchema}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#292929] bg-[#111318] px-3.5 py-2 text-xs font-medium text-white transition hover:border-[#818CF8]/50 hover:bg-[#171B22] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CornerDownLeft size={13} className="text-[#818CF8]" />
                Generate SQL
              </button>

              <button
                type="button"
                onClick={() => handleGenerate(true)}
                disabled={!prompt.trim() || loadingSchema}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play size={13} />
                Generate & Run
              </button>
            </div>
          </div>

          {/* Quick 1-Click Example Prompts */}
          {promptExamples.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#777777]">Try asking:</span>

              {promptExamples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => handleGenerate(true, example)}
                  title="Click to generate and run this prompt immediately"
                  className="rounded-full border border-[#242424] bg-[#090909] px-2.5 py-1 text-[11px] text-[#CCCCCC] transition hover:border-[#38BDF8]/50 hover:bg-[#11151C] hover:text-white"
                >
                  &ldquo;{example}&rdquo;
                </button>
              ))}
            </div>
          )}

          {/* Expanded Prompt Help & Ready-to-Use Pattern Cards */}
          {showGuide && (
            <div className="rounded-xl border border-[#292929] bg-[#090909] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#242424] pb-3">
                <div>
                  <h4 className="text-xs font-semibold text-white">
                    How to Prompt the SQL Assistant
                  </h4>
                  <p className="mt-0.5 text-[11px] text-[#888888]">
                    Write a normal English sentence using any column name above. Click <strong className="text-[#36D9C5]">Use</strong> to edit a prompt or <strong className="text-[#38BDF8]">Run</strong> to execute it immediately.
                  </p>
                </div>
              </div>

              <div className="grid gap-2.5 md:grid-cols-2">
                {promptGuide.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-lg border border-[#242424] bg-[#0E1015] p-3 transition hover:border-[#38BDF8]/40"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">
                          {item.title}
                        </p>
                        <span className="rounded border border-[#818CF8]/30 bg-[#818CF8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#818CF8]">
                          {item.keywords}
                        </span>
                      </div>

                      <p className="mt-1 text-[11px] text-[#888888]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-[#22262E] bg-[#090909] px-2.5 py-1.5">
                      <span className="truncate font-mono text-[11px] text-white">
                        &ldquo;{item.example}&rdquo;
                      </span>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPrompt(item.example)
                            inputRef.current?.focus()
                          }}
                          className="rounded border border-[#292929] bg-[#111318] px-2 py-0.5 text-[10px] font-medium text-[#D4D4D4] transition hover:border-[#36D9C5]/50 hover:text-white"
                        >
                          Use
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerate(true, item.example)}
                          className="inline-flex items-center gap-1 rounded bg-[#36D9C5] px-2 py-0.5 text-[10px] font-semibold text-slate-950 transition hover:brightness-110"
                        >
                          <Play size={10} />
                          Run
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parsed Understanding & Explanation Banner */}
          {generatedInfo && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                generatedInfo.isFallback
                  ? 'border-amber-400/35 bg-amber-400/10 text-white'
                  : 'border-[#36D9C5]/30 bg-[#0E1117] text-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {generatedInfo.pills?.map((pill, idx) => (
                    <span
                      key={`${pill.label}-${idx}`}
                      className="inline-flex items-center gap-1 rounded border border-[#292929] bg-[#090909] px-2 py-0.5 font-mono text-[10px]"
                    >
                      <span className="text-[#888888]">{pill.label}:</span>
                      <span className="font-medium text-[#36D9C5]">{pill.value}</span>
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleCopyGeneratedSql}
                  className="inline-flex items-center gap-1 rounded border border-[#292929] bg-[#090909] px-2 py-0.5 text-[10px] text-[#CCCCCC] transition hover:border-[#38BDF8]/50 hover:text-white"
                >
                  {copiedSql ? (
                    <>
                      <Check size={11} className="text-[#36D9C5]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={11} className="text-[#38BDF8]" />
                      Copy SQL
                    </>
                  )}
                </button>
              </div>

              <div className="mt-2 flex items-start gap-2">
                {generatedInfo.isFallback ? (
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#FBBF24]" />
                ) : (
                  <Lightbulb size={14} className="mt-0.5 shrink-0 text-[#36D9C5]" />
                )}
                <span className="text-white">{generatedInfo.explanation}</span>
              </div>
            </div>
          )}

          {/* One-Click Schema-Aware Suggestions */}
          {loadingSchema ? (
            <p className="text-xs text-[#777777]">
              Inspecting dataset columns for smart suggestions...
            </p>
          ) : (
            suggestions.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-medium text-[#888888]">
                  Quick Query Suggestions
                </p>

                <div className="flex flex-wrap gap-2">
                  {suggestions.map((suggestion) => (
                    <div
                      key={suggestion.id}
                      className="inline-flex items-center overflow-hidden rounded-lg border border-[#292929] bg-[#090909] transition hover:border-[#36D9C5]/45"
                    >
                      <button
                        type="button"
                        onClick={() => handleSuggestionClick(suggestion, false)}
                        title={suggestion.description}
                        className="px-3 py-1.5 text-left text-xs text-white transition hover:bg-[#12151C]"
                      >
                        {suggestion.label}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSuggestionClick(suggestion, true)}
                        title="Insert and run immediately"
                        className="border-l border-[#242424] px-2 py-1.5 text-[#36D9C5] transition hover:bg-[#36D9C5]/15 hover:text-white"
                        aria-label={`Run ${suggestion.label}`}
                      >
                        <Play size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}

export default SQLAssistant