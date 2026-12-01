
import { FileSpreadsheet, Table2, AlertTriangle } from 'lucide-react'

function DatasetPreview({ parsedData, fileName }) {
  if (!parsedData) {
    return null
  }

  const { fields = [], data = [], errors = [] } = parsedData

  const missingValues = data.reduce((total, row) => {
    return total + fields.filter(
      (field) => row[field] === null ||
        row[field] === undefined ||
        String(row[field]).trim() === ''
    ).length
  }, 0)

  return (
    <section className="overflow-hidden rounded-xl border border-[#262626] bg-[#0A0A0A]">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262626] p-5">

        <div className="flex items-center gap-3">
          <FileSpreadsheet size={22} className="text-white" />

          <div>
            <h2 className="text-sm font-semibold text-white">
              Dataset Preview
            </h2>

            <p className="mt-1 text-xs text-[#737373]">
              {fileName}
            </p>
          </div>
        </div>

        <span className="rounded-md border border-[#333333] px-3 py-1 text-xs text-green-400">
          Parsed
        </span>

      </div>

      {/* Dataset Statistics */}
      <div className="grid grid-cols-2 gap-4 border-b border-[#262626] p-5 sm:grid-cols-3">

        <div>
          <p className="text-xs text-[#737373]">Total Rows</p>
          <p className="mt-1 text-xl font-semibold text-white">
            {data.length}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#737373]">Total Columns</p>
          <p className="mt-1 text-xl font-semibold text-white">
            {fields.length}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#737373]">Missing Values</p>
          <p className="mt-1 text-xl font-semibold text-white">
            {missingValues}
          </p>
        </div>

      </div>

      {/* Validation Message */}
      {errors.length > 0 && (
        <div className="flex items-start gap-3 border-b border-[#262626] bg-[#1A1410] p-4">
          <AlertTriangle size={18} className="shrink-0 text-yellow-500" />

          <div>
            <p className="text-sm font-medium text-yellow-400">
              CSV parsing warnings
            </p>

            <p className="mt-1 text-xs text-[#A3A3A3]">
              {errors.length} parsing issue(s) detected.
            </p>
          </div>
        </div>
      )}

      {/* Preview Table */}
      <div className="p-5">

        <div className="mb-4 flex items-center gap-2">
          <Table2 size={18} className="text-[#A3A3A3]" />

          <h3 className="text-sm font-medium text-white">
            Data Preview
          </h3>

          <span className="text-xs text-[#737373]">
            (First 10 rows)
          </span>
        </div>

        {fields.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-[#262626]">

            <table className="w-full text-left text-sm">

              <thead className="bg-[#111111]">
                <tr>
                  {fields.map((field) => (
                    <th
                      key={field}
                      className="whitespace-nowrap px-5 py-4 text-xs font-medium text-[#A3A3A3]"
                    >
                      {field}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {data.slice(0, 10).map((row, index) => (
                  <tr
                    key={index}
                    className="border-t border-[#262626] hover:bg-[#151515]"
                  >
                    {fields.map((field) => (
                      <td
                        key={field}
                        className="whitespace-nowrap px-5 py-4 text-[#D4D4D4]"
                      >
                        {row[field] === null ||
                        row[field] === undefined ||
                        String(row[field]).trim() === ''
                          ? <span className="text-[#737373]">NULL</span>
                          : String(row[field])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-[#737373]">
            No columns found in this dataset.
          </p>
        )}

        <p className="mt-4 text-xs text-[#737373]">
          Showing {Math.min(data.length, 10)} of {data.length} records
        </p>

      </div>
    </section>
  )
}

export default DatasetPreview
