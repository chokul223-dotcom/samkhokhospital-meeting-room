import React, { useState, useEffect } from "react"
import {
  X,
  UserPlus,
  AlertCircle,
  Image as ImageIcon,
  Mail,
  Briefcase,
  Phone,
} from "lucide-react"
import { User, Role } from "../../types"
import { useApp } from "../../context/AppContext"
import { DEPARTMENTS } from "../../constants/departments"

interface UserModalProps {
  user?: User
  onClose: () => void
}

const MAX_AVATAR_DIM = 360
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

function resizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        let { width, height } = img
        if (width > MAX_AVATAR_DIM || height > MAX_AVATAR_DIM) {
          const ratio = Math.min(MAX_AVATAR_DIM / width, MAX_AVATAR_DIM / height)
          width = Math.max(1, Math.round(width * ratio))
          height = Math.max(1, Math.round(height * ratio))
        }
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("Canvas not supported"))
          return
        }
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL("image/jpeg", 0.84))
      } catch (err) {
        reject(err)
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error("Invalid image file"))
    }
    img.src = objectUrl
  })
}

export const UserModal: React.FC<UserModalProps> = ({ user, onClose }) => {
  const { t, language, handleSaveUser } = useApp()
  const th = language === "th"

  const [name, setName] = useState(user?.name || "")
  const [email, setEmail] = useState(user?.email || "")
  const [department, setDepartment] = useState(() => {
    const d = user?.department || "กลุ่มงานการพยาบาล"
    return DEPARTMENTS.includes(d) ? d : "อื่นๆ"
  })
  const [customDepartment, setCustomDepartment] = useState(() => {
    const d = user?.department || ""
    return DEPARTMENTS.includes(d) ? "" : d
  })
  const [position, setPosition] = useState(user?.position || "")
  const [role, setRole] = useState<Role>(user?.role || "user")
  const [gender, setGender] = useState(user?.gender || "ไม่ระบุ")
  const [phone, setPhone] = useState(user?.phone || "")
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "")

  const [username, setUsername] = useState(user?.username || "")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, isSubmitting])

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError("")
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      setError(
        th
          ? "รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น"
          : "Only JPG, PNG, or WEBP images are supported",
      )
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(th ? "ขนาดไฟล์รูปภาพต้องไม่เกิน 5MB" : "Image size must be less than 5MB")
      return
    }
    try {
      const resized = await resizeAvatar(file)
      setAvatarUrl(resized)
    } catch {
      setError(th ? "ไม่สามารถอ่านไฟล์รูปภาพนี้ได้" : "Could not process this image file")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!name.trim()) {
      setError(t.errFullName)
      return
    }

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(
        th
          ? "กรุณาระบุอีเมลที่ถูกต้อง (จำเป็นสำหรับรับรหัส 2FA และรีเซ็ตรหัสผ่าน)"
          : "Please enter a valid email address (required for 2FA and password reset)",
      )
      return
    }

    if (!user && (!password.trim() || password.trim().length < 6)) {
      setError(
        th
          ? "กรุณากำหนดรหัสผ่านอย่างน้อย 6 ตัวอักษร"
          : "Please enter a password of at least 6 characters",
      )
      return
    }

    if (user && password.trim() && password.trim().length < 6) {
      setError(
        th
          ? "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร"
          : "New password must be at least 6 characters",
      )
      return
    }

    const finalDepartment =
      department === "อื่นๆ" ? customDepartment.trim() || "ทั่วไป" : department

    setIsSubmitting(true)
    try {
      await handleSaveUser({
        id: user?.id,
        name: name.trim(),
        email: trimmedEmail,
        username: username.trim() || trimmedEmail,
        department: finalDepartment,
        position: position.trim(),
        role,
        gender,
        phone: phone.trim(),
        avatarUrl,
        ...(password.trim() ? { password: password.trim() } : {}),
      })
      onClose()
    } catch (err: any) {
      setError(
        err.message ||
          (th
            ? "เกิดข้อผิดพลาดในการบันทึกข้อมูลผู้ใช้"
            : "Failed to save user info"),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200 select-none"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {user ? (th ? "แก้ไขข้อมูลผู้ใช้งาน" : "Edit User") : t.addUser}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {th
                  ? "กำหนดสิทธิ์ แผนก และข้อมูลบุคลากร"
                  : "Assign role, department and staff details"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form
          onSubmit={handleSubmit}
          autoComplete="off"
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs"
        >
          {/* Avatar Upload */}
          {!user && (
            <div className="flex items-center gap-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <div className="h-14 w-14 flex-none rounded-2xl overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                <img
                  src={avatarUrl || "/user.jpg"}
                  alt="Avatar"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.src = "/logo.png"
                  }}
                />
              </div>
              <div className="flex-1 space-y-1">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-600" />
                  <span>{th ? "อัปโหลดรูปโปรไฟล์" : "Upload Avatar"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                </label>
                <p className="text-[10px] text-slate-400">
                  {th
                    ? "JPG, PNG, WEBP ไม่เกิน 5MB (ย่อขนาดอัตโนมัติ)"
                    : "JPG, PNG, WEBP up to 5MB (auto-resized)"}
                </p>
              </div>
            </div>
          )}

          {/* Full Name & Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {t.fullName} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  th ? "เช่น นพ. สมชาย ใจดี" : "e.g. Dr. Somchai Jaidee"
                }
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {th ? "เพศ" : "Gender"}
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="ไม่ระบุ">{th ? "ไม่ระบุ" : "Unspecified"}</option>
                <option value="ชาย">{th ? "ชาย" : "Male"}</option>
                <option value="หญิง">{th ? "หญิง" : "Female"}</option>
              </select>
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-blue-500" />
                {th ? "อีเมล (ใช้เข้าสู่ระบบ / รับรหัส OTP)" : "Email (Login & OTP)"}
                <span className="text-rose-500">*</span>
              </span>
            </label>
            <input
              type="email"
              name="modal-user-email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@samkhokhospital.go.th"
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Department & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {t.department}
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
                <option value="อื่นๆ">{th ? "อื่นๆ (ระบุเอง)" : "Other"}</option>
              </select>

              {department === "อื่นๆ" && (
                <input
                  type="text"
                  value={customDepartment}
                  onChange={(e) => setCustomDepartment(e.target.value)}
                  placeholder={th ? "ระบุแผนก" : "Specify department"}
                  className="mt-1.5 w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {t.role}
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="user">{t.user}</option>
                <option value="admin">{t.admin}</option>
              </select>
            </div>
          </div>

          {/* Position & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3 w-3 text-slate-400" />
                  {th ? "ตำแหน่งงาน" : "Job Position"}
                </span>
              </label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder={th ? "เช่น พยาบาลวิชาชีพ" : "e.g. Registered Nurse"}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3 text-slate-400" />
                  {th ? "เบอร์โทรศัพท์ / ภายใน" : "Phone / Ext."}
                </span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={th ? "เช่น 081-234-5678 หรือ 1234" : "e.g. 081-234-5678"}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Username & Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {t.username}{" "}
                <span className="text-slate-400 font-normal normal-case">
                  ({th ? "ไม่บังคับ" : "optional"})
                </span>
              </label>
              <input
                type="text"
                name="new-user-account"
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={th ? "ปล่อยว่างเพื่อใช้อีเมล" : "Leave blank to use email"}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                {t.password}{" "}
                {user ? (
                  <span className="text-slate-400 font-normal lowercase">
                    {t.leaveBlankToKeep}
                  </span>
                ) : (
                  <span className="text-rose-500">*</span>
                )}
              </label>
              <input
                type="password"
                name="new-user-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={user ? "••••••••" : t.passwordPlaceholder}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-3 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-none" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
export default UserModal
