function quoteIdent(identifier) {
  return `"${String(identifier ?? '').replace(/"/g, '""')}"`
}

function sanitizePrefix(datasetName, fallback = 'table') {
  const cleaned = String(datasetName || '')
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

  return cleaned || fallback
}

function singularize(word) {
  const lower = String(word || '').toLowerCase()
  if (lower.endsWith('ies') && lower.length > 4) {
    return `${lower.slice(0, -3)}y`
  }
  if (lower.endsWith('s') && lower.length > 2 && !lower.endsWith('ss')) {
    return lower.slice(0, -1)
  }
  return lower
}

export function findBestJoinKeys(
  leftSchema = [],
  rightSchema = [],
  leftDatasetName = '',
  rightDatasetName = ''
) {
  if (leftSchema.length === 0 || rightSchema.length === 0) {
    return { leftKey: '', rightKey: '', isAutoMatched: false }
  }

  // 1. Exact case-insensitive column name match (prefer *_id or id columns first)
  const exactMatches = []
  leftSchema.forEach((lCol) => {
    const match = rightSchema.find(
      (rCol) => rCol.name.toLowerCase() === lCol.name.toLowerCase()
    )
    if (match) {
      const isIdLike =
        lCol.name.toLowerCase() === 'id' ||
        lCol.name.toLowerCase().endsWith('_id') ||
        lCol.type === 'identifier'
      exactMatches.push({
        leftKey: lCol.name,
        rightKey: match.name,
        priority: isIdLike ? 1 : 2,
      })
    }
  })

  if (exactMatches.length > 0) {
    exactMatches.sort((a, b) => a.priority - b.priority)
    return {
      leftKey: exactMatches[0].leftKey,
      rightKey: exactMatches[0].rightKey,
      isAutoMatched: true,
    }
  }

  // 2. Foreign-key pattern: e.g., left has "customer_id" and right dataset "customers.csv" has "id"
  const rightSingular = singularize(sanitizePrefix(rightDatasetName, ''))
  const leftSingular = singularize(sanitizePrefix(leftDatasetName, ''))

  if (rightSingular) {
    const fkOnLeft = leftSchema.find(
      (c) => c.name.toLowerCase() === `${rightSingular}_id`
    )
    const pkOnRight = rightSchema.find((c) => c.name.toLowerCase() === 'id')
    if (fkOnLeft && pkOnRight) {
      return {
        leftKey: fkOnLeft.name,
        rightKey: pkOnRight.name,
        isAutoMatched: true,
      }
    }
  }

  if (leftSingular) {
    const pkOnLeft = leftSchema.find((c) => c.name.toLowerCase() === 'id')
    const fkOnRight = rightSchema.find(
      (c) => c.name.toLowerCase() === `${leftSingular}_id`
    )
    if (pkOnLeft && fkOnRight) {
      return {
        leftKey: pkOnLeft.name,
        rightKey: fkOnRight.name,
        isAutoMatched: true,
      }
    }
  }

  // 3. Fallback to first identifier or first column of each dataset
  const defaultLeft =
    leftSchema.find((c) => c.type === 'identifier') || leftSchema[0]
  const defaultRight =
    rightSchema.find((c) => c.type === 'identifier') || rightSchema[0]

  return {
    leftKey: defaultLeft?.name || '',
    rightKey: defaultRight?.name || '',
    isAutoMatched: false,
  }
}

const ALLOWED_JOIN_TYPES = new Set([
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'FULL OUTER JOIN',
  'CROSS JOIN',
])

export function buildJoinSql({
  leftDataset,
  rightDataset,
  leftSchema = [],
  rightSchema = [],
  leftKey,
  rightKey,
  joinType = 'INNER JOIN',
  limit = 50,
}) {
  if (!leftDataset || !rightDataset) {
    return ''
  }

  const normalizedJoin = ALLOWED_JOIN_TYPES.has(joinType)
    ? joinType
    : 'INNER JOIN'

  const isCrossJoin = normalizedJoin === 'CROSS JOIN'

  if (!isCrossJoin && (!leftKey || !rightKey)) {
    return ''
  }

  const leftPrefix = sanitizePrefix(leftDataset.name, 'left_table')
  let rightPrefix = sanitizePrefix(rightDataset.name, 'right_table')
  if (rightPrefix === leftPrefix) {
    rightPrefix = `${rightPrefix}_2`
  }

  const leftLowerSet = new Set(leftSchema.map((c) => c.name.toLowerCase()))
  const rightLowerSet = new Set(rightSchema.map((c) => c.name.toLowerCase()))
  const sameJoinKeyName =
    !isCrossJoin && leftKey.toLowerCase() === rightKey.toLowerCase()

  const selectLines = []

  // Select columns from Left Table (alias collisions; coalesce shared join key for RIGHT / FULL OUTER)
  leftSchema.forEach((col) => {
    const lower = col.name.toLowerCase()
    if (sameJoinKeyName && lower === leftKey.toLowerCase()) {
      if (normalizedJoin === 'RIGHT JOIN' || normalizedJoin === 'FULL OUTER JOIN') {
        selectLines.push(
          `  COALESCE(t1.${quoteIdent(leftKey)}, t2.${quoteIdent(rightKey)}) AS ${quoteIdent(col.name)}`
        )
      } else {
        selectLines.push(`  t1.${quoteIdent(col.name)}`)
      }
      return
    }

    const hasCollision = rightLowerSet.has(lower)
    if (hasCollision) {
      selectLines.push(
        `  t1.${quoteIdent(col.name)} AS ${quoteIdent(`${leftPrefix}_${col.name}`)}`
      )
    } else {
      selectLines.push(`  t1.${quoteIdent(col.name)}`)
    }
  })

  // Select columns from Right Table (skip duplicate join key when already selected above)
  rightSchema.forEach((col) => {
    const lower = col.name.toLowerCase()
    if (sameJoinKeyName && lower === rightKey.toLowerCase()) {
      return
    }

    const hasCollision = leftLowerSet.has(lower)
    if (hasCollision) {
      selectLines.push(
        `  t2.${quoteIdent(col.name)} AS ${quoteIdent(`${rightPrefix}_${col.name}`)}`
      )
    } else {
      selectLines.push(`  t2.${quoteIdent(col.name)}`)
    }
  })

  const columnsClause =
    selectLines.length > 0 ? selectLines.join(',\n') : '  t1.*,\n  t2.*'

  if (isCrossJoin) {
    return [
      'SELECT',
      columnsClause,
      `FROM ${quoteIdent(leftDataset.table_name)} AS t1`,
      `CROSS JOIN ${quoteIdent(rightDataset.table_name)} AS t2`,
      `LIMIT ${limit};`,
    ].join('\n')
  }

  return [
    'SELECT',
    columnsClause,
    `FROM ${quoteIdent(leftDataset.table_name)} AS t1`,
    `${normalizedJoin} ${quoteIdent(rightDataset.table_name)} AS t2`,
    `  ON TRIM(t1.${quoteIdent(leftKey)}) = TRIM(t2.${quoteIdent(rightKey)})`,
    `LIMIT ${limit};`,
  ].join('\n')
}