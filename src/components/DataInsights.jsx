import { useMemo } from 'react'

import {
  Database,
  Rows3,
  Columns3,
  TrendingUp,
} from 'lucide-react'

function DataInsights({ datasets = [] }) {
  const insights = useMemo(() => {
    const totalDatasets = datasets.length

    const totalRecords = datasets.reduce(
      (total, dataset) =>
        total + Number(dataset.row_count || 0),
      0
    )

    const totalColumns = datasets.reduce(
      (total, dataset) =>
        total + Number(dataset.column_count || 0),
      0
    )

    const averageRecords = totalDatasets > 0
      ? Math.round(totalRecords / totalDatasets)
      : 0

    const largestDataset = datasets.reduce(
      (largest, dataset) => {
        if (
          !largest ||
          Number(dataset.row_count || 0) >
            Number(largest.row_count || 0)
        ) {
          return dataset
        }

        return largest
      },
      null
    )

    return {
      totalDatasets,
      totalRecords,
      totalColumns,
      averageRecords,
      largestDataset,
    }
  }, [datasets])

  const insightCards = [
    {
      title: 'Largest Dataset',
      value: insights.largestDataset
        ? insights.largestDataset.name || 'Untitled dataset'
        : 'N/A',
      description: insights.largestDataset
        ? `${Number(
            insights.largestDataset.row_count || 0
          ).toLocaleString()} records`
        : 'No datasets available',
      icon: TrendingUp,
      accentLine: 'from-[#36D9C5] via-[#36D9C5]/40 to-transparent',
      iconBox: 'border-[#36D9C5]/30 bg-[#36D9C5]/10 text-[#36D9C5]',
    },
    {
      title: 'Average Records',
      value: insights.averageRecords.toLocaleString(),
      description: 'Records per dataset',
      icon: Rows3,
      accentLine: 'from-sky-400 via-sky-400/40 to-transparent',
      iconBox: 'border-sky-400/30 bg-sky-400/10 text-sky-400',
    },
    {
      title: 'Total Columns',
      value: insights.totalColumns.toLocaleString(),
      description: 'Across all datasets',
      icon: Columns3,
      accentLine: 'from-indigo-400 via-indigo-400/40 to-transparent',
      iconBox: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-400',
    },
    {
      title: 'Total Datasets',
      value: insights.totalDatasets.toLocaleString(),
      description: 'In your workspace',
      icon: Database,
      accentLine: 'from-amber-400 via-amber-400/40 to-transparent',
      iconBox: 'border-amber-400/30 bg-amber-400/10 text-amber-400',
    },
  ]

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-white">
            Data Insights
          </h2>

          <p className="mt-1 text-xs text-[#888888]">
            Automatic insights from your uploaded datasets
          </p>
        </div>

        <span className="rounded border border-indigo-400/30 bg-indigo-400/10 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-400">
          SCHEMA INTEL
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {insightCards.map((item) => {
          const Icon = item.icon

          return (
            <div
              key={item.title}
              className="group relative overflow-hidden rounded-xl border border-[#242424] bg-[#090909] p-5 transition duration-300 hover:border-[#3E4554] hover:bg-[#0D0F14]"
            >
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${item.accentLine} opacity-80 transition-opacity group-hover:opacity-100`}
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-[#A3ABB8]">
                  {item.title}
                </span>

                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border ${item.iconBox}`}
                >
                  <Icon
                    size={16}
                    className="shrink-0"
                  />
                </div>
              </div>

              <div
                className="mt-5 truncate font-mono text-2xl font-semibold tracking-tight text-white"
                title={String(item.value)}
              >
                {item.value}
              </div>

              <p className="mt-2 text-xs text-[#777777]">
                {item.description}
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default DataInsights