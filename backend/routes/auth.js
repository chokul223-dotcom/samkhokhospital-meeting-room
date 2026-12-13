const router = require("express").Router()
const bcrypt = require("bcryptjs")
const crypto = require("crypto")
const jwt = require("jsonwebtoken")
const { rateLimit, ipKeyGenerator } = require("express-rate-limit")
const { pool } = require("../database")
const { validateLogin, validateRegister } = require("../middleware/validate")

const MAX_OTP_ATTEMPTS = 5
const isDev = process.env.NODE_ENV === "development"

function getTrustedDeviceSecret() {
  return `${process.env.JWT_SECRET}:trusted_device`
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function serializeAuthUser(user) {
  return {
    id: user.id,
    name: user.name,
    department: user.department,
    role: user.role,
    username: user.username,
    email: user.email,
    emailVerified: Boolean(user.email_verified),
    member_id: user.member_id || null,
    position: user.position || "",
    gender: user.gender || "",
    phone: user.phone || "",
    avatarUrl: user.avatar_url || "",
  }
}

function signAccessToken(user, expiresIn = "8h") {
  return jwt.sign(
    {
      id: user.id,
      type: "access",
      tv: Number(user.token_version || 0),
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn },
  )
}

// Per-account rate limiters (safe for hospital shared NAT while stopping brute force)
const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = String(req.body?.email || "").toLowerCase().trim()
    return email ? `login:${email}` : `login-ip:${ipKeyGenerator(req.ip || "0.0.0.0")}`
  },
  message: { error: "ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่" },
})

const otpVerifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.body?.userId
      ? `otp:${String(req.body.userId)}`
      : `otp-ip:${ipKeyGenerator(req.ip || "0.0.0.0")}`,
  message: { error: "กรอกรหัสยืนยันผิดหลายครั้งเกินไป กรุณาขอรหัสใหม่" },
})

const emailActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const idKey = String(req.body?.email || req.body?.userId || "").toLowerCase().trim()
    return idKey
      ? `email-act:${idKey}`
      : `email-act-ip:${ipKeyGenerator(req.ip || "0.0.0.0")}`
  },
  message: { error: "ส่งอีเมลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
})

async function dispatchOtpEmail(user, otp) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    if (isDev) {
      console.warn(`[DEV OTP] user=${user.email} otp=${otp}`)
      return { sent: true, devMode: true }
    }
    return { sent: false, error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า กรุณาติดต่อผู้ดูแลระบบ" }
  }
  const { Resend } = require("resend")
  const resend = new Resend(apiKey)
  const { error } = await resend.emails.send({
    from: process.env.SMTP_FROM || "eBooking Samkhok Hospital <onboarding@resend.dev>",
    to: [user.email],
    subject: "รหัสยืนยันการเข้าสู่ระบบ (2FA) - ระบบจองห้องประชุม โรงพยาบาลสามโคก",
    html: `
      <div style="font-family: 'Sarabun', Arial, sans-serif; text-align: center; padding: 24px; color: #1e293b;">
        <h2 style="margin: 0 0 8px;">สวัสดีคุณ ${escapeHtml(user.name)}</h2>
        <p style="margin: 0 0 16px; color: #475569;">รหัสยืนยันตัวตน 6 หลักสำหรับเข้าสู่ระบบของคุณคือ</p>
        <h1 style="font-size: 34px; letter-spacing: 6px; color: #2563eb; margin: 16px 0;">${escapeHtml(otp)}</h1>
        <p style="font-size: 13px; color: #64748b;">รหัสนี้มีอายุการใช้งาน 10 นาที โปรดอย่านำรหัสนี้ไปให้ผู้อื่น</p>
      </div>
    `,
  })
  if (error) {
    console.error("[2FA EMAIL ERROR]", error)
    return { sent: false, error: "ไม่สามารถส่งรหัส OTP ไปยังอีเมลได้ กรุณาลองใหม่อีกครั้ง" }
  }
  return { sent: true }
}

// POST /api/auth/register — public, register new user (pending approval)
router.post("/register", validateRegister, async (req, res) => {
  const { email, username, password, name } = req.body
  if (!email || !password || !name)
    return res.status(400).json({ error: "Missing required fields" })
  if (password.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters" })

  try {
    const emailNorm = email.toLowerCase().trim()
    // Default username to full normalized email to prevent local-part collisions across domains
    const uname = username ? username.trim() : emailNorm
    const existing = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2",
      [emailNorm, uname.toLowerCase()],
    )
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "อีเมลหรือชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" })
    }

    const hash = await bcrypt.hash(password, 10)
    const id = "u" + Date.now() + "_" + crypto.randomBytes(3).toString("hex")

    let memberId
    let isUnique = false
    while (!isUnique) {
      memberId = String(crypto.randomInt(10000000, 100000000))
      const check = await pool.query("SELECT id FROM users WHERE member_id = $1", [memberId])
      if (check.rows.length === 0) isUnique = true
    }

    await pool.query(
      "INSERT INTO users (id, name, department, role, username, email, password, member_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
      [id, name.trim(), "รอการตรวจสอบ", "user", uname, emailNorm, hash, memberId],
    )

    if (req.notifyClients) req.notifyClients("user_registered", id)

    res.status(201).json({
      success: true,
      user: {
        id,
        name: name.trim(),
        department: "รอการตรวจสอบ",
        role: "user",
        username: uname,
        email: emailNorm,
        member_id: memberId,
      },
    })
  } catch (err) {
    console.error("register error:", err)
    if (err.code === "23505")
      return res.status(409).json({ error: "อีเมลหรือชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" })
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/auth/login
router.post("/login", loginAccountLimiter, validateLogin, async (req, res) => {
  const { email, password, trustedDeviceToken, rememberMe } = req.body
  if (!email || !password)
    return res.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" })

  try {
    const result = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1", [
      email.toLowerCase().trim(),
    ])
    const user = result.rows[0]
    if (!user) {
      // Unified error message prevents account enumeration
      return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" })
    }

    const match = await bcrypt.compare(password, user.password)
    if (!match) {
      return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" })
    }

    const sessionTtl = rememberMe ? "7d" : "8h"

    // Check trusted device token (verified strictly with dedicated secret + token_version)
    if (trustedDeviceToken) {
      try {
        const decoded = jwt.verify(trustedDeviceToken, getTrustedDeviceSecret())
        if (
          decoded.id === user.id &&
          decoded.type === "trusted_device" &&
          Number(decoded.tv ?? 0) === Number(user.token_version || 0)
        ) {
          const token = signAccessToken(user, sessionTtl)
          return res.json({
            token,
            user: serializeAuthUser(user),
          })
        }
      } catch {
        // Token invalid/expired/revoked — fall through to 2FA
      }
    }

    // If email is not verified yet, log in directly
    if (!user.email_verified) {
      const token = signAccessToken(user, sessionTtl)
      return res.json({
        token,
        user: serializeAuthUser(user),
      })
    }

    // Generate cryptographically secure 6-digit OTP
    const otp = String(crypto.randomInt(100000, 1000000))
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

    await pool.query("UPDATE two_factor_tokens SET used = TRUE WHERE user_id = $1 AND used = FALSE", [user.id])
    await pool.query(
      "INSERT INTO two_factor_tokens (user_id, token, expires_at, attempts) VALUES ($1, $2, $3, 0)",
      [user.id, otp, expiresAt],
    )

    const mailRes = await dispatchOtpEmail(user, otp)
    if (!mailRes.sent) {
      return res.status(503).json({ error: mailRes.error })
    }

    res.json({
      require2FA: true,
      userId: user.id,
      email: user.email,
      message: "ส่งรหัสยืนยัน 6 หลักไปยังอีเมลของคุณแล้ว",
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/auth/resend-2fa — resend OTP with rate-limit protection
router.post("/resend-2fa", emailActionLimiter, async (req, res) => {
  const { userId } = req.body || {}
  if (!userId) return res.status(400).json({ error: "Missing userId" })

  try {
    const userRes = await pool.query("SELECT * FROM users WHERE id = $1", [userId])
    const user = userRes.rows[0]
    if (!user || !user.email_verified) {
      return res.status(400).json({ error: "ไม่สามารถส่งรหัสยืนยันใหม่ได้" })
    }

    // Ensure there was a recent 2FA challenge within last 15 minutes
    const recentChallenge = await pool.query(
      "SELECT id FROM two_factor_tokens WHERE user_id = $1 AND created_at > NOW() - INTERVAL '15 minutes' LIMIT 1",
      [userId],
    )
    if (recentChallenge.rows.length === 0) {
      return res.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่านใหม่อีกครั้ง" })
    }

    const otp = String(crypto.randomInt(100000, 1000000))
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)
    await pool.query("UPDATE two_factor_tokens SET used = TRUE WHERE user_id = $1 AND used = FALSE", [userId])
    await pool.query(
      "INSERT INTO two_factor_tokens (user_id, token, expires_at, attempts) VALUES ($1, $2, $3, 0)",
      [userId, otp, expiresAt],
    )

    const mailRes = await dispatchOtpEmail(user, otp)
    if (!mailRes.sent) {
      return res.status(503).json({ error: mailRes.error })
    }

    res.json({ success: true, message: "ส่งรหัสยืนยันใหม่ไปยังอีเมลของคุณแล้ว" })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/auth/verify-2fa
router.post("/verify-2fa", otpVerifyLimiter, async (req, res) => {
  const { userId, code, rememberMe } = req.body || {}
  if (!userId || !code) return res.status(400).json({ error: "กรุณากรอกรหัสยืนยัน 6 หลัก" })

  const cleanCode = String(code).trim()
  const client = await pool.connect()
  try {
    await client.query("BEGIN")

    const activeRes = await client.query(
      `SELECT * FROM two_factor_tokens
       WHERE user_id = $1 AND used = FALSE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1
       FOR UPDATE`,
      [userId],
    )

    if (activeRes.rows.length === 0) {
      await client.query("ROLLBACK")
      return res.status(401).json({ error: "รหัสยืนยันไม่ถูกต้อง หรือหมดอายุแล้ว" })
    }

    const activeToken = activeRes.rows[0]
    if (activeToken.token !== cleanCode) {
      const nextAttempts = Number(activeToken.attempts || 0) + 1
      const exhausted = nextAttempts >= MAX_OTP_ATTEMPTS
      await client.query(
        "UPDATE two_factor_tokens SET attempts = $1, used = $2 WHERE id = $3",
        [nextAttempts, exhausted, activeToken.id],
      )
      await client.query("COMMIT")
      return res.status(401).json({
        error: exhausted
          ? "กรอกรหัสผิดเกินจำนวนครั้งที่กำหนด กรุณากดขอรหัสยืนยันใหม่"
          : `รหัสยืนยันไม่ถูกต้อง (เหลือโอกาสอีก ${MAX_OTP_ATTEMPTS - nextAttempts} ครั้ง)`,
      })
    }

    await client.query("UPDATE two_factor_tokens SET used = TRUE WHERE id = $1", [activeToken.id])

    const userResult = await client.query("SELECT * FROM users WHERE id = $1", [userId])
    const user = userResult.rows[0]
    if (!user) {
      await client.query("ROLLBACK")
      return res.status(401).json({ error: "ไม่พบบัญชีผู้ใช้งาน" })
    }

    await client.query("COMMIT")

    const token = signAccessToken(user, rememberMe ? "7d" : "8h")

    let trustedDeviceToken = undefined
    if (rememberMe) {
      trustedDeviceToken = jwt.sign(
        {
          id: user.id,
          type: "trusted_device",
          tv: Number(user.token_version || 0),
        },
        getTrustedDeviceSecret(),
        { expiresIn: "30d" },
      )
    }

    res.json({
      token,
      trustedDeviceToken,
      user: serializeAuthUser(user),
    })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// POST /api/auth/forgot-password — public self-service password reset request
router.post("/forgot-password", emailActionLimiter, async (req, res) => {
  const emailRaw = String(req.body?.email || "").toLowerCase().trim()
  if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    return res.status(400).json({ error: "กรุณาระบุรูปแบบอีเมลให้ถูกต้อง" })
  }

  const genericOk = {
    success: true,
    message:
      "หากอีเมลนี้ลงทะเบียนอยู่ในระบบ เราได้ส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปยังกล่องข้อความของคุณแล้ว",
  }

  try {
    const userRes = await pool.query(
      "SELECT id, name, email FROM users WHERE LOWER(email) = $1",
      [emailRaw],
    )
    if (userRes.rows.length === 0) {
      return res.json(genericOk)
    }

    const user = userRes.rows[0]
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
        console.warn(`[DEV FORGOT PASSWORD] email=${user.email} link=${resetLink}`)
        return res.json(genericOk)
      }
      return res.status(503).json({
        error: "ระบบส่งอีเมลไม่พร้อมใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ",
      })
    }

    const { Resend } = require("resend")
    const resend = new Resend(apiKey)
    const fromEmail = process.env.SMTP_FROM || "onboarding@resend.dev"

    const { error: emailError } = await resend.emails.send({
      from: `eBooking Samkhok Hospital <${fromEmail}>`,
      to: [user.email],
      subject: "คำขอตั้งรหัสผ่านใหม่ — ระบบจองห้องประชุม โรงพยาบาลสามโคก",
      html: `
<!DOCTYPE html>
<html lang="th">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Sarabun',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#3b1170,#6d28d9);padding:28px 36px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:800;">โรงพยาบาลสามโคก</h1>
            <p style="margin:6px 0 0;color:#e9d5ff;font-size:13px;">ระบบจองห้องประชุมออนไลน์</p>
          </td>
        </tr>
        <tr>
          <td style="padding:36px;">
            <h2 style="margin:0 0 8px;color:#1e293b;font-size:18px;">สวัสดีคุณ ${escapeHtml(user.name)}</h2>
            <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
              เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ กรุณากดปุ่มด้านล่างเพื่อกำหนดรหัสผ่านใหม่ ลิงก์นี้จะหมดอายุภายใน <strong>1 ชั่วโมง</strong>
            </p>
            <div style="text-align:center;margin:28px 0;">
              <a href="${resetLink}" style="display:inline-block;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:12px;font-size:15px;font-weight:700;">
                ตั้งรหัสผ่านใหม่
              </a>
            </div>
            <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.6;">
              หากคุณไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยต่ออีเมลฉบับนี้ รหัสผ่านเดิมของคุณจะยังคงปลอดภัย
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
      console.error("[FORGOT PASSWORD EMAIL ERROR]", emailError)
      return res.status(503).json({
        error: "ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือติดต่อผู้ดูแลระบบ",
      })
    }

    res.json(genericOk)
  } catch (err) {
    console.error("forgot-password error:", err)
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/auth/reset-password — transactional, revokes existing sessions via token_version
router.post("/reset-password", async (req, res) => {
  const { token, password } = req.body || {}
  if (!token || !password)
    return res.status(400).json({ error: "Missing token or password" })
  if (typeof password !== "string" || password.length < 6 || password.length > 200)
    return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" })

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const result = await client.query(
      `SELECT prt.* FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE prt.token = $1 AND prt.used = FALSE AND prt.expires_at > NOW()
       FOR UPDATE`,
      [token],
    )
    if (result.rows.length === 0) {
      await client.query("ROLLBACK")
      return res.status(400).json({ error: "ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว" })
    }

    const row = result.rows[0]
    const hash = await bcrypt.hash(password, 10)

    await client.query(
      "UPDATE users SET password = $1, token_version = COALESCE(token_version, 0) + 1 WHERE id = $2",
      [hash, row.user_id],
    )
    await client.query("UPDATE password_reset_tokens SET used = TRUE WHERE id = $1", [row.id])
    await client.query("COMMIT")

    res.json({ success: true, message: "รีเซ็ตรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// GET /api/auth/verify-reset-token — check if token is still valid
router.get("/verify-reset-token", async (req, res) => {
  const { token } = req.query
  if (!token) return res.status(400).json({ valid: false })

  try {
    const result = await pool.query(
      `SELECT prt.expires_at, u.name, u.username
       FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE prt.token = $1 AND prt.used = FALSE AND prt.expires_at > NOW()`,
      [token],
    )
    if (result.rows.length === 0) return res.json({ valid: false })
    const row = result.rows[0]
    res.json({ valid: true, name: row.name, username: row.username, expiresAt: row.expires_at })
  } catch {
    res.status(500).json({ valid: false })
  }
})

// POST /api/auth/verify-email — transactional email verification
router.post("/verify-email", async (req, res) => {
  const { token } = req.body || {}
  if (!token) return res.status(400).json({ error: "Missing token" })

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const result = await client.query(
      `SELECT * FROM email_verify_tokens
       WHERE token = $1 AND used = FALSE AND expires_at > NOW()
       FOR UPDATE`,
      [token],
    )
    if (result.rows.length === 0) {
      await client.query("ROLLBACK")
      return res.status(400).json({ error: "ลิงก์ยืนยันอีเมลไม่ถูกต้องหรือหมดอายุแล้ว" })
    }

    const row = result.rows[0]
    await client.query("UPDATE users SET email_verified = TRUE WHERE id = $1", [row.user_id])
    await client.query("UPDATE email_verify_tokens SET used = TRUE WHERE id = $1", [row.id])
    await client.query("COMMIT")

    res.json({ success: true, message: "ยืนยันอีเมลสำเร็จ" })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

module.exports = router
