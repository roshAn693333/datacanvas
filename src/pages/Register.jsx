
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, User, AtSign, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)

    try {
      await register(name, username, email, password)
      navigate('/', { replace: true })
    } catch (error) {
      setError(error.message || 'Registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-4 py-8 text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#090909] p-8">

        <div className="mb-7 text-center">
          <div className="mb-3 flex justify-center">
            <Box size={40} strokeWidth={1.5} />
          </div>

          <h1 className="text-3xl font-bold tracking-tight">
            DataCanvas
          </h1>

          <p className="mt-2 text-sm text-[#A3A3A3]">
            Your Data. Your Canvas.
          </p>
        </div>

        <div className="mb-6">
          <h2 className="text-xl font-semibold">
            Create your account
          </h2>
          <p className="mt-1 text-sm text-[#737373]">
            Set up your personal DataCanvas workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Full Name
            </label>
            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <User size={18} className="text-[#737373]" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                required
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#525252]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Username
            </label>
            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <AtSign size={18} className="text-[#737373]" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Choose a username"
                minLength={3}
                maxLength={20}
                pattern="[A-Za-z0-9._]+"
                title="Use 3–20 letters, numbers, dots or underscores."
                required
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#525252]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Email Address
            </label>
            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <AtSign size={18} className="text-[#737373]" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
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
                placeholder="Create a password"
                minLength={8}
                maxLength={72}
                required
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#525252]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-[#D4D4D4]">
              Confirm Password
            </label>
            <div className="flex items-center gap-3 rounded-lg border border-[#333333] px-4 py-3 focus-within:border-[#737373]">
              <LockKeyhole size={18} className="text-[#737373]" />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
                minLength={8}
                maxLength={72}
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
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>

        </form>

        <p className="mt-6 text-center text-sm text-[#A3A3A3]">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-white hover:underline"
          >
            Sign in
          </Link>
        </p>

      </div>
    </div>
  )
}

export default Register
