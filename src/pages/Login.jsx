
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, LockKeyhole, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await login(identifier, password)
      navigate('/', { replace: true })
    } catch (error) {
      setError(error.message || 'Unable to log in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#090909] p-8">

        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <Box size={42} strokeWidth={1.5} />
          </div>

          <h1 className="text-3xl font-bold tracking-tight">
            DataCanvas
          </h1>

          <p className="mt-2 text-sm text-[#A3A3A3]">
            Your Data. Your Canvas.
          </p>
        </div>

        <div className="mb-7">
          <h2 className="text-xl font-semibold">
            Welcome back
          </h2>
          <p className="mt-1 text-sm text-[#737373]">
            Sign in to access your workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Username or Email
            </label>

            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <User size={18} className="text-[#737373]" />

              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter your username or email"
                required
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#525252]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Password
            </label>

            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <LockKeyhole size={18} className="text-[#737373]" />

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#525252]"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-900/50 bg-red-950/20 px-3 py-2 text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-white py-3 text-sm font-semibold text-black transition-colors hover:bg-[#D4D4D4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>

        </form>

        <p className="mt-7 text-center text-sm text-[#A3A3A3]">
          Don't have an account?{' '}
          <Link
            to="/register"
            className="font-medium text-white hover:underline"
          >
            Create account
          </Link>
        </p>

      </div>
    </div>
  )
}

export default Login
