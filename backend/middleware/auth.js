const jwt = require("jsonwebtoken")
const { pool } = require("../database")

async function authMiddleware(req, res, next) {
  const authHeader = req.headers["authorization"]
  const token = authHeader && authHeader.split(" ")[1]
  if (!token) return res.status(401).json({ error: "No token provided" })

  let decoded
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET)
  } catch (err) {
    console.error("[AUTH] JWT verify failed:", err.message)
    return res.status(401).json({ error: "Invalid token" })
  }

  // Strictly reject non-access tokens (e.g., trusted_device tokens)
  if (!decoded || !decoded.id || decoded.type === "trusted_device" || (decoded.type && decoded.type !== "access")) {
    return res.status(401).json({ error: "Invalid token" })
  }

  try {
    const result = await pool.query(
      "SELECT id, name, department, role, username, email, email_verified, token_version FROM users WHERE id = $1",
      [decoded.id],
    )
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid token" })
    }
    const u = result.rows[0]
    const dbVersion = Number(u.token_version || 0)
    const tokenVersion = Number(decoded.tv ?? 0)
    if (tokenVersion !== dbVersion) {
      return res.status(401).json({ error: "Invalid token" })
    }

    // Always attach fresh authoritative claims from PostgreSQL
    req.user = {
      id: u.id,
      name: u.name,
      department: u.department,
      role: u.role,
      username: u.username,
      email: u.email,
      emailVerified: Boolean(u.email_verified),
    }
    next()
  } catch (err) {
    console.error("[AUTH] Live user verification error:", err.message)
    return res.status(500).json({ error: "Server error" })
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" })
  }
  next()
}

module.exports = { authMiddleware, adminOnly }
