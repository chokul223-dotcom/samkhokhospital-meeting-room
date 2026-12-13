import React, { useState, useEffect } from "react"
import { X, DoorOpen, AlertCircle } from "lucide-react"
import { Room } from "../../types"
import { useApp } from "../../context/AppContext"

interface RoomModalProps {
  room?: Room
  onClose: () => void
}

export const RoomModal: React.FC<RoomModalProps> = ({ room, onClose }) => {
  const { t, language, handleSaveRoom } = useApp()

  const [name, setName] = useState(room?.name || '')
  const [description, setDescription] = useState(
    room?.description !== undefined && room?.description !== null
      ? room.description
      : room?.id === 'r1'
        ? (language === 'th' ? 'ห้องประชุมขนาดใหญ่ รองรับการประชุม สัมมนา และระบบเสียงครบครัน' : 'Large conference room equipped for meetings, seminars, and full audio-visual systems')
        : room?.id === 'r2'
          ? (language === 'th' ? 'ห้องประชุมขนาดเล็ก พร้อมอุปกรณ์นำเสนอและไวท์บอร์ด' : 'Small meeting room with presentation equipment and whiteboard')
          : ''
  )
  const [capacity, setCapacity] = useState<string>(
    room?.capacity !== undefined && room?.capacity !== null ? String(room.capacity) : '20'
  )
  const [location, setLocation] = useState(room?.location || '')
  const [equipment, setEquipment] = useState(room?.equipment.join(', ') || '')
  const [status, setStatus] = useState<Room['status']>(room?.status || 'available')
  const [imageUrl, setImageUrl] = useState(room?.imageUrl || '')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, isSubmitting])

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(
        language === 'th'
          ? 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น'
          : 'Only JPG, PNG, or WEBP images are supported',
      )
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(
        language === 'th'
          ? 'ไฟล์ภาพต้องมีขนาดไม่เกิน 5MB'
          : 'Image size must be less than 5MB',
      )
      return
    }
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const maxDim = 1200
        let width = img.width
        let height = img.height
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width)
            width = maxDim
          } else {
            width = Math.round((width * maxDim) / height)
            height = maxDim
          }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          setError(
            language === 'th'
              ? 'ไม่สามารถประมวลผลไฟล์ภาพนี้ได้'
              : 'Could not process this image',
          )
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        setImageUrl(canvas.toDataURL('image/jpeg', 0.84))
      } catch {
        setError(
          language === 'th'
            ? 'ไม่สามารถประมวลผลไฟล์ภาพนี้ได้'
            : 'Could not process this image',
        )
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      setError(
        language === 'th'
          ? 'ไฟล์ภาพเสียหายหรือไม่ใช่ไฟล์รูปภาพที่ถูกต้อง'
          : 'Invalid or corrupted image file',
      )
    }
    img.src = objectUrl
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError(t.errRoomName)
      return
    }
    if (!location.trim()) {
      setError(t.errLocation)
      return
    }
    const parsedCapacity = Number(capacity)
    if (!capacity.trim() || !Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setError(t.errCapacityZero)
      return
    }

    setIsSubmitting(true)
    try {
      await handleSaveRoom({
        id: room?.id || 'r' + Date.now(),
        name: name.trim(),
        description: description.trim(),
        capacity: Math.floor(parsedCapacity),
        location: location.trim(),
        equipment: equipment
          .split(',')
          .map(e => e.trim())
          .filter(Boolean),
        status,
        imageUrl,
      })
      onClose()
    } catch (err: any) {
      setError(err.message || (language === 'th' ? 'เกิดข้อผิดพลาดในการบันทึกห้องประชุม' : 'Failed to save meeting room'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {room ? t.editRoom : t.addRoom}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'th' ? 'จัดการข้อมูลห้องประชุมและอุปกรณ์' : 'Manage room details and equipment'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* Image Upload */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {language === 'th' ? 'รูปภาพห้องประชุม' : 'Room Image'}
            </label>
            <div className="flex items-center gap-4">
              <div className="h-20 w-32 flex-none rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {imageUrl ? (
                  <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-slate-400">
                    <DoorOpen className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="flex-1">
                <label className="cursor-pointer inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                  <span>{language === 'th' ? 'อัปโหลดรูปภาพ' : 'Upload Image'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} className="hidden" />
                </label>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">
                  {language === 'th'
                    ? 'รองรับ JPG, PNG, WEBP ขนาดไม่เกิน 5MB (ย่อขนาดอัตโนมัติ)'
                    : 'Supports JPG, PNG, WEBP up to 5MB (auto-resized)'}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {t.roomName} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={language === 'th' ? 'เช่น ห้องประชุมใหญ่ (Grand Hall)' : 'e.g. Main Conference Hall (Grand Hall)'}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {language === 'th' ? 'รายละเอียด / คำอธิบายห้อง' : 'Room Description'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={language === 'th' ? 'เช่น ห้องประชุมขนาดใหญ่ รองรับการประชุม สัมมนา และระบบเสียงครบครัน' : 'e.g. Large conference room for meetings and seminars'}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                {t.location} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder={language === 'th' ? 'เช่น อาคาร A ชั้น 2' : 'e.g. Building A, Floor 2'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                {t.capacity} ({t.people}) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={capacity}
                placeholder={language === 'th' ? 'เช่น 20' : 'e.g. 20'}
                onChange={e => {
                  const raw = e.target.value
                  if (raw === '') {
                    setCapacity('')
                    return
                  }
                  const digitsOnly = raw.replace(/[^0-9]/g, '')
                  setCapacity(digitsOnly.replace(/^0+(?=\d)/, ''))
                }}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {t.equipmentList}
            </label>
            <textarea
              rows={2}
              value={equipment}
              onChange={e => setEquipment(e.target.value)}
              placeholder={t.equipmentExample}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {t.roomStatusLabel}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStatus('available')}
                className={`flex items-center justify-center gap-2 rounded-xl p-3 text-xs font-bold border transition-all cursor-pointer ${
                  status === 'available'
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                <span>{t.available}</span>
              </button>

              <button
                type="button"
                onClick={() => setStatus('maintenance')}
                className={`flex items-center justify-center gap-2 rounded-xl p-3 text-xs font-bold border transition-all cursor-pointer ${
                  status === 'maintenance'
                    ? 'bg-amber-500 text-white border-amber-600 shadow-md shadow-amber-500/20'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{t.maintenance}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-3.5 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-none" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
export default RoomModal
