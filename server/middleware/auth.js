
const jwt = require('jsonwebtoken')

const authenticateToken = (req, res, next) => {
  try {
    const token = req.cookies?.datacanvas_token

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      })
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    req.user = {
      id: decoded.userId,
    }

    next()
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    })
  }
}

module.exports = authenticateToken
