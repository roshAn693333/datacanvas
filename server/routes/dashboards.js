const express = require('express')
const Database = require('better-sqlite3')
const { performance } = require('perf_hooks')
const db = require('../config/database')
const authenticateToken = require('../middleware/auth')

const router = express.Router()

// Ensure dashboard_widgets table exists
db.exec(`
  CREATE TABLE IF NOT EXISTS dashboard_widgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    dataset_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    query TEXT NOT NULL,
    widget_type TEXT NOT NULL DEFAULT 'table',
    x_key TEXT,
    y_key TEXT,
    value_prefix TEXT DEFAULT '',
    value_suffix TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

router.use(authenticateToken)

const ALLOWED_WIDGET_TYPES = new Set([
  'kpi',
  'bar',
  'line',
  'area',
  'pie',
  'table',
])

function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, '""')}"`
}

function loadDatasetIntoMemoryDb(targetDb, dataset) {
  const sourceTable = quoteIdentifier(dataset.table_name)
  const columns = db.prepare(`PRAGMA table_info(${sourceTable})`).all()

  if (columns.length === 0) return

  const sourceRows = db.prepare(`SELECT * FROM ${sourceTable}`).all()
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
    const insertMany = targetDb.transaction((rows) => {
      for (const row of rows) {
        insert.run(...columnNames.map((name) => row[name]))
      }
    })
    insertMany(sourceRows)
  }
}

function executeWidgetSql(userDatasets, primaryDatasetId, cleanQuery) {
  let queryDb

  try {
    const primaryDataset = userDatasets.find(
      (item) => item.id === Number(primaryDatasetId)
    )

    if (!primaryDataset) {
      return {
        error: 'Source dataset no longer exists.',
        rows: [],
        columns: [],
        executionTimeMs: 0,
      }
    }

    const datasetsToLoad = userDatasets.filter(
      (item) =>
        item.id === primaryDataset.id || cleanQuery.includes(item.table_name)
    )

    queryDb = new Database(':memory:')
    for (const item of datasetsToLoad) {
      loadDatasetIntoMemoryDb(queryDb, item)
    }

    const statement = queryDb.prepare(cleanQuery)
    if (!statement.reader) {
      return {
        error: 'Only read-only SELECT queries are allowed.',
        rows: [],
        columns: [],
        executionTimeMs: 0,
      }
    }

    const start = performance.now()
    const rows = statement.all()
    const executionTimeMs = Number((performance.now() - start).toFixed(2))
    const columns = rows.length > 0 ? Object.keys(rows[0]) : []

    return {
      error: null,
      rows,
      columns,
      executionTimeMs,
    }
  } catch (error) {
    return {
      error: error.message || 'SQL execution failed.',
      rows: [],
      columns: [],
      executionTimeMs: 0,
    }
  } finally {
    if (queryDb && queryDb.open) {
      queryDb.close()
    }
  }
}

// Get all pinned dashboard widgets and evaluate their live SQL results
router.get('/widgets', (req, res) => {
  try {
    const widgets = db
      .prepare(`
        SELECT
          dashboard_widgets.*,
          datasets.name AS dataset_name
        FROM dashboard_widgets
        LEFT JOIN datasets
          ON dashboard_widgets.dataset_id = datasets.id
        WHERE dashboard_widgets.user_id = ?
        ORDER BY dashboard_widgets.created_at DESC, dashboard_widgets.id DESC
      `)
      .all(req.user.id)

    const userDatasets = db
      .prepare(`SELECT * FROM datasets WHERE user_id = ?`)
      .all(req.user.id)

    const evaluatedWidgets = widgets.map((widget) => {
      const execution = executeWidgetSql(
        userDatasets,
        widget.dataset_id,
        widget.query
      )

      return {
        ...widget,
        dataset_name: widget.dataset_name || 'Deleted Dataset',
        rows: execution.rows,
        columns: execution.columns,
        executionTimeMs: execution.executionTimeMs,
        error: execution.error,
        refreshedAt: new Date().toISOString(),
      }
    })

    res.json({
      success: true,
      widgets: evaluatedWidgets,
    })
  } catch (error) {
    console.error('Fetch dashboard widgets error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to load dashboard widgets.',
    })
  }
})

// Pin a new SQL query widget to the Overview dashboard
router.post('/widgets', (req, res) => {
  try {
    const {
      title,
      datasetId,
      query,
      widgetType = 'table',
      xKey = '',
      yKey = '',
      valuePrefix = '',
      valueSuffix = '',
    } = req.body

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      !Number.isInteger(Number(datasetId)) ||
      Number(datasetId) <= 0 ||
      typeof query !== 'string' ||
      !query.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Title, dataset ID, and SQL query are required.',
      })
    }

    const normalizedType = ALLOWED_WIDGET_TYPES.has(widgetType)
      ? widgetType
      : 'table'

    const userDatasets = db
      .prepare(`SELECT * FROM datasets WHERE user_id = ?`)
      .all(req.user.id)

    const targetDataset = userDatasets.find(
      (item) => item.id === Number(datasetId)
    )

    if (!targetDataset) {
      return res.status(404).json({
        success: false,
        message: 'Selected dataset was not found.',
      })
    }

    // Verify query executes cleanly before saving
    const check = executeWidgetSql(userDatasets, Number(datasetId), query.trim())
    if (check.error) {
      return res.status(400).json({
        success: false,
        message: `Cannot pin query: ${check.error}`,
      })
    }

    const insertResult = db
      .prepare(`
        INSERT INTO dashboard_widgets (
          user_id,
          dataset_id,
          title,
          query,
          widget_type,
          x_key,
          y_key,
          value_prefix,
          value_suffix
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        req.user.id,
        Number(datasetId),
        title.trim(),
        query.trim(),
        normalizedType,
        String(xKey || '').trim(),
        String(yKey || '').trim(),
        String(valuePrefix || '').slice(0, 12),
        String(valueSuffix || '').slice(0, 12)
      )

    res.status(201).json({
      success: true,
      message: 'Pinned to Overview Dashboard!',
      widgetId: Number(insertResult.lastInsertRowid),
    })
  } catch (error) {
    console.error('Create dashboard widget error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to pin widget to dashboard.',
    })
  }
})

// Update widget display settings (e.g., switch between bar/line/area/pie/table/kpi)
router.patch('/widgets/:id', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid widget ID.',
      })
    }

    const existing = db
      .prepare(`SELECT * FROM dashboard_widgets WHERE id = ? AND user_id = ?`)
      .get(id, req.user.id)

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Widget not found.',
      })
    }

    const nextType = ALLOWED_WIDGET_TYPES.has(req.body.widgetType)
      ? req.body.widgetType
      : existing.widget_type

    const nextTitle =
      typeof req.body.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : existing.title

    db.prepare(`
      UPDATE dashboard_widgets
      SET widget_type = ?, title = ?
      WHERE id = ? AND user_id = ?
    `).run(nextType, nextTitle, id, req.user.id)

    res.json({
      success: true,
      message: 'Widget updated.',
    })
  } catch (error) {
    console.error('Update dashboard widget error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to update widget.',
    })
  }
})

// Delete a pinned dashboard widget
router.delete('/widgets/:id', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid widget ID.',
      })
    }

    const result = db
      .prepare(`DELETE FROM dashboard_widgets WHERE id = ? AND user_id = ?`)
      .run(id, req.user.id)

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: 'Widget not found.',
      })
    }

    res.json({
      success: true,
      message: 'Widget removed from dashboard.',
    })
  } catch (error) {
    console.error('Delete dashboard widget error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to remove widget.',
    })
  }
})

module.exports = router