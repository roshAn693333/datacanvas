function quoteIdent(identifier) {
  return `"${String(identifier ?? '').replace(/"/g, '""')}"`
}

function escapeSqlString(value) {
  return String(value ?? '').replace(/'/g, "''")
}

function escapeRegex(value) {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isNumericValue(value) {
  if (value === null || value === undefined) return false
  const trimmed = String(value).trim()
  if (trimmed === '') return false
  return Number.isFinite(Number(trimmed))
}

function isIdentifierColumn(columnName, rows) {
  const trimmed = String(columnName || '').trim()
  const hasIdName =
    /^id$/i.test(trimmed) ||
    /_id$/i.test(trimmed) ||
    /[a-z]Id$/.test(trimmed)

  if (hasIdName) return true

  const nonEmpty = rows
    .map((row) => row[columnName])
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')

  if (nonEmpty.length >= 3 && nonEmpty.every(isNumericValue)) {
    const isSequence = nonEmpty.every((v, idx) => Number(v) === idx + 1)
    if (isSequence) return true
  }

  return false
}

function buildColumnAliases(columnName) {
  const lower = String(columnName || '').trim().toLowerCase()
  const spaced = lower.replace(/_/g, ' ')
  const aliases = new Set([lower, spaced])

  ;[lower, spaced].forEach((term) => {
    if (term.endsWith('y') && term.length > 2 && !/[aeiou]y$/.test(term)) {
      aliases.add(`${term.slice(0, -1)}ies`)
    } else if (/(s|x|z|ch|sh)$/.test(term)) {
      aliases.add(`${term}es`)
    } else {
      aliases.add(`${term}s`)
    }

    if (term.endsWith('ies') && term.length > 4) {
      aliases.add(`${term.slice(0, -3)}y`)
    } else if (term.endsWith('es') && term.length > 3) {
      aliases.add(term.slice(0, -2))
    } else if (term.endsWith('s') && term.length > 2 && !term.endsWith('ss')) {
      aliases.add(term.slice(0, -1))
    }
  })

  return [...aliases].sort((a, b) => b.length - a.length)
}

export function inferDatasetSchema(columns = [], rows = []) {
  const columnNames = columns.map((col) =>
    typeof col === 'string' ? col : col.name
  )

  return columnNames.map((name) => {
    const nonEmptyValues = rows
      .map((row) => row[name])
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')

    const isId = isIdentifierColumn(name, rows)
    const isNumeric =
      !isId &&
      nonEmptyValues.length > 0 &&
      nonEmptyValues.every(isNumericValue)

    const numericValues = isNumeric
      ? nonEmptyValues.map((v) => Number(String(v).trim()))
      : []

    const uniqueValues = [...new Set(nonEmptyValues.map((v) => String(v).trim()))]

    return {
      name,
      aliases: buildColumnAliases(name),
      type: isId ? 'identifier' : isNumeric ? 'numeric' : 'categorical',
      uniqueCount: uniqueValues.length,
      sampleValues: uniqueValues.slice(0, 40),
      minSample: numericValues.length > 0 ? Math.min(...numericValues) : null,
      maxSample: numericValues.length > 0 ? Math.max(...numericValues) : null,
    }
  })
}

function numericExpr(columnName) {
  return `CAST(NULLIF(TRIM(${quoteIdent(columnName)}), '') AS REAL)`
}

export function buildSuggestedQueries(tableName, schema = []) {
  if (!tableName) return []

  const table = quoteIdent(tableName)
  const numericCols = schema.filter((col) => col.type === 'numeric')
  const categoricalCols = schema.filter(
    (col) => col.type === 'categorical' && col.uniqueCount > 1
  )

  const bestCategory =
    [...categoricalCols].sort((a, b) => a.uniqueCount - b.uniqueCount)[0] ||
    categoricalCols[0]

  const primaryMetric = numericCols[0]
  const secondaryMetric = numericCols[1]

  const suggestions = [
    {
      id: 'preview-rows',
      category: 'Explore',
      label: 'Preview first 25 rows',
      description: 'Inspect sample records across all columns.',
      sql: `SELECT *\nFROM ${table}\nLIMIT 25;`,
    },
    {
      id: 'total-count',
      category: 'Explore',
      label: 'Count total records',
      description: 'Get the exact number of rows in this dataset.',
      sql: `SELECT COUNT(*) AS total_records\nFROM ${table};`,
    },
  ]

  if (primaryMetric) {
    suggestions.push({
      id: `top-${primaryMetric.name}`,
      category: 'Rank',
      label: `Top 10 by highest ${primaryMetric.name}`,
      description: `Sort records from highest to lowest ${primaryMetric.name}.`,
      sql: `SELECT *\nFROM ${table}\nORDER BY ${numericExpr(primaryMetric.name)} DESC\nLIMIT 10;`,
    })

    suggestions.push({
      id: `stats-${primaryMetric.name}`,
      category: 'Summarize',
      label: `${primaryMetric.name} summary stats`,
      description: `Calculate count, total, average, min, and max for ${primaryMetric.name}.`,
      sql: [
        'SELECT',
        `  COUNT(${quoteIdent(primaryMetric.name)}) AS records,`,
        `  ROUND(SUM(${numericExpr(primaryMetric.name)}), 2) AS total_${primaryMetric.name},`,
        `  ROUND(AVG(${numericExpr(primaryMetric.name)}), 2) AS avg_${primaryMetric.name},`,
        `  MIN(${numericExpr(primaryMetric.name)}) AS min_${primaryMetric.name},`,
        `  MAX(${numericExpr(primaryMetric.name)}) AS max_${primaryMetric.name}`,
        `FROM ${table};`,
      ].join('\n'),
    })
  }

  if (bestCategory) {
    const catCol = quoteIdent(bestCategory.name)

    if (primaryMetric) {
      const metricExpr = numericExpr(primaryMetric.name)
      const secondPart = secondaryMetric
        ? `,\n  ROUND(SUM(${numericExpr(secondaryMetric.name)}), 2) AS total_${secondaryMetric.name}`
        : ''

      suggestions.push({
        id: `group-${bestCategory.name}-${primaryMetric.name}`,
        category: 'Summarize',
        label: `${primaryMetric.name} by ${bestCategory.name}`,
        description: `Group by ${bestCategory.name} with record counts, totals, and averages.`,
        sql: [
          'SELECT',
          `  ${catCol},`,
          '  COUNT(*) AS record_count,',
          `  ROUND(SUM(${metricExpr}), 2) AS total_${primaryMetric.name},`,
          `  ROUND(AVG(${metricExpr}), 2) AS avg_${primaryMetric.name}${secondPart}`,
          `FROM ${table}`,
          `GROUP BY ${catCol}`,
          `ORDER BY total_${primaryMetric.name} DESC;`,
        ].join('\n'),
      })
    } else {
      suggestions.push({
        id: `dist-${bestCategory.name}`,
        category: 'Summarize',
        label: `Breakdown by ${bestCategory.name}`,
        description: `Count how many records belong to each ${bestCategory.name}.`,
        sql: [
          'SELECT',
          `  ${catCol},`,
          '  COUNT(*) AS record_count',
          `FROM ${table}`,
          `GROUP BY ${catCol}`,
          'ORDER BY record_count DESC;',
        ].join('\n'),
      })
    }
  }

  if (schema.length > 0) {
    const missingConditions = schema
      .map((col) => `TRIM(COALESCE(${quoteIdent(col.name)}, '')) = ''`)
      .join('\n   OR ')

    suggestions.push({
      id: 'missing-values',
      category: 'Quality',
      label: 'Find rows with missing values',
      description: 'Identify incomplete records where any column is blank.',
      sql: `SELECT *\nFROM ${table}\nWHERE ${missingConditions}\nLIMIT 50;`,
    })
  }

  return suggestions.slice(0, 6)
}

export function buildPromptExamples(schema = []) {
  const numericCols = schema.filter((col) => col.type === 'numeric')
  const categoricalCols = schema.filter(
    (col) => col.type === 'categorical' && col.uniqueCount > 1
  )

  const bestCategory =
    [...categoricalCols].sort((a, b) => a.uniqueCount - b.uniqueCount)[0] ||
    categoricalCols[0]

  const primaryMetric = numericCols[0]
  const sampleValue = bestCategory?.sampleValues?.[0]
  const threshold =
    primaryMetric && primaryMetric.minSample !== null && primaryMetric.maxSample !== null
      ? Math.round((primaryMetric.minSample + primaryMetric.maxSample) / 2)
      : 0

  const examples = []

  if (primaryMetric) {
    examples.push(`Top 5 records with highest ${primaryMetric.name}`)
  }

  if (bestCategory && primaryMetric) {
    examples.push(`Total and average ${primaryMetric.name} by ${bestCategory.name}`)
  } else if (bestCategory) {
    examples.push(`Count records by ${bestCategory.name}`)
  }

  if (bestCategory && sampleValue) {
    examples.push(`Show rows where ${bestCategory.name} is ${sampleValue}`)
  }

  if (primaryMetric) {
    examples.push(`Show rows where ${primaryMetric.name} > ${threshold}`)
  }

  if (bestCategory) {
    examples.push(`Show unique values in ${bestCategory.name}`)
  }

  return examples.slice(0, 5)
}

export function buildPromptGuide(schema = []) {
  const numericCols = schema.filter((col) => col.type === 'numeric')
  const categoricalCols = schema.filter(
    (col) => col.type === 'categorical' && col.uniqueCount > 1
  )
  const nonIdCols = schema.filter((col) => col.type !== 'identifier')

  const bestCategory =
    [...categoricalCols].sort((a, b) => a.uniqueCount - b.uniqueCount)[0] ||
    categoricalCols[0] ||
    schema[0]

  const secondCategory = categoricalCols[1] || bestCategory
  const primaryMetric = numericCols[0]
  const secondaryMetric = numericCols[1]

  const sampleText = bestCategory?.sampleValues?.[0] || 'Electronics'
  const partialSample =
    sampleText.length >= 4 ? sampleText.slice(0, 4) : sampleText

  const minVal = primaryMetric?.minSample ?? 10
  const maxVal = primaryMetric?.maxSample ?? 100
  const midVal = Math.round((minVal + maxVal) / 2)

  const colA = nonIdCols[0]?.name || schema[0]?.name || 'name'
  const colB = nonIdCols[1]?.name || schema[1]?.name || 'category'

  return [
    {
      id: 'filter-text',
      title: '1. Filter by text or category',
      keywords: 'where, is, equals, is not',
      description: 'Find rows that match a specific word, city, status, or category.',
      example: bestCategory
        ? `Show rows where ${bestCategory.name} is ${sampleText}`
        : `Show rows where ${colA} is ${sampleText}`,
    },
    {
      id: 'partial-match',
      title: '2. Search partial text',
      keywords: 'contains, starts with, ends with',
      description: 'Find rows when you only know part of a word or name.',
      example: secondCategory
        ? `Show rows where ${secondCategory.name} contains ${partialSample}`
        : `Show rows where ${colA} contains ${partialSample}`,
    },
    {
      id: 'filter-number',
      title: '3. Filter by numbers or ranges',
      keywords: '>, <, >=, <=, between ... and ...',
      description: 'Filter records above, below, or between numeric values.',
      example: primaryMetric
        ? `Show rows where ${primaryMetric.name} > ${midVal}`
        : `Show first 15 rows`,
    },
    {
      id: 'rank-limit',
      title: '4. Rank top or bottom records',
      keywords: 'top 5, bottom 5, highest, lowest',
      description: 'Sort your data from highest to lowest (or lowest to highest).',
      example: primaryMetric
        ? `Top 5 records with highest ${primaryMetric.name}`
        : `Sort by ${colA} ascending`,
    },
    {
      id: 'group-summary',
      title: '5. Group & summarize totals',
      keywords: 'by, per, total, average, count',
      description: 'Calculate counts, sums, and averages grouped by a category.',
      example:
        bestCategory && primaryMetric
          ? `Total and average ${primaryMetric.name} by ${bestCategory.name}`
          : bestCategory
            ? `Count records by ${bestCategory.name}`
            : `Count total records`,
    },
    {
      id: 'combine-conditions',
      title: '6. Combine multiple conditions',
      keywords: 'and',
      description: 'Chain two filters together using "and" to narrow down results.',
      example:
        bestCategory && primaryMetric
          ? `Where ${bestCategory.name} is ${sampleText} and ${primaryMetric.name} >= ${minVal}`
          : primaryMetric && secondaryMetric
            ? `Where ${primaryMetric.name} >= ${minVal} and ${secondaryMetric.name} > 0`
            : `Show rows where ${colA} is ${sampleText}`,
    },
    {
      id: 'specific-columns',
      title: '7. Pick specific columns',
      keywords: 'show only, select',
      description: 'Display only the columns you care about instead of the whole table.',
      example: `Show only ${colA} and ${colB}`,
    },
    {
      id: 'quality-unique',
      title: '8. Unique values & data checks',
      keywords: 'unique, missing values, duplicates',
      description: 'List distinct values, blank rows, or duplicate records.',
      example: bestCategory
        ? `Show unique values in ${bestCategory.name}`
        : `Find rows with missing values`,
    },
  ]
}

function findMentionedColumns(promptLower, schema) {
  const matches = []

  schema.forEach((col) => {
    const aliases = col.aliases || [col.name.toLowerCase()]
    let earliestIndex = Infinity

    aliases.forEach((alias) => {
      const regex = new RegExp(`\\b${escapeRegex(alias)}\\b`, 'i')
      const match = regex.exec(promptLower)
      if (match && match.index < earliestIndex) {
        earliestIndex = match.index
      }
    })

    if (earliestIndex !== Infinity) {
      matches.push({ col, index: earliestIndex })
    }
  })

  return matches
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.col)
}

function findColumnNearIndex(index, schema, preferredType = null) {
  let bestCol = null
  let bestDistance = Infinity

  schema.forEach((col) => {
    if (preferredType && col.type !== preferredType) return

    const aliases = col.aliases || [col.name.toLowerCase()]
    aliases.forEach((alias) => {
      const regex = new RegExp(`\\b${escapeRegex(alias)}\\b`, 'gi')
      let match
      while ((match = regex.exec(index.text)) !== null) {
        const endPos = match.index + match[0].length
        if (endPos <= index.pos + 2) {
          const distance = index.pos - endPos
          if (distance < bestDistance && distance <= 35) {
            bestDistance = distance
            bestCol = col
          }
        }
      }
    })
  })

  return bestCol
}

function extractWhereClauses(cleanPrompt, schema) {
  const lower = cleanPrompt.toLowerCase()
  const numericCols = schema.filter((c) => c.type === 'numeric')
  const categoricalCols = schema.filter((c) => c.type === 'categorical')

  const clauses = []
  const filterBadges = []
  const usedColumns = new Set()

  // 1. Range filters: "<col> between X and Y"
  const betweenRegex = /\bbetween\s+(-?\d+(?:\.\d+)?)\s+and\s+(-?\d+(?:\.\d+)?)\b/gi
  let betweenMatch
  while ((betweenMatch = betweenRegex.exec(lower)) !== null) {
    const targetCol =
      findColumnNearIndex({ text: lower, pos: betweenMatch.index }, schema, 'numeric') ||
      numericCols[0]

    if (targetCol) {
      const expr = `${numericExpr(targetCol.name)} BETWEEN ${betweenMatch[1]} AND ${betweenMatch[2]}`
      if (!clauses.includes(expr)) {
        clauses.push(expr)
        usedColumns.add(targetCol.name)
        filterBadges.push(`${targetCol.name} BETWEEN ${betweenMatch[1]} AND ${betweenMatch[2]}`)
      }
    }
  }

  // 2. Numeric comparisons: ">", ">=", "<", "<=", "=", "!=", "greater than", "less than", "equals", "is"
  const numCompRegex =
    /(?:^|\b)(?:(greater than|more than|above|over|at least|>=|>)|(less than|fewer than|below|under|at most|<=|<)|(equals|equal to|is|=|!=|<>))\s*(-?\d+(?:\.\d+)?)\b/gi

  let compMatch
  while ((compMatch = numCompRegex.exec(lower)) !== null) {
    const prefixSlice = lower.slice(Math.max(0, compMatch.index - 15), compMatch.index)
    if (/\b(?:top|first|bottom|lowest|limit|between|and)\s*$/.test(prefixSlice)) {
      continue
    }

    const nearNumeric = findColumnNearIndex(
      { text: lower, pos: compMatch.index },
      schema,
      'numeric'
    )
    const nearId = findColumnNearIndex(
      { text: lower, pos: compMatch.index },
      schema,
      'identifier'
    )

    const targetCol = nearNumeric || nearId || numericCols[0]
    if (!targetCol) continue

    const isGreater = Boolean(compMatch[1])
    const isLess = Boolean(compMatch[2])
    const rawOp = (compMatch[1] || compMatch[2] || compMatch[3] || '').trim()
    const numVal = compMatch[4]

    let operator = '='
    if (isGreater) {
      operator = rawOp === 'at least' || rawOp === '>=' ? '>=' : '>'
    } else if (isLess) {
      operator = rawOp === 'at most' || rawOp === '<=' ? '<=' : '<'
    } else if (rawOp === '!=' || rawOp === '<>') {
      operator = '!='
    }

    const expr = `${numericExpr(targetCol.name)} ${operator} ${numVal}`
    if (!clauses.includes(expr)) {
      clauses.push(expr)
      usedColumns.add(targetCol.name)
      filterBadges.push(`${targetCol.name} ${operator} ${numVal}`)
    }
  }

  // 3. Explicit column text comparisons (is, equals, !=, contains, starts with, ends with)
  schema.forEach((col) => {
    if (col.type === 'numeric') return

    const aliases = col.aliases || [col.name.toLowerCase()]
    const aliasGroup = aliases.map(escapeRegex).join('|')

    // Pattern 3a: contains / includes / like / starts with / ends with
    const patternMatchRegex = new RegExp(
      `\\b(?:${aliasGroup})\\s+(?:(starts?\\s+with|begins?\\s+with)|(ends?\\s+with)|(contains?|includes?|like))\\s+(?:["']([^"']+)["']|([a-zA-Z0-9_@.-]+(?:\\s+[a-zA-Z0-9_@.-]+)?))(?:\\s+(?:and|or|order|sort|group|limit|by)\\b|$)`,
      'i'
    )

    const patMatch = patternMatchRegex.exec(cleanPrompt)
    if (patMatch) {
      const rawValue = (patMatch[4] || patMatch[5] || '').trim()
      if (rawValue) {
        const escapedVal = escapeSqlString(rawValue)
        let likePattern = `%${escapedVal}%`
        let badgeOp = 'contains'

        if (patMatch[1]) {
          likePattern = `${escapedVal}%`
          badgeOp = 'starts with'
        } else if (patMatch[2]) {
          likePattern = `%${escapedVal}`
          badgeOp = 'ends with'
        }

        const expr = `LOWER(${quoteIdent(col.name)}) LIKE LOWER('${likePattern}')`
        if (!clauses.includes(expr)) {
          clauses.push(expr)
          usedColumns.add(col.name)
          filterBadges.push(`${col.name} ${badgeOp} "${rawValue}"`)
        }
        return
      }
    }

    // Pattern 3b: is / equals / = / != / is not
    const eqRegex = new RegExp(
      `\\b(?:${aliasGroup})\\s+(?:(is\\s+not|!=|<>|not\\s+equal\\s+to)|(is|equals?|equal\\s+to|=))\\s+(?:["']([^"']+)["']|([a-zA-Z0-9_@.-]+(?:\\s+[a-zA-Z0-9_@.-]+)?))(?:\\s+(?:and|or|order|sort|group|limit|by)\\b|$)`,
      'i'
    )

    const eqMatch = eqRegex.exec(cleanPrompt)
    if (eqMatch) {
      const rawValue = (eqMatch[3] || eqMatch[4] || '').trim()
      if (
        rawValue &&
        !/^(null|empty|blank|missing|top|highest|lowest|sorted|ordered|grouped)$/i.test(
          rawValue
        )
      ) {
        const isNegated = Boolean(eqMatch[1])
        const sqlOp = isNegated ? '!=' : '='
        const escapedVal = escapeSqlString(rawValue)
        const expr = `LOWER(TRIM(${quoteIdent(col.name)})) ${sqlOp} LOWER('${escapedVal}')`

        if (!clauses.includes(expr)) {
          clauses.push(expr)
          usedColumns.add(col.name)
          filterBadges.push(`${col.name} ${sqlOp} '${rawValue}'`)
        }
      }
    }
  })

  // 4. Implicit sample value match (e.g., "Electronics in Hyderabad")
  categoricalCols.forEach((col) => {
    if (usedColumns.has(col.name)) return

    const matchedSample = col.sampleValues.find((sample) => {
      if (sample.length < 2) return false
      return new RegExp(`\\b${escapeRegex(sample)}\\b`, 'i').test(cleanPrompt)
    })

    if (matchedSample) {
      const expr = `LOWER(TRIM(${quoteIdent(col.name)})) = LOWER('${escapeSqlString(matchedSample)}')`
      if (!clauses.includes(expr)) {
        clauses.push(expr)
        usedColumns.add(col.name)
        filterBadges.push(`${col.name} = '${matchedSample}'`)
      }
    }
  })

  return { clauses, filterBadges }
}

function detectAggregationsForMetric(lowerPrompt, metricCol) {
  const aliases = (metricCol.aliases || [metricCol.name.toLowerCase()]).map(escapeRegex)
  const localWindowRegex = new RegExp(
    `(?:((?:(?:avg|average|mean|sum|total|min|minimum|lowest|max|maximum|highest)(?:\\s+and\\s+)?)+)\\s+(?:of\\s+)?(?:${aliases.join('|')})|(?:${aliases.join('|')})\\s+(?:avg|average|mean|sum|total|min|minimum|max|maximum))`,
    'i'
  )
  const localMatch = localWindowRegex.exec(lowerPrompt)
  const scopeText = (localMatch?.[1] || lowerPrompt).toLowerCase()

  const aggs = []
  if (/\b(sum|total|revenue|sales)\b/.test(scopeText)) aggs.push('SUM')
  if (/\b(avg|average|mean)\b/.test(scopeText)) aggs.push('AVG')
  if (/\b(min|minimum|lowest|cheapest|smallest)\b/.test(scopeText)) aggs.push('MIN')
  if (/\b(max|maximum|highest|largest|most expensive)\b/.test(scopeText)) aggs.push('MAX')

  return aggs.length > 0 ? aggs : ['SUM']
}

export function generateSqlFromPrompt(prompt, tableName, schema = []) {
  const cleanPrompt = String(prompt || '').trim()
  if (!cleanPrompt || !tableName) {
    return null
  }

  const lower = cleanPrompt.toLowerCase()
  const table = quoteIdent(tableName)
  const numericCols = schema.filter((col) => col.type === 'numeric')
  const mentionedCols = findMentionedColumns(lower, schema)

  const mentionedNumeric = mentionedCols.filter((c) => c.type === 'numeric')
  const mentionedCategorical = mentionedCols.filter(
    (c) => c.type === 'categorical' || c.type === 'identifier'
  )

  // 1. Missing / empty values intent
  if (/\b(missing|empty|blank|null)\b/.test(lower)) {
    const targetCols = mentionedCols.length > 0 ? mentionedCols : schema
    const conditions = targetCols
      .map((col) => `TRIM(COALESCE(${quoteIdent(col.name)}, '')) = ''`)
      .join('\n   OR ')

    return {
      sql: `SELECT *\nFROM ${table}\nWHERE ${conditions}\nLIMIT 100;`,
      explanation:
        mentionedCols.length > 0
          ? `Finds records with missing values in ${mentionedCols.map((c) => c.name).join(', ')}.`
          : 'Finds all records that contain at least one blank or missing column value.',
      pills: [
        { label: 'Mode', value: 'Data Quality Check' },
        {
          label: 'Columns',
          value: mentionedCols.length > 0 ? mentionedCols.map((c) => c.name).join(', ') : 'All columns',
        },
      ],
      isFallback: false,
    }
  }

  // 2. Duplicate rows intent
  if (/\bduplicate(s)?\b/.test(lower)) {
    const colsToCheck =
      mentionedCols.length > 0
        ? mentionedCols
        : schema.filter((c) => c.type !== 'identifier')

    const groupCols = (colsToCheck.length > 0 ? colsToCheck : schema)
      .map((c) => quoteIdent(c.name))
      .join(', ')

    return {
      sql: [
        'SELECT',
        `  ${groupCols},`,
        '  COUNT(*) AS duplicate_count',
        `FROM ${table}`,
        `GROUP BY ${groupCols}`,
        'HAVING COUNT(*) > 1',
        'ORDER BY duplicate_count DESC;',
      ].join('\n'),
      explanation: 'Finds repeated rows and shows how many times each duplicate appears.',
      pills: [
        { label: 'Mode', value: 'Duplicate Detection' },
        { label: 'Rule', value: 'COUNT(*) > 1' },
      ],
      isFallback: false,
    }
  }

  // 3. Distinct / unique values intent
  if (/\b(distinct|unique)\b/.test(lower) && mentionedCols.length > 0) {
    const col = quoteIdent(mentionedCols[0].name)
    return {
      sql: `SELECT DISTINCT ${col}\nFROM ${table}\nWHERE TRIM(COALESCE(${col}, '')) != ''\nORDER BY ${col} ASC;`,
      explanation: `Lists all unique non-empty values in ${mentionedCols[0].name}.`,
      pills: [
        { label: 'Mode', value: 'Unique Values' },
        { label: 'Column', value: mentionedCols[0].name },
      ],
      isFallback: false,
    }
  }

  // Extract limit ("top 5", "first 20", "limit 15", "bottom 3")
  const limitMatch = lower.match(/\b(?:top|first|bottom|lowest|limit)\s+(\d+)\b/)
  const limit = limitMatch ? Math.min(500, Math.max(1, Number(limitMatch[1]))) : null

  // Extract WHERE filters
  const { clauses: whereClauses, filterBadges } = extractWhereClauses(cleanPrompt, schema)
  const whereSql =
    whereClauses.length > 0 ? `\nWHERE ${whereClauses.join('\n  AND ')}` : ''

  // 4. GROUP BY / aggregation intent ("by category", "per city", "each product")
  const groupTriggerMatch = /\b(?:by|per|each|grouped\s+by|breakdown\s+by)\s+([a-zA-Z0-9_ ]+)/i.exec(
    lower
  )

  let groupCol = null
  if (groupTriggerMatch) {
    const afterGroupText = groupTriggerMatch[1]
    const colsAfterGroup = findMentionedColumns(afterGroupText, schema)
    groupCol =
      colsAfterGroup.find((c) => c.type === 'categorical' || c.type === 'identifier') ||
      colsAfterGroup[0] ||
      null
  }

  if (!groupCol && /\b(by|per|each|group|breakdown)\b/.test(lower) && mentionedCategorical.length > 0) {
    const numericAfterBy =
      groupTriggerMatch &&
      findMentionedColumns(groupTriggerMatch[1], schema).every((c) => c.type === 'numeric')

    if (!numericAfterBy) {
      groupCol = mentionedCategorical[mentionedCategorical.length - 1]
    }
  }

  const wantsSum = /\b(sum|total|revenue|sales)\b/.test(lower)
  const wantsAvg = /\b(avg|average|mean)\b/.test(lower)
  const wantsMin = /\b(min|minimum|lowest|cheapest|smallest)\b/.test(lower)
  const wantsMax = /\b(max|maximum|highest|largest|most expensive)\b/.test(lower)
  const wantsCount = /\b(count|how many|number of|breakdown|distribution)\b/.test(lower)

  if (groupCol) {
    const targetMetrics =
      mentionedNumeric.length > 0
        ? mentionedNumeric
        : wantsSum || wantsAvg || wantsMin || wantsMax
          ? numericCols.slice(0, 1)
          : []

    const selectParts = [
      `  ${quoteIdent(groupCol.name)},`,
      '  COUNT(*) AS record_count',
    ]

    let orderAlias = null
    const metricBadges = []

    targetMetrics.forEach((metric) => {
      const expr = numericExpr(metric.name)
      const aggs = detectAggregationsForMetric(lower, metric)

      aggs.forEach((agg) => {
        if (agg === 'AVG') {
          const alias = `avg_${metric.name}`
          selectParts.push(`  ROUND(AVG(${expr}), 2) AS ${alias}`)
          if (!orderAlias) orderAlias = alias
          metricBadges.push(`AVG(${metric.name})`)
        } else if (agg === 'MIN') {
          const alias = `min_${metric.name}`
          selectParts.push(`  MIN(${expr}) AS ${alias}`)
          if (!orderAlias) orderAlias = alias
          metricBadges.push(`MIN(${metric.name})`)
        } else if (agg === 'MAX') {
          const alias = `max_${metric.name}`
          selectParts.push(`  MAX(${expr}) AS ${alias}`)
          if (!orderAlias) orderAlias = alias
          metricBadges.push(`MAX(${metric.name})`)
        } else {
          const alias = `total_${metric.name}`
          selectParts.push(`  ROUND(SUM(${expr}), 2) AS ${alias}`)
          if (!orderAlias) orderAlias = alias
          metricBadges.push(`SUM(${metric.name})`)
        }
      })
    })

    if (!orderAlias) orderAlias = 'record_count'

    const sortDir = wantsMin && !wantsMax && !wantsSum && !wantsAvg ? 'ASC' : 'DESC'
    const limitSql = limit ? `\nLIMIT ${limit}` : ''

    const pills = [
      { label: 'Mode', value: 'Group Summary' },
      { label: 'Group By', value: groupCol.name },
      ...(metricBadges.length > 0 ? [{ label: 'Metrics', value: metricBadges.join(', ') }] : []),
      ...filterBadges.map((f) => ({ label: 'Filter', value: f })),
      ...(limit ? [{ label: 'Limit', value: String(limit) }] : []),
    ]

    return {
      sql: [
        'SELECT',
        selectParts.join(',\n'),
        `FROM ${table}${whereSql}`,
        `GROUP BY ${quoteIdent(groupCol.name)}`,
        `ORDER BY ${orderAlias} ${sortDir}${limitSql};`,
      ].join('\n'),
      explanation: `Groups records by ${groupCol.name} and calculates ${
        metricBadges.length > 0 ? metricBadges.join(' & ') : 'record counts'
      }.`,
      pills,
      isFallback: false,
    }
  }

  // 5. Overall single-row aggregation ("total price", "average quantity", "min and max price")
  if ((wantsSum || wantsAvg || wantsMin || wantsMax) && (mentionedNumeric.length > 0 || numericCols.length > 0)) {
    const metricsToSummarize =
      mentionedNumeric.length > 0 ? mentionedNumeric : numericCols.slice(0, 1)

    const parts = ['  COUNT(*) AS matching_records']
    const metricBadges = []

    metricsToSummarize.forEach((metric) => {
      const expr = numericExpr(metric.name)
      const aggs = detectAggregationsForMetric(lower, metric)

      aggs.forEach((agg) => {
        if (agg === 'AVG') {
          parts.push(`  ROUND(AVG(${expr}), 2) AS avg_${metric.name}`)
          metricBadges.push(`AVG(${metric.name})`)
        } else if (agg === 'MIN') {
          parts.push(`  MIN(${expr}) AS min_${metric.name}`)
          metricBadges.push(`MIN(${metric.name})`)
        } else if (agg === 'MAX') {
          parts.push(`  MAX(${expr}) AS max_${metric.name}`)
          metricBadges.push(`MAX(${metric.name})`)
        } else {
          parts.push(`  ROUND(SUM(${expr}), 2) AS total_${metric.name}`)
          metricBadges.push(`SUM(${metric.name})`)
        }
      })
    })

    return {
      sql: `SELECT\n${parts.join(',\n')}\nFROM ${table}${whereSql};`,
      explanation: `Calculates ${metricBadges.join(', ')}${whereClauses.length ? ' for matching records' : ''}.`,
      pills: [
        { label: 'Mode', value: 'Summary Metric' },
        { label: 'Metrics', value: metricBadges.join(', ') },
        ...filterBadges.map((f) => ({ label: 'Filter', value: f })),
      ],
      isFallback: false,
    }
  }

  if (wantsCount && whereClauses.length === 0 && mentionedCols.length === 0) {
    return {
      sql: `SELECT COUNT(*) AS total_records\nFROM ${table};`,
      explanation: 'Counts the total number of records in the dataset.',
      pills: [{ label: 'Mode', value: 'Row Count' }],
      isFallback: false,
    }
  }

  if (wantsCount && whereClauses.length > 0) {
    return {
      sql: `SELECT COUNT(*) AS matching_records\nFROM ${table}${whereSql};`,
      explanation: 'Counts how many records match your filter conditions.',
      pills: [
        { label: 'Mode', value: 'Filtered Count' },
        ...filterBadges.map((f) => ({ label: 'Filter', value: f })),
      ],
      isFallback: false,
    }
  }

  // 6. Standard SELECT with optional sorting, filtering, explicit column projection, and limit
  const sortCol = mentionedNumeric[0] || mentionedCols[0] || numericCols[0]
  const wantsSort =
    /\b(sort|order|top|bottom|highest|lowest|cheapest|most expensive|largest|smallest)\b/.test(lower)

  let orderBySql = ''
  let sortBadge = null
  if (wantsSort && sortCol) {
    const direction = /\b(bottom|lowest|cheapest|smallest|asc|ascending)\b/.test(lower)
      ? 'ASC'
      : 'DESC'
    const sortExpr =
      sortCol.type === 'numeric' ? numericExpr(sortCol.name) : quoteIdent(sortCol.name)
    orderBySql = `\nORDER BY ${sortExpr} ${direction}`
    sortBadge = `${sortCol.name} ${direction}`
  }

  const wantsExplicitProjection =
    /\b(only|just|select|columns?)\b/.test(lower) &&
    mentionedCols.length > 0 &&
    !wantsSort

  const selectColumns = wantsExplicitProjection
    ? mentionedCols.map((c) => quoteIdent(c.name)).join(', ')
    : '*'

  const finalLimit = limit || 25
  const hasMatchedIntent =
    mentionedCols.length > 0 || whereClauses.length > 0 || wantsSort || Boolean(limit)

  const pills = [
    { label: 'Mode', value: wantsSort ? 'Ranked Records' : whereClauses.length > 0 ? 'Filtered Rows' : 'Browse Rows' },
    ...filterBadges.map((f) => ({ label: 'Filter', value: f })),
    ...(sortBadge ? [{ label: 'Sort', value: sortBadge }] : []),
    { label: 'Limit', value: String(finalLimit) },
  ]

  return {
    sql: `SELECT ${selectColumns}\nFROM ${table}${whereSql}${orderBySql}\nLIMIT ${finalLimit};`,
    explanation: hasMatchedIntent
      ? `Retrieves ${selectColumns === '*' ? 'matching records' : selectColumns}${whereClauses.length ? ' matching your filters' : ''}${sortBadge ? ` sorted by ${sortBadge}` : ''}.`
      : `Could not match specific column names in your prompt, so a default preview query was generated. Click any column badge above or open Prompt Help for examples.`,
    pills,
    isFallback: !hasMatchedIntent,
  }
}