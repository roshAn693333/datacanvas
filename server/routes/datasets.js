const express = require('express')
const multer = require('multer')
const Papa = require('papaparse')
const ExcelJS = require('exceljs')
const db = require('../config/database')
const crypto = require('crypto')
const authenticateToken = require('../middleware/auth')

const router = express.Router()

// Ensure reproducible cleaning recipe history table exists
db.exec(`
  CREATE TABLE IF NOT EXISTS cleaning_recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dataset_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    target_column TEXT,
    params_json TEXT,
    summary TEXT NOT NULL,
    sql_preview TEXT,
    rows_before INTEGER DEFAULT 0,
    rows_after INTEGER DEFAULT 0,
    cells_affected INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

// Protect every dataset endpoint
router.use(authenticateToken)


// Store uploaded files temporarily in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (req, file, callback) => {
    const filename = file.originalname.toLowerCase()

    if (
      filename.endsWith('.csv') ||
      filename.endsWith('.json') ||
      filename.endsWith('.xlsx')
    ) {
      callback(null, true)
    } else {
      callback(
        new Error('Only CSV, JSON, and XLSX files are allowed.')
      )
    }
  },
})


// Safely quote SQLite identifiers
function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, '""')}"`
}


// Generate unique, safe column names
function createColumnNames(fields) {
  const used = new Set()

  return fields.map((field, index) => {
    let name = String(field)
      .trim()
      .replace(/[^a-zA-Z0-9_]/g, '_')

    if (!name) {
      name = `column_${index + 1}`
    }

    let uniqueName = name
    let counter = 1

    while (used.has(uniqueName.toLowerCase())) {
      uniqueName = `${name}_${counter++}`
    }

    used.add(uniqueName.toLowerCase())

    return uniqueName
  })
}


// Convert JSON values into text for SQLite
function convertValue(value) {
  if (value === undefined || value === null) {
    return ''
  }

  if (typeof value === 'object') {
    throw new Error(
      'Nested JSON objects and arrays are not supported yet.'
    )
  }

  return String(value)
}


// Convert Excel cell values into text
function convertExcelValue(value) {
  if (value === undefined || value === null) {
    return ''
  }

  if (value instanceof Date) {
    return value.toISOString()
  }

  // Handle Excel formula cells
  if (typeof value === 'object') {
    if (value.result !== undefined) {
      return convertExcelValue(value.result)
    }

    // Handle rich text cells
    if (Array.isArray(value.richText)) {
      return value.richText
        .map((item) => item.text || '')
        .join('')
    }

    // Handle hyperlink cells
    if (value.text !== undefined) {
      return String(value.text)
    }

    // Handle error cells
    if (value.error !== undefined) {
      return String(value.error)
    }

    throw new Error(
      'Unsupported Excel cell value. Please use simple cell values.'
    )
  }

  return String(value)
}


// Helpers for Smart Data Cleaning & Health Audits
function parseLooseNumber(value) {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  if (!trimmed) return null
  const cleaned = trimmed.replace(/^[$₹€£]\s*/, '').replace(/,/g, '').replace(/%$/, '').trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function hasCurrencyOrCommas(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return false
  if (!/[$₹€£,%]/.test(trimmed)) return false
  return parseLooseNumber(trimmed) !== null
}

function toTitleCase(text) {
  return String(text)
    .toLowerCase()
    .replace(/\b([a-z])/g, (char) => char.toUpperCase())
}

function getBackupTableName(tableName) {
  return `${tableName}_raw_backup`
}

function tableExists(tableName) {
  const row = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(tableName)
  return Boolean(row)
}

function ensureRawBackup(tableName) {
  const backupName = getBackupTableName(tableName)
  if (!tableExists(backupName)) {
    db.exec(`
      CREATE TABLE ${quoteIdentifier(backupName)} AS
      SELECT * FROM ${quoteIdentifier(tableName)}
    `)
  }
}

function auditDatasetHealth(dataset) {
  const quotedTable = quoteIdentifier(dataset.table_name)
  const columnMeta = db.prepare(`PRAGMA table_info(${quotedTable})`).all()
  const columnNames = columnMeta.map((c) => c.name)

  const rows = db.prepare(`SELECT * FROM ${quotedTable}`).all()
  const totalRows = rows.length
  const totalColumns = columnNames.length

  // Detect exact duplicate rows
  const seenSignatures = new Set()
  let duplicateRows = 0
  rows.forEach((row) => {
    const sig = JSON.stringify(columnNames.map((col) => String(row[col] ?? '').trim()))
    if (seenSignatures.has(sig)) {
      duplicateRows += 1
    } else {
      seenSignatures.add(sig)
    }
  })

  // Detect rows with at least one missing cell
  let rowsWithMissing = 0
  let totalMissingCells = 0
  let cellsWithWhitespace = 0
  let unformattedNumericCells = 0

  rows.forEach((row) => {
    let rowHasBlank = false
    columnNames.forEach((col) => {
      const raw = row[col] === null || row[col] === undefined ? '' : String(row[col])
      const trimmed = raw.trim()

      if (trimmed === '') {
        totalMissingCells += 1
        rowHasBlank = true
      } else {
        if (raw !== trimmed || /\s{2,}/.test(trimmed)) {
          cellsWithWhitespace += 1
        }
        if (hasCurrencyOrCommas(trimmed)) {
          unformattedNumericCells += 1
        }
      }
    })

    if (rowHasBlank) {
      rowsWithMissing += 1
    }
  })

  // Per-column breakdown
  const columns = columnNames.map((col) => {
    let missingCount = 0
    let whitespaceCount = 0
    let unformattedNumberCount = 0
    const nonEmptyValues = []

    rows.forEach((row) => {
      const raw = row[col] === null || row[col] === undefined ? '' : String(row[col])
      const trimmed = raw.trim()

      if (trimmed === '') {
        missingCount += 1
      } else {
        nonEmptyValues.push(trimmed)
        if (raw !== trimmed || /\s{2,}/.test(trimmed)) {
          whitespaceCount += 1
        }
        if (hasCurrencyOrCommas(trimmed)) {
          unformattedNumberCount += 1
        }
      }
    })

    const isId = /^id$/i.test(col) || /_id$/i.test(col)
    const isNumeric =
      !isId &&
      nonEmptyValues.length > 0 &&
      nonEmptyValues.every((v) => parseLooseNumber(v) !== null)

    const uniqueValues = [...new Set(nonEmptyValues)]

    return {
      name: col,
      inferredType: isId ? 'identifier' : isNumeric ? 'numeric' : 'text',
      missingCount,
      whitespaceCount,
      unformattedNumberCount,
      distinctCount: uniqueValues.length,
      sampleValues: uniqueValues.slice(0, 5),
    }
  })

  // Calculate overall Data Health Score (0 - 100)
  const totalCells = Math.max(1, totalRows * Math.max(1, totalColumns))
  const missingRatio = totalMissingCells / totalCells
  const duplicateRatio = totalRows > 0 ? duplicateRows / totalRows : 0
  const whitespaceRatio = cellsWithWhitespace / totalCells
  const unformattedRatio = unformattedNumericCells / totalCells

  const rawScore =
    100 -
    missingRatio * 45 -
    duplicateRatio * 30 -
    whitespaceRatio * 15 -
    unformattedRatio * 10

  const healthScore = totalRows === 0 ? 100 : Math.max(0, Math.min(100, Math.round(rawScore)))
  const issueCount =
    totalMissingCells +
    duplicateRows +
    cellsWithWhitespace +
    unformattedNumericCells
  const hasBackup = tableExists(getBackupTableName(dataset.table_name))

  const recipes = db
    .prepare(`
      SELECT id, action, target_column, params_json, summary, sql_preview, rows_before, rows_after, cells_affected, created_at
      FROM cleaning_recipes
      WHERE dataset_id = ? AND user_id = ?
      ORDER BY id ASC
    `)
    .all(dataset.id, dataset.user_id)

  const summary = {
    totalRows,
    totalColumns,
    duplicateRows,
    rowsWithMissing,
    totalMissingCells,
    cellsWithWhitespace,
    unformattedNumericCells,
  }

  return {
    dataset: {
      id: dataset.id,
      name: dataset.name,
      original_filename: dataset.original_filename,
      row_count: totalRows,
      column_count: totalColumns,
      healthScore,
      issueCount,
      hasBackup,
      healthSummary: summary,
    },
    hasBackup,
    healthScore,
    issueCount,
    summary,
    columns,
    previewRows: rows.slice(0, 8),
    recipes,
  }
}


// Upload CSV, JSON, or Excel and save records in SQLite
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a CSV, JSON, or XLSX file.',
      })
    }

    const originalName = req.file.originalname
    const lowercaseName = originalName.toLowerCase()

    const isJSON = lowercaseName.endsWith('.json')
    const isExcel = lowercaseName.endsWith('.xlsx')
    const isCSV = lowercaseName.endsWith('.csv')

    let fields = []
    let records = []
    let warnings = []

    // Parse JSON file
    if (isJSON) {
      let jsonData

      try {
        jsonData = JSON.parse(req.file.buffer.toString('utf8'))
      } catch {
        return res.status(400).json({
          success: false,
          message: 'Invalid JSON file. Please check its syntax.',
        })
      }

      if (
        !Array.isArray(jsonData) ||
        jsonData.length === 0 ||
        jsonData.some(
          (record) =>
            record === null ||
            typeof record !== 'object' ||
            Array.isArray(record)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: 'JSON must contain a non-empty array of objects.',
        })
      }

      fields = [
        ...new Set(
          jsonData.flatMap((record) => Object.keys(record))
        ),
      ]

      if (fields.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'JSON objects do not contain any columns.',
        })
      }

      records = jsonData.map((record) => {
        return fields.map((field) => convertValue(record[field]))
      })
    }

    // Parse CSV file
    else if (isCSV) {
      const csvText = req.file.buffer.toString('utf8')

      const parsed = Papa.parse(csvText, {
        header: true,
        skipEmptyLines: 'greedy',
      })

      fields = parsed.meta.fields || []
      warnings = parsed.errors || []

      if (fields.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'CSV file has no valid column headers.',
        })
      }

      if (warnings.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'CSV contains parsing errors.',
          errors: warnings,
        })
      }

      records = parsed.data.map((row) =>
        fields.map((field) => {
          const value = row[field]

          return value === undefined || value === null
            ? ''
            : String(value)
        })
      )
    }

    // Parse Excel XLSX file
    else if (isExcel) {
      const workbook = new ExcelJS.Workbook()

      await workbook.xlsx.load(req.file.buffer)

      const worksheet = workbook.worksheets[0]

      if (!worksheet) {
        return res.status(400).json({
          success: false,
          message: 'Excel workbook does not contain a worksheet.',
        })
      }

      if (worksheet.rowCount < 2) {
        return res.status(400).json({
          success: false,
          message: 'Excel file must contain headers and at least one data row.',
        })
      }

      const headerRow = worksheet.getRow(1)

      fields = headerRow.values
        .slice(1)
        .map((value) => {
          if (value === null || value === undefined) {
            return ''
          }

          return convertExcelValue(value).trim()
        })

      while (fields.length > 0 && !fields[fields.length - 1]) {
        fields.pop()
      }

      if (fields.length === 0 || fields.every((field) => !field)) {
        return res.status(400).json({
          success: false,
          message: 'Excel file must contain valid column headers in the first row.',
        })
      }

      for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
        const row = worksheet.getRow(rowNumber)

        const values = fields.map((field, index) => {
          const cellValue = row.getCell(index + 1).value
          return convertExcelValue(cellValue)
        })

        if (values.every((value) => value === '')) {
          continue
        }

        records.push(values)
      }

      if (records.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Excel file does not contain any data rows.',
        })
      }
    }

    const columnNames = createColumnNames(fields)
    const tableName = `dataset_${crypto.randomUUID().replace(/-/g, '')}`
    const datasetName = originalName.replace(/\.(csv|json|xlsx)$/i, '')

    const createColumns = columnNames
      .map((column) => `${quoteIdentifier(column)} TEXT`)
      .join(', ')

    const createTableSQL = `
      CREATE TABLE ${quoteIdentifier(tableName)} (
        ${createColumns}
      )
    `

    const insertSQL = `
      INSERT INTO ${quoteIdentifier(tableName)}
      (${columnNames.map(quoteIdentifier).join(', ')})
      VALUES (${columnNames.map(() => '?').join(', ')})
    `

    const saveDataset = db.transaction(() => {
      db.exec(createTableSQL)

      const insert = db.prepare(insertSQL)

      for (const values of records) {
        insert.run(...values)
      }

      const metadata = db.prepare(`
        INSERT INTO datasets (
          name,
          original_filename,
          table_name,
          row_count,
          column_count,
          user_id
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `)

      const result = metadata.run(
        datasetName,
        originalName,
        tableName,
        records.length,
        fields.length,
        req.user.id
      )

      return result.lastInsertRowid
    })

    const datasetId = saveDataset()

    const fileType = isExcel
      ? 'Excel'
      : isJSON
        ? 'JSON'
        : 'CSV'

    res.status(201).json({
      success: true,
      message: `${fileType} uploaded and saved successfully!`,
      dataset: {
        id: datasetId,
        name: datasetName,
        filename: originalName,
        tableName,
        rows: records.length,
        columns: fields.length,
        columnNames,
      },
      warnings,
    })
  } catch (error) {
    console.error('Dataset upload error:', error)

    res.status(500).json({
      success: false,
      message: error.message || 'Unable to upload dataset.',
    })
  }
})


// Get only the authenticated user's datasets (enriched with live data health summary)
router.get('/', (req, res) => {
  try {
    const rawDatasets = db.prepare(`
      SELECT *
      FROM datasets
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id)

    const datasets = rawDatasets.map((ds) => {
      try {
        const audit = auditDatasetHealth(ds)
        return {
          ...ds,
          healthScore: audit.healthScore,
          issueCount: audit.issueCount,
          hasBackup: audit.hasBackup,
          healthSummary: audit.summary,
        }
      } catch {
        return ds
      }
    })

    res.json({
      success: true,
      datasets,
    })
  } catch (error) {
    console.error('Dataset retrieval error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to retrieve datasets.',
    })
  }
})


// Audit data health & retrieve cleaning recipe history for one dataset
router.get('/:id/health', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid dataset ID.',
      })
    }

    const dataset = db
      .prepare(`SELECT * FROM datasets WHERE id = ? AND user_id = ?`)
      .get(id, req.user.id)

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: 'Dataset not found.',
      })
    }

    const audit = auditDatasetHealth(dataset)

    res.json({
      success: true,
      ...audit,
    })
  } catch (error) {
    console.error('Dataset health audit error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to analyze dataset health.',
    })
  }
})


// Apply a Smart Data Cleaning action to a user-owned dataset
router.post('/:id/clean', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid dataset ID.',
      })
    }

    const dataset = db
      .prepare(`SELECT * FROM datasets WHERE id = ? AND user_id = ?`)
      .get(id, req.user.id)

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: 'Dataset not found.',
      })
    }

    const { action, column = 'ALL', options = {} } = req.body
    const quotedTable = quoteIdentifier(dataset.table_name)
    const columnMeta = db.prepare(`PRAGMA table_info(${quotedTable})`).all()
    const validColumns = columnMeta.map((c) => c.name)

    if (validColumns.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Dataset table has no columns.',
      })
    }

    if (column !== 'ALL' && !validColumns.includes(column)) {
      return res.status(400).json({
        success: false,
        message: `Column "${column}" was not found in this dataset.`,
      })
    }

    const targetColumns = column === 'ALL' ? validColumns : [column]
    const allRows = db.prepare(`SELECT rowid AS _rowid_, * FROM ${quotedTable}`).all()
    const rowsBefore = allRows.length

    if (rowsBefore === 0) {
      return res.status(400).json({
        success: false,
        message: 'Dataset is empty.',
      })
    }

    // Create non-destructive backup of original upload before first modification
    ensureRawBackup(dataset.table_name)

    let summary = ''
    let sqlPreview = ''
    let rowsAfter = rowsBefore
    let cellsAffected = 0

    const runCleaningTransaction = db.transaction(() => {
      if (action === 'trim_whitespace') {
        targetColumns.forEach((col) => {
          const updateStmt = db.prepare(
            `UPDATE ${quotedTable} SET ${quoteIdentifier(col)} = ? WHERE rowid = ?`
          )
          allRows.forEach((row) => {
            const raw = row[col] === null || row[col] === undefined ? '' : String(row[col])
            const normalized = raw.trim().replace(/\s{2,}/g, ' ')
            if (raw !== normalized) {
              updateStmt.run(normalized, row._rowid_)
              cellsAffected += 1
            }
          })
        })

        const scopeLabel = column === 'ALL' ? `all ${targetColumns.length} columns` : `"${column}"`
        summary = `Trimmed extra whitespace in ${scopeLabel} (${cellsAffected} cells updated)`
        sqlPreview = targetColumns
          .map((c) => `UPDATE ${quotedTable} SET ${quoteIdentifier(c)} = TRIM(${quoteIdentifier(c)});`)
          .join('\n')
      }

      else if (action === 'normalize_case') {
        const mode = ['title', 'upper', 'lower'].includes(options.mode)
          ? options.mode
          : 'title'

        // Avoid altering pure ID columns when "ALL" is selected
        const textCols =
          column === 'ALL'
            ? targetColumns.filter((c) => !/^id$/i.test(c) && !/_id$/i.test(c))
            : targetColumns

        textCols.forEach((col) => {
          const updateStmt = db.prepare(
            `UPDATE ${quotedTable} SET ${quoteIdentifier(col)} = ? WHERE rowid = ?`
          )
          allRows.forEach((row) => {
            const raw = row[col] === null || row[col] === undefined ? '' : String(row[col])
            if (!raw.trim()) return

            const transformed =
              mode === 'upper'
                ? raw.toUpperCase()
                : mode === 'lower'
                  ? raw.toLowerCase()
                  : toTitleCase(raw)

            if (raw !== transformed) {
              updateStmt.run(transformed, row._rowid_)
              cellsAffected += 1
            }
          })
        })

        const modeLabel =
          mode === 'upper' ? 'UPPERCASE' : mode === 'lower' ? 'lowercase' : 'Title Case'
        const scopeLabel = column === 'ALL' ? 'all text columns' : `"${column}"`
        summary = `Standardized ${scopeLabel} to ${modeLabel} (${cellsAffected} cells updated)`
        const sqlFn = mode === 'upper' ? 'UPPER' : mode === 'lower' ? 'LOWER' : 'TITLE_CASE'
        sqlPreview = textCols
          .map((c) => `UPDATE ${quotedTable} SET ${quoteIdentifier(c)} = ${sqlFn}(${quoteIdentifier(c)});`)
          .join('\n')
      }

      else if (action === 'clean_numeric') {
        targetColumns.forEach((col) => {
          const updateStmt = db.prepare(
            `UPDATE ${quotedTable} SET ${quoteIdentifier(col)} = ? WHERE rowid = ?`
          )
          allRows.forEach((row) => {
            const raw = row[col] === null || row[col] === undefined ? '' : String(row[col]).trim()
            if (!raw || !hasCurrencyOrCommas(raw)) return

            const parsed = parseLooseNumber(raw)
            if (parsed !== null && String(parsed) !== raw) {
              updateStmt.run(String(parsed), row._rowid_)
              cellsAffected += 1
            }
          })
        })

        const scopeLabel = column === 'ALL' ? 'all columns' : `"${column}"`
        summary = `Stripped currency/comma symbols in ${scopeLabel} (${cellsAffected} numeric values cleaned)`
        sqlPreview = targetColumns
          .map(
            (c) =>
              `UPDATE ${quotedTable} SET ${quoteIdentifier(c)} = REPLACE(REPLACE(${quoteIdentifier(c)}, '$', ''), ',', '');`
          )
          .join('\n')
      }

      else if (action === 'fill_missing') {
        const strategy = ['custom', 'mean', 'median', 'mode'].includes(options.strategy)
          ? options.strategy
          : 'custom'
        const customValue = String(options.customValue ?? 'Unknown').trim() || 'Unknown'

        targetColumns.forEach((col) => {
          const nonEmpty = allRows
            .map((r) => (r[col] === null || r[col] === undefined ? '' : String(r[col]).trim()))
            .filter(Boolean)

          let replacement = customValue

          if (strategy === 'mean' || strategy === 'median') {
            const nums = nonEmpty.map(parseLooseNumber).filter((n) => n !== null)
            if (nums.length === 0) {
              if (column !== 'ALL') {
                throw new Error(`Column "${col}" has no numeric values for ${strategy} imputation.`)
              }
              return
            }

            if (strategy === 'mean') {
              const avg = nums.reduce((sum, n) => sum + n, 0) / nums.length
              replacement = String(Number(avg.toFixed(2)))
            } else {
              const sorted = [...nums].sort((a, b) => a - b)
              const mid = Math.floor(sorted.length / 2)
              const med =
                sorted.length % 2 === 0
                  ? (sorted[mid - 1] + sorted[mid]) / 2
                  : sorted[mid]
              replacement = String(Number(med.toFixed(2)))
            }
          } else if (strategy === 'mode') {
            if (nonEmpty.length === 0) return
            const freq = new Map()
            nonEmpty.forEach((val) => freq.set(val, (freq.get(val) || 0) + 1))
            replacement = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
          }

          const updateStmt = db.prepare(
            `UPDATE ${quotedTable} SET ${quoteIdentifier(col)} = ? WHERE rowid = ?`
          )

          allRows.forEach((row) => {
            const raw = row[col] === null || row[col] === undefined ? '' : String(row[col]).trim()
            if (raw === '') {
              updateStmt.run(replacement, row._rowid_)
              cellsAffected += 1
            }
          })
        })

        const scopeLabel = column === 'ALL' ? 'all columns' : `"${column}"`
        const methodLabel =
          strategy === 'custom'
            ? `"${customValue}"`
            : `column ${strategy}`
        summary = `Filled missing values in ${scopeLabel} using ${methodLabel} (${cellsAffected} cells updated)`
        sqlPreview = targetColumns
          .map(
            (c) =>
              `UPDATE ${quotedTable} SET ${quoteIdentifier(c)} = '${customValue.replace(/'/g, "''")}' WHERE TRIM(COALESCE(${quoteIdentifier(c)}, '')) = '';`
          )
          .join('\n')
      }

      else if (action === 'remove_duplicates') {
        const seen = new Set()
        const duplicateRowIds = []

        allRows.forEach((row) => {
          const signature = JSON.stringify(
            targetColumns.map((col) => String(row[col] ?? '').trim())
          )
          if (seen.has(signature)) {
            duplicateRowIds.push(row._rowid_)
          } else {
            seen.add(signature)
          }
        })

        if (duplicateRowIds.length > 0) {
          const deleteStmt = db.prepare(`DELETE FROM ${quotedTable} WHERE rowid = ?`)
          duplicateRowIds.forEach((rowId) => deleteStmt.run(rowId))
        }

        rowsAfter = rowsBefore - duplicateRowIds.length
        cellsAffected = duplicateRowIds.length * validColumns.length

        const keyDesc = column === 'ALL' ? 'across all columns' : `by "${column}"`
        summary = `Removed ${duplicateRowIds.length} duplicate row(s) ${keyDesc}`
        const groupCols = targetColumns.map(quoteIdentifier).join(', ')
        sqlPreview = `DELETE FROM ${quotedTable}\nWHERE rowid NOT IN (\n  SELECT MIN(rowid) FROM ${quotedTable} GROUP BY ${groupCols}\n);`
      }

      else if (action === 'drop_missing') {
        const rowIdsToDelete = []

        allRows.forEach((row) => {
          const hasBlank = targetColumns.some(
            (col) => String(row[col] ?? '').trim() === ''
          )
          if (hasBlank) {
            rowIdsToDelete.push(row._rowid_)
          }
        })

        if (rowIdsToDelete.length >= rowsBefore) {
          throw new Error(
            'Cancelled: dropping these rows would leave 0 rows in the dataset.'
          )
        }

        if (rowIdsToDelete.length > 0) {
          const deleteStmt = db.prepare(`DELETE FROM ${quotedTable} WHERE rowid = ?`)
          rowIdsToDelete.forEach((rowId) => deleteStmt.run(rowId))
        }

        rowsAfter = rowsBefore - rowIdsToDelete.length
        cellsAffected = rowIdsToDelete.length * validColumns.length

        const scopeLabel = column === 'ALL' ? 'any column' : `"${column}"`
        summary = `Dropped ${rowIdsToDelete.length} incomplete row(s) missing values in ${scopeLabel}`
        const whereClause = targetColumns
          .map((c) => `TRIM(COALESCE(${quoteIdentifier(c)}, '')) = ''`)
          .join(' OR ')
        sqlPreview = `DELETE FROM ${quotedTable}\nWHERE ${whereClause};`
      }

      else {
        throw new Error('Unsupported cleaning action.')
      }

      // Sync dataset row_count metadata if rows were removed
      if (rowsAfter !== rowsBefore) {
        db.prepare(`UPDATE datasets SET row_count = ? WHERE id = ?`).run(
          rowsAfter,
          dataset.id
        )
      }

      // Log step in cleaning_recipes
      db.prepare(`
        INSERT INTO cleaning_recipes (
          dataset_id,
          user_id,
          action,
          target_column,
          params_json,
          summary,
          sql_preview,
          rows_before,
          rows_after,
          cells_affected
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        dataset.id,
        req.user.id,
        action,
        column,
        JSON.stringify(options),
        summary,
        sqlPreview,
        rowsBefore,
        rowsAfter,
        cellsAffected
      )
    })

    runCleaningTransaction()

    const refreshedDataset = db
      .prepare(`SELECT * FROM datasets WHERE id = ?`)
      .get(dataset.id)

    const audit = auditDatasetHealth(refreshedDataset)

    res.json({
      success: true,
      message: summary,
      ...audit,
    })
  } catch (error) {
    console.error('Dataset clean error:', error)

    res.status(400).json({
      success: false,
      message: error.message || 'Unable to clean dataset.',
    })
  }
})


// Restore a dataset back to its original uploaded state
router.post('/:id/restore', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid dataset ID.',
      })
    }

    const dataset = db
      .prepare(`SELECT * FROM datasets WHERE id = ? AND user_id = ?`)
      .get(id, req.user.id)

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: 'Dataset not found.',
      })
    }

    const backupName = getBackupTableName(dataset.table_name)
    if (!tableExists(backupName)) {
      return res.status(400).json({
        success: false,
        message: 'This dataset is already in its original state.',
      })
    }

    const restoreTransaction = db.transaction(() => {
      const quotedMain = quoteIdentifier(dataset.table_name)
      const quotedBackup = quoteIdentifier(backupName)

      db.exec(`DELETE FROM ${quotedMain}`)
      db.exec(`INSERT INTO ${quotedMain} SELECT * FROM ${quotedBackup}`)
      db.exec(`DROP TABLE ${quotedBackup}`)

      const countResult = db
        .prepare(`SELECT COUNT(*) AS total FROM ${quotedMain}`)
        .get()

      db.prepare(`UPDATE datasets SET row_count = ? WHERE id = ?`).run(
        countResult.total,
        dataset.id
      )

      db.prepare(`
        DELETE FROM cleaning_recipes
        WHERE dataset_id = ? AND user_id = ?
      `).run(dataset.id, req.user.id)
    })

    restoreTransaction()

    const refreshedDataset = db
      .prepare(`SELECT * FROM datasets WHERE id = ?`)
      .get(dataset.id)

    const audit = auditDatasetHealth(refreshedDataset)

    res.json({
      success: true,
      message: 'Original dataset restored successfully!',
      ...audit,
    })
  } catch (error) {
    console.error('Dataset restore error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to restore original dataset.',
    })
  }
})


// Get data from multiple datasets for automatic report generation
router.post('/report-data', (req, res) => {
  try {
    const { datasetIds } = req.body

    if (
      !Array.isArray(datasetIds) ||
      datasetIds.length === 0 ||
      datasetIds.length > 5 ||
      datasetIds.some(
        (id) => !Number.isInteger(id) || id <= 0
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Select between 1 and 5 valid datasets.',
      })
    }

    const uniqueIds = [...new Set(datasetIds)]
    const placeholders = uniqueIds.map(() => '?').join(', ')

    const datasets = db.prepare(`
      SELECT id, name, table_name, row_count, column_count
      FROM datasets
      WHERE id IN (${placeholders})
        AND user_id = ?
    `).all(...uniqueIds, req.user.id)

    if (datasets.length !== uniqueIds.length) {
      return res.status(404).json({
        success: false,
        message: 'One or more selected datasets were not found.',
      })
    }

    const RECORD_LIMIT = 5000

    const reportDatasets = datasets.map((dataset) => {
      const tableName = quoteIdentifier(dataset.table_name)

      const columns = db.prepare(`
        PRAGMA table_info(${tableName})
      `).all().map((column) => ({
        name: column.name,
        type: column.type,
      }))

      if (columns.length === 0) {
        throw new Error(
          `Unable to read columns from dataset: ${dataset.name}`
        )
      }

      const countResult = db.prepare(`
        SELECT COUNT(*) AS total
        FROM ${tableName}
      `).get()

      const rows = db.prepare(`
        SELECT *
        FROM ${tableName}
        LIMIT ?
      `).all(RECORD_LIMIT)

      return {
        id: dataset.id,
        name: dataset.name,
        columns,
        rows,
        totalRows: countResult.total,
        returnedRows: rows.length,
        truncated: countResult.total > rows.length,
      }
    })

    res.json({
      success: true,
      message: 'Report data retrieved successfully.',
      datasets: reportDatasets,
    })

  } catch (error) {
    console.error('Report data retrieval error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to retrieve report data.',
    })
  }
})

module.exports = router