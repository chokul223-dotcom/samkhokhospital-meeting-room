const router = require("express").Router()
const crypto = require("crypto")
const { pool } = require("../database")
const { authMiddleware } = require("../middleware/auth")

const MAX_ATTACHMENTS_PER_BOOKING = 5
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024 // 8 MB per file
const MAX_TOTAL_ATTACHMENT_BYTES = 15 * 1024 * 1024 // 15 MB combined (fits cleanly inside 25MB JSON route limit)

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
  ".csv",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
])

const INLINE_PREVIEW_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
])

const EXT_TO_MIME = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ALLOWED_BOOKING_STATUSES = new Set(["pending", "approved", "rejected", "cancelled"])

function getFileExtension(name) {
  const idx = String(name || "").lastIndexOf(".")
  return idx >= 0 ? String(name).slice(idx).toLowerCase() : ""
}

function matchesMagicBytes(ext, buf) {
  if (!buf || buf.length === 0) return false
  if (ext === ".pdf") {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-"
  }
  if (ext === ".png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    )
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  }
  if (ext === ".webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    )
  }
  if (ext === ".docx" || ext === ".xlsx" || ext === ".pptx") {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)
  }
  if (ext === ".doc" || ext === ".xls" || ext === ".ppt") {
    return (
      buf.length >= 4 &&
      buf[0] === 0xd0 &&
      buf[1] === 0xcf &&
      buf[2] === 0x11 &&
      buf[3] === 0xe0
    )
  }
  if (ext === ".txt" || ext === ".csv") {
    // Reject binary files masquerading as text (check for NUL byte in sample)
    const sample = buf.subarray(0, Math.min(buf.length, 2048))
    return !sample.includes(0x00)
  }
  return false
}

function getBangkokNowParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  const hour = map.hour === "24" ? "00" : map.hour
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    timeStr: `${hour}:${map.minute}`,
    isoStr: `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}+07:00`,
  }
}

function isBookingPastBangkok(dateStr, startTime, endTime) {
  if (!dateStr) return false
  const { dateStr: todayStr, timeStr: nowTimeStr } = getBangkokNowParts()
  if (dateStr < todayStr) return true
  if (dateStr > todayStr) return false
  const start = String(startTime || "").slice(0, 5)
  const end = String(endTime || "").slice(0, 5)
  if (end && (!start || end > start) && nowTimeStr >= end) {
    return true
  }
  return false
}

function isBookingStartPastBangkok(dateStr, startTime) {
  if (!dateStr) return false
  const { dateStr: todayStr, timeStr: nowTimeStr } = getBangkokNowParts()
  if (dateStr < todayStr) return true
  if (dateStr > todayStr) return false
  const start = String(startTime || "").slice(0, 5)
  return Boolean(start && start < nowTimeStr)
}

function toMinutes(t) {
  const [h, m] = String(t || "").slice(0, 5).split(":").map(Number)
  return h * 60 + m
}

function timesOverlap(startA, endA, startB, endB) {
  const aS = toMinutes(startA)
  let aE = toMinutes(endA)
  const bS = toMinutes(startB)
  let bE = toMinutes(endB)
  if (aE <= aS) aE += 24 * 60
  if (bE <= bS) bE += 24 * 60
  return aS < bE && bS < aE
}

function isApprovedReqUser(user) {
  if (!user) return false
  if (user.role === "admin") return true
  const dept = user.department
  return Boolean(dept && dept.trim() !== "" && dept !== "-" && dept !== "รอการตรวจสอบ")
}

function sanitizeRelatedLinks(links) {
  if (!Array.isArray(links)) return []
  const cleaned = []
  for (const item of links.slice(0, 10)) {
    if (!item || typeof item !== "object") continue
    let url = String(item.url || "").trim()
    if (!url) continue
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`
    }
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue
      const title = String(item.title || "").trim().slice(0, 200) || parsed.hostname
      cleaned.push({ title, url: parsed.toString().slice(0, 1000) })
    } catch {
      // Skip invalid URLs
    }
  }
  return cleaned
}

function parseAndValidateAttachments(attachments, existingCount = 0, existingBytes = 0) {
  if (!Array.isArray(attachments) || attachments.length === 0) return []
  if (existingCount + attachments.length > MAX_ATTACHMENTS_PER_BOOKING) {
    throw Object.assign(
      new Error(`สามารถแนบไฟล์เอกสารได้สูงสุด ${MAX_ATTACHMENTS_PER_BOOKING} ไฟล์ต่อการจอง`),
      { status: 400 },
    )
  }

  let runningBytes = existingBytes
  const parsed = []
  for (const item of attachments) {
    if (!item || typeof item !== "object") continue
    const rawName = String(item.name || "document").trim().replace(/[\\/\0\r\n]/g, "_").slice(0, 180)
    const ext = getFileExtension(rawName)
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw Object.assign(
        new Error(`ไม่รองรับประเภทไฟล์ "${rawName}" (รองรับ PDF, Word, Excel, PowerPoint, TXT, CSV และรูปภาพ JPG/PNG/WEBP)`),
        { status: 400 },
      )
    }

    let base64Str = String(item.data || "").trim()
    const commaIdx = base64Str.indexOf(",")
    if (base64Str.startsWith("data:") && commaIdx !== -1) {
      base64Str = base64Str.slice(commaIdx + 1)
    }
    if (!base64Str) {
      throw Object.assign(new Error(`ข้อมูลไฟล์ "${rawName}" ไม่ถูกต้อง`), { status: 400 })
    }

    const buffer = Buffer.from(base64Str, "base64")
    if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw Object.assign(
        new Error(`ไฟล์ "${rawName}" มีขนาดเกินกำหนด (สูงสุด 8 MB ต่อไฟล์)`),
        { status: 400 },
      )
    }
    runningBytes += buffer.length
    if (runningBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      throw Object.assign(
        new Error("ขนาดไฟล์แนบรวมกันทั้งหมดต้องไม่เกิน 15 MB ต่อการจอง"),
        { status: 400 },
      )
    }
    if (!matchesMagicBytes(ext, buffer)) {
      throw Object.assign(
        new Error(`เนื้อหาไฟล์ "${rawName}" ไม่ตรงกับประเภทไฟล์ที่อนุญาต`),
        { status: 400 },
      )
    }

    const safeMime = EXT_TO_MIME[ext] || "application/octet-stream"
    parsed.push({
      id: "att_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex"),
      fileName: rawName,
      mimeType: safeMime,
      fileSize: buffer.length,
      fileData: buffer,
    })
  }
  return parsed
}

async function loadAttachmentsMap(bookingIds) {
  const map = new Map()
  if (!bookingIds.length) return map
  const attRes = await pool.query(
    `SELECT id, booking_id, file_name, mime_type, file_size, created_at
     FROM booking_attachments
     WHERE booking_id = ANY($1::text[])
     ORDER BY created_at ASC`,
    [bookingIds],
  )
  for (const row of attRes.rows) {
    if (!map.has(row.booking_id)) map.set(row.booking_id, [])
    map.get(row.booking_id).push({
      id: row.id,
      name: row.file_name,
      mimeType: row.mime_type,
      size: row.file_size,
      createdAt: row.created_at,
    })
  }
  return map
}

function serializeBooking(b, attachmentsMap, canViewProtectedResources) {
  const rawLinks =
    typeof b.related_links === "string"
      ? JSON.parse(b.related_links)
      : b.related_links || []
  const relatedLinks = canViewProtectedResources
    ? rawLinks
    : rawLinks.map((l) => ({ title: l.title || "ลิงก์เอกสาร", url: "" }))

  const rawAttachments = attachmentsMap.get(b.id) || []
  // Security H7: Mask real attachment filenames & staff contact phone numbers for unauthenticated / unapproved viewers
  const attachments = canViewProtectedResources
    ? rawAttachments
    : rawAttachments.map((a, idx) => ({
        id: a.id,
        name: `เอกสารแนบ #${idx + 1}`,
        mimeType: a.mimeType,
        size: a.size,
        createdAt: a.createdAt,
      }))

  return {
    id: b.id,
    roomId: b.room_id,
    userId: b.user_id,
    userName: b.user_name || null,
    userDepartment: b.user_department || null,
    userRole: b.user_role || null,
    date: b.date,
    startTime: b.start_time,
    endTime: b.end_time,
    purpose: b.purpose,
    attendees: b.attendees,
    status: b.status,
    rejectReason: b.reject_reason || null,
    chairman: b.chairman || null,
    onlineMeeting: b.online_meeting || null,
    contactPerson: canViewProtectedResources ? b.contact_person || null : null,
    relatedLinks,
    attachments,
    createdAt: b.created_at,
  }
}

// GET /api/bookings/public — approved bookings only, no auth required
// Note: Protected attachment binaries, attachment filenames, contact phone & link URLs are masked
router.get("/public", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.*, u.name AS user_name, u.department AS user_department, u.role AS user_role
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       WHERE b.status = 'approved'
       ORDER BY b.date DESC, b.start_time`,
    )
    const attMap = await loadAttachmentsMap(result.rows.map((r) => r.id))
    res.json(result.rows.map((b) => serializeBooking(b, attMap, false)))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// GET /api/bookings — returns own bookings (user) or all (admin)
router.get("/", authMiddleware, async (req, res) => {
  try {
    const approved = isApprovedReqUser(req.user)
    let result
    if (req.user.role === "admin") {
      result = await pool.query(
        `SELECT b.*, u.name AS user_name, u.department AS user_department, u.role AS user_role
         FROM bookings b
         LEFT JOIN users u ON u.id = b.user_id
         ORDER BY b.date DESC, b.start_time`,
      )
    } else {
      result = await pool.query(
        `SELECT b.*, u.name AS user_name, u.department AS user_department, u.role AS user_role
         FROM bookings b
         LEFT JOIN users u ON u.id = b.user_id
         WHERE b.user_id = $1
            OR b.status = 'approved'
         ORDER BY b.date DESC, b.start_time`,
        [req.user.id],
      )
    }
    const attMap = await loadAttachmentsMap(result.rows.map((r) => r.id))
    res.json(result.rows.map((b) => serializeBooking(b, attMap, approved)))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// GET /api/bookings/:id/attachments/:attId — download or view attached document
router.get("/:id/attachments/:attId", authMiddleware, async (req, res) => {
  try {
    if (!isApprovedReqUser(req.user)) {
      return res.status(403).json({
        error:
          "เฉพาะผู้ใช้งานที่ได้รับการอนุมัติจากผู้ดูแลระบบแล้วเท่านั้น จึงจะสามารถเปิดดูหรือดาวน์โหลดเอกสารได้",
      })
    }

    const attRes = await pool.query(
      `SELECT a.*, b.status AS booking_status, b.user_id AS booking_user_id
       FROM booking_attachments a
       JOIN bookings b ON b.id = a.booking_id
       WHERE a.id = $1 AND a.booking_id = $2`,
      [req.params.attId, req.params.id],
    )
    const att = attRes.rows[0]
    if (!att) {
      return res.status(404).json({ error: "ไม่พบไฟล์เอกสารที่ระบุ" })
    }

    const isAdmin = req.user.role === "admin"
    const isOwner = att.booking_user_id === req.user.id
    if (att.booking_status !== "approved" && !isAdmin && !isOwner) {
      return res.status(403).json({
        error: "ไม่มีสิทธิ์เข้าถึงเอกสารของการจองที่ยังไม่ได้รับการอนุมัติ",
      })
    }

    const mode = req.query.mode === "view" ? "view" : "download"
    const canInline = mode === "view" && INLINE_PREVIEW_MIMES.has(att.mime_type)
    const disposition = canInline ? "inline" : "attachment"
    const encodedName = encodeURIComponent(att.file_name)

    res.setHeader("Content-Type", att.mime_type)
    res.setHeader("Content-Length", att.file_data.length)
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox")
    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="document${getFileExtension(att.file_name)}"; filename*=UTF-8''${encodedName}`,
    )
    res.send(att.file_data)
  } catch (err) {
    console.error("[ATTACHMENT GET ERROR]", err)
    res.status(500).json({ error: "Server error" })
  }
})

// DELETE /api/bookings/:id/attachments/:attId — remove an attachment (admin or owner while pending)
router.delete("/:id/attachments/:attId", authMiddleware, async (req, res) => {
  try {
    const bRes = await pool.query("SELECT user_id, status FROM bookings WHERE id = $1", [
      req.params.id,
    ])
    const booking = bRes.rows[0]
    if (!booking) return res.status(404).json({ error: "Booking not found" })

    const isAdmin = req.user.role === "admin"
    const isOwnerPending = booking.user_id === req.user.id && booking.status === "pending"
    if (!isAdmin && !isOwnerPending) {
      return res.status(403).json({ error: "Forbidden" })
    }

    await pool.query(
      "DELETE FROM booking_attachments WHERE id = $1 AND booking_id = $2",
      [req.params.attId, req.params.id],
    )
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/bookings — create booking (transactional, validated)
router.post("/", authMiddleware, async (req, res) => {
  const {
    roomId,
    date,
    startTime,
    endTime,
    purpose,
    attendees,
    chairman,
    onlineMeeting,
    contactPerson,
    relatedLinks,
    attachments,
  } = req.body || {}

  if (!roomId || !date || !startTime || !endTime || !purpose || !String(purpose).trim()) {
    return res.status(400).json({ error: "กรุณากรอกข้อมูลการจองให้ครบถ้วน" })
  }

  const startNorm = String(startTime).slice(0, 5)
  const endNorm = String(endTime).slice(0, 5)
  if (!DATE_RE.test(String(date)) || !TIME_RE.test(startNorm) || !TIME_RE.test(endNorm)) {
    return res.status(400).json({ error: "รูปแบบวันที่หรือเวลาไม่ถูกต้อง" })
  }
  if (toMinutes(startNorm) >= toMinutes(endNorm)) {
    return res.status(400).json({ error: "เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น" })
  }
  if (isBookingStartPastBangkok(String(date), startNorm)) {
    return res.status(400).json({ error: "ไม่สามารถจองวันหรือเวลาย้อนหลังได้" })
  }

  const cleanPurpose = String(purpose).trim().slice(0, 500)
  const cleanChairman = chairman ? String(chairman).trim().slice(0, 150) : null
  const cleanOnline = onlineMeeting ? String(onlineMeeting).trim().slice(0, 150) : null
  const cleanContact = contactPerson ? String(contactPerson).trim().slice(0, 150) : null

  const attendeesNum = Number(attendees)
  if (!Number.isInteger(attendeesNum) || attendeesNum < 1) {
    return res.status(400).json({ error: "จำนวนผู้เข้าร่วมต้องเป็นจำนวนเต็มอย่างน้อย 1 คน" })
  }

  if (!isApprovedReqUser(req.user)) {
    return res.status(403).json({
      error:
        "บัญชีของคุณยังอยู่ระหว่างรอการอนุมัติจากผู้ดูแลระบบ กรุณาติดต่อผู้ดูแลระบบก่อนทำการจองห้องประชุม",
    })
  }

  let validatedAttachments = []
  try {
    validatedAttachments = parseAndValidateAttachments(attachments, 0, 0)
  } catch (valErr) {
    return res.status(valErr.status || 400).json({ error: valErr.message })
  }
  const cleanLinks = sanitizeRelatedLinks(relatedLinks)

  const client = await pool.connect()
  try {
    await client.query("BEGIN")

    // 1. Check room existence, availability & capacity
    const roomRes = await client.query("SELECT status, capacity FROM rooms WHERE id = $1", [roomId])
    if (!roomRes.rows[0]) {
      await client.query("ROLLBACK")
      return res.status(404).json({ error: "ไม่พบห้องประชุมที่ระบุ" })
    }
    if (roomRes.rows[0].status !== "available" && req.user.role !== "admin") {
      await client.query("ROLLBACK")
      return res.status(400).json({ error: "ห้องประชุมนี้ปิดปรับปรุงหรือไม่พร้อมใช้งาน" })
    }
    if (attendeesNum > Number(roomRes.rows[0].capacity)) {
      await client.query("ROLLBACK")
      return res.status(400).json({
        error: `จำนวนผู้เข้าร่วมเกินความจุของห้องประชุม (สูงสุด ${roomRes.rows[0].capacity} คน)`,
      })
    }

    // 2. Transactional conflict check against approved bookings
    const allBookings = await client.query(
      `SELECT id, start_time, end_time FROM bookings
       WHERE room_id = $1 AND date = $2 AND status = 'approved'
       FOR UPDATE`,
      [roomId, date],
    )

    const isConflict = allBookings.rows.some((b) =>
      timesOverlap(b.start_time, b.end_time, startNorm, endNorm),
    )

    if (isConflict) {
      await client.query("ROLLBACK")
      return res.status(409).json({ error: "Time slot conflict" })
    }

    const id = "b" + Date.now() + "_" + crypto.randomBytes(3).toString("hex")
    const createdAtIso = getBangkokNowParts().isoStr

    await client.query(
      `INSERT INTO bookings (id, room_id, user_id, date, start_time, end_time, purpose, attendees, status, created_at, chairman, online_meeting, contact_person, related_links)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,$10,$11,$12,$13::jsonb)`,
      [
        id,
        roomId,
        req.user.id,
        date,
        startNorm,
        endNorm,
        cleanPurpose,
        attendeesNum,
        createdAtIso,
        cleanChairman,
        cleanOnline,
        cleanContact,
        JSON.stringify(cleanLinks),
      ],
    )

    const savedAttachmentsMeta = []
    for (const att of validatedAttachments) {
      await client.query(
        `INSERT INTO booking_attachments (id, booking_id, file_name, mime_type, file_size, file_data, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [att.id, id, att.fileName, att.mimeType, att.fileSize, att.fileData, req.user.id],
      )
      savedAttachmentsMeta.push({
        id: att.id,
        name: att.fileName,
        mimeType: att.mimeType,
        size: att.fileSize,
        createdAt: new Date().toISOString(),
      })
    }

    await client.query("COMMIT")

    if (req.notifyClients) req.notifyClients("booking_created", req.user.id)
    res.status(201).json({
      id,
      roomId,
      userId: req.user.id,
      userName: req.user.name || null,
      userDepartment: req.user.department || null,
      userRole: req.user.role || "user",
      date,
      startTime: startNorm,
      endTime: endNorm,
      purpose: cleanPurpose,
      attendees: attendeesNum,
      status: "pending",
      chairman: cleanChairman,
      onlineMeeting: cleanOnline,
      contactPerson: cleanContact,
      relatedLinks: cleanLinks,
      attachments: savedAttachmentsMeta,
      createdAt: createdAtIso,
    })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// PUT /api/bookings/:id — update booking details, related links & attachments (admin only)
router.put("/:id", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin only" })

  const {
    purpose,
    attendees,
    chairman,
    onlineMeeting,
    contactPerson,
    relatedLinks,
    date,
    startTime,
    endTime,
    newAttachments,
    removeAttachmentIds,
  } = req.body || {}

  const client = await pool.connect()
  try {
    const booking = await client.query("SELECT * FROM bookings WHERE id = $1", [req.params.id])
    if (!booking.rows[0]) return res.status(404).json({ error: "Booking not found" })
    const existing = booking.rows[0]

    if (purpose !== undefined && !String(purpose).trim()) {
      return res.status(400).json({ error: "กรุณาระบุวัตถุประสงค์การประชุม" })
    }
    const nextPurpose = purpose !== undefined ? String(purpose).trim().slice(0, 500) : existing.purpose

    let nextAttendees = existing.attendees
    if (attendees !== undefined) {
      const n = Number(attendees)
      if (!Number.isInteger(n) || n < 1) {
        return res.status(400).json({ error: "จำนวนผู้เข้าร่วมต้องเป็นจำนวนเต็มอย่างน้อย 1 คน" })
      }
      const roomRes = await client.query("SELECT capacity FROM rooms WHERE id = $1", [existing.room_id])
      if (roomRes.rows[0] && n > Number(roomRes.rows[0].capacity)) {
        return res.status(400).json({
          error: `จำนวนผู้เข้าร่วมเกินความจุห้องประชุม (สูงสุด ${roomRes.rows[0].capacity} คน)`,
        })
      }
      nextAttendees = n
    }

    const nextDate = date !== undefined ? String(date) : existing.date
    const nextStart = startTime !== undefined ? String(startTime).slice(0, 5) : String(existing.start_time).slice(0, 5)
    const nextEnd = endTime !== undefined ? String(endTime).slice(0, 5) : String(existing.end_time).slice(0, 5)
    if (date !== undefined && !DATE_RE.test(nextDate)) {
      return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" })
    }
    if (startTime !== undefined || endTime !== undefined) {
      if (!TIME_RE.test(nextStart) || !TIME_RE.test(nextEnd) || toMinutes(nextStart) >= toMinutes(nextEnd)) {
        return res.status(400).json({ error: "เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น" })
      }
    }

    // Preserve existing values on partial updates (fixes H4 data wipe)
    const nextChairman = chairman !== undefined ? (String(chairman).trim().slice(0, 150) || null) : existing.chairman
    const nextOnline = onlineMeeting !== undefined ? (String(onlineMeeting).trim().slice(0, 150) || null) : existing.online_meeting
    const nextContact = contactPerson !== undefined ? (String(contactPerson).trim().slice(0, 150) || null) : existing.contact_person

    const cleanLinks = relatedLinks !== undefined ? sanitizeRelatedLinks(relatedLinks) : null
    const toRemove = Array.isArray(removeAttachmentIds) ? removeAttachmentIds.filter((x) => typeof x === "string") : []

    const existingStatsRes = await client.query(
      `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(file_size), 0)::int AS total_bytes
       FROM booking_attachments
       WHERE booking_id = $1 AND NOT (id = ANY($2::text[]))`,
      [req.params.id, toRemove],
    )
    const remainingCount = existingStatsRes.rows[0]?.cnt || 0
    const remainingBytes = existingStatsRes.rows[0]?.total_bytes || 0

    let parsedNewAttachments = []
    try {
      parsedNewAttachments = parseAndValidateAttachments(newAttachments, remainingCount, remainingBytes)
    } catch (valErr) {
      return res.status(valErr.status || 400).json({ error: valErr.message })
    }

    await client.query("BEGIN")

    if (existing.status === "approved" && (date !== undefined || startTime !== undefined || endTime !== undefined)) {
      const sameDayApproved = await client.query(
        `SELECT id, start_time, end_time FROM bookings
         WHERE room_id = $1 AND date = $2 AND status = 'approved' AND id != $3
         FOR UPDATE`,
        [existing.room_id, nextDate, req.params.id],
      )
      const hasApprovedConflict = sameDayApproved.rows.some((other) =>
        timesOverlap(other.start_time, other.end_time, nextStart, nextEnd),
      )
      if (hasApprovedConflict) {
        await client.query("ROLLBACK")
        return res.status(409).json({
          error: "ช่วงเวลาที่แก้ไขซ้อนทับกับการจองอื่นที่ได้รับอนุมัติแล้ว",
        })
      }
    }

    await client.query(
      `UPDATE bookings SET
        purpose = $1,
        attendees = $2,
        chairman = $3,
        online_meeting = $4,
        contact_person = $5,
        related_links = COALESCE($6::jsonb, related_links),
        date = $7,
        start_time = $8,
        end_time = $9
      WHERE id = $10`,
      [
        nextPurpose,
        nextAttendees,
        nextChairman,
        nextOnline,
        nextContact,
        cleanLinks !== null ? JSON.stringify(cleanLinks) : null,
        nextDate,
        nextStart,
        nextEnd,
        req.params.id,
      ],
    )

    if (toRemove.length > 0) {
      await client.query(
        "DELETE FROM booking_attachments WHERE booking_id = $1 AND id = ANY($2::text[])",
        [req.params.id, toRemove],
      )
    }

    for (const att of parsedNewAttachments) {
      await client.query(
        `INSERT INTO booking_attachments (id, booking_id, file_name, mime_type, file_size, file_data, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [att.id, req.params.id, att.fileName, att.mimeType, att.fileSize, att.fileData, req.user.id],
      )
    }

    await client.query("COMMIT")

    const attMap = await loadAttachmentsMap([req.params.id])
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true, attachments: attMap.get(req.params.id) || [] })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// PATCH /api/bookings/:id — update status (admin approve/reject, user cancel)
router.patch("/:id", authMiddleware, async (req, res) => {
  const { status, rejectReason } = req.body || {}
  if (!status || !ALLOWED_BOOKING_STATUSES.has(status)) {
    return res.status(400).json({ error: "สถานะการจองไม่ถูกต้อง" })
  }

  const client = await pool.connect()
  try {
    await client.query("BEGIN")

    const initialRes = await client.query("SELECT id, room_id, date FROM bookings WHERE id = $1", [
      req.params.id,
    ])
    if (!initialRes.rows[0]) {
      await client.query("ROLLBACK")
      return res.status(404).json({ error: "Booking not found" })
    }

    const slotRowsRes = await client.query(
      `SELECT * FROM bookings
       WHERE room_id = $1 AND date = $2
       ORDER BY id ASC
       FOR UPDATE`,
      [initialRes.rows[0].room_id, initialRes.rows[0].date],
    )
    const b = slotRowsRes.rows.find((row) => row.id === req.params.id)
    if (!b) {
      await client.query("ROLLBACK")
      return res.status(404).json({ error: "Booking not found" })
    }

    if (
      req.user.role !== "admin" &&
      (b.user_id !== req.user.id || status !== "cancelled")
    ) {
      await client.query("ROLLBACK")
      return res.status(403).json({ error: "Forbidden" })
    }

    if (status === "cancelled" && isBookingPastBangkok(b.date, b.start_time, b.end_time)) {
      await client.query("ROLLBACK")
      return res.status(400).json({
        error: "ไม่สามารถยกเลิกการจองที่เลยวันและเวลาที่กำหนดแล้วได้",
      })
    }

    let autoRejectedRows = []

    if (status === "approved") {
      if (b.status !== "pending") {
        await client.query("ROLLBACK")
        const statusMsg =
          b.status === "approved"
            ? "รายการจองนี้ได้รับการอนุมัติไปแล้ว"
            : b.status === "rejected"
              ? "ไม่สามารถอนุมัติได้ เนื่องจากรายการจองนี้ถูกปฏิเสธไปแล้ว (อาจมีผู้จองเวลาซ้อนทับได้รับการอนุมัติแล้ว)"
              : "ไม่สามารถอนุมัติได้ เนื่องจากผู้จองได้ยกเลิกรายการนี้แล้ว"
        return res.status(409).json({ error: statusMsg })
      }

      const alreadyApprovedConflict = slotRowsRes.rows.some(
        (other) =>
          other.id !== b.id &&
          other.status === "approved" &&
          timesOverlap(other.start_time, other.end_time, b.start_time, b.end_time),
      )
      if (alreadyApprovedConflict) {
        await client.query("ROLLBACK")
        return res.status(409).json({
          error: "ไม่สามารถอนุมัติได้ เนื่องจากช่วงเวลานี้มีรายการจองอื่นที่ได้รับการอนุมัติแล้ว",
        })
      }

      await client.query(
        "UPDATE bookings SET status = 'approved', reject_reason = NULL WHERE id = $1",
        [req.params.id],
      )

      const overlappingPendingIds = slotRowsRes.rows
        .filter(
          (other) =>
            other.id !== b.id &&
            other.status === "pending" &&
            timesOverlap(other.start_time, other.end_time, b.start_time, b.end_time),
        )
        .map((other) => other.id)

      if (overlappingPendingIds.length > 0) {
        const autoRejectReason =
          "ระบบยกเลิกอัตโนมัติ เนื่องจากผู้ดูแลระบบได้อนุมัติการจองในช่วงเวลาดังกล่าวให้ผู้จองท่านอื่นแล้ว"

        const autoRejectResult = await client.query(
          `UPDATE bookings
           SET status = 'rejected', reject_reason = $1
           WHERE id = ANY($2::text[]) AND status = 'pending'
           RETURNING id, user_id`,
          [autoRejectReason, overlappingPendingIds],
        )
        autoRejectedRows = autoRejectResult.rows
      }
    } else if (status === "rejected") {
      if (b.status === "cancelled") {
        await client.query("ROLLBACK")
        return res.status(409).json({ error: "รายการจองนี้ถูกยกเลิกไปแล้ว" })
      }
      const cleanReason = rejectReason ? String(rejectReason).trim().slice(0, 500) : null
      await client.query(
        "UPDATE bookings SET status = 'rejected', reject_reason = $1 WHERE id = $2",
        [cleanReason, req.params.id],
      )
    } else {
      await client.query("UPDATE bookings SET status = $1 WHERE id = $2", [
        status,
        req.params.id,
      ])
    }

    await client.query("COMMIT")
    if (req.notifyClients) req.notifyClients("update", req.user.id)

    if (autoRejectedRows.length > 0 && req.notifyUser) {
      const affectedUserIds = new Set(autoRejectedRows.map((r) => r.user_id).filter(Boolean))
      affectedUserIds.forEach((uid) => {
        req.notifyUser(uid, "booking_auto_rejected")
      })
    }

    res.json({
      success: true,
      autoRejectedCount: autoRejectedRows.length,
      autoRejectedIds: autoRejectedRows.map((r) => r.id),
    })
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    console.error(err)
    res.status(500).json({ error: "Server error" })
  } finally {
    client.release()
  }
})

// DELETE /api/bookings/:id — admin can delete any; user can delete their own cancelled booking
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const booking = await pool.query("SELECT * FROM bookings WHERE id = $1", [req.params.id])
    if (!booking.rows[0]) return res.status(404).json({ error: "Booking not found" })

    const b = booking.rows[0]
    const isAdmin = req.user.role === "admin"
    const isOwner = b.user_id === req.user.id
    const isCancelled = b.status === "cancelled"

    if (!isAdmin && !(isOwner && isCancelled)) {
      return res.status(403).json({ error: "Forbidden" })
    }

    await pool.query("DELETE FROM bookings WHERE id = $1", [req.params.id])
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// DELETE /api/bookings — admin clears all booking history
router.delete("/", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })
  try {
    await pool.query("DELETE FROM bookings")
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

module.exports = router
