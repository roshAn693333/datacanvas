import { useState } from 'react'
import {
  Gauge,
  ChevronDown,
  ChevronUp,
  Layers,
  Lightbulb,
  Terminal,
} from 'lucide-react'

function getStepBadgeLabel(type) {
  switch (type) {
    case 'scan':
      return 'SCAN'
    case 'index':
      return 'INDEX'
    case 'group':
      return 'GROUP'
    case 'sort':
      return 'SORT'
    case 'distinct':
      return 'DISTINCT'
    case 'subquery':
    case 'compound':
      return 'SUBQUERY'
    default:
      return 'STEP'
  }
}

function getStepBadgeClass(type) {
  switch (type) {
    case 'index':
      return 'border-[#36D9C5]/35 bg-[#36D9C5]/10 text-[#36D9C5]'
    case 'scan':
      return 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8]'
    case 'group':
    case 'distinct':
      return 'border-[#818CF8]/35 bg-[#818CF8]/10 text-[#818CF8]'
    case 'sort':
    case 'subquery':
    case 'compound':
      return 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FBBF24]'
    default:
      return 'border-[#292929] bg-[#111318] text-white'
  }
}

function QueryPlanPanel({ plan }) {
  const [expanded, setExpanded] = useState(false)

  if (!plan) {
    return null
  }

  const {
    executionTimeMs = 0,
    strategy = 'Direct Query',
    sourceRowCount = 0,
    returnedRowCount = 0,
    steps = [],
    insights = [],
  } = plan

  return (
    <div className="border-t border-[#242424] bg-[#0B0D11] px-5 py-3.5">
      {/* Compact Performance Summary Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Gauge size={14} className="text-[#36D9C5]" />
            <span>Query Plan</span>
          </div>

          <span className="rounded border border-[#36D9C5]/35 bg-[#36D9C5]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#36D9C5]">
            {executionTimeMs} ms
          </span>

          <span className="rounded border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2 py-0.5 font-mono text-[11px] text-[#38BDF8]">
            {strategy}
          </span>

          <span className="font-mono text-[11px] text-white">
            {sourceRowCount.toLocaleString()} source{' '}
            <span className="text-[#888888]">→</span>{' '}
            {returnedRowCount.toLocaleString()} returned
          </span>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-1.5 rounded-md border border-[#292929] bg-[#090909] px-2.5 py-1 text-[11px] text-[#E5E5E5] transition hover:border-[#818CF8]/50 hover:text-white"
        >
          <Layers size={12} className="text-[#818CF8]" />
          {expanded
            ? 'Hide Plan Details'
            : `Inspect Plan (${steps.length} ${steps.length === 1 ? 'step' : 'steps'})`}
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Primary Plain-English Takeaway */}
      {insights[0] && (
        <div className="mt-2.5 flex items-start gap-2 text-xs text-white">
          <Lightbulb size={13} className="mt-0.5 shrink-0 text-[#FBBF24]" />
          <span>{insights[0]}</span>
        </div>
      )}

      {/* Expandable SQLite EXPLAIN QUERY PLAN Tree */}
      {expanded && (
        <div className="mt-3.5 space-y-3 rounded-lg border border-[#242424] bg-[#090909] p-3.5">
          {steps.length > 0 && (
            <div>
              <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#888888]">
                SQLite Execution Steps
              </p>

              <div className="space-y-2">
                {steps.map((step, index) => (
                  <div
                    key={`${step.id}-${index}`}
                    className="rounded-md border border-[#242424] bg-[#0E1015] px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getStepBadgeClass(
                          step.type
                        )}`}
                      >
                        {index + 1}. {getStepBadgeLabel(step.type)}
                      </span>

                      <span className="text-xs font-medium text-white">
                        {step.summary}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-[#8892A0]">
                      <Terminal size={11} className="shrink-0 text-[#38BDF8]" />
                      <span className="break-all text-[#D4DCE8]">{step.rawDetail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {insights.length > 1 && (
            <div className="border-t border-[#242424] pt-2.5">
              <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#888888]">
                Performance Notes
              </p>

              <ul className="space-y-1 text-xs text-white">
                {insights.slice(1).map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[#36D9C5]">•</span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default QueryPlanPanel