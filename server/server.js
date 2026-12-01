require('dotenv').config()

const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')

const app = express()
const PORT = 5000

const db = require('./config/database')
const datasetRoutes = require('./routes/datasets')
const queryRoutes = require('./routes/queries')
const authRoutes = require('./routes/auth')
const dashboardRoutes = require('./routes/dashboards')

// Middleware
app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
}))

app.use(express.json())
app.use(cookieParser())

// API Routes
app.use('/api/datasets', datasetRoutes)
app.use('/api/queries', queryRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/dashboards', dashboardRoutes)

// Test route
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to DataCanvas Backend!',
    status: 'Server is running',
  })
})

// Test SQLite database connection
app.get('/api/db-test', (req, res) => {
  try {
    const result = db.prepare('SELECT sqlite_version() AS version').get()

    res.json({
      success: true,
      message: 'SQLite database connected successfully!',
      sqliteVersion: result.version,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Database connection failed',
    })
  }
})

// Start server
app.listen(PORT, () => {
  console.log(`DataCanvas backend running on http://localhost:${PORT}`)
})