import { useEffect, useMemo, useState } from 'react'
import {
  GitMerge,
  ArrowRight,
  Shuffle,
  Play,
  CornerDownLeft,
  Sparkles,
  Database,
  AlertCircle,
  X,
} from 'lucide-react'
import { inferDatasetSchema } from '../utils/sqlAssistant'
import { buildJoinSql, findBestJoinKeys } from '../utils/joinBuilder'

const JOIN_TYPES = [
  {
    value: 'INNER JOIN',
    label: 'INNER',
    fullName: 'INNER JOIN',
    description: 'Returns only rows where the matching key exists in both datasets.',
  },
  {
    value: 'LEFT JOIN',
    label: 'LEFT',
    fullName: 'LEFT JOIN',
    description: 'Keeps all rows from the Left dataset and attaches matches from the Right.',
  },
  {
    value: 'RIGHT JOIN',
    label: 'RIGHT',
    fullName: 'RIGHT JOIN',
    description: 'Keeps all rows from the Right dataset and attaches matches from the Left.',
  },
  {
    value: 'FULL OUTER JOIN',
    label: 'FULL OUTER',
    fullName: 'FULL OUTER JOIN',
    description: 'Keeps every row from both datasets, matching keys where possible.',
  },
  {
    value: 'CROSS JOIN',
    label: 'CROSS',
    fullName: 'CROSS JOIN',
    description: 'Pairs every row from the Left dataset with every row from the Right (no join key needed).',
  },
]

function JoinBuilder({
  isOpen,
  onClose,
  datasets = [],
  primaryDatasetId,
  onApplyJoinQuery,
}) {
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  const [joinType, setJoinType] = useState('INNER JOIN')
  const [leftKey, setLeftKey] = useState('')
  const [rightKey, setRightKey] = useState('')
  const [isAutoMatched, setIsAutoMatched] = useState(false)

  const [schemasById, setSchemasById] = useState({})
  const [loadingSchemas, setLoadingSchemas] = useState(false)

  // Keep Left Dataset synced with the active dataset in QueryEditor
  useEffect(() => {
    if (datasets.length === 0) return

    const activeLeft = primaryDatasetId
      ? String(primaryDatasetId)
      : String(datasets[0].id)

    setLeftId(activeLeft)

    // Pick a different dataset for Right Table if currently unset or identical
    setRightId((prevRight) => {
      if (
        prevRight &&
        prevRight !== activeLeft &&
        datasets.some((d) => String(d.id) === prevRight)
      ) {
        return prevRight
      }
      const other = datasets.find((d) => String(d.id) !== activeLeft)
      return other ? String(other.id) : ''
    })
  }, [datasets, primaryDatasetId])

  // Fetch schemas for all user datasets when the Join Builder opens
  useEffect(() => {
    if (!isOpen || datasets.length < 2) return

    let cancelled = false

    async function loadSchemas() {
      setLoadingSchemas(true)

      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets/report-data`,
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              datasetIds: datasets.map((d) => d.id),
            }),
          }
        )

        const result = await response.json()

        if (!cancelled && response.ok && result.success && Array.isArray(result.datasets)) {
          const map = {}
          result.datasets.forEach((ds) => {
            map[String(ds.id)] = inferDatasetSchema(ds.columns, ds.rows)
          })
          setSchemasById(map)
        }
      } catch {
        // Keep existing cached schemas on transient failure
      } finally {
        if (!cancelled) {
          setLoadingSchemas(false)
        }
      }
    }

    loadSchemas()

    return () => {
      cancelled = true
    }
  }, [isOpen, datasets])

  const leftDataset = datasets.find((d) => String(d.id) === leftId)
  const rightDataset = datasets.find((d) => String(d.id) === rightId)

  const leftSchema = useMemo(
    () => schemasById[leftId] || [],
    [schemasById, leftId]
  )
  const rightSchema = useMemo(
    () => schemasById[rightId] || [],
    [schemasById, rightId]
  )

  // Auto-detect matching join keys whenever either selected dataset changes
  useEffect(() => {
    if (leftSchema.length === 0 || rightSchema.length === 0) return

    const detected = findBestJoinKeys(
      leftSchema,
      rightSchema,
      leftDataset?.name,
      rightDataset?.name
    )
    setLeftKey(detected.leftKey)
    setRightKey(detected.rightKey)
    setIsAutoMatched(detected.isAutoMatched)
  }, [leftId, rightId, leftSchema, rightSchema, leftDataset?.name, rightDataset?.name])

  const isCrossJoin = joinType === 'CROSS JOIN'

  const generatedSql = useMemo(
    () =>
      buildJoinSql({
        leftDataset,
        rightDataset,
        leftSchema,
        rightSchema,
        leftKey,
        rightKey,
        joinType,
        limit: 50,
      }),
    [leftDataset, rightDataset, leftSchema, rightSchema, leftKey, rightKey, joinType]
  )

  if (!isOpen) {
    return null
  }

  const activeJoinMeta = JOIN_TYPES.find((j) => j.value === joinType)

  return (
    <div className="border-b border-[#262626] bg-[#0D0D0D] px-5 py-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg border border-[#333333] bg-[#171717] p-1.5">
            <GitMerge size={15} className="text-white" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-white">
                Cross-Dataset Join Builder
              </h3>

              {isAutoMatched && !isCrossJoin && (
                <span className="inline-flex items-center gap-1 rounded border border-[#2E2E2E] bg-[#141414] px-2 py-0.5 text-[10px] text-[#D4D4D4]">
                  <Sparkles size={10} />
                  Auto-matched join key
                </span>
              )}
            </div>

            <p className="text-[11px] text-[#737373]">
              Combine two uploaded datasets using INNER, LEFT, RIGHT, FULL OUTER, or CROSS JOIN
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-[#262626] bg-[#141414] p-1.5 text-[#A3A3A3] transition hover:border-[#404040] hover:text-white"
          aria-label="Close Join Builder"
        >
          <X size={14} />
        </button>
      </div>

      {/* Empty state if fewer than 2 datasets exist */}
      {datasets.length < 2 ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-[#262626] bg-[#111111] px-4 py-3 text-xs text-[#A3A3A3]">
          <AlertCircle size={15} className="shrink-0 text-[#737373]" />
          <span>
            You currently have {datasets.length} dataset uploaded. Upload at least one more CSV, JSON, or Excel file (such as <strong className="text-white">orders</strong> and <strong className="text-white">customers</strong>) to join tables together.
          </span>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Join Type Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#222222] bg-[#111111] p-2">
            <span className="px-1.5 text-[11px] font-medium text-[#8E8E8E]">
              Join Type
            </span>

            <div className="flex flex-wrap gap-1.5">
              {JOIN_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setJoinType(option.value)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    joinType === option.value
                      ? 'bg-white text-black'
                      : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:border-[#454545] hover:text-white'
                  }`}
                >
                  {option.fullName}
                </button>
              ))}
            </div>
          </div>

          {/* Table & Key Mapping Grid */}
          <div className="grid gap-3 lg:grid-cols-[1fr_auto_1fr]">
            {/* Left Dataset Card */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#A3A3A3]">
                  <Database size={12} className="text-[#737373]" />
                  Left Dataset (t1)
                </span>
              </div>

              <select
                value={leftId}
                onChange={(event) => setLeftId(event.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name}
                  </option>
                ))}
              </select>

              <div className="mt-3">
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {isCrossJoin ? 'Join Key (Not used for CROSS JOIN)' : 'Match Column (Left Key)'}
                </label>
                <select
                  value={leftKey}
                  onChange={(event) => {
                    setLeftKey(event.target.value)
                    setIsAutoMatched(false)
                  }}
                  disabled={isCrossJoin || loadingSchemas || leftSchema.length === 0}
                  className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373] disabled:opacity-40"
                >
                  {leftSchema.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({col.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Center Join Connector */}
            <div className="flex flex-col items-center justify-center gap-1.5 px-2">
              <span className="rounded border border-[#2E2E2E] bg-[#141414] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                {activeJoinMeta?.label}
              </span>

              {isCrossJoin ? (
                <div className="flex items-center gap-1 text-[11px] text-[#737373]">
                  <Shuffle size={12} />
                  <span>All pairs</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[11px] text-[#737373]">
                  <span>t1.{leftKey || 'key'}</span>
                  <ArrowRight size={13} />
                  <span>t2.{rightKey || 'key'}</span>
                </div>
              )}
            </div>

            {/* Right Dataset Card */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#A3A3A3]">
                  <Database size={12} className="text-[#737373]" />
                  Right Dataset (t2)
                </span>
              </div>

              <select
                value={rightId}
                onChange={(event) => setRightId(event.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373]"
              >
                {datasets
                  .filter((ds) => String(ds.id) !== leftId)
                  .map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name}
                    </option>
                  ))}
              </select>

              <div className="mt-3">
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {isCrossJoin ? 'Join Key (Not used for CROSS JOIN)' : 'Match Column (Right Key)'}
                </label>
                <select
                  value={rightKey}
                  onChange={(event) => {
                    setRightKey(event.target.value)
                    setIsAutoMatched(false)
                  }}
                  disabled={isCrossJoin || loadingSchemas || rightSchema.length === 0}
                  className="w-full rounded-lg border border-[#333333] bg-[#0A0A0A] px-3 py-2 text-xs text-white outline-none focus:border-[#737373] disabled:opacity-40"
                >
                  {rightSchema.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({col.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Join Behavior Description & Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#222222] bg-[#111111] px-3.5 py-2.5">
            <p className="text-xs text-[#A3A3A3]">
              {activeJoinMeta?.description}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onApplyJoinQuery(generatedSql, false, [Number(leftId), Number(rightId)])
                }
                disabled={!generatedSql || loadingSchemas}
                className="flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#171717] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#262626] disabled:opacity-40"
              >
                <CornerDownLeft size={13} />
                Insert Join SQL
              </button>

              <button
                type="button"
                onClick={() =>
                  onApplyJoinQuery(generatedSql, true, [Number(leftId), Number(rightId)])
                }
                disabled={!generatedSql || loadingSchemas}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-[#D4D4D4] disabled:opacity-40"
              >
                <Play size={13} />
                Run Join
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default JoinBuilder