const MAX_CHART_CATEGORIES = 10
const MAX_SUGGESTED_CHARTS = 12

function isNumeric(value) {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === ''
  ) {
    return false
  }

  return Number.isFinite(Number(value))
}

function toNumber(value) {
  return Number(value)
}

function isIdentifierColumn(column, rows) {
  const trimmed = String(column || '').trim()

  // Match "id", "ID", "user_id", "employee_id", or camelCase "userId"
  // without falsely matching words like "paid", "valid", or "grid"
  const hasIdName =
    /^id$/i.test(trimmed) ||
    /_id$/i.test(trimmed) ||
    /[a-z]Id$/.test(trimmed)

  if (hasIdName) {
    return true
  }

  // Also detect strict 1..N sequential row index columns
  const nonEmpty = rows
    .map(row => row[column])
    .filter(
      value =>
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
    )

  if (nonEmpty.length >= 3 && nonEmpty.every(isNumeric)) {
    const isSequentialIndex = nonEmpty.every(
      (value, index) => toNumber(value) === index + 1
    )
    if (isSequentialIndex) {
      return true
    }
  }

  return false
}

function calculateNumericStats(rows, column) {
  const values = rows
    .map(row => row[column])
    .filter(isNumeric)
    .map(toNumber)

  if (values.length === 0) return null

  const sorted = [...values].sort((a, b) => a - b)

  const sum = values.reduce((total, value) => total + value, 0)
  const average = sum / values.length

  const median = sorted.length % 2 === 0
    ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    : sorted[Math.floor(sorted.length / 2)]

  const variance = values.reduce(
    (total, value) => total + (value - average) ** 2,
    0
  ) / values.length

  return {
    count: values.length,
    sum,
    average,
    median,
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    standardDeviation: Math.sqrt(variance),
  }
}

function calculateCategoryStats(rows, column) {
  const frequencies = {}

  rows.forEach(row => {
    const rawValue = row[column]

    const value =
      rawValue === null ||
      rawValue === undefined ||
      String(rawValue).trim() === ''
        ? 'Missing'
        : String(rawValue)

    frequencies[value] = (frequencies[value] || 0) + 1
  })

  return Object.entries(frequencies)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
}

function identifyNumericColumns(rows, columns) {
  return columns.filter(column => {
    if (isIdentifierColumn(column, rows)) return false

    const values = rows
      .map(row => row[column])
      .filter(value =>
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
      )

    return (
      values.length > 0 &&
      values.every(isNumeric)
    )
  })
}

function identifyCategoricalColumns(rows, columns, numericColumns) {
  return columns.filter(column => {
    if (numericColumns.includes(column)) return false
    if (isIdentifierColumn(column, rows)) return false

    const uniqueCount = new Set(
      rows.map(row => String(row[column] ?? 'Missing'))
    ).size

    return uniqueCount > 1
  })
}

function calculateMissingValues(rows, columns) {
  const result = {}

  columns.forEach(column => {
    result[column] = rows.filter(row => {
      const value = row[column]

      return (
        value === null ||
        value === undefined ||
        String(value).trim() === ''
      )
    }).length
  })

  return result
}

function countDuplicates(rows, columns) {
  const seen = new Set()
  let duplicates = 0

  rows.forEach(row => {
    const signature = JSON.stringify(
      columns.map(column => row[column] ?? null)
    )

    if (seen.has(signature)) {
      duplicates++
    } else {
      seen.add(signature)
    }
  })

  return duplicates
}

function generateChartSuggestions(
  rows,
  numericColumns,
  categoricalColumns,
  numericStats
) {
  const charts = []

  // Prioritize columns with repeated categories (e.g. category, city, product)
  // ahead of 100%-unique columns (e.g. name) so aggregate charts are never cut off
  const prioritizedCategories = [...categoricalColumns].sort((a, b) => {
    const aUnique = calculateCategoryStats(rows, a).length
    const bUnique = calculateCategoryStats(rows, b).length
    const aIsAllUnique = aUnique === rows.length ? 1 : 0
    const bIsAllUnique = bUnique === rows.length ? 1 : 0

    if (aIsAllUnique !== bIsAllUnique) {
      return aIsAllUnique - bIsAllUnique
    }

    return aUnique - bUnique
  })

  // Category distribution charts
  prioritizedCategories.forEach(categoryColumn => {
    const categories = calculateCategoryStats(rows, categoryColumn)

    if (categories.length > 1) {
      charts.push({
        id: `category-${categoryColumn}`,
        title: `${categoryColumn} Distribution`,
        description: `Distribution of records across ${categoryColumn}.`,
        type: categories.length <= 5 ? 'pie' : 'bar',
        categoryColumn,
        valueColumn: null,
        data: categories.slice(0, MAX_CHART_CATEGORIES),
      })
    }
  })

  // Numeric values grouped by categories
  prioritizedCategories.forEach(categoryColumn => {
    numericColumns.forEach(valueColumn => {
      const grouped = {}

      rows.forEach(row => {
        if (!isNumeric(row[valueColumn])) return

        const category = String(row[categoryColumn] ?? 'Missing')

        grouped[category] =
          (grouped[category] || 0) + toNumber(row[valueColumn])
      })

      const data = Object.entries(grouped)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, MAX_CHART_CATEGORIES)

      if (data.length > 1) {
        charts.push({
          id: `${categoryColumn}-${valueColumn}`,
          title: `${valueColumn} by ${categoryColumn}`,
          description: `Comparison of ${valueColumn} across ${categoryColumn}.`,
          type: 'bar',
          categoryColumn,
          valueColumn,
          data,
        })
      }
    })
  })

  // Comparison of numeric column averages
  if (numericColumns.length > 1) {
    charts.push({
      id: 'numeric-summary',
      title: 'Numeric Column Averages',
      description: 'Comparison of average values across numeric columns.',
      type: 'bar',
      categoryColumn: null,
      valueColumn: null,
      data: numericColumns.map(column => ({
        name: column,
        value: numericStats[column].average,
      })),
    })
  }

  return charts.slice(0, MAX_SUGGESTED_CHARTS)
}

function generateInsights(analysis) {
  const insights = []

  const {
    sampleRows,
    numericStats,
    categoricalStats,
    missingValues,
    duplicateRows,
    columns,
  } = analysis

  if (sampleRows === 0) {
    return ['This dataset contains no records to analyze.']
  }

  const recordLabel = sampleRows === 1 ? 'record' : 'records'
  const columnLabel = columns.length === 1 ? 'column' : 'columns'

  insights.push(
    `The analysis covers ${sampleRows.toLocaleString()} returned ${recordLabel} across ${columns.length} ${columnLabel}.`
  )

  Object.entries(numericStats).forEach(([column, stats]) => {
    if (!stats || stats.count === 0) return

    const minFormatted = Number(stats.minimum.toFixed(2)).toLocaleString()
    const maxFormatted = Number(stats.maximum.toFixed(2)).toLocaleString()
    const avgFormatted = Number(stats.average.toFixed(2)).toLocaleString()

    insights.push(
      `${column} ranges from ${minFormatted} to ${maxFormatted}, with an average of ${avgFormatted}.`
    )
  })

  Object.entries(categoricalStats).forEach(([column, categories]) => {
    if (!categories.length) return

    const top = categories[0]

    if (top.count === 1 && categories.length === sampleRows) {
      insights.push(
        `Every record has a unique value in ${column} (${categories.length.toLocaleString()} unique values).`
      )
      return
    }

    const timeWord = top.count === 1 ? 'time' : 'times'

    insights.push(
      `${top.name} is the most frequent value in ${column}, appearing ${top.count.toLocaleString()} ${timeWord}.`
    )
  })

  const missingTotal = Object.values(missingValues)
    .reduce((total, count) => total + count, 0)

  if (missingTotal > 0) {
    const missingLabel = missingTotal === 1 ? 'missing value was' : 'missing values were'
    insights.push(
      `${missingTotal.toLocaleString()} ${missingLabel} found across the analyzed records.`
    )
  } else {
    insights.push('No missing values were found in the analyzed records.')
  }

  if (duplicateRows > 0) {
    const duplicateLabel = duplicateRows === 1 ? 'duplicate record was' : 'duplicate records were'
    insights.push(
      `${duplicateRows.toLocaleString()} ${duplicateLabel} detected in the returned sample.`
    )
  }

  return insights.slice(0, 15)
}

export function analyzeDataset(dataset) {
  const rows = Array.isArray(dataset.rows)
    ? dataset.rows
    : []

  const columns = Array.isArray(dataset.columns)
    ? dataset.columns.map(column =>
        typeof column === 'string' ? column : column.name
      )
    : []

  const numericColumns = identifyNumericColumns(rows, columns)

  const categoricalColumns = identifyCategoricalColumns(
    rows,
    columns,
    numericColumns
  )

  const numericStats = {}

  numericColumns.forEach(column => {
    numericStats[column] = calculateNumericStats(rows, column)
  })

  const categoricalStats = {}

  categoricalColumns.forEach(column => {
    categoricalStats[column] = calculateCategoryStats(rows, column)
  })

  const missingValues = calculateMissingValues(rows, columns)

  const duplicateRows = countDuplicates(rows, columns)

  const totalRows = Number(dataset.totalRows ?? rows.length)

  const analysis = {
    id: dataset.id,
    name: dataset.name,
    columns,

    totalRows,
    sampleRows: rows.length,

    // Used by the Report Builder's data preview
    previewRows: rows.slice(0, 10),

    columnCount: columns.length,

    numericColumns,
    categoricalColumns,

    numericStats,
    categoricalStats,

    missingValues,
    duplicateRows,

    truncated: Boolean(dataset.truncated),
  }

  analysis.charts = generateChartSuggestions(
    rows,
    numericColumns,
    categoricalColumns,
    numericStats
  )

  analysis.insights = generateInsights(analysis)

  return analysis
}

export function analyzeDatasets(datasets) {
  if (!Array.isArray(datasets)) return []

  return datasets.map(analyzeDataset)
}