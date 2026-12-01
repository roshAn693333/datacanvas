
const Database = require('better-sqlite3')
const path = require('path')

// Connect to SQLite database
const dbPath = path.join(__dirname, '..', 'datacanvas.db')
const db = new Database(dbPath)

// Enable foreign keys
db.pragma('foreign_keys = ON')

// Create users table
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    profile_picture TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create datasets metadata table
db.exec(`
  CREATE TABLE IF NOT EXISTS datasets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    table_name TEXT NOT NULL UNIQUE,
    row_count INTEGER DEFAULT 0,
    column_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create query history table
db.exec(`
  CREATE TABLE IF NOT EXISTS query_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dataset_id INTEGER NOT NULL,
    query TEXT NOT NULL,
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
  )
`)

// Create saved queries table
db.exec(`
  CREATE TABLE IF NOT EXISTS saved_queries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    dataset_id INTEGER NOT NULL,
    query TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
  )
`)

// Check whether a table already contains a column
function columnExists(tableName, columnName) {
  const columns = db.prepare(
    `PRAGMA table_info("${tableName}")`
  ).all()

  return columns.some((column) => column.name === columnName)
}

// Add bio column to users table safely
if (!columnExists('users', 'bio')) {
  db.exec(`
    ALTER TABLE users
    ADD COLUMN bio TEXT
  `)

  console.log('Users table: bio column added!')
} else {
  console.log('Users table: bio column already exists!')
}

// Add ownership columns without deleting existing records
const addOwnershipColumn = (tableName) => {
  if (!columnExists(tableName, 'user_id')) {
    db.exec(`
      ALTER TABLE "${tableName}"
      ADD COLUMN user_id INTEGER
      REFERENCES users(id) ON DELETE CASCADE
    `)

    console.log(`${tableName}: user_id column added!`)
  } else {
    console.log(`${tableName}: user_id column already exists!`)
  }
}

// Apply ownership migration
addOwnershipColumn('datasets')
addOwnershipColumn('query_history')
addOwnershipColumn('saved_queries')

console.log('DataCanvas SQLite database connected!')
console.log('Users table initialized!')
console.log('Datasets table initialized!')
console.log('Query history table initialized!')
console.log('Saved queries table initialized!')
console.log('Database ownership migration checked!')

module.exports = db
