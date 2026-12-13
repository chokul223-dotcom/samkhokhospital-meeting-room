const router = require("express").Router()
const crypto = require("crypto")
const { pool } = require("../database")
const { authMiddleware } = require("../middleware/auth")

const ALLOWED_STATUSES = new Set(["available", "maintenance"])
const MAX_ROOM_IMAGE_LEN = 3_500_000 // ~2.6MB binary base64

function sanitizeRoomImageUrl(raw) {
  if (raw === undefined) return { provided: false }
  if (raw === null || raw === "") return { provided: true, value: null }
  if (typeof raw !== "string") return { error: "รูปแบบรูปภาพห้องประชุมไม่ถูกต้อง" }
  const trimmed = raw.trim()
  if (!trimmed) return { provided: true, value: null }
  if (trimmed.length > MAX_ROOM_IMAGE_LEN) {
    return { error: "ขนาดรูปภาพห้องประชุมใหญ่เกินกำหนด กรุณาเลือกรูปภาพขนาดเล็กลง" }
  }
  const isImageDataUrl = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  const isSafeRelativePath = /^\/[A-Za-z0-9/_ .%-]+$/.test(trimmed) && !trimmed.includes("..")
  if (!isImageDataUrl && !isSafeRelativePath) {
    return { error: "รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น" }
  }
  return { provided: true, value: trimmed }
}

function validateRoomPayload(body) {
  const { name, capacity, location, equipment, status, imageUrl, description } = body || {}
  const cleanName = typeof name === "string" ? name.replace(/\0/g, "").trim() : ""
  if (!cleanName || cleanName.length > 120) {
    return { error: "กรุณาระบุชื่อห้องประชุม (ไม่เกิน 120 ตัวอักษร)" }
  }

  const cleanLocation = typeof location === "string" ? location.replace(/\0/g, "").trim() : ""
  if (!cleanLocation || cleanLocation.length > 150) {
    return { error: "กรุณาระบุสถานที่ / ชั้น (ไม่เกิน 150 ตัวอักษร)" }
  }

  const capNum = Number(capacity)
  if (!Number.isInteger(capNum) || capNum < 1 || capNum > 5000) {
    return { error: "ความจุห้องประชุมต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 5,000 คน" }
  }

  const cleanStatus = status || "available"
  if (!ALLOWED_STATUSES.has(cleanStatus)) {
    return { error: "สถานะห้องประชุมไม่ถูกต้อง" }
  }

  const cleanEquipment = Array.isArray(equipment)
    ? equipment
        .filter((x) => typeof x === "string")
        .map((x) => x.replace(/\0/g, "").trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 30)
    : []

  const cleanDesc =
    description !== undefined && description !== null
      ? String(description).replace(/\0/g, "").trim().slice(0, 1000) || null
      : null

  const imgCheck = sanitizeRoomImageUrl(imageUrl)
  if (imgCheck.error) return { error: imgCheck.error }

  return {
    data: {
      name: cleanName,
      capacity: capNum,
      location: cleanLocation,
      equipment: cleanEquipment,
      status: cleanStatus,
      description: cleanDesc,
      imageUrlProvided: imgCheck.provided,
      imageUrl: imgCheck.value,
    },
  }
}

function serializeRoom(r) {
  return {
    id: r.id,
    name: r.name,
    capacity: r.capacity,
    location: r.location,
    equipment: r.equipment || [],
    status: r.status,
    imageUrl: r.image_url || null,
    description: r.description || null,
  }
}

// GET /api/rooms/public — public, no auth required
router.get("/public", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM rooms ORDER BY name")
    res.json(result.rows.map(serializeRoom))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// GET /api/rooms — all rooms (authenticated)
router.get("/", authMiddleware, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM rooms ORDER BY name")
    res.json(result.rows.map(serializeRoom))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: "Server error" })
  }
})

// PATCH /api/rooms/:id/status — admin toggle maintenance
router.patch("/:id/status", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })
  const { status } = req.body || {}
  if (!status || !ALLOWED_STATUSES.has(status))
    return res.status(400).json({ error: "สถานะห้องประชุมไม่ถูกต้อง" })
  try {
    const updated = await pool.query(
      "UPDATE rooms SET status = $1 WHERE id = $2 RETURNING id",
      [status, req.params.id],
    )
    if (updated.rows.length === 0) return res.status(404).json({ error: "ไม่พบห้องประชุมที่ระบุ" })
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// POST /api/rooms — create room
router.post("/", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })

  const checked = validateRoomPayload(req.body)
  if (checked.error) return res.status(400).json({ error: checked.error })
  const d = checked.data

  const id =
    req.body?.id && typeof req.body.id === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(req.body.id)
      ? req.body.id
      : "r" + Date.now() + "_" + crypto.randomBytes(3).toString("hex")

  try {
    await pool.query(
      "INSERT INTO rooms (id, name, capacity, location, equipment, status, image_url, description) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [
        id,
        d.name,
        d.capacity,
        d.location,
        d.equipment,
        d.status,
        d.imageUrlProvided ? d.imageUrl : null,
        d.description,
      ],
    )
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.status(201).json({ success: true, id })
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "รหัสห้องประชุมนี้มีอยู่แล้ว" })
    }
    res.status(500).json({ error: "Server error" })
  }
})

// PUT /api/rooms/:id — update room
router.put("/:id", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })

  const checked = validateRoomPayload(req.body)
  if (checked.error) return res.status(400).json({ error: checked.error })
  const d = checked.data

  try {
    const existing = await pool.query("SELECT image_url FROM rooms WHERE id = $1", [req.params.id])
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "ไม่พบห้องประชุมที่ระบุ" })
    }
    const nextImg = d.imageUrlProvided ? d.imageUrl : existing.rows[0].image_url

    await pool.query(
      "UPDATE rooms SET name = $1, capacity = $2, location = $3, equipment = $4, status = $5, image_url = $6, description = $7 WHERE id = $8",
      [
        d.name,
        d.capacity,
        d.location,
        d.equipment,
        d.status,
        nextImg,
        d.description,
        req.params.id,
      ],
    )
    if (req.notifyClients) req.notifyClients("update", req.user.id)
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: "Server error" })
  }
})

// DELETE /api/rooms/:id — transactional room delete
router.delete("/:id", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only" })

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const exists = await client.query("SELECT id FROM rooms WHERE id = $1", [req.params.id])
    if (exists.rows.length === 0) {
      await client.query("ROLLBACK")
      return res.status(404).json({ error: "ไม่พบห้องประชุมที่ระบุ" })
    }
    await client.query("DELETE FROM bookings WHERE room_id = $1", [req.params.id])
    await client.query("DELETE FROM rooms WHERE id = $1", [req.params.id])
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

module.exports = router
