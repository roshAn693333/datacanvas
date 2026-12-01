const express = require('express')
const Database = require('better-sqlite3')
const { performance } = require('perf_hooks')
const db = require('../config/database')
const authenticateToken = require('../middleware/auth')

const router = express.Router()

// Require authentication for every query endpoint
router.use(authenticateToken)

// Safely quote SQLite identifiers
function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, '""')}"`
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Translate raw SQLite EXPLAIN QUERY PLAN rows into readable steps & tips
function buildQueryPlanReport({
  queryDb,
  cleanQuery,
  loadedDatasets,
  primaryDataset,
  returnedRowCount,
  executionTimeMs,
}) {
  let rawPlanRows = []

  try {
    rawPlanRows = queryDb.prepare(`EXPLAIN QUERY PLAN ${cleanQuery}`).all()
  } catch {
    rawPlanRows = []
  }

  const datasetByTable = new Map(
    loadedDatasets.map((item) => [item.dataset.table_name, item])
  )

  const totalSourceRows = loadedDatasets.reduce(
    (sum, item) => sum + item.rowCount,
    0
  )

  let scanCount = 0
  let indexSearchCount = 0
  let hasAutoCoveringIndex = false
  let hasTempSort = false
  let hasTempGroup = false
  let hasSubquery = false

  const steps = rawPlanRows.map((row) => {
    const rawDetail = String(row.detail || '')
    let friendlyDetail = rawDetail
    let matchedDatasetItem = null

    for (const [tableName, item] of datasetByTable.entries()) {
      const tableRegex = new RegExp(escapeRegex(tableName), 'g')
      if (tableRegex.test(friendlyDetail)) {
        matchedDatasetItem = item
        friendlyDetail = friendlyDetail.replace(
          tableRegex,
          `"${item.dataset.name}" (${tableName})`
        )
      }
    }

    const targetLabel = matchedDatasetItem
      ? `"${matchedDatasetItem.dataset.name}"`
      : `"${primaryDataset.name}"`
    const targetRowCount = matchedDatasetItem
      ? matchedDatasetItem.rowCount
      : totalSourceRows

    let stepType = 'operation'
    let summary = friendlyDetail

    if (/^SCAN\b/i.test(rawDetail)) {
      scanCount += 1
      stepType = 'scan'
      summary = `Full table scan across ${targetLabel} (${targetRowCount.toLocaleString()} rows)`
    } else if (/^SEARCH\b/i.test(rawDetail)) {
      indexSearchCount += 1
      stepType = 'index'
      if (/AUTOMATIC COVERING INDEX/i.test(rawDetail)) {
        hasAutoCoveringIndex = true
        summary = `Indexed join lookup on ${targetLabel} using an automatic temporary index`
      } else {
        summary = `Targeted search on ${targetLabel} using an index or row lookup`
      }
    } else if (/USE TEMP B-TREE FOR GROUP BY/i.test(rawDetail)) {
      hasTempGroup = true
      stepType = 'group'
      summary = 'Built an in-memory temporary B-tree to group matching rows'
    } else if (/USE TEMP B-TREE FOR ORDER BY/i.test(rawDetail)) {
      hasTempSort = true
      stepType = 'sort'
      summary = 'Built an in-memory temporary B-tree to sort the output rows'
    } else if (/USE TEMP B-TREE FOR DISTINCT/i.test(rawDetail)) {
      hasTempGroup = true
      stepType = 'distinct'
      summary = 'Built an in-memory temporary B-tree to remove duplicate values'
    } else if (/CO-ROUTINE|SUBQUERY|MATERIALIZE/i.test(rawDetail)) {
      hasSubquery = true
      stepType = 'subquery'
      summary = 'Materialized a subquery or CTE intermediate result'
    } else if (/COMPOUND SUBQUERIES/i.test(rawDetail)) {
      hasSubquery = true
      stepType = 'compound'
      summary = 'Combined multiple SELECT queries (UNION / INTERSECT / EXCEPT)'
    }

    return {
      id: row.id,
      parent: row.parent,
      type: stepType,
      summary,
      rawDetail: friendlyDetail,
    }
  })

  const isJoinQuery =
    loadedDatasets.length > 1 ||
    /\bJOIN\b/i.test(cleanQuery) ||
    scanCount + indexSearchCount > 1

  let strategy = 'Direct Query'
  if (isJoinQuery && hasTempGroup) {
    strategy = 'Grouped Multi-Table Join'
  } else if (isJoinQuery) {
    strategy = 'Multi-Table Join'
  } else if (hasTempGroup && hasTempSort) {
    strategy = 'Grouped & Sorted Aggregation'
  } else if (hasTempGroup) {
    strategy = 'Grouped Aggregation'
  } else if (hasTempSort) {
    strategy = 'Sorted Table Scan'
  } else if (indexSearchCount > 0) {
    strategy = 'Indexed Search'
  } else if (hasSubquery) {
    strategy = 'Subquery / CTE Plan'
  } else if (scanCount > 0) {
    strategy = /\bWHERE\b/i.test(cleanQuery)
      ? 'Filtered Table Scan'
      : 'Full Table Scan'
  }

  const insights = []
  const hasLimit = /\bLIMIT\b/i.test(cleanQuery)
  const hasWhere = /\bWHERE\b/i.test(cleanQuery)

  if (isJoinQuery) {
    const joinedNames = loadedDatasets
      .map((item) => `"${item.dataset.name}"`)
      .join(' + ')
    insights.push(
      hasAutoCoveringIndex
        ? `SQLite joined ${joinedNames} in ${executionTimeMs} ms by building an automatic covering index on the join key.`
        : `SQLite joined ${joinedNames} across ${totalSourceRows.toLocaleString()} combined source rows, returning ${returnedRowCount.toLocaleString()} matched rows.`
    )
  } else if (scanCount > 0 && !hasWhere && !hasTempSort && !hasTempGroup && hasLimit) {
    insights.push(
      `Early-exit optimization: SQLite stops scanning "${primaryDataset.name}" as soon as ${returnedRowCount.toLocaleString()} rows are collected.`
    )
  } else if (scanCount > 0 && !hasWhere) {
    insights.push(
      `SQLite read all ${totalSourceRows.toLocaleString()} rows from "${primaryDataset.name}". Adding a WHERE filter narrows down scanned data on large files.`
    )
  } else if (scanCount > 0 && hasWhere) {
    insights.push(
      `SQLite scanned "${primaryDataset.name}" and filtered ${totalSourceRows.toLocaleString()} rows down to ${returnedRowCount.toLocaleString()} matching records.`
    )
  }

  if (hasTempGroup) {
    insights.push(
      'GROUP BY created a temporary B-tree in memory to aggregate categories.'
    )
  }

  if (hasTempSort) {
    insights.push(
      'ORDER BY sorted the result set in memory using a temporary B-tree. In production databases, indexing the sort column avoids this step.'
    )
  }

  if (insights.length === 0) {
    insights.push(
      `Completed in ${executionTimeMs} ms, returning ${returnedRowCount.toLocaleString()} of ${totalSourceRows.toLocaleString()} total rows.`
    )
  }

  return {
    executionTimeMs,
    strategy,
    sourceRowCount: totalSourceRows,
    returnedRowCount,
    steps,
    insights,
  }
}

// Copy a user-owned dataset table from main SQLite DB into isolated :memory: queryDb
function loadDatasetIntoMemoryDb(targetDb, dataset) {
  const sourceTable = quoteIdentifier(dataset.table_name)

  const columns = db.prepare(`
    PRAGMA table_info(${sourceTable})
  `).all()

  if (columns.length === 0) {
    return 0
  }

  const sourceRows = db.prepare(`
    SELECT * FROM ${sourceTable}
  `).all()

  const columnDefinitions = columns
    .map((column) => `${quoteIdentifier(column.name)} TEXT`)
    .join(', ')

  targetDb.exec(`
    CREATE TABLE ${sourceTable} (
      ${columnDefinitions}
    )
  `)

  if (sourceRows.length > 0) {
    const columnNames = columns.map((column) => column.name)

    const insertSQL = `
      INSERT INTO ${sourceTable}
      (${columnNames.map(quoteIdentifier).join(', ')})
      VALUES (${columnNames.map(() => '?').join(', ')})
    `

    const insert = targetDb.prepare(insertSQL)

    const insertRows = targetDb.transaction((rows) => {
      for (const row of rows) {
        insert.run(...columnNames.map((name) => row[name]))
      }
    })

    insertRows(sourceRows)
  }

  return sourceRows.length
}

// Execute a query against one or more isolated user-owned datasets (supports JOINs)
router.post('/execute', (req, res) => {
  let queryDb

  try {
    const { datasetId, datasetIds, query } = req.body

    if (
      !Number.isInteger(Number(datasetId)) ||
      Number(datasetId) <= 0 ||
      typeof query !== 'string' ||
      !query.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid dataset ID and SQL query are required.',
      })
    }

    const cleanQuery = query.trim().replace(/;\s*$/, '')

    const userDatasets = db.prepare(`
      SELECT *
      FROM datasets
      WHERE user_id = ?
    `).all(req.user.id)

    const primaryDataset = userDatasets.find(
      (item) => item.id === Number(datasetId)
    )

    if (!primaryDataset) {
      return res.status(404).json({
        success: false,
        message: 'Dataset not found.',
      })
    }

    const explicitIdSet = new Set([primaryDataset.id])
    if (Array.isArray(datasetIds)) {
      datasetIds.forEach((id) => {
        const num = Number(id)
        if (Number.isInteger(num) && num > 0) {
          explicitIdSet.add(num)
        }
      })
    }

    const datasetsToLoad = userDatasets.filter(
      (item) =>
        explicitIdSet.has(item.id) || cleanQuery.includes(item.table_name)
    )

    queryDb = new Database(':memory:')

    const loadedDatasets = []
    for (const item of datasetsToLoad) {
      const rowCount = loadDatasetIntoMemoryDb(queryDb, item)
      if (item.id === primaryDataset.id && rowCount === 0) {
        const hasCols = db
          .prepare(`PRAGMA table_info(${quoteIdentifier(item.table_name)})`)
          .all()
        if (hasCols.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Dataset table is empty or unavailable.',
          })
        }
      }
      loadedDatasets.push({ dataset: item, rowCount })
    }

    const statement = queryDb.prepare(cleanQuery)

    if (!statement.reader) {
      return res.status(403).json({
        success: false,
        message: 'Only read-only SQL queries are allowed.',
      })
    }

    const startTime = performance.now()
    const results = statement.all()
    const executionTimeMs = Number((performance.now() - startTime).toFixed(2))

    const queryPlan = buildQueryPlanReport({
      queryDb,
      cleanQuery,
      loadedDatasets,
      primaryDataset,
      returnedRowCount: results.length,
      executionTimeMs,
    })

    db.prepare(`
      INSERT INTO query_history (dataset_id, query, user_id)
      VALUES (?, ?, ?)
    `).run(primaryDataset.id, cleanQuery, req.user.id)

    res.json({
      success: true,
      message: 'Query executed successfully!',
      results,
      rowCount: results.length,
      datasetId: primaryDataset.id,
      queryPlan,
    })
  } catch (error) {
    console.error('SQL execution error:', error)

    res.status(400).json({
      success: false,
      message: 'SQL execution failed: ' + error.message,
    })
  } finally {
    if (queryDb && queryDb.open) {
      queryDb.close()
    }
  }
})

// Get only the authenticated user's query history
router.get('/history', (req, res) => {
  try {
    const history = db.prepare(`
      SELECT
        query_history.id,
        query_history.query,
        query_history.dataset_id,
        query_history.executed_at,
        datasets.name AS dataset_name
      FROM query_history
      JOIN datasets
        ON query_history.dataset_id = datasets.id
      WHERE query_history.user_id = ?
      ORDER BY query_history.executed_at DESC
    `).all(req.user.id)

    res.json({
      success: true,
      history,
    })
  } catch (error) {
    console.error('Query history error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to retrieve query history.',
    })
  }
})

// Delete a single query history entry owned by the authenticated user
router.delete('/history/:id', (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query history ID.',
      })
    }

    const result = db.prepare(`
      DELETE FROM query_history
      WHERE id = ? AND user_id = ?
    `).run(id, req.user.id)

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: 'Query history item not found.',
      })
    }

    res.json({
      success: true,
      deletedId: id,
      message: 'Query history item deleted successfully!',
    })
  } catch (error) {
    console.error('Delete query history error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to delete query history item.',
    })
  }
})

// Clear all query history entries owned by the authenticated user
router.delete('/history', (req, res) => {
  try {
    const result = db.prepare(`
      DELETE FROM query_history
      WHERE user_id = ?
    `).run(req.user.id)

    res.json({
      success: true,
      deletedCount: Number(result.changes || 0),
      message: 'Cleared all query history successfully!',
    })
  } catch (error) {
    console.error('Clear query history error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to clear query history.',
    })
  }
})

// Save a SQL query for the authenticated user
router.post('/saved', (req, res) => {
  try {
    const { name, datasetId, query } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Number.isInteger(Number(datasetId)) ||
      Number(datasetId) <= 0 ||
      typeof query !== 'string' ||
      !query.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid name, dataset ID, and SQL query are required.',
      })
    }

    const dataset = db.prepare(`
      SELECT id
      FROM datasets
      WHERE id = ? AND user_id = ?
    `).get(Number(datasetId), req.user.id)

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: 'Dataset not found.',
      })
    }

    const result = db.prepare(`
      INSERT INTO saved_queries (
        name,
        dataset_id,
        query,
        user_id
      )
      VALUES (?, ?, ?, ?)
    `).run(
      name.trim(),
      Number(datasetId),
      query.trim(),
      req.user.id
    )

    res.status(201).json({
      success: true,
      message: 'Query saved successfully!',
      savedQueryId: Number(result.lastInsertRowid),
    })
  } catch (error) {
    console.error('Save query error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to save query.',
    })
  }
})

// Get only the authenticated user's saved queries
router.get('/saved', (req, res) => {
  try {
    const savedQueries = db.prepare(`
      SELECT
        saved_queries.id,
        saved_queries.name,
        saved_queries.query,
        saved_queries.dataset_id,
        saved_queries.created_at,
        datasets.name AS dataset_name
      FROM saved_queries
      JOIN datasets
        ON saved_queries.dataset_id = datasets.id
      WHERE saved_queries.user_id = ?
      ORDER BY saved_queries.created_at DESC
    `).all(req.user.id)

    res.json({
      success: true,
      savedQueries,
    })
  } catch (error) {
    console.error('Get saved queries error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to retrieve saved queries.',
    })
  }
})

// Delete only the authenticated user's saved query
router.delete('/saved/:id', (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid saved query ID.',
      })
    }

    const result = db.prepare(`
      DELETE FROM saved_queries
      WHERE id = ? AND user_id = ?
    `).run(id, req.user.id)

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: 'Saved query not found.',
      })
    }

    res.json({
      success: true,
      message: 'Saved query deleted successfully!',
    })
  } catch (error) {
    console.error('Delete saved query error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to delete saved query.',
    })
  }
})

module.exports = router