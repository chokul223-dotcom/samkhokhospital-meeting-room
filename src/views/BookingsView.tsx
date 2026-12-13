import React, { useState, useMemo, useEffect } from "react"
import {
  Search,
  Filter,
  Calendar,
  Clock,
  DoorOpen,
  Users,
  Check,
  CheckCircle2,
  X,
  Trash2,
  AlertCircle,
  RotateCcw,
  Sparkles,
  RefreshCw,
  Bell,
} from "lucide-react"
import { useApp } from "../context/AppContext"
import { Badge } from "../components/common/Badge"
import { BookingDetailModal } from "../components/modals/BookingDetailModal"
import { BookingStatus, Booking } from "../types"
import {
  formatRoomName,
  formatUserName,
  formatDepartment,
  toLocalDateStr,
} from "../constants/translations"

interface BookingsViewProps {
  initialStatusFilter?: string
  onOpenBookingModal: () => void
  onOpenRejectModal: (bookingId: string) => void
  onOpenConfirmModal: (config: {
    title: string
    message: string
    onConfirm: () => void
  }) => void
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  initialStatusFilter = "all",
  onOpenBookingModal,
  onOpenRejectModal,
  onOpenConfirmModal,
}) => {
  const {
    t,
    bookings,
    rooms,
    users,
    currentUser,
    handleApprove,
    handleCancel,
    handleDeleteBooking,
    handleClearAllBookings,
    language,
    hasPendingUpdate,
    dismissUpdate,
    showToast,
  } = useApp()

  const isAdmin = currentUser?.role === "admin"
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const todayStr = toLocalDateStr(now)
  const nowTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`

  const isBookingPast = (b: Booking): boolean => {
    if (!b.date) return false
    if (b.date < todayStr) return true
    if (b.date > todayStr) return false
    const start = (b.startTime || "").slice(0, 5)
    const end = (b.endTime || "").slice(0, 5)
    return Boolean(end && (!start || end > start) && nowTimeStr >= end)
  }

  // Detect competing pending bookings on the same room, date & overlapping time slot (for Admin warning)
  const overlappingPendingMap = useMemo(() => {
    const map = new Map<string, Booking[]>()
    if (!isAdmin) return map
    const toMins = (tm: string) => {
      const [h, m] = (tm || "00:00").slice(0, 5).split(":").map(Number)
      return h * 60 + m
    }
    const pendingList = bookings.filter((b) => b.status === "pending")
    for (const a of pendingList) {
      const aS = toMins(a.startTime)
      let aE = toMins(a.endTime)
      if (aE <= aS) aE += 24 * 60
      const conflicts = pendingList.filter((other) => {
        if (other.id === a.id || other.roomId !== a.roomId || other.date !== a.date) {
          return false
        }
        const bS = toMins(other.startTime)
        let bE = toMins(other.endTime)
        if (bE <= bS) bE += 24 * 60
        return aS < bE && bS < aE
      })
      if (conflicts.length > 0) {
        map.set(a.id, conflicts)
      }
    }
    return map
  }, [bookings, isAdmin])

  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter)
  useEffect(() => {
    setStatusFilter(initialStatusFilter)
  }, [initialStatusFilter])
  const [dateFilter, setDateFilter] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null)
  const [showClearAllModal, setShowClearAllModal] = useState(false)
  const [clearAllConfirmText, setClearAllConfirmText] = useState("")
  const [isClearingAll, setIsClearingAll] = useState(false)

  const myBookings = useMemo(() => {
    return isAdmin
      ? bookings
      : bookings.filter((b) => b.userId === currentUser?.id)
  }, [bookings, isAdmin, currentUser])

  const filteredBookings = useMemo(() => {
    const STATUS_ORDER: Record<string, number> = {
      pending: 0,
      approved: 1,
      rejected: 2,
      cancelled: 3,
    }

    return myBookings
      .filter((b) => {
        // Status filter
        if (statusFilter === "today") {
          if (b.date !== todayStr) return false
        } else if (statusFilter !== "all" && b.status !== statusFilter) {
          return false
        }

        // Date filter
        if (dateFilter && b.date !== dateFilter) {
          return false
        }

        // Search Query
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase()
          const room = rooms.find((r) => r.id === b.roomId)
          const user =
            users.find((u) => u.id === b.userId) ||
            (b.userName ? { name: b.userName, department: b.userDepartment || "" } : undefined)
          const matchPurpose = b.purpose.toLowerCase().includes(query)
          const matchRoom = room?.name.toLowerCase().includes(query)
          const matchUser = user?.name.toLowerCase().includes(query)
          const matchDept = user?.department.toLowerCase().includes(query)

          if (!matchPurpose && !matchRoom && !matchUser && !matchDept) {
            return false
          }
        }

        return true
      })
      .sort((a, b) => {
        // pending อยู่บนสุดเสมอ ถ้า status เหมือนกันให้เรียงจากใหม่ → เก่า
        const statusDiff = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
        if (statusDiff !== 0) return statusDiff
        // เรียงตาม createdAt DESC (ใหม่ก่อน)
        return (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
      })
  }, [
    myBookings,
    statusFilter,
    dateFilter,
    searchQuery,
    todayStr,
    rooms,
    users,
  ])

  const statusOptions = [
    { value: "all", label: t.all },
    { value: "today", label: t.todayBookings },
    { value: "pending", label: t.pending },
    { value: "approved", label: t.approved },
    { value: "rejected", label: t.rejected },
    { value: "cancelled", label: t.cancelled },
  ]

  const formatDate = (dStr: string) => {
    const dt = new Date(dStr + "T00:00:00")
    return dt.toLocaleDateString(language === "th" ? "th-TH" : "en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const [isRefreshing, setIsRefreshing] = useState(false)

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await dismissUpdate()
      showToast(
        language === "th"
          ? "อัปเดตรายการจองล่าสุดแล้ว"
          : "Bookings refreshed",
      )
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-200">

        {/* New Booking Notification Banner — admin only */}
        {isAdmin && hasPendingUpdate && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 px-4 sm:px-5 py-3.5 shadow-sm animate-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-3">
              <span className="relative flex h-8 w-8 flex-none items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/50">
                <Bell className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-white dark:border-slate-900" />
              </span>
              <div>
                <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                  {language === "th" ? "มีการจองเข้ามาใหม่" : "New booking received"}
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  {language === "th" ? "โปรดกดรีเฟรชเพื่อดูข้อมูลล่าสุด" : "Please refresh to see the latest bookings"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-none self-end sm:self-center">
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-70 text-white px-4 py-2 text-xs font-bold shadow-sm transition-all active:scale-95"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing
                  ? (language === "th" ? "กำลังโหลด..." : "Loading...")
                  : (language === "th" ? "รีเฟรช" : "Refresh")}
              </button>
              <button
                onClick={() => dismissUpdate()}
                className="flex items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40 hover:bg-amber-200 dark:hover:bg-amber-900/70 text-amber-700 dark:text-amber-400 h-8 w-8 transition-colors"
                title={language === "th" ? "ปิด" : "Dismiss"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        {/* Search & Filter Toolbar */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
          {/* Search & Date Filter Row */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchBookings}
                className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 pl-11 pr-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <Search className="pointer-events-none absolute left-4 top-3 h-4 w-4 text-slate-400" />
            </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            {(dateFilter || searchQuery || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter("")
                  setSearchQuery("")
                  setStatusFilter("all")
                }}
                className="flex items-center gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title={t.clearFilter}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.clearFilter}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              title={
                language === "th"
                  ? "รีเฟรชรายการจองล่าสุด"
                  : "Refresh bookings"
              }
              className="flex items-center gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 active:scale-95 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-blue-600 dark:text-blue-400" : ""}`}
              />
              <span>
                {isRefreshing
                  ? language === "th"
                    ? "กำลังโหลด..."
                    : "Refreshing..."
                  : language === "th"
                    ? "รีเฟรช"
                    : "Refresh"}
              </span>
            </button>

            {isAdmin && bookings.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setClearAllConfirmText("")
                  setShowClearAllModal(true)
                }}
                className="flex items-center gap-1.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.deleteAllBookings}</span>
              </button>
            )}
          </div>
          </div>

          {/* Status Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {statusOptions.map((opt) => {
              const isSelected = statusFilter === opt.value
              return (
                <button
                  key={opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                  className={`flex-none rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
            <div className="ml-auto text-xs font-semibold text-slate-400 pl-2">
              {filteredBookings.length} {t.items}
            </div>
          </div>
        </div>

        {/* Bookings List */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          {filteredBookings.length === 0 ? (
            <div className="py-16 text-center text-slate-400 dark:text-slate-500 space-y-2">
              <Filter className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-semibold">{t.noBookingsFound}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredBookings.map((b) => {
                const room = rooms.find((r) => r.id === b.roomId)
                const user = users.find((u) => u.id === b.userId)
                const isOwn = b.userId === currentUser?.id
                const isPast = isBookingPast(b)
                const overlappingPending = overlappingPendingMap.get(b.id) || []

                return (
                  <div
                    key={b.id}
                    className="p-4 sm:p-5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer"
                    onClick={() => setSelectedBooking(b)}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4">
                      {/* Left: Info Details */}
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h4 className="text-base font-bold text-slate-900 dark:text-white">
                            {b.purpose}
                          </h4>
                          <Badge status={b.status} />
                          {isAdmin && overlappingPending.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                              <AlertCircle className="h-3 w-3 flex-none" />
                              <span>
                                {language === "th"
                                  ? `ซ้อนทับกับคำขออื่น ${overlappingPending.length} รายการ`
                                  : `${overlappingPending.length} overlapping pending`}
                              </span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            {formatDate(b.date)}
                          </span>
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            {b.startTime} – {b.endTime}
                          </span>
                          <span className="flex items-center gap-1">
                            <DoorOpen className="h-3.5 w-3.5" />
                            {formatRoomName(room, language) || t.room}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {b.attendees} {t.people}
                          </span>
                          {isAdmin && (
                            <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-medium text-slate-700 dark:text-slate-300">
                              {t.createdBy}: {formatUserName(user, language)} ({formatDepartment(user?.department, user?.role, language)})
                            </span>
                          )}
                        </div>

                        {/* Overlap Warning for Admin */}
                        {isAdmin && b.status === "pending" && overlappingPending.length > 0 && (
                          <div className="mt-2 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                            <AlertCircle className="h-4 w-4 flex-none mt-0.5 text-amber-500" />
                            <span>
                              {language === "th"
                                ? `มีคำขอจองห้องเดียวกันในช่วงเวลาซ้อนทับอีก ${overlappingPending.length} รายการ — หากอนุมัติรายการนี้ ระบบจะยกเลิกคำขอที่ซ้อนทับทั้งหมดอัตโนมัติพร้อมแจ้งเหตุผลให้ผู้จองทราบ`
                                : `${overlappingPending.length} other pending request(s) overlap this room and time — approving this one will automatically reject them.`}
                            </span>
                          </div>
                        )}

                        {/* Rejection Reason Notice */}
                        {b.status === "rejected" && b.rejectReason && (
                          <div className="mt-2 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                            <AlertCircle className="h-4 w-4 flex-none mt-0.5" />
                            <div>
                              <span className="font-bold">
                                {t.rejectedReasonLabel}
                              </span>{" "}
                              <span>{b.rejectReason}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center justify-end gap-2 flex-none pt-2 md:pt-0">
                        {isAdmin && b.status === "pending" && (
                          <>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                if (overlappingPending.length > 0) {
                                  onOpenConfirmModal({
                                    title:
                                      language === "th"
                                        ? "ยืนยันการอนุมัติ (มีรายการซ้อนทับ)"
                                        : "Confirm Approval (Overlapping Requests)",
                                    message:
                                      language === "th"
                                        ? `มีคำขอจองห้องนี้ในช่วงเวลาที่ซ้อนทับอีก ${overlappingPending.length} รายการ หากอนุมัติรายการนี้ ระบบจะยกเลิกรายการที่ซ้อนทับทั้งหมดอัตโนมัติและแจ้งให้ผู้จองท่านอื่นทราบ ต้องการดำเนินการต่อหรือไม่?`
                                        : `There are ${overlappingPending.length} overlapping pending request(s). Approving this booking will automatically reject them and notify those users. Continue?`,
                                    onConfirm: () => handleApprove(b.id),
                                  })
                                } else {
                                  handleApprove(b.id)
                                }
                              }}
                              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>{t.approve}</span>
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onOpenRejectModal(b.id) }}
                              className="flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/60 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>{t.reject}</span>
                            </button>
                          </>
                        )}

                        {isOwn &&
                          (b.status === "pending" || b.status === "approved") &&
                          !isPast && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                onOpenConfirmModal({
                                  title: t.cancel,
                                  message: t.confirmCancelBooking,
                                  onConfirm: () => handleCancel(b.id),
                                })
                              }}
                              className="flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>{t.cancel}</span>
                            </button>
                          )}

                        {/* Past booking read-only indicator (cannot be cancelled after date/time passed) */}
                        {isPast && b.status === "approved" && (
                          <span
                            title={
                              language === "th"
                                ? "เลยวันและเวลาการใช้งานแล้ว ไม่สามารถยกเลิกได้"
                                : "This booking has passed and can no longer be cancelled"
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2 text-xs font-semibold select-none"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                            <span>
                              {language === "th" ? "เสร็จสิ้นแล้ว" : "Completed"}
                            </span>
                          </span>
                        )}

                        {isPast && b.status === "pending" && !isAdmin && (
                          <span
                            title={
                              language === "th"
                                ? "เลยวันและเวลาที่ขอจองแล้ว"
                                : "Booking date/time has already passed"
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2 text-xs font-semibold select-none"
                          >
                            <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                            <span>
                              {language === "th" ? "เลยกำหนดแล้ว" : "Expired"}
                            </span>
                          </span>
                        )}

                        {/* Delete button — only for cancelled bookings (own or admin) */}
                        {(isOwn || isAdmin) && b.status === "cancelled" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              onOpenConfirmModal({
                                title: language === "th" ? "ลบการจอง" : "Delete Booking",
                                message: language === "th"
                                  ? "ต้องการลบการจองนี้ออกจากประวัติถาวรหรือไม่? ไม่สามารถย้อนกลับได้"
                                  : "Permanently delete this cancelled booking? This cannot be undone.",
                                onConfirm: () => handleDeleteBooking(b.id),
                              })
                            }}
                            className="flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/60 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{language === "th" ? "ลบออก" : "Delete"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Booking Detail Modal */}
      <BookingDetailModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
      />

      {/* Typed Confirmation Modal for Destructive "Clear All Bookings" */}
      {showClearAllModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => !isClearingAll && setShowClearAllModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.deleteAllBookings}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {language === "th"
                    ? `การดำเนินการนี้จะลบรายการจองทั้งหมด (${bookings.length} รายการ) รวมถึงเอกสารแนบอย่างถาวรและไม่สามารถกู้คืนได้`
                    : `This will permanently delete all ${bookings.length} bookings and their attachments. This action cannot be undone.`}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {language === "th"
                  ? "พิมพ์คำว่า DELETE เพื่อยืนยัน"
                  : "Type DELETE to confirm"}
              </label>
              <input
                type="text"
                value={clearAllConfirmText}
                onChange={(e) => setClearAllConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isClearingAll}
                onClick={() => setShowClearAllModal(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={
                  isClearingAll || clearAllConfirmText.trim().toUpperCase() !== "DELETE"
                }
                onClick={async () => {
                  setIsClearingAll(true)
                  try {
                    await handleClearAllBookings()
                    setShowClearAllModal(false)
                  } finally {
                    setIsClearingAll(false)
                  }
                }}
                className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 py-2.5 text-xs font-bold text-white shadow-md shadow-rose-600/30 disabled:opacity-40 cursor-pointer transition-all"
              >
                {isClearingAll
                  ? language === "th"
                    ? "กำลังลบ..."
                    : "Deleting..."
                  : language === "th"
                    ? "ยืนยันลบทั้งหมด"
                    : "Delete All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  ) 
}
export default BookingsView
