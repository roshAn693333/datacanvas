import { useEffect, useState, useCallback } from 'react'
import { Routes, Route, Outlet } from 'react-router-dom'

import { useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'

import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'

import Login from './pages/Login'
import Register from './pages/Register'
import Overview from './pages/Overview'
import SQLWorkspace from './pages/SQLWorkspace'
import Datasets from './pages/Datasets'
import ImportData from './pages/ImportData'
import QueryHistory from './pages/QueryHistory'
import SavedQueries from './pages/SavedQueries'
import Visualizations from './pages/Visualizations'
import Profile from './pages/Profile'
import ReportBuilder from './pages/ReportBuilder'

function DashboardLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-black text-white">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />

        <main className="min-h-0 flex-1 overflow-y-auto bg-black p-8 text-white">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function App() {
  const { isAuthenticated, loading } = useAuth()

  const [datasets, setDatasets] = useState([])
  const [queryResults, setQueryResults] = useState(null)

  const fetchDatasets = useCallback(async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets`,
        {
          credentials: 'include',
        }
      )

      const result = await response.json()

      if (response.ok && result.success) {
        setDatasets(result.datasets)
      } else {
        console.error('Unable to fetch datasets:', result.message)
      }
    } catch (error) {
      console.error('Unable to fetch datasets:', error)
    }
  }, [])

  useEffect(() => {
    if (!loading && isAuthenticated) {
      fetchDatasets()
    } else if (!loading && !isAuthenticated) {
      setDatasets([])
      setQueryResults(null)
    }
  }, [loading, isAuthenticated, fetchDatasets])

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/" element={<Overview datasets={datasets} />} />

          <Route
            path="/sql-editor"
            element={
              <SQLWorkspace
                datasets={datasets}
                queryResults={queryResults}
                setQueryResults={setQueryResults}
              />
            }
          />

          <Route
            path="/datasets"
            element={<Datasets datasets={datasets} />}
          />

          <Route
            path="/import"
            element={<ImportData onUploaded={fetchDatasets} />}
          />

          <Route
            path="/history"
            element={<QueryHistory datasets={datasets} />}
          />

          <Route
            path="/saved-queries"
            element={<SavedQueries />}
          />

          <Route
            path="/visualizations"
            element={
              <Visualizations
                datasets={datasets}
                queryResults={queryResults}
              />
            }
          />

          <Route
            path="/report-builder"
            element={<ReportBuilder datasets={datasets} />}
          />

          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App