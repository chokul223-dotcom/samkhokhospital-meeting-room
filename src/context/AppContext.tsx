import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react"
import {
  Language,
  ThemeOption,
  ToastType,
  User,
  Room,
  Booking,
  BookingAttachmentUpload,
} from "../types"
import { getTranslation, translations } from "../constants/translations"
import * as api from "../services/api"
import { API_URL, getAuthHeaders, setUnauthorizedHandler } from "../services/api"

// ─── Context Interface ────────────────────────────────────────────────────────

interface AppContextType {
  t: typeof translations.th
  language: Language
  setLanguage: (l: Language) => void
  theme: ThemeOption
  setTheme: (t: ThemeOption) => void
  currentUser: User | null
  setCurrentUser: (u: User | null) => void
  rooms: Room[]
  bookings: Booking[]
  users: User[]
  loading: boolean
  sseConnected: boolean
  toast: string | null
  toastType: ToastType
  showToast: (msg: string, type?: ToastType) => void
  refreshData: () => Promise<void>
  hasPendingUpdate: boolean
  dismissUpdate: () => Promise<void>
  approvalVisible: boolean
  dismissApproval: () => void
  handleBookingSubmit: (b: {
    roomId: string
    date: string
    startTime: string
    endTime: string
    purpose: string
    attendees: number
    chairman?: string
    onlineMeeting?: string
    contactPerson?: string
    relatedLinks?: { title: string; url: string }[]
    attachments?: BookingAttachmentUpload[]
  }) => Promise<void>
  handleApprove: (id: string) => Promise<void>
  handleReject: (id: string, reason?: string) => Promise<void>
  handleCancel: (id: string) => Promise<void>
  handleDeleteBooking: (id: string) => Promise<void>
  handleUpdateBooking: (
    id: string,
    data: Partial<Booking> & {
      newAttachments?: BookingAttachmentUpload[]
      removeAttachmentIds?: string[]
    },
  ) => Promise<void>
  handleSaveRoom: (r: Room) => Promise<void>
  handleDeleteRoom: (id: string) => Promise<void>
  handleSaveUser: (
    u: Partial<User> & { email: string; name: string },
  ) => Promise<void>
  handleDeleteUser: (id: string) => Promise<void>
  handleRegisterUser: (u: {
    email: string
    username?: string
    name: string
    password?: string
  }) => Promise<void>
  handleUpdateProfile: (
    u: Partial<User> & { id: string; currentPassword?: string },
  ) => Promise<void>
  handleClearAllBookings: () => Promise<void>
}

const AppContext = createContext<AppContextType | null>(null)

function isPendingDept(dept?: string | null): boolean {
  return !dept || dept.trim() === "" || dept === "รอการตรวจสอบ" || dept === "-"
}

function formatErrorMessage(err: any, thFallback: string, enFallback: string, lang: Language): string {
  const raw = err?.message || ""
  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return lang === "th"
      ? "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่"
      : "Cannot connect to server. Please check your connection and try again."
  }
  return raw || (lang === "th" ? thFallback : enFallback)
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem("language") as Language) || "th"
  })

  const [theme, setThemeState] = useState<ThemeOption>(() => {
    const saved = localStorage.getItem("theme")
    return saved === "dark" ? "dark" : "light"
  })

  const [currentUser, setCurrentUserState] = useState<User | null>(() =>
    api.getSavedUser(),
  )
  const [rooms, setRooms] = useState<Room[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [users, setUsers] = useState<User[]>([])

  const [loading, setLoading] = useState(false)
  const [sseConnected, setSseConnected] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [toastType, setToastType] = useState<ToastType>("success")
  const [hasPendingUpdate, setHasPendingUpdate] = useState(false)
  const [approvalVisible, setApprovalVisible] = useState(false)

  const t = useMemo(() => getTranslation(language), [language])

  const setLanguage = (lang: Language) => {
    setLanguageState(lang)
    localStorage.setItem("language", lang)
  }

  const setTheme = (thm: ThemeOption) => {
    setThemeState(thm)
    localStorage.setItem("theme", thm)
  }

  const setCurrentUser = (user: User | null) => {
    setCurrentUserState(user)
    if (!user) {
      api.logout()
      setUsers([])
      setSseConnected(false)
      setHasPendingUpdate(false)
    }
  }

  // Register handler for 401 unauthorized — logout via React state
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUserState(null)
      setUsers([])
      setSseConnected(false)
    })
  }, [])

  // Security cleanup: purge legacy offline-mock data if present
  useEffect(() => {
    localStorage.removeItem("registered_users")
    if (localStorage.getItem("token") === "offline-mock") {
      setCurrentUserState(null)
      api.logout()
    }
  }, [])

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((msg: string, type: ToastType = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToastType(type)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev))
    }, 4000)
  }, [])

  // Sync theme class to document
  useEffect(() => {
    const root = document.documentElement
    if (theme === "dark") {
      root.classList.add("dark")
    } else {
      root.classList.remove("dark")
    }
  }, [theme])

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = language === "th" ? "th" : "en"
  }, [language])

  // Refs for stable access inside SSE / polling closures
  const currentUserRef = useRef(currentUser)
  const languageRef = useRef(language)
  const showToastRef = useRef(showToast)
  const approvalNotifiedUserRef = useRef<string | null>(null)
  const sseConnectedRef = useRef(false)

  useEffect(() => {
    currentUserRef.current = currentUser
    if (!currentUser) {
      approvalNotifiedUserRef.current = null
    }
  }, [currentUser])
  useEffect(() => {
    languageRef.current = language
  }, [language])
  useEffect(() => {
    showToastRef.current = showToast
  }, [showToast])

  const triggerApprovalCelebration = useCallback((userId: string) => {
    if (approvalNotifiedUserRef.current === userId) return
    approvalNotifiedUserRef.current = userId
    setApprovalVisible(true)
    showToastRef.current(
      languageRef.current === "th"
        ? "🎉 บัญชีของคุณได้รับการอนุมัติแล้ว! สามารถจองห้องประชุมได้เลย"
        : "🎉 Your account has been approved! You can now book meeting rooms.",
      "success",
    )
  }, [])

  // Public data fetcher — runs when logged out
  const refreshPublicData = useCallback(async () => {
    if (currentUserRef.current) return
    try {
      const [r, b] = await Promise.allSettled([
        api.fetchPublicRooms(),
        api.fetchPublicBookings(),
      ])
      if (r.status === "fulfilled" && Array.isArray(r.value)) {
        setRooms(r.value)
      }
      if (b.status === "fulfilled" && Array.isArray(b.value)) {
        setBookings(b.value)
      }
    } catch (err) {
      console.warn("Public data fetch warning:", err)
    }
  }, [])

  // Authenticated data fetcher — full data for logged-in users
  const refreshData = useCallback(async () => {
    const activeUser = currentUserRef.current
    if (!activeUser) return
    setLoading(true)
    try {
      const [b, r, u, me] = await Promise.allSettled([
        api.fetchBookings(),
        api.fetchRooms(),
        activeUser.role === "admin" ? api.fetchUsers() : Promise.resolve([]),
        api.fetchCurrentUser(),
      ])

      if (b.status === "fulfilled" && Array.isArray(b.value)) {
        setBookings(b.value)
      }
      if (r.status === "fulfilled" && Array.isArray(r.value)) {
        setRooms(r.value)
      }
      if (u.status === "fulfilled" && Array.isArray(u.value)) {
        setUsers(u.value)
      }
      if (me.status === "rejected") {
        const status = (me.reason as any)?.status
        // If account was deleted (404) or token revoked (401), force logout cleanly
        if (status === 404 || status === 401) {
          api.logout()
          setCurrentUserState(null)
          setUsers([])
          return
        }
      }
      if (me.status === "fulfilled" && me.value && me.value.id) {
        let justApprovedId: string | null = null
        setCurrentUserState((prev) => {
          if (!prev) return prev
          const fresh = me.value
          if (
            prev.role !== "admin" &&
            isPendingDept(prev.department) &&
            !isPendingDept(fresh.department)
          ) {
            justApprovedId = fresh.id
          }
          const changed =
            prev.department !== fresh.department ||
            prev.role !== fresh.role ||
            prev.name !== fresh.name ||
            prev.email !== fresh.email ||
            prev.username !== fresh.username ||
            Boolean(prev.emailVerified) !== Boolean(fresh.emailVerified) ||
            prev.member_id !== fresh.member_id ||
            (prev.position || "") !== (fresh.position || "") ||
            (prev.gender || "") !== (fresh.gender || "") ||
            (prev.phone || "") !== (fresh.phone || "") ||
            (prev.avatarUrl || "") !== (fresh.avatarUrl || "")
          if (!changed) return prev
          const merged = { ...prev, ...fresh }
          localStorage.setItem("user", JSON.stringify(merged))
          return merged
        })
        if (justApprovedId) {
          triggerApprovalCelebration(justApprovedId)
        }
      }
    } catch (err) {
      console.warn("API fetch warning:", err)
    } finally {
      setLoading(false)
    }
  }, [triggerApprovalCelebration])

  // Poll public data when logged out
  const isLoggedIn = Boolean(currentUser)
  useEffect(() => {
    if (isLoggedIn) return
    refreshPublicData()
    const poll = setInterval(refreshPublicData, 15000)
    return () => clearInterval(poll)
  }, [isLoggedIn, refreshPublicData])

  const currentUserId = currentUser?.id
  const currentUserRole = currentUser?.role
  const isCurrentUserPending = Boolean(
    currentUser &&
      currentUser.role !== "admin" &&
      isPendingDept(currentUser.department),
  )

  // Authenticated Fetch-based SSE stream
  useEffect(() => {
    if (!currentUserId) return
    refreshData()

    let cancelled = false
    let abortController: AbortController | null = null
    let retryTimeout: ReturnType<typeof setTimeout> | null = null
    let retryDelay = 2000

    const handleSsePayload = (payload: string) => {
      // Structured JSON event (e.g. { type: "booking_created", actorId })
      if (payload.startsWith("{")) {
        try {
          const parsed = JSON.parse(payload)
          refreshData()
          if (parsed.type === "booking_created" && parsed.actorId !== currentUserId) {
            setHasPendingUpdate(true)
          }
          return
        } catch {
          // Fall through to plain string handling
        }
      }

      if (payload === "update") {
        refreshData()
      } else if (payload === "user_approved") {
        triggerApprovalCelebration(currentUserId)
        refreshData()
      } else if (payload === "booking_auto_rejected") {
        showToastRef.current(
          languageRef.current === "th"
            ? "⚠️ คำขอจองของคุณถูกยกเลิกอัตโนมัติ เนื่องจากผู้ดูแลระบบได้อนุมัติการจองในช่วงเวลาดังกล่าวให้ผู้จองท่านอื่นแล้ว"
            : "⚠️ Your booking request was automatically rejected because an admin approved another overlapping booking.",
          "warning",
        )
        refreshData()
      }
    }

    const scheduleReconnect = () => {
      sseConnectedRef.current = false
      setSseConnected(false)
      if (cancelled) return
      retryTimeout = setTimeout(() => {
        retryDelay = Math.min(retryDelay * 2, 20000)
        connect()
      }, retryDelay)
    }

    const connect = async () => {
      if (cancelled) return
      abortController = new AbortController()
      try {
        const res = await fetch(`${API_URL}/api/stream`, {
          headers: {
            Accept: "text/event-stream",
            ...getAuthHeaders(),
          },
          cache: "no-store",
          signal: abortController.signal,
        })

        if (res.status === 401) {
          sseConnectedRef.current = false
          setSseConnected(false)
          return
        }

        const contentType = res.headers.get("content-type") || ""
        if (!res.ok || !res.body || !contentType.includes("text/event-stream")) {
          scheduleReconnect()
          return
        }

        sseConnectedRef.current = true
        setSseConnected(true)
        retryDelay = 2000

        const reader = res.body.getReader()
        const decoder = new TextDecoder("utf-8")
        let buffer = ""

        while (!cancelled) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ""
          for (const rawLine of lines) {
            const line = rawLine.trim()
            if (line.startsWith("data:")) {
              const payload = line.slice(5).trim()
              if (payload && payload !== "connected") {
                handleSsePayload(payload)
              }
            }
          }
        }
        scheduleReconnect()
      } catch {
        scheduleReconnect()
      }
    }

    connect()

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        refreshData()
      }
    }
    window.addEventListener("focus", handleVisibilityOrFocus)
    document.addEventListener("visibilitychange", handleVisibilityOrFocus)

    return () => {
      cancelled = true
      sseConnectedRef.current = false
      setSseConnected(false)
      if (abortController) abortController.abort()
      if (retryTimeout) clearTimeout(retryTimeout)
      window.removeEventListener("focus", handleVisibilityOrFocus)
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus)
    }
  }, [currentUserId, refreshData, triggerApprovalCelebration])

  // Lightweight fallback polling when pending approval or when SSE is temporarily disconnected
  useEffect(() => {
    if (!currentUserId) return
    if (!isCurrentUserPending && currentUserRole !== "admin") return

    const intervalMs = isCurrentUserPending ? 8000 : 15000
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return
      if (isCurrentUserPending || !sseConnectedRef.current) {
        refreshData()
      }
    }, intervalMs)

    return () => clearInterval(timer)
  }, [currentUserId, currentUserRole, isCurrentUserPending, refreshData])

  // ─── Authoritative Backend-Backed Actions (Zero Fake-Success Offline Corruption) ───

  const handleBookingSubmit = async (data: {
    roomId: string
    date: string
    startTime: string
    endTime: string
    purpose: string
    attendees: number
    chairman?: string
    onlineMeeting?: string
    contactPerson?: string
    relatedLinks?: { title: string; url: string }[]
    attachments?: BookingAttachmentUpload[]
  }) => {
    try {
      const created = await api.createBooking(data)
      setBookings((prev) => [created, ...prev])
      showToast(t.toastBookingSuccess, "success")
    } catch (err: any) {
      const msg = formatErrorMessage(
        err,
        "ไม่สามารถส่งคำขอจองได้ กรุณาลองใหม่",
        "Failed to submit booking request",
        language,
      )
      showToast(msg, "error")
      throw new Error(msg)
    }
  }

  const handleApprove = async (id: string) => {
    try {
      const res = await api.updateBookingStatus(id, "approved")
      await refreshData()
      if (res.autoRejectedCount && res.autoRejectedCount > 0) {
        showToast(
          language === "th"
            ? `อนุมัติการจองเรียบร้อยแล้ว (ระบบยกเลิกคำขอที่ซ้อนทับอัตโนมัติ ${res.autoRejectedCount} รายการ)`
            : `Booking approved (${res.autoRejectedCount} overlapping request(s) auto-rejected)`,
          "success",
        )
      } else {
        showToast(t.toastApproveSuccess, "success")
      }
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ไม่สามารถอนุมัติการจองนี้ได้",
          "Failed to approve booking",
          language,
        ),
        "error",
      )
      await refreshData()
    }
  }

  const handleReject = async (id: string, reason?: string) => {
    try {
      await api.updateBookingStatus(id, "rejected", reason)
      await refreshData()
      showToast(t.toastRejectSuccess, "success")
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ไม่สามารถปฏิเสธการจองนี้ได้",
          "Failed to reject booking",
          language,
        ),
        "error",
      )
      await refreshData()
    }
  }

  const handleCancel = async (id: string) => {
    try {
      await api.updateBookingStatus(id, "cancelled")
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status: "cancelled" } : b)),
      )
      showToast(t.toastCancelSuccess, "success")
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ไม่สามารถยกเลิกการจองนี้ได้",
          "Cannot cancel this booking",
          language,
        ),
        "error",
      )
      await refreshData()
    }
  }

  const handleDeleteBooking = async (id: string) => {
    try {
      await api.deleteBooking(id)
      setBookings((prev) => prev.filter((b) => b.id !== id))
      showToast(
        language === "th" ? "ลบการจองเรียบร้อยแล้ว" : "Booking deleted",
        "success",
      )
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ลบการจองไม่สำเร็จ กรุณาลองใหม่",
          "Failed to delete booking",
          language,
        ),
        "error",
      )
    }
  }

  const handleUpdateBooking = async (
    id: string,
    data: Partial<Booking> & {
      newAttachments?: BookingAttachmentUpload[]
      removeAttachmentIds?: string[]
    },
  ) => {
    try {
      const res = await api.updateBookingDetails(id, data)
      const { newAttachments: _n, removeAttachmentIds: _r, ...bookingPatch } = data
      setBookings((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                ...bookingPatch,
                ...(res.attachments !== undefined ? { attachments: res.attachments } : {}),
              }
            : b,
        ),
      )
      showToast(
        language === "th"
          ? "บันทึกข้อมูลการจองเรียบร้อย"
          : "Booking updated successfully",
        "success",
      )
    } catch (err: any) {
      const msg = formatErrorMessage(
        err,
        "บันทึกข้อมูลการจองไม่สำเร็จ",
        "Failed to save booking",
        language,
      )
      showToast(msg, "error")
      throw new Error(msg)
    }
  }

  const handleSaveRoom = async (room: Room) => {
    const isEdit = rooms.some((r) => r.id === room.id)
    try {
      if (isEdit) {
        await api.editRoom(room.id, room)
      } else {
        await api.addRoom(room)
      }
      await Promise.allSettled([refreshData(), refreshPublicData()])
      showToast(isEdit ? t.toastRoomEdited : t.toastRoomAdded, "success")
    } catch (err: any) {
      const msg = formatErrorMessage(
        err,
        "บันทึกห้องประชุมไม่สำเร็จ",
        "Failed to save room",
        language,
      )
      showToast(msg, "error")
      throw new Error(msg)
    }
  }

  const handleDeleteRoom = async (id: string) => {
    try {
      await api.deleteRoom(id)
      setRooms((prev) => prev.filter((r) => r.id !== id))
      setBookings((prev) => prev.filter((b) => b.roomId !== id))
      showToast(t.toastRoomDeleted, "success")
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ลบห้องประชุมไม่สำเร็จ กรุณาลองใหม่",
          "Failed to delete room",
          language,
        ),
        "error",
      )
    }
  }

  const handleSaveUser = async (
    userData: Partial<User> & { email: string; name: string },
  ) => {
    const isEdit = Boolean(userData.id)
    try {
      if (isEdit) {
        const updated = await api.updateUser(userData.id!, userData as any)
        setUsers((prev) =>
          prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
        )
        if (currentUser?.id === updated.id) {
          setCurrentUserState((prev) => {
            if (!prev) return prev
            const merged = { ...prev, ...updated }
            localStorage.setItem("user", JSON.stringify(merged))
            return merged
          })
        }
      } else {
        const created = await api.createUser(userData as any)
        setUsers((prev) => [...prev, created])
      }
      showToast(isEdit ? t.toastUserEdited : t.toastUserAdded, "success")
    } catch (err: any) {
      const msg = formatErrorMessage(
        err,
        "บันทึกข้อมูลผู้ใช้งานไม่สำเร็จ",
        "Failed to save user",
        language,
      )
      showToast(msg, "error")
      throw new Error(msg)
    }
  }

  const handleDeleteUser = async (id: string) => {
    try {
      await api.deleteUser(id)
      setUsers((prev) => prev.filter((u) => u.id !== id))
      setBookings((prev) => prev.filter((b) => b.userId !== id))
      showToast(t.toastUserDeleted, "success")
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ลบผู้ใช้งานไม่สำเร็จ กรุณาลองใหม่",
          "Failed to delete user",
          language,
        ),
        "error",
      )
    }
  }

  const handleRegisterUser = async (u: {
    email: string
    username?: string
    name: string
    password?: string
  }) => {
    const created = await api.register({
      email: u.email,
      username: u.username,
      password: u.password || "",
      name: u.name,
    })
    if (created?.user) {
      setUsers((prev) => {
        if (prev.find((x) => x.email === u.email)) return prev
        return [
          ...prev,
          { ...created.user, department: created.user.department || "รอการตรวจสอบ" } as any,
        ]
      })
    }
  }

  const handleUpdateProfile = async (
    userData: Partial<User> & { id: string; currentPassword?: string },
  ) => {
    try {
      const serverUser = await api.updateUser(userData.id, userData as any)
      const { currentPassword: _cp, ...safePatch } = userData
      const savedUser = { ...safePatch, ...serverUser }

      setCurrentUserState((prev) => {
        if (!prev) return null
        const updated = { ...prev, ...savedUser }
        localStorage.setItem("user", JSON.stringify(updated))
        return updated
      })

      setUsers((prev) =>
        prev.map((u) => (u.id === userData.id ? ({ ...u, ...savedUser } as User) : u)),
      )

      showToast(
        language === "th"
          ? "บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว"
          : "Profile updated successfully",
        "success",
      )
    } catch (err: any) {
      const msg = formatErrorMessage(
        err,
        "บันทึกข้อมูลส่วนตัวไม่สำเร็จ",
        "Failed to update profile",
        language,
      )
      showToast(msg, "error")
      throw new Error(msg)
    }
  }

  const handleClearAllBookings = async () => {
    try {
      await api.deleteAllBookings()
      setBookings([])
      await refreshData()
      showToast(t.toastAllBookingsDeleted, "success")
    } catch (err: any) {
      showToast(
        formatErrorMessage(
          err,
          "ล้างประวัติไม่สำเร็จ กรุณาลองใหม่",
          "Failed to clear bookings, please try again",
          language,
        ),
        "error",
      )
    }
  }

  const dismissUpdate = useCallback(async () => {
    await refreshData()
    setHasPendingUpdate(false)
  }, [refreshData])

  const dismissApproval = useCallback(() => {
    setApprovalVisible(false)
  }, [])

  const value: AppContextType = {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    currentUser,
    setCurrentUser,
    rooms,
    bookings,
    users,
    loading,
    sseConnected,
    toast,
    toastType,
    showToast,
    refreshData,
    hasPendingUpdate,
    dismissUpdate,
    approvalVisible,
    dismissApproval,
    handleBookingSubmit,
    handleApprove,
    handleReject,
    handleCancel,
    handleDeleteBooking,
    handleUpdateBooking,
    handleSaveRoom,
    handleDeleteRoom,
    handleSaveUser,
    handleDeleteUser,
    handleRegisterUser,
    handleUpdateProfile,
    handleClearAllBookings,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const useApp = () => {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error("useApp must be used within an AppProvider")
  }
  return context
}
