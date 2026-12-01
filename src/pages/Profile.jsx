import { useState } from 'react'
import {
  UserRound,
  Mail,
  AtSign,
  CalendarDays,
  ShieldCheck,
  LockKeyhole,
  Pencil,
  X,
  Check,
  Loader2,
  KeyRound,
  Info,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/auth`

function Profile() {
  const { user, updateUser } = useAuth()

  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')

  const [formData, setFormData] = useState({
    name: user?.name || '',
    username: user?.username || '',
    email: user?.email || '',
    bio: user?.bio || '',
  })

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })

  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')

  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U'

  const formattedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Not available'

  const handleProfileChange = (e) => {
    const { name, value } = e.target

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const handleEdit = () => {
    setFormData({
      name: user?.name || '',
      username: user?.username || '',
      email: user?.email || '',
      bio: user?.bio || '',
    })

    setProfileMessage('')
    setProfileError('')
    setEditing(true)
  }

  const handleCancel = () => {
    setFormData({
      name: user?.name || '',
      username: user?.username || '',
      email: user?.email || '',
      bio: user?.bio || '',
    })

    setEditing(false)
    setProfileError('')
  }

  const handleProfileSave = async (e) => {
    e.preventDefault()

    setSaving(true)
    setProfileMessage('')
    setProfileError('')

    try {
      const response = await fetch(`${API_URL}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(formData),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to update profile.')
      }

      if (result.user) {
        updateUser(result.user)
      }

      setEditing(false)
      setProfileMessage('Your profile has been updated successfully.')
    } catch (error) {
      setProfileError(error.message || 'Something went wrong.')
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()

    setPasswordMessage('')
    setPasswordError('')

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setPasswordError('New password and confirmation do not match.')
      return
    }

    if (passwordData.newPassword.length < 8) {
      setPasswordError('Password must contain at least 8 characters.')
      return
    }

    setChangingPassword(true)

    try {
      const response = await fetch(`${API_URL}/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        }),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Unable to change password.')
      }

      setPasswordMessage('Your password has been changed successfully.')

      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
    } catch (error) {
      setPasswordError(error.message || 'Something went wrong.')
    } finally {
      setChangingPassword(false)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-[#292929] bg-[#0E1117] px-4 py-3 text-sm text-white outline-none transition focus:border-[#38BDF8] placeholder:text-[#666666]'

  const labelClass =
    'mb-2 block font-mono text-xs text-[#A3A3A3]'

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10 text-white">

      {/* Page heading */}
      <div className="border-b border-[#242424] pb-5">
        <div className="mb-2 flex items-center gap-2.5">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#36D9C5]">
            ACCOUNT / MY PROFILE
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#36D9C5]/35 bg-[#36D9C5]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#36D9C5]">
            <ShieldCheck size={11} />
            Member Settings
          </span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-white">
          My Profile
        </h1>

        <p className="mt-2 text-sm text-[#888888]">
          Manage your personal information and account security.
        </p>
      </div>

      {/* Profile overview */}
      <section className="relative overflow-hidden rounded-2xl border border-[#242424] bg-[#090909] p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#36D9C5] via-[#38BDF8] to-[#818CF8]" />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">

          {/* 4-color circular outline + crisp white letter */}
          <div
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full p-[2.5px] font-bold"
            style={{
              background:
                'conic-gradient(from 135deg, #36D9C5, #38BDF8, #818CF8, #FBBF24, #36D9C5)',
            }}
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#141414] text-3xl font-bold text-white">
              {initial}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-semibold text-white">
              {user?.name || 'User'}
            </h2>

            <p className="mt-1 font-mono text-sm text-[#888888]">
              @{user?.username || 'username'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 font-mono text-xs text-[#38BDF8]">
                DataCanvas Member
              </span>

              <span className="flex items-center gap-1.5 font-mono text-xs text-[#36D9C5]">
                <ShieldCheck size={14} />
                Account Active
              </span>
            </div>
          </div>

          {!editing && (
            <button
              onClick={handleEdit}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#292929] bg-[#0E1117] px-5 py-3 text-sm font-medium text-white transition hover:border-[#36D9C5]/50 hover:bg-[#141922]"
            >
              <Pencil size={16} className="text-[#36D9C5]" />
              Edit Profile
            </button>
          )}

        </div>
      </section>

      {/* Personal information */}
      <section className="relative overflow-hidden rounded-2xl border border-[#242424] bg-[#090909] p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-[#36D9C5]" />

        <div className="mb-7 flex items-center justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#292929] bg-[#0E1117] text-[#38BDF8]">
              <UserRound size={18} />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-white">
                Personal Information
              </h2>

              <p className="mt-1 text-xs text-[#888888]">
                Your basic account details.
              </p>
            </div>
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleProfileSave} className="space-y-5">

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

              <div>
                <label className={labelClass}>Full Name</label>

                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleProfileChange}
                  className={inputClass}
                  placeholder="Enter your full name"
                  maxLength={50}
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Username</label>

                <input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleProfileChange}
                  className={inputClass}
                  placeholder="Enter your username"
                  minLength={3}
                  maxLength={20}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Email Address</label>

                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleProfileChange}
                  className={inputClass}
                  placeholder="Enter your email"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Short Bio
                  <span className="ml-2 text-xs text-[#666666]">
                    ({formData.bio.length}/160)
                  </span>
                </label>

                <textarea
                  name="bio"
                  value={formData.bio}
                  onChange={handleProfileChange}
                  className={`${inputClass} min-h-[100px] resize-none`}
                  placeholder="Tell us a little about yourself..."
                  maxLength={160}
                />
              </div>

            </div>

            {profileError && (
              <p className="rounded-lg border border-amber-400/35 bg-[#0E1117] p-3 text-sm text-[#FBBF24]">
                {profileError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#36D9C5] to-[#38BDF8] px-5 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Check size={16} />
                )}

                {saving ? 'Saving...' : 'Save Changes'}
              </button>

              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="flex items-center gap-2 rounded-xl border border-[#292929] bg-[#0E1117] px-5 py-3 text-sm text-[#A3A3A3] transition hover:border-[#525252] hover:text-white"
              >
                <X size={16} />
                Cancel
              </button>

            </div>

          </form>
        ) : (
          <div className="space-y-6">

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">

              <div className="flex gap-3 rounded-xl border border-[#242424] bg-[#0E1117] p-4">
                <UserRound size={18} className="mt-0.5 shrink-0 text-[#36D9C5]" />

                <div>
                  <p className="font-mono text-xs text-[#36D9C5]">Full Name</p>
                  <p className="mt-1 text-sm font-medium text-white">
                    {user?.name || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-[#242424] bg-[#0E1117] p-4">
                <AtSign size={18} className="mt-0.5 shrink-0 text-[#38BDF8]" />

                <div>
                  <p className="font-mono text-xs text-[#38BDF8]">Username</p>
                  <p className="mt-1 text-sm font-medium text-white">
                    @{user?.username || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-[#242424] bg-[#0E1117] p-4">
                <Mail size={18} className="mt-0.5 shrink-0 text-[#818CF8]" />

                <div>
                  <p className="font-mono text-xs text-[#818CF8]">Email Address</p>
                  <p className="mt-1 break-all text-sm font-medium text-white">
                    {user?.email || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-[#242424] bg-[#0E1117] p-4">
                <CalendarDays size={18} className="mt-0.5 shrink-0 text-[#FBBF24]" />

                <div>
                  <p className="font-mono text-xs text-[#FBBF24]">Member Since</p>
                  <p className="mt-1 text-sm font-medium text-white">
                    {formattedDate}
                  </p>
                </div>
              </div>

            </div>

            <div className="border-t border-[#242424] pt-5">
              <p className="mb-2 font-mono text-xs text-[#888888]">About Me</p>

              <p className="text-sm leading-6 text-[#A3A3A3]">
                {user?.bio || 'No bio added yet. Tell us a little about yourself.'}
              </p>
            </div>

            {profileMessage && (
              <p className="rounded-lg border border-[#36D9C5]/35 bg-[#0E1117] p-3 text-sm text-[#36D9C5]">
                {profileMessage}
              </p>
            )}

          </div>
        )}

      </section>

      {/* Password and security */}
      <section className="relative overflow-hidden rounded-2xl border border-[#242424] bg-[#090909] p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#818CF8] via-[#38BDF8] to-[#36D9C5]" />

        <div className="mb-7 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#292929] bg-[#0E1117] text-[#818CF8]">
            <ShieldCheck size={18} />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              Account Security
            </h2>

            <p className="mt-1 text-xs text-[#888888]">
              Manage your password and account protection.
            </p>
          </div>
        </div>

        {/* Password information */}
        <div className="mb-7 flex items-center gap-4 rounded-xl border border-[#242424] bg-[#0E1117] p-4">

          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#292929] bg-black">
            <LockKeyhole size={20} className="text-[#818CF8]" />
          </div>

          <div className="flex-1">
            <p className="text-sm font-medium text-white">Password</p>
            <p className="mt-1 text-xs text-[#888888]">
              Your account is protected by a password.
            </p>
          </div>

          <span className="rounded-full border border-[#36D9C5]/35 bg-[#36D9C5]/10 px-3 py-1 font-mono text-xs text-[#36D9C5]">
            Protected
          </span>

        </div>

        {/* Change password */}
        <form onSubmit={handlePasswordChange} className="space-y-5">

          <div className="flex items-center gap-2">
            <KeyRound size={17} className="text-[#38BDF8]" />

            <h3 className="text-sm font-semibold text-white">
              Change Password
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

            <div className="sm:col-span-2">
              <label className={labelClass}>Current Password</label>

              <input
                type="password"
                value={passwordData.currentPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    currentPassword: e.target.value,
                  })
                }
                className={inputClass}
                placeholder="Enter your current password"
                autoComplete="current-password"
                required
              />
            </div>

            <div>
              <label className={labelClass}>New Password</label>

              <input
                type="password"
                value={passwordData.newPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    newPassword: e.target.value,
                  })
                }
                className={inputClass}
                placeholder="Minimum 8 characters"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </div>

            <div>
              <label className={labelClass}>Confirm New Password</label>

              <input
                type="password"
                value={passwordData.confirmPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    confirmPassword: e.target.value,
                  })
                }
                className={inputClass}
                placeholder="Re-enter new password"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </div>

          </div>

          <div className="flex items-start gap-2 text-xs leading-5 text-[#888888]">
            <Info size={15} className="mt-0.5 shrink-0 text-[#38BDF8]" />
            Your new password must contain at least 8 characters.
          </div>

          {passwordError && (
            <p className="rounded-lg border border-amber-400/35 bg-[#0E1117] p-3 text-sm text-[#FBBF24]">
              {passwordError}
            </p>
          )}

          {passwordMessage && (
            <p className="rounded-lg border border-[#36D9C5]/35 bg-[#0E1117] p-3 text-sm text-[#36D9C5]">
              {passwordMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={changingPassword}
            className="flex items-center gap-2 rounded-xl border border-[#292929] bg-[#0E1117] px-5 py-3 text-sm font-medium text-white transition hover:border-[#38BDF8]/50 hover:bg-[#141922] disabled:opacity-50"
          >
            {changingPassword ? (
              <Loader2 size={16} className="animate-spin text-[#38BDF8]" />
            ) : (
              <LockKeyhole size={16} className="text-[#38BDF8]" />
            )}

            {changingPassword ? 'Updating...' : 'Update Password'}
          </button>

        </form>

      </section>

      {/* Account information */}
      <section className="rounded-2xl border border-[#242424] bg-[#090909] p-6">

        <div className="flex items-start gap-3">
          <Info size={19} className="mt-0.5 shrink-0 text-[#36D9C5]" />

          <div>
            <h3 className="text-sm font-semibold text-white">
              About Your Account
            </h3>

            <p className="mt-2 text-sm leading-6 text-[#888888]">
              Your DataCanvas account keeps your datasets, SQL queries,
              query history, and saved workspaces associated with your
              account.
            </p>
          </div>
        </div>

      </section>

    </div>
  )
}

export default Profile