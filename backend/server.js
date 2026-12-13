const path = require("path")
require("dotenv").config({ path: path.join(__dirname, ".env") })
const express = require("express")
const cors = require("cors")
const helmet = require("helmet")
const rateLimit = require("express-rate-limit")
const { pool, initDB } = require("./database")
const { authMiddleware } = require("./middleware/auth")

// ── Startup Guards ─────────────────────────────────────────────────────────
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error("❌  FATAL: JWT_SECRET must be set (min 16 chars). Server will not start.")
  process.exit(1)
}
if (
  process.env.NODE_ENV === "production" &&
  process.env.JWT_SECRET.includes("change-this")
) {
  console.error("❌  FATAL: Replace default JWT_SECRET before running in production.")
  process.exit(1)
}

const app = express()
const PORT = process.env.PORT || 3001
const isProd = process.env.NODE_ENV === "production"

// Configure proxy hop count via env (default 1 for reverse proxy / ngrok / cloud host)
const trustProxyHops = Number(process.env.TRUST_PROXY ?? 1)
app.set("trust proxy", Number.isFinite(trustProxyHops) ? trustProxyHops : 1)

// ── Security Headers ──────────────────────────────────────────────────────
app.use(helmet())

// ── Strict Exact-Match CORS Allowlist ─────────────────────────────────────
function buildAllowedOrigins() {
  const configured = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean)

  const defaults = [
    process.env.FRONTEND_URL ? process.env.FRONTEND_URL.trim().replace(/\/$/, "") : null,
    "https://samkhokhospital-meeting-room.samkhokhospital-meeting-room.workers.dev",
    ...(!isProd
      ? [
          "http://localhost:8443",
          "http://127.0.0.1:8443",
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:3000",
        ]
      : []),
  ].filter(Boolean)

  return new Set([...configured, ...defaults])
}

const allowedOriginsSet = buildAllowedOrigins()

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser / same-origin requests without Origin header
      if (!origin) return callback(null, true)
      const normalized = origin.replace(/\/$/, "")
      if (allowedOriginsSet.has(normalized)) {
        return callback(null, true)
      }
      return callback(null, false)
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "ngrok-skip-browser-warning"],
  }),
)

// ── Rate Limiters (Hospital Shared-NAT Friendly + Brute-Force Safe) ───────
/** Auth IP ceiling: generous for hospital shared NAT; failed attempts strictly throttled per-account in auth.js */
const authIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "มีการส่งคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
})

/** General API: 1000 requests / 15 min per IP */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/stream" || req.path === "/health",
  message: { error: "Too many requests, please try again later" },
})

app.use("/api", generalLimiter)

// ── Body Parser (Tight default limit; larger limit scoped only to file/image upload routes) ──
const largeJsonParser = express.json({ limit: "25mb" })
const smallJsonParser = express.json({ limit: "2mb" })
app.use((req, res, next) => {
  if (
    req.path.startsWith("/api/bookings") ||
    req.path.startsWith("/api/rooms") ||
    req.path.startsWith("/api/users")
  ) {
    return largeJsonParser(req, res, next)
  }
  return smallJsonParser(req, res, next)
})
app.use(express.urlencoded({ limit: "2mb", extended: true }))

// ── Authenticated SSE Setup (Broadcast + Per-User Channels with Connection Caps) ──
const MAX_SSE_GLOBAL = 300
const MAX_SSE_PER_USER = 5
const clients = new Set() // Set<{ res, userId }>
const userClients = new Map() // userId -> Set<res>

function removeSseClient(entry) {
  clients.delete(entry)
  const set = userClients.get(entry.userId)
  if (set) {
    set.delete(entry.res)
    if (set.size === 0) userClients.delete(entry.userId)
  }
}

app.get("/api/stream", authMiddleware, (req, res) => {
  const userId = req.user.id
  const currentUserSet = userClients.get(userId)
  if (clients.size >= MAX_SSE_GLOBAL) {
    return res.status(503).json({ error: "Server busy" })
  }
  if (currentUserSet && currentUserSet.size >= MAX_SSE_PER_USER) {
    // Evict oldest stream for this user so reconnecting tabs always succeed cleanly
    const oldest = currentUserSet.values().next().value
    if (oldest) {
      try {
        oldest.end()
      } catch {}
    }
  }

  res.setHeader("Content-Type", "text/event-stream")
  res.setHeader("Cache-Control", "no-cache, no-transform")
  res.setHeader("Connection", "keep-alive")
  res.setHeader("X-Accel-Buffering", "no")
  res.flushHeaders()

  res.write("data: connected\n\n")

  const entry = { res, userId }
  clients.add(entry)
  if (!userClients.has(userId)) userClients.set(userId, new Set())
  userClients.get(userId).add(res)

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n")
    } catch {
      clearInterval(heartbeat)
      removeSseClient(entry)
    }
  }, 25000)

  req.on("close", () => {
    clearInterval(heartbeat)
    removeSseClient(entry)
  })
})

app.use((req, res, next) => {
  /**
   * Broadcast event to connected clients.
   * Passing actorId lets clients distinguish their own writes from other users' new bookings.
   */
  req.notifyClients = (eventType = "update", actorId = null) => {
    const payload =
      actorId && eventType !== "update"
        ? JSON.stringify({ type: eventType, actorId })
        : eventType
    for (const entry of Array.from(clients)) {
      try {
        entry.res.write(`data: ${payload}\n\n`)
      } catch {
        removeSseClient(entry)
      }
    }
  }

  req.notifyUser = (targetUserId, event) => {
    const set = userClients.get(targetUserId)
    if (!set) return
    for (const clientRes of Array.from(set)) {
      try {
        clientRes.write(`data: ${event}\n\n`)
      } catch {
        set.delete(clientRes)
      }
    }
  }
  next()
})

// ── Routes ────────────────────────────────────────────────────────────────
app.use("/api/auth", authIpLimiter, require("./routes/auth"))
app.use("/api/rooms", require("./routes/rooms"))
app.use("/api/bookings", require("./routes/bookings"))
app.use("/api/users", require("./routes/users"))
app.use("/api/evaluations", require("./routes/evaluations"))

// Health check
app.get("/api/health", (req, res) =>
  res.json({ status: "ok", timestamp: new Date().toISOString() }),
)

// ── Global JSON Error Handler (Never leak HTML/stack traces) ──────────────
app.use((err, req, res, next) => {
  if (!err) return next()
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      error: "ขนาดข้อมูลหรือไฟล์แนบใหญ่เกินกำหนด กรุณาลดขนาดไฟล์แล้วลองใหม่อีกครั้ง",
    })
  }
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "รูปแบบข้อมูล JSON ไม่ถูกต้อง" })
  }
  console.error("[UNHANDLED ERROR]", err.message)
  res.status(err.status || 500).json({ error: "Server error" })
})

// ── Start & Graceful Shutdown ─────────────────────────────────────────────
let server = null

async function start() {
  await initDB()
  server = app.listen(PORT, () => {
    console.log(`🚀 Backend running on port ${PORT}`)
  })
}

async function shutdown(signal) {
  console.log(`\n🛑 Received ${signal}, shutting down gracefully...`)
  for (const entry of Array.from(clients)) {
    try {
      entry.res.end()
    } catch {}
    removeSseClient(entry)
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end().catch(() => {})
  process.exit(0)
}

process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGINT", () => shutdown("SIGINT"))

start().catch((err) => {
  console.error("Failed to start:", err)
  process.exit(1)
})
