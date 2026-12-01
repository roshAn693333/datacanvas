const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const db = require('../config/database')
const authenticateToken = require('../middleware/auth')

const router = express.Router()

const COOKIE_NAME = 'datacanvas_token'
const TOKEN_EXPIRY = 24 * 60 * 60 * 1000
const isProduction = process.env.NODE_ENV === 'production'

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'none' : 'lax',
  path: '/',
  maxAge: TOKEN_EXPIRY,
}

const createToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured')
  }

  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  )
}

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  username: user.username,
  email: user.email,
  bio: user.bio || '',
  profile_picture: user.profile_picture,
  created_at: user.created_at,
})

const getUserById = (userId) => {
  return db.prepare(`
    SELECT id, name, username, email, bio, profile_picture, created_at
    FROM users
    WHERE id = ?
  `).get(userId)
}

const isUniqueConstraintError = (error) => {
  return (
    error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY'
  )
}


// REGISTER
router.post('/register', async (req, res) => {
  try {
    const { name, username, email, password } = req.body

    const cleanName = typeof name === 'string' ? name.trim() : ''
    const cleanUsername =
      typeof username === 'string' ? username.trim().toLowerCase() : ''
    const cleanEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : ''

    if (!cleanName || !cleanUsername || !cleanEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields.',
      })
    }

    if (cleanName.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Name cannot exceed 50 characters.',
      })
    }

    if (
      cleanUsername.length < 3 ||
      cleanUsername.length > 20 ||
      !/^[a-z0-9_.]+$/.test(cleanUsername)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3-20 characters and contain only letters, numbers, dots or underscores.',
      })
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      })
    }

    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 72
    ) {
      return res.status(400).json({
        success: false,
        message: 'Password must contain between 8 and 72 characters.',
      })
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured')
    }

    const passwordHash = await bcrypt.hash(password, 12)

    // Create the first account and claim existing records atomically.
    const registerUser = db.transaction(() => {
      const existingUsers = db
        .prepare('SELECT COUNT(*) AS total FROM users')
        .get().total

      const result = db.prepare(`
        INSERT INTO users (name, username, email, password_hash)
        VALUES (?, ?, ?, ?)
      `).run(cleanName, cleanUsername, cleanEmail, passwordHash)

      const userId = Number(result.lastInsertRowid)

      if (existingUsers === 0) {
        db.prepare(
          'UPDATE datasets SET user_id = ? WHERE user_id IS NULL'
        ).run(userId)

        db.prepare(
          'UPDATE query_history SET user_id = ? WHERE user_id IS NULL'
        ).run(userId)

        db.prepare(
          'UPDATE saved_queries SET user_id = ? WHERE user_id IS NULL'
        ).run(userId)
      }

      return getUserById(userId)
    })

    const user = registerUser()
    const token = createToken(user.id)

    res.cookie(COOKIE_NAME, token, cookieOptions)

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      user: publicUser(user),
    })

  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({
        success: false,
        message: 'Username or email is already registered.',
      })
    }

    console.error('Registration error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create account.',
    })
  }
})


// LOGIN
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body

    if (
      typeof identifier !== 'string' ||
      !identifier.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your username/email and password.',
      })
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured')
    }

    const user = db.prepare(`
      SELECT *
      FROM users
      WHERE username = ? COLLATE NOCASE
         OR email = ? COLLATE NOCASE
    `).get(identifier.trim(), identifier.trim())

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username/email or password.',
      })
    }

    const token = createToken(user.id)

    res.cookie(COOKIE_NAME, token, cookieOptions)

    return res.json({
      success: true,
      message: 'Login successful.',
      user: publicUser(user),
    })

  } catch (error) {
    console.error('Login error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to log in.',
    })
  }
})


// GET CURRENT USER
router.get('/me', authenticateToken, (req, res) => {
  try {
    const user = getUserById(req.user.id)

    if (!user) {
      res.clearCookie(COOKIE_NAME, cookieOptions)

      return res.status(401).json({
        success: false,
        message: 'User account not found.',
      })
    }

    return res.json({
      success: true,
      user: publicUser(user),
    })

  } catch (error) {
    console.error('Profile error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve user profile.',
    })
  }
})


// UPDATE PROFILE
router.put('/profile', authenticateToken, (req, res) => {
  try {
    const { name, username, email, bio } = req.body

    const cleanName = typeof name === 'string' ? name.trim() : ''
    const cleanUsername =
      typeof username === 'string' ? username.trim().toLowerCase() : ''
    const cleanEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : ''
    const cleanBio = typeof bio === 'string' ? bio.trim() : ''

    if (!cleanName || !cleanUsername || !cleanEmail) {
      return res.status(400).json({
        success: false,
        message: 'Name, username and email are required.',
      })
    }

    if (cleanName.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Name cannot exceed 50 characters.',
      })
    }

    if (
      cleanUsername.length < 3 ||
      cleanUsername.length > 20 ||
      !/^[a-z0-9_.]+$/.test(cleanUsername)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3-20 characters and contain only letters, numbers, dots or underscores.',
      })
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      })
    }

    if (cleanBio.length > 160) {
      return res.status(400).json({
        success: false,
        message: 'Bio cannot exceed 160 characters.',
      })
    }

    const existingUser = getUserById(req.user.id)

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      })
    }

    db.prepare(`
      UPDATE users
      SET name = ?, username = ?, email = ?, bio = ?
      WHERE id = ?
    `).run(
      cleanName,
      cleanUsername,
      cleanEmail,
      cleanBio,
      req.user.id
    )

    const updatedUser = getUserById(req.user.id)

    return res.json({
      success: true,
      message: 'Profile updated successfully.',
      user: publicUser(updatedUser),
    })

  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({
        success: false,
        message: 'Username or email is already taken.',
      })
    }

    console.error('Profile update error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update profile.',
    })
  }
})


// CHANGE PASSWORD
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body

    if (
      typeof currentPassword !== 'string' ||
      !currentPassword ||
      typeof newPassword !== 'string' ||
      !newPassword
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your current and new passwords.',
      })
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      return res.status(400).json({
        success: false,
        message: 'New password must contain between 8 and 72 characters.',
      })
    }

    const user = db.prepare(`
      SELECT id, password_hash
      FROM users
      WHERE id = ?
    `).get(req.user.id)

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      })
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.password_hash
    )

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Your current password is incorrect.',
      })
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12)

    db.prepare(`
      UPDATE users
      SET password_hash = ?
      WHERE id = ?
    `).run(newPasswordHash, req.user.id)

    return res.json({
      success: true,
      message: 'Password changed successfully.',
    })

  } catch (error) {
    console.error('Password change error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to change password.',
    })
  }
})


// LOGOUT
router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions)

  return res.json({
    success: true,
    message: 'Logged out successfully.',
  })
})

module.exports = router