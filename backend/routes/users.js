const router = require("express").Router()
const bcrypt = require("bcryptjs")
const crypto = require("crypto")
const { rateLimit, ipKeyGenerator } = require("express-rate-limit")
const { pool } = require("../database")
const { authMiddleware } = require("../middleware/auth")
const { validateUserCreate } = require("../middleware/validate")

const USER_SELECT_COLS =
  "id, member_id, name, department, role, username, email, email_verified, position, gender, phone, avatar_url, created_at"

const ALLOWED_GENDERS = new Set(["", "ไม่ระบุ", "ชาย", "หญิง"])
const MAX_AVATAR_LEN = 500_000
const isDev = process.env.NODE_ENV === "development"

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

// Per-user limiters for sensitive password/email endpoints
const passwordCheckLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.user?.id
      ? `pwd:${req.user.id}`
      : `pwd-ip:${ipKeyGenerator(req.ip || "0.0.0.0")}`,
  message: { error: "ตรวจสอบรหัสผ่านผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่" },
})

const emailDispatchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const actor = req.user?.id || ipKeyGenerator(req.ip || "0.0.0.0")
    return `mail:${actor}:${req.params.id || ""}`
  },
  message: { error: "ส่งอีเมลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
})

function serializeUser(u) {
  return {
    id: u.id,
    member_id: u.member_id || null,
    name: u.name,
    department: u.department,
    role: u.role,
    username: u.username,
    email: u.email,
    emailVerified: Boolean(u.email_verified),
    email_verified: Boolean(u.email_verified),
    position: u.position || "",
    gender: u.gender || "",
    phone: u.phone || "",
    avatarUrl: u.avatar_url || "",
    createdAt: u.created_at,
  }
}

function sanitizeOptionalText(val, maxLen) {
  if (val === undefined) return { provided: false }
  if (val === null) return { provided: true, value: null }
  if (typeof val !== "string") return { error: "รูปแบบข้อมูลไม่ถูกต้อง" }
  const cleaned = val.replace(/\0/g, "").trim()
  if (cleaned.length > maxLen) {
    return { error: `ข้อมูลต้องมีความยาวไม่เกิน ${maxLen} ตัวอักษร` }
  }
  return { provided: true, value: cleaned || null }
}

function sanitizeAvatarUrl(raw) {
  if (raw === undefined) return { provided: false }
  if (raw === null || raw === "") return { provided: true, value: null }
  if (typeof raw !== "string") return { error: "รูปแบบรูปโปรไฟล์ไม่ถูกต้อง" }
  const trimmed = raw.trim()
  if (!trimmed) return { provided: true, value: null }
  if (trimmed.length > MAX_AVATAR_LEN) {
    return { error: "ขนาดรูปโปรไฟล์ใหญ่เกินไป กรุณาเลือกรูปภาพที่มีขนาดเล็กลง" }
  }
  const isImageDataUrl = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  const isSafeRelativePath = /^\/[A-Za-z0-9/_.-]+$/.test(trimmed) && !trimmed.includes("..")
  if (!isImageDataUrl && !isSafeRelativePath) {
    return { error: "รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น" }
  }
  return { provided: true, value: trimmed }
}

// GET /api/users/me — current authenticated user profile
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = $1`,
      [req.user.id],
    )
    if (result.rows.length === 0) return res.status(404).json({ error: "User not found" })
    res.json(serializeUser(result.rows[0]))
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// GET /api/users — admin only
router.get("/", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })
  try {
    const result = await pool.query(
      `SELECT ${USER_SELECT_COLS} FROM users ORDER BY name`,
    )
    res.json(result.rows.map(serializeUser))
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/users — admin creates user
router.post("/", authMiddleware, validateUserCreate, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })
  const { name, department, role, username, email, password } = req.body
  if (!name || !email || !password)
    return res.status(400).json({ error: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" })

  const posCheck = sanitizeOptionalText(req.body.position, 100)
  if (posCheck.error) return res.status(400).json({ error: posCheck.error })
  const genderCheck = sanitizeOptionalText(req.body.gender, 20)
  if (genderCheck.error) return res.status(400).json({ error: genderCheck.error })
  if (genderCheck.provided && genderCheck.value && !ALLOWED_GENDERS.has(genderCheck.value)) {
    return res.status(400).json({ error: "ค่าเพศไม่ถูกต้อง" })
  }
  const phoneCheck = sanitizeOptionalText(req.body.phone, 40)
  if (phoneCheck.error) return res.status(400).json({ error: phoneCheck.error })
  const avatarCheck = sanitizeAvatarUrl(req.body.avatarUrl)
  if (avatarCheck.error) return res.status(400).json({ error: avatarCheck.error })

  try {
    const hash = await bcrypt.hash(password, 10)
    const id = "u" + Date.now() + "_" + crypto.randomBytes(3).toString("hex")
    const emailNorm = email.toLowerCase().trim()
    const uname = username ? username.trim() : emailNorm

    let memberId
    let isUnique = false
    while (!isUnique) {
      memberId = String(crypto.randomInt(10000000, 100000000))
      const check = await pool.query("SELECT id FROM users WHERE member_id = $1", [memberId])
      if (check.rows.length === 0) isUnique = true
    }

    const inserted = await pool.query(
      `INSERT INTO users (id, name, department, role, username, email, password, member_id, position, gender, phone, avatar_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING ${USER_SELECT_COLS}`,
      [
        id,
        name,
        department || "-",
        role || "user",
        uname,
        emailNorm,
        hash,
        memberId,
        posCheck.provided ? posCheck.value : null,
        genderCheck.provided ? genderCheck.value : null,
        phoneCheck.provided ? phoneCheck.value : null,
        avatarCheck.provided ? avatarCheck.value : null,
      ],
    )
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.status(201).json(serializeUser(inserted.rows[0]))
  } catch (err) {
    if (err.code === "23505")
      return res.status(409).json({ error: "อีเมลหรือชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" })
    res.status(500).json({ error: "Server error" })
  }
})

// PUT /api/users/:id — admin edits user OR user edits themselves
router.put("/:id", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin" && req.user.id !== req.params.id)
    return res.status(403).json({ error: "Forbidden" })
  const { name, role: reqRole, username, email, password, currentPassword } = req.body
  let { department } = req.body
  if (!name || !String(name).trim() || !reqRole)
    return res.status(400).json({ error: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" })

  const isAdmin = req.user.role === "admin"
  const isSelf = req.user.id === req.params.id

  // Security C2: Non-admins CANNOT overwrite password via PUT (must use PATCH /:id/password with oldPassword)
  if (!isAdmin && password !== undefined && password !== null && password !== "") {
    return res.status(403).json({
      error: "กรุณาเปลี่ยนรหัสผ่านผ่านเมนูเปลี่ยนรหัสผ่านและยืนยันรหัสผ่านเดิม",
    })
  }

  const cleanName = String(name).replace(/\0/g, "").trim()
  if (cleanName.length > 100) {
    return res.status(400).json({ error: "ชื่อ-นามสกุลต้องไม่เกิน 100 ตัวอักษร" })
  }

  if (email !== undefined && email !== null && String(email).trim() !== "") {
    const emailCandidate = String(email).trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate)) {
      return res.status(400).json({ error: "รูปแบบอีเมลไม่ถูกต้อง" })
    }
  }

  if (isAdmin && password !== undefined && password !== null && password !== "") {
    if (typeof password !== "string" || password.length < 6 || password.length > 200) {
      return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" })
    }
  }

  const posCheck = sanitizeOptionalText(req.body.position, 100)
  if (posCheck.error) return res.status(400).json({ error: posCheck.error })
  const genderCheck = sanitizeOptionalText(req.body.gender, 20)
  if (genderCheck.error) return res.status(400).json({ error: genderCheck.error })
  if (genderCheck.provided && genderCheck.value && !ALLOWED_GENDERS.has(genderCheck.value)) {
    return res.status(400).json({ error: "ค่าเพศไม่ถูกต้อง" })
  }
  const phoneCheck = sanitizeOptionalText(req.body.phone, 40)
  if (phoneCheck.error) return res.status(400).json({ error: phoneCheck.error })
  const avatarCheck = sanitizeAvatarUrl(req.body.avatarUrl)
  if (avatarCheck.error) return res.status(400).json({ error: avatarCheck.error })

  try {
    const userRes = await pool.query(
      `SELECT ${USER_SELECT_COLS}, password FROM users WHERE id = $1`,
      [req.params.id],
    )
    if (userRes.rows.length === 0) return res.status(404).json({ error: "User not found" })

    const existing = userRes.rows[0]
    const prevDepartment = existing.department
    // Non-admins cannot change their own role
    const role = isAdmin && (reqRole === "admin" || reqRole === "user") ? reqRole : existing.role
    const isRoleChanged = role !== existing.role
    // Non-admins cannot change department while pending admin approval
    const prevIsPending = !prevDepartment || prevDepartment === "รอการตรวจสอบ" || prevDepartment === "-"
    if (!isAdmin && prevIsPending) department = prevDepartment
    const newEmail = email && String(email).trim() ? String(email).toLowerCase().trim() : existing.email
    const newUsername = username && String(username).trim() ? String(username).trim() : existing.username
    const isEmailChanged = Boolean(email && (existing.email || "").toLowerCase() !== newEmail)

    // Security C2: Self-service email change MUST verify currentPassword on server
    if (isSelf && isEmailChanged) {
      if (!currentPassword || typeof currentPassword !== "string") {
        return res.status(400).json({ error: "กรุณายืนยันรหัสผ่านปัจจุบันก่อนเปลี่ยนอีเมล" })
      }
      const pwdOk = await bcrypt.compare(currentPassword, existing.password)
      if (!pwdOk) {
        return res.status(400).json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง ไม่สามารถเปลี่ยนอีเมลได้" })
      }
    }

    const nextPosition = posCheck.provided ? posCheck.value : existing.position
    const nextGender = genderCheck.provided ? genderCheck.value : existing.gender
    const nextPhone = phoneCheck.provided ? phoneCheck.value : existing.phone
    const nextAvatarUrl = avatarCheck.provided ? avatarCheck.value : existing.avatar_url

    // Bump token_version when admin changes another user's role or password
    const bumpTokenVersion = Boolean((isAdmin && password) || isRoleChanged)

    let updatedRow
    if (isAdmin && password) {
      const hash = await bcrypt.hash(password, 10)
      const q = await pool.query(
        `UPDATE users
         SET name = $1,
             department = $2,
             role = $3,
             username = $4,
             email = $5,
             password = $6,
             email_verified = CASE WHEN $7 THEN FALSE ELSE email_verified END,
             position = $8,
             gender = $9,
             phone = $10,
             avatar_url = $11,
             token_version = COALESCE(token_version, 0) + 1
         WHERE id = $12
         RETURNING ${USER_SELECT_COLS}`,
        [
          cleanName,
          department || "-",
          role,
          newUsername,
          newEmail,
          hash,
          isEmailChanged,
          nextPosition,
          nextGender,
          nextPhone,
          nextAvatarUrl,
          req.params.id,
        ],
      )
      updatedRow = q.rows[0]
    } else {
      const q = await pool.query(
        `UPDATE users
         SET name = $1,
             department = $2,
             role = $3,
             username = $4,
             email = $5,
             email_verified = CASE WHEN $6 THEN FALSE ELSE email_verified END,
             position = $7,
             gender = $8,
             phone = $9,
             avatar_url = $10,
             token_version = CASE WHEN $11 THEN COALESCE(token_version, 0) + 1 ELSE token_version END
         WHERE id = $12
         RETURNING ${USER_SELECT_COLS}`,
        [
          cleanName,
          department || "-",
          role,
          newUsername,
          newEmail,
          isEmailChanged,
          nextPosition,
          nextGender,
          nextPhone,
          nextAvatarUrl,
          bumpTokenVersion,
          req.params.id,
        ],
      )
      updatedRow = q.rows[0]
    }

    if (req.notifyClients) req.notifyClients("update", req.user.id)

    const wasPending = !prevDepartment || prevDepartment === "รอการตรวจสอบ" || prevDepartment === "-"
    const isNowApproved = Boolean(
      department && String(department).trim() !== "" && department !== "รอการตรวจสอบ" && department !== "-",
    )
    if (req.user.role === "admin" && wasPending && isNowApproved && req.notifyUser) {
      req.notifyUser(req.params.id, "user_approved")
    }

    res.json(serializeUser(updatedRow))
  } catch (err) {
    if (err.code === "23505")
      return res.status(409).json({ error: "อีเมลหรือชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" })
    res.status(500).json({ error: "Server error" })
  }
})

// DELETE /api/users/:id — admin deletes user (transactional)
router.delete("/:id", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })
  if (req.params.id === req.user.id)
    return res.status(400).json({ error: "ไม่สามารถลบบัญชีของตนเองได้" })

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const exists = await client.query("SELECT id FROM users WHERE id = $1", [req.params.id])
    if (exists.rows.length === 0) {
      await client.query("ROLLBACK")
      return res.status(404).json({ error: "User not found" })
    }
    await client.query("DELETE FROM bookings WHERE user_id = $1", [req.params.id])
    await client.query("DELETE FROM users WHERE id = $1", [req.params.id])
    await client.query("COMMIT")

    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// POST /api/users/:id/verify-password — verify own password (rate-limited)
router.post("/:id/verify-password", authMiddleware, passwordCheckLimiter, async (req, res) => {
  if (req.params.id !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" })
  }
  const { password } = req.body || {}
  if (!password) return res.status(400).json({ error: "กรุณากรอกรหัสผ่าน" })
  try {
    const userRes = await pool.query("SELECT password FROM users WHERE id = $1", [req.params.id])
    if (userRes.rows.length === 0) return res.status(404).json({ error: "User not found" })
    const match = await bcrypt.compare(password, userRes.rows[0].password)
    if (!match) return res.status(400).json({ error: "รหัสผ่านไม่ถูกต้อง" })
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// PATCH /api/users/:id/password — change password & revoke older tokens
router.patch("/:id/password", authMiddleware, passwordCheckLimiter, async (req, res) => {
  if (req.params.id !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" })
  }
  const { oldPassword, password } = req.body || {}
  if (!password || typeof password !== "string") {
    return res.status(400).json({ error: "กรุณาระบุรหัสผ่านใหม่" })
  }
  if (password.length < 6 || password.length > 200) {
    return res.status(400).json({ error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" })
  }

  try {
    if (req.params.id === req.user.id) {
      if (!oldPassword) return res.status(400).json({ error: "กรุณาระบุรหัสผ่านเดิม" })
      if (oldPassword === password) {
        return res.status(400).json({ error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม" })
      }
      const userRes = await pool.query("SELECT password FROM users WHERE id = $1", [req.params.id])
      if (userRes.rows.length === 0) return res.status(404).json({ error: "User not found" })
      const match = await bcrypt.compare(oldPassword, userRes.rows[0].password)
      if (!match) return res.status(400).json({ error: "รหัสผ่านเดิมไม่ถูกต้อง" })
    }

    const hash = await bcrypt.hash(password, 10)
    const updated = await pool.query(
      "UPDATE users SET password = $1, token_version = COALESCE(token_version, 0) + 1 WHERE id = $2 RETURNING id, role, token_version",
      [hash, req.params.id],
    )

    // If user changed their own password, issue a fresh access token so their current session stays alive while all other sessions are revoked
    let newToken
    if (req.params.id === req.user.id && updated.rows[0]) {
      const jwt = require("jsonwebtoken")
      newToken = jwt.sign(
        {
          id: updated.rows[0].id,
          type: "access",
          tv: Number(updated.rows[0].token_version || 0),
          role: updated.rows[0].role,
        },
        process.env.JWT_SECRET,
        { expiresIn: "8h" },
      )
    }

    res.json({ success: true, ...(newToken ? { token: newToken } : {}) })
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/users/:id/send-reset — admin sends password reset email
router.post("/:id/send-reset", authMiddleware, emailDispatchLimiter, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })

  try {
    const result = await pool.query(
      "SELECT id, name, username, email FROM users WHERE id = $1",
      [req.params.id],
    )
    if (result.rows.length === 0)
      return res.status(404).json({ error: "User not found" })
    if (!result.rows[0].email)
      return res.status(400).json({ error: "ผู้ใช้งานนี้ไม่มีที่อยู่อีเมล" })

    const user = result.rows[0]
    const token = crypto.randomBytes(32).toString("hex")
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

    await pool.query(
      "UPDATE password_reset_tokens SET used = TRUE WHERE user_id = $1 AND used = FALSE",
      [user.id],
    )
    await pool.query(
      "INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)",
      [user.id, token, expiresAt],
    )

    const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:8443").replace(/\/$/, "")
    const resetLink = `${frontendUrl}/reset-password?reset_token=${token}`

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      if (isDev) {
        console.warn("⚠️  [DEV] RESEND_API_KEY not set — returning reset link in dev mode only")
        return res.json({
          success: true,
          dev_token: token,
          reset_link: resetLink,
          message: "Dev mode: RESEND_API_KEY not set",
        })
      }
      return res.status(503).json({
        error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า (RESEND_API_KEY) กรุณาติดต่อผู้ดูแลระบบเซิร์ฟเวอร์",
      })
    }

    const { Resend } = require("resend")
    const resend = new Resend(apiKey)
    const fromEmail = process.env.SMTP_FROM || "onboarding@resend.dev"
    const hospitalName = "eBooking Samkhok Hospital"

    const { error: emailError } = await resend.emails.send({
      from: `${hospitalName} <${fromEmail}>`,
      to: [user.email],
      subject: "รีเซ็ตรหัสผ่าน — ระบบจองห้องประชุม โรงพยาบาลสามโคก",
      html: `
<!DOCTYPE html>
<html lang="th">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Sarabun',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#1d4ed8,#0e7490);padding:32px 40px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:800;">โรงพยาบาลสามโคก</h1>
            <p style="margin:6px 0 0;color:#bfdbfe;font-size:13px;">ระบบจองห้องประชุมออนไลน์</p>
          </td>
        </tr>
        <tr>
          <td style="padding:40px;">
            <h2 style="margin:0 0 8px;color:#1e293b;font-size:18px;">สวัสดีคุณ ${escapeHtml(user.name)}</h2>
            <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
              ผู้ดูแลระบบได้ส่งคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีของคุณ<br>
              กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่ ลิงก์นี้จะหมดอายุภายใน <strong>1 ชั่วโมง</strong>
            </p>
            <div style="text-align:center;margin:32px 0;">
              <a href="${resetLink}"
                 style="display:inline-block;background:linear-gradient(135deg,#1d4ed8,#0e7490);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:12px;font-size:15px;font-weight:700;letter-spacing:0.3px;">
                ตั้งรหัสผ่านใหม่
              </a>
            </div>
            <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.6;">
              หากคุณไม่ได้ร้องขอการรีเซ็ตรหัสผ่าน กรุณาเพิกเฉยต่ออีเมลนี้หรือติดต่อผู้ดูแลระบบทันที
            </p>
            <hr style="margin:28px 0;border:none;border-top:1px solid #e2e8f0;">
            <p style="margin:0;color:#94a3b8;font-size:11px;">
              ลิงก์นี้จะใช้ได้ถึง: <strong>${escapeHtml(expiresAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }))}</strong><br>
              อีเมลนี้ส่งถึง: ${escapeHtml(user.email)}
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f8fafc;padding:20px 40px;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="margin:0;color:#94a3b8;font-size:11px;">โรงพยาบาลสามโคก • ระบบจองห้องประชุมออนไลน์</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
    })

    if (emailError) {
      console.error("Resend error:", emailError)
      return res.status(503).json({ error: "ไม่สามารถส่งอีเมลได้ในขณะนี้ กรุณาตรวจสอบการตั้งค่าอีเมล" })
    }

    res.json({ success: true, message: "ส่งอีเมลรีเซ็ตรหัสผ่านเรียบร้อยแล้ว" })
  } catch (err) {
    console.error("send-reset error:", err)
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/users/:id/send-verify-email
router.post("/:id/send-verify-email", authMiddleware, emailDispatchLimiter, async (req, res) => {
  if (req.user.role !== "admin" && req.user.id !== req.params.id) {
    return res.status(403).json({ error: "Forbidden" })
  }

  try {
    const result = await pool.query(
      "SELECT id, member_id, name, username, email, email_verified FROM users WHERE id = $1",
      [req.params.id],
    )
    if (result.rows.length === 0) return res.status(404).json({ error: "User not found" })

    const user = result.rows[0]
    if (!user.email) {
      return res.status(400).json({ error: "ไม่พบที่อยู่อีเมลของบัญชีนี้" })
    }
    if (user.email_verified) {
      return res.status(400).json({ error: "อีเมลนี้ได้รับการยืนยันแล้ว" })
    }

    const token = crypto.randomBytes(32).toString("hex")
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

    await pool.query(
      "UPDATE email_verify_tokens SET used = TRUE WHERE user_id = $1 AND used = FALSE",
      [user.id],
    )
    await pool.query(
      "INSERT INTO email_verify_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)",
      [user.id, token, expiresAt],
    )

    const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:8443").replace(/\/$/, "")
    const verifyLink = `${frontendUrl}/verify-email?verify_email_token=${token}`

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      if (isDev) {
        return res.json({
          success: true,
          dev_token: token,
          verify_link: verifyLink,
          message: "Dev mode: RESEND_API_KEY not set",
        })
      }
      return res.status(503).json({
        error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า กรุณาติดต่อผู้ดูแลระบบ",
      })
    }

    const { Resend } = require("resend")
    const resend = new Resend(apiKey)
    const fromEmail = process.env.SMTP_FROM || "onboarding@resend.dev"
    const hospitalName = "eBooking Samkhok Hospital"

    const { error: emailError } = await resend.emails.send({
      from: `${hospitalName} <${fromEmail}>`,
      to: [user.email],
      subject: "ยืนยันอีเมลของคุณ — ระบบจองห้องประชุม โรงพยาบาลสามโคก",
      html: `
<!DOCTYPE html>
<html lang="th">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Sarabun',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#1d4ed8,#0e7490);padding:32px 40px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:800;">โรงพยาบาลสามโคก</h1>
            <p style="margin:6px 0 0;color:#bfdbfe;font-size:13px;">ระบบจองห้องประชุมออนไลน์</p>
          </td>
        </tr>
        <tr>
          <td style="padding:40px;">
            <h2 style="margin:0 0 8px;color:#1e293b;font-size:18px;">สวัสดีคุณ ${escapeHtml(user.name)}</h2>
            <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
              กรุณากดปุ่มด้านล่างเพื่อยืนยันที่อยู่อีเมลของคุณ ลิงก์นี้จะหมดอายุภายใน <strong>24 ชั่วโมง</strong>
            </p>
            <div style="text-align:center;margin:32px 0;">
              <a href="${verifyLink}"
                 style="display:inline-block;background:linear-gradient(135deg,#1d4ed8,#0e7490);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:12px;font-size:15px;font-weight:700;letter-spacing:0.3px;">
                ยืนยันอีเมล
              </a>
            </div>
            <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.6;">
              หากคุณไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยต่ออีเมลนี้
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
    })

    if (emailError) {
      console.error("Resend error:", JSON.stringify(emailError))
      return res.status(503).json({ error: "ไม่สามารถส่งอีเมลยืนยันได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง" })
    }

    res.json({ success: true, message: "ส่งลิงก์ยืนยันไปยังอีเมลของคุณแล้ว" })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

module.exports = router
