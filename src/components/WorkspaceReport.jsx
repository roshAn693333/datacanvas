import { FileDown } from 'lucide-react'

function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN')
}

function formatDate(value) {
  if (!value) return 'Unavailable'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Unavailable'

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function getDateKey(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function parseLooseNumber(val) {
  if (val === null || val === undefined) return null
  const str = String(val).trim()
  if (!str) return null
  const cleaned = str
    .replace(/^[$₹€£]\s*/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
    .trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function buildQueryStats(columns = [], rows = []) {
  if (!columns.length || !rows.length) return []

  return columns
    .map((col) => {
      const key = typeof col === 'string' ? col : col.key
      const label = typeof col === 'string' ? col : col.label || col.key
      const values = rows
        .map((r) => r[key])
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')

      if (!values.length) return null
      const nums = values.map(parseLooseNumber)
      if (!nums.every((n) => n !== null)) return null

      const sum = nums.reduce((acc, n) => acc + n, 0)
      const avg = sum / nums.length
      const min = Math.min(...nums)
      const max = Math.max(...nums)

      return {
        key,
        label,
        sum,
        avg,
        min,
        max,
      }
    })
    .filter(Boolean)
}

function WorkspaceReport({
  datasets = [],
  queryHistory = [],
  savedQueries = [],
  queryReport = null,
  label = 'Export Query Report',
}) {
  const hasQueryData = Boolean(
    queryReport &&
      Array.isArray(queryReport.rows) &&
      queryReport.rows.length > 0 &&
      Array.isArray(queryReport.columns) &&
      queryReport.columns.length > 0
  )

  const totalRecords = datasets.reduce(
    (total, dataset) => total + Number(dataset.row_count || 0),
    0
  )

  const totalColumns = datasets.reduce(
    (total, dataset) => total + Number(dataset.column_count || 0),
    0
  )

  const averageRecords = datasets.length
    ? Math.round(totalRecords / datasets.length)
    : 0

  const largestDataset = [...datasets].sort(
    (a, b) => Number(b.row_count || 0) - Number(a.row_count || 0)
  )[0]

  const queryUsage = {}

  queryHistory.forEach((query) => {
    const name = query.dataset_name || 'Unknown dataset'
    queryUsage[name] = (queryUsage[name] || 0) + 1
  })

  const frequentDatasets = Object.entries(queryUsage)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  const lastSevenDays = []

  for (let i = 6; i >= 0; i--) {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - i)

    const key = getDateKey(date)

    const uploads = datasets.filter(
      (dataset) => getDateKey(dataset.created_at) === key
    ).length

    const queries = queryHistory.filter(
      (query) => getDateKey(query.executed_at) === key
    ).length

    lastSevenDays.push({
      day: date.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
      }),
      uploads,
      queries,
    })
  }

  const baseStyles = `
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 35px 20px;
      background: #f3f4f6;
      color: #222222;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 13px;
      line-height: 1.6;
    }

    .report {
      max-width: 960px;
      margin: 0 auto;
      padding: 45px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
    }

    .print-button {
      display: block;
      margin: 0 auto 25px;
      padding: 11px 22px;
      border: none;
      border-radius: 6px;
      background: #111827;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    .header {
      padding-bottom: 24px;
      border-bottom: 2px solid #111827;
    }

    .brand {
      color: #0d9488;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 2px;
      text-transform: uppercase;
    }

    h1 {
      margin: 10px 0 4px;
      color: #111827;
      font-size: 30px;
      line-height: 1.25;
    }

    .subtitle {
      color: #6b7280;
      font-size: 13px;
    }

    .generated {
      margin-top: 16px;
      color: #6b7280;
      font-size: 11px;
    }

    .section {
      margin-top: 30px;
    }

    h2 {
      margin: 0 0 15px;
      padding-bottom: 9px;
      border-bottom: 1px solid #d1d5db;
      color: #111827;
      font-size: 16px;
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }

    .stat {
      padding: 15px 12px;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #f9fafb;
    }

    .stat-label {
      color: #6b7280;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
    }

    .stat-value {
      margin-top: 7px;
      color: #111827;
      font-size: 23px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .section-description {
      margin: -7px 0 12px;
      color: #6b7280;
      font-size: 11px;
    }

    pre.sql-box {
      margin: 0;
      padding: 14px 16px;
      border: 1px solid #e5e7eb;
      border-left: 3px solid #0d9488;
      border-radius: 6px;
      background: #f9fafb;
      color: #111827;
      font-family: "Courier New", Courier, monospace;
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .table-wrap {
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th {
      padding: 11px 9px;
      background: #f3f4f6;
      color: #374151;
      font-size: 10px;
      font-weight: 700;
      text-align: left;
      text-transform: uppercase;
    }

    td {
      padding: 10px 9px;
      border-bottom: 1px solid #e5e7eb;
      color: #374151;
      font-size: 11px;
      text-align: left;
      overflow-wrap: anywhere;
    }

    tbody tr:nth-child(even) {
      background: #fafafa;
    }

    .empty {
      padding: 18px;
      color: #777777;
      text-align: center;
    }

    .insight {
      margin-bottom: 10px;
      padding: 13px 15px;
      border: 1px solid #e5e7eb;
      border-left: 3px solid #0d9488;
      border-radius: 4px;
      background: #fafafa;
      color: #374151;
      font-size: 12px;
    }

    .insight strong {
      color: #111827;
    }

    .footer {
      margin-top: 40px;
      padding-top: 15px;
      border-top: 1px solid #d1d5db;
      color: #6b7280;
      font-size: 10px;
      text-align: center;
    }

    @media (max-width: 650px) {
      body {
        padding: 10px;
      }

      .report {
        padding: 20px;
      }

      .stats {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    @media print {
      @page {
        size: A4;
        margin: 13mm;
      }

      body {
        padding: 0;
        background: #ffffff;
        color: #222222;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .report {
        max-width: none;
        padding: 0;
        border: none;
      }

      .print-button {
        display: none;
      }

      .section,
      .stat,
      .insight,
      tr {
        break-inside: avoid;
      }

      h2 {
        break-after: avoid;
      }

      table {
        page-break-inside: auto;
      }

      thead {
        display: table-header-group;
      }

      tr {
        page-break-inside: avoid;
      }
    }
  `

  const generateReport = () => {
    const reportWindow = window.open('', '_blank')

    if (!reportWindow) {
      alert('Please allow pop-ups for DataCanvas to generate your report.')
      return
    }

    const generatedAt = new Date().toLocaleString('en-IN', {
      dateStyle: 'long',
      timeStyle: 'short',
    })

    let html = ''

    if (hasQueryData) {
      const qColumns = queryReport.columns.map((col) =>
        typeof col === 'string'
          ? { key: col, label: col }
          : { key: col.key, label: col.label || col.key }
      )
      const qRows = queryReport.rows
      const qStats =
        Array.isArray(queryReport.stats) && queryReport.stats.length > 0
          ? queryReport.stats
          : buildQueryStats(qColumns, qRows)

      const maxPreviewRows = 100
      const previewRows = qRows.slice(0, maxPreviewRows)

      const resultHeaders = qColumns
        .map((col) => `<th>${escapeHTML(col.label)}</th>`)
        .join('')

      const resultBodyRows = previewRows
        .map(
          (row) => `
            <tr>
              ${qColumns
                .map((col) => `<td>${escapeHTML(row[col.key] ?? '—')}</td>`)
                .join('')}
            </tr>
          `
        )
        .join('')

      const statsHtml =
        qStats.length > 0
          ? qStats
              .map(
                (s) => `
                  <div class="insight">
                    <strong>${escapeHTML(s.label)}:</strong>
                    Sum = ${escapeHTML(Number(s.sum).toLocaleString('en-IN'))} ·
                    Avg = ${escapeHTML(Number(s.avg).toLocaleString('en-IN'))} ·
                    Min = ${escapeHTML(Number(s.min).toLocaleString('en-IN'))} ·
                    Max = ${escapeHTML(Number(s.max).toLocaleString('en-IN'))}
                  </div>
                `
              )
              .join('')
          : `<div class="insight">No purely numeric columns detected in this query output.</div>`

      html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>${escapeHTML(queryReport.title || 'SQL Query Report')} — DataCanvas</title>
          <style>${baseStyles}</style>
        </head>
        <body>
          <main class="report">
            <button class="print-button" onclick="window.print()">
              Download / Save as PDF
            </button>

            <header class="header">
              <div class="brand">DataCanvas</div>
              <h1>${escapeHTML(queryReport.title || 'SQL Query Report')}</h1>
              <div class="subtitle">
                Query-Based Results Report
              </div>
              <div class="generated">
                Report generated: ${escapeHTML(generatedAt)}
              </div>
            </header>

            <section class="section">
              <h2>01. Query Summary</h2>
              <div class="stats">
                <div class="stat">
                  <div class="stat-label">Rows Returned</div>
                  <div class="stat-value">${formatNumber(qRows.length)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Columns</div>
                  <div class="stat-value">${formatNumber(qColumns.length)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Numeric Metrics</div>
                  <div class="stat-value">${formatNumber(qStats.length)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Dataset ID</div>
                  <div class="stat-value">${escapeHTML(queryReport.datasetId ?? '—')}</div>
                </div>
              </div>
            </section>

            ${
              queryReport.notes && queryReport.notes.trim()
                ? `
                  <section class="section">
                    <h2>02. Analyst Notes</h2>
                    <div class="insight">${escapeHTML(queryReport.notes.trim())}</div>
                  </section>
                `
                : ''
            }

            ${
              queryReport.query && queryReport.query.trim()
                ? `
                  <section class="section">
                    <h2>${queryReport.notes && queryReport.notes.trim() ? '03' : '02'}. Executed SQL Query</h2>
                    <pre class="sql-box">${escapeHTML(queryReport.query.trim())}</pre>
                  </section>
                `
                : ''
            }

            <section class="section">
              <h2>Numeric Column Breakdown</h2>
              ${statsHtml}
            </section>

            <section class="section">
              <h2>Query Result Table</h2>
              <p class="section-description">
                Showing ${formatNumber(previewRows.length)} of ${formatNumber(qRows.length)} rows returned by the query.
              </p>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>${resultHeaders}</tr>
                  </thead>
                  <tbody>
                    ${resultBodyRows}
                  </tbody>
                </table>
              </div>
            </section>

            <footer class="footer">
              DataCanvas — Query Results Report.<br />
              Generated directly from your SQL query output.
            </footer>
          </main>
        </body>
        </html>
      `
    } else {
      const datasetRows = datasets.length
        ? datasets
            .map(
              (dataset) => `
                <tr>
                  <td>${escapeHTML(dataset.name)}</td>
                  <td>${escapeHTML(dataset.table_name || '—')}</td>
                  <td>${formatNumber(dataset.row_count)}</td>
                  <td>${formatNumber(dataset.column_count)}</td>
                  <td>${formatDate(dataset.created_at)}</td>
                </tr>
              `
            )
            .join('')
        : '<tr><td colspan="5" class="empty">No datasets available.</td></tr>'

      const trendRows = lastSevenDays
        .map(
          (day) => `
            <tr>
              <td>${escapeHTML(day.day)}</td>
              <td>${formatNumber(day.uploads)}</td>
              <td>${formatNumber(day.queries)}</td>
            </tr>
          `
        )
        .join('')

      const frequentRows = frequentDatasets.length
        ? frequentDatasets
            .map(
              ([name, count]) => `
                <tr>
                  <td>${escapeHTML(name)}</td>
                  <td>${formatNumber(count)}</td>
                </tr>
              `
            )
            .join('')
        : '<tr><td colspan="2" class="empty">No query activity available.</td></tr>'

      html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>DataCanvas Workspace Report</title>
          <style>${baseStyles}</style>
        </head>
        <body>
          <main class="report">
            <button class="print-button" onclick="window.print()">
              Download / Save as PDF
            </button>

            <header class="header">
              <div class="brand">DataCanvas</div>
              <h1>Workspace Analytics Report</h1>
              <div class="subtitle">
                Your Data. Your Canvas.
              </div>
              <div class="generated">
                Report generated: ${escapeHTML(generatedAt)}
              </div>
            </header>

            <section class="section">
              <h2>01. Workspace Overview</h2>
              <div class="stats">
                <div class="stat">
                  <div class="stat-label">Total Datasets</div>
                  <div class="stat-value">${formatNumber(datasets.length)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Total Records</div>
                  <div class="stat-value">${formatNumber(totalRecords)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Queries Executed</div>
                  <div class="stat-value">${formatNumber(queryHistory.length)}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Saved Queries</div>
                  <div class="stat-value">${formatNumber(savedQueries.length)}</div>
                </div>
              </div>
            </section>

            <section class="section">
              <h2>02. Dataset Details</h2>
              <table>
                <thead>
                  <tr>
                    <th>Dataset</th>
                    <th>Table Name</th>
                    <th>Records</th>
                    <th>Columns</th>
                    <th>Uploaded</th>
                  </tr>
                </thead>
                <tbody>
                  ${datasetRows}
                </tbody>
              </table>
            </section>

            <section class="section">
              <h2>03. Upload & Query Trends</h2>
              <p class="section-description">
                Workspace activity during the last seven days.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Dataset Uploads</th>
                    <th>Queries Executed</th>
                  </tr>
                </thead>
                <tbody>
                  ${trendRows}
                </tbody>
              </table>
            </section>

            <section class="section">
              <h2>04. Query Analytics</h2>
              <p class="section-description">
                Most frequently queried datasets.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Dataset</th>
                    <th>Recorded Queries</th>
                  </tr>
                </thead>
                <tbody>
                  ${frequentRows}
                </tbody>
              </table>
            </section>

            <section class="section">
              <h2>05. Key Workspace Insights</h2>
              <div class="insight">
                <strong>Largest Dataset:</strong>
                ${
                  largestDataset
                    ? `${escapeHTML(largestDataset.name)} — ${formatNumber(largestDataset.row_count)} records`
                    : 'No datasets uploaded yet.'
                }
              </div>
              <div class="insight">
                <strong>Average Records:</strong>
                ${formatNumber(averageRecords)} records per dataset.
              </div>
              <div class="insight">
                <strong>Total Columns:</strong>
                ${formatNumber(totalColumns)} columns across all datasets.
              </div>
              <div class="insight">
                <strong>Workspace Activity:</strong>
                ${formatNumber(queryHistory.length)} recorded queries and
                ${formatNumber(savedQueries.length)} saved queries.
              </div>
            </section>

            <footer class="footer">
              DataCanvas — Your Data. Your Canvas.<br />
              Generated from your current workspace data.
            </footer>
          </main>
        </body>
        </html>
      `
    }

    reportWindow.document.open()
    reportWindow.document.write(html)
    reportWindow.document.close()
    reportWindow.focus()
  }

  return (
    <button
      type="button"
      onClick={generateReport}
      className="flex w-fit items-center gap-2 rounded-lg border border-[#292929] bg-black px-4 py-2.5 text-sm text-[#BBBBBB] transition hover:border-[#555555] hover:text-white"
    >
      <FileDown size={16} />
      {hasQueryData ? label : 'Export Analytics Report'}
    </button>
  )
}

export default WorkspaceReport