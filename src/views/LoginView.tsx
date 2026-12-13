import React, { useState, useEffect } from "react"
import {
  LogIn,
  Lock,
  Eye,
  EyeOff,
  ShieldAlert,
  Phone,
  ChevronLeft,
  ChevronRight,
  Mail,
  KeyRound,
  CheckCircle2,
  X,
  RefreshCw,
} from "lucide-react"
import { useNavigate, useLocation } from "react-router-dom"
import { PrivacyPolicyModal } from "../components/modals/PrivacyPolicyModal"
import { useApp } from "../context/AppContext"
import { LanguageSwitcher } from "../components/common/LanguageSwitcher"
import { ThemeToggle } from "../components/common/ThemeToggle"
import { VideoWidget } from "../components/common/VideoWidget"
import { DoctorWaiAvatar } from "../components/common/DoctorWaiAvatar"
import * as api from "../services/api"

// ─── Main LoginView ────────────────────────────────────────────────────────────
export const LoginView: React.FC = () => {
  const { t, language, setCurrentUser } = useApp()
  const th = language === "th"
  const navigate = useNavigate()
  const location = useLocation()
  const prefillEmail = (location.state as any)?.prefillEmail || ""

  // ── Login state ──
  const [username, setUsername] = useState(prefillEmail)
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  // ── 2FA state ──
  const [step, setStep] = useState(1)
  const [otp, setOtp] = useState("")
  const [tempUserId, setTempUserId] = useState("")
  const [tempUserEmail, setTempUserEmail] = useState("")
  const [rememberMe, setRememberMe] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendingOtp, setResendingOtp] = useState(false)
  const [otpInfo, setOtpInfo] = useState("")

  // ── Forgot Password Modal state ──
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotEmail, setForgotEmail] = useState("")
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotMessage, setForgotMessage] = useState("")
  const [forgotError, setForgotError] = useState("")

  // ── Privacy Policy Modal ──
  const [showPrivacy, setShowPrivacy] = useState(false)

  // ── Slideshow ──
  const [bgIndex, setBgIndex] = useState(0)
  const backgrounds = [
    { src: "/backgrounds/Picture 1.jpg", style: { backgroundImage: "url('/backgrounds/Picture 1.jpg')", backgroundPosition: "center center", backgroundSize: "cover", backgroundColor: "#d6aa49" } },
    { src: "/backgrounds/Picture 2.jpg", style: { backgroundImage: "url('/backgrounds/Picture 2.jpg')", backgroundPosition: "center top", backgroundSize: "cover", backgroundColor: "#a98a75" } },
    { src: "/backgrounds/Picture 3.png", style: { backgroundImage: "url('/backgrounds/Picture 3.png')", backgroundPosition: "center center", backgroundSize: "contain", backgroundColor: "#124b48" } },
    { src: "/backgrounds/Picture 4.jpg", style: { backgroundImage: "url('/backgrounds/Picture 4.jpg')", backgroundPosition: "center center", backgroundSize: "cover" } },
    { src: "/backgrounds/Picture 5.jpg", style: { backgroundImage: "url('/backgrounds/Picture 5.jpg')", backgroundPosition: "center center", backgroundSize: "cover" } },
    { src: "/backgrounds/Picture 6.jpg", style: { backgroundImage: "url('/backgrounds/Picture 6.jpg')", backgroundPosition: "center center", backgroundSize: "cover" } },
    { src: "/backgrounds/Picture 7.jpg", style: { backgroundImage: "url('/backgrounds/Picture 7.jpg')", backgroundPosition: "center center", backgroundSize: "cover" } },
    { src: "/backgrounds/Picture 8.jpg", style: { backgroundImage: "url('/backgrounds/Picture 8.jpg')", backgroundPosition: "center center", backgroundSize: "cover" } },
  ]

  useEffect(() => {
    const timer = setInterval(() => {
      setBgIndex((prev) => (prev + 1) % backgrounds.length)
    }, 6000)
    return () => clearInterval(timer)
  }, [backgrounds.length])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  useEffect(() => {
    if (!showForgotModal) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowForgotModal(false)
    }
    document.addEventListener("keydown", onEsc)
    return () => document.removeEventListener("keydown", onEsc)
  }, [showForgotModal])

  // ── Login Submit ──
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setOtpInfo("")
    setLoading(true)
    try {
      if (step === 1) {
        const res = await api.login(username.trim(), password, rememberMe)
        if (res.require2FA) {
          setTempUserId(res.userId!)
          setTempUserEmail(res.email!)
          setOtp("")
          setResendCooldown(60)
          setStep(2)
        } else {
          setCurrentUser(res.user as any)
          navigate("/dashboard")
        }
      } else {
        const res = await api.verify2FA(tempUserId, otp, rememberMe)
        setCurrentUser(res.user as any)
        navigate("/dashboard")
      }
    } catch (err: any) {
      const errMsg = err?.message || ""
      const isNetworkError =
        errMsg === "Failed to fetch" || errMsg.includes("NetworkError")

      if (isNetworkError) {
        setError(
          th
            ? "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง"
            : "Unable to connect to the server. Please try again.",
        )
      } else if (step === 2) {
        // Show actual OTP error message from server (wrong code, remaining attempts, expired)
        setError(errMsg || (th ? "รหัสยืนยันไม่ถูกต้องหรือหมดอายุแล้ว" : "Invalid or expired OTP code"))
      } else if (errMsg.includes("Too many requests") || errMsg.includes("rate limit")) {
        setError(
          th
            ? "คุณลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่"
            : "Too many login attempts. Please try again later.",
        )
      } else {
        setError(errMsg || t.invalidLogin)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (!tempUserId || resendCooldown > 0 || resendingOtp) return
    setResendingOtp(true)
    setError("")
    setOtpInfo("")
    try {
      await api.resend2FA(tempUserId)
      setResendCooldown(60)
      setOtp("")
      setOtpInfo(
        th
          ? "ส่งรหัส OTP ใหม่ไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องข้อความ"
          : "A new 6-digit OTP code has been sent to your email.",
      )
    } catch (err: any) {
      setError(
        err?.message ||
          (th ? "ไม่สามารถส่งรหัส OTP ใหม่ได้" : "Failed to resend OTP code"),
      )
    } finally {
      setResendingOtp(false)
    }
  }

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setForgotError("")
    setForgotMessage("")
    const cleaned = forgotEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setForgotError(th ? "กรุณาระบุรูปแบบอีเมลให้ถูกต้อง" : "Please enter a valid email address")
      return
    }
    setForgotLoading(true)
    try {
      const res = await api.forgotPassword(cleaned)
      setForgotMessage(
        th
          ? res.message
          : "If this email is registered, a password reset link has been sent to your inbox.",
      )
    } catch (err: any) {
      setForgotError(
        err?.message ||
          (th ? "ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้ในขณะนี้" : "Unable to process password reset request"),
      )
    } finally {
      setForgotLoading(false)
    }
  }

  const inputClass =
    "w-full rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 pl-11 pr-4 py-3 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25 transition-all"

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-900 select-none">
      {/* ─── Top Hospital Header Bar ─── */}
      <header className="relative z-30 w-full bg-gradient-to-r from-sky-100 via-sky-50 to-blue-100 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border-b border-sky-200/80 dark:border-slate-800 px-3 md:px-6 py-2 md:py-2.5 shadow-sm">
        <div className="w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 md:gap-4">
          <div className="flex items-center gap-2 md:gap-4 min-w-0 flex-1">
            <div className="h-9 w-9 sm:h-10 sm:w-10 md:h-14 md:w-14 flex-none rounded-full bg-white p-0.5 md:p-1 shadow-md border border-sky-200/80 dark:border-slate-700">
              <img src="/logo.png" alt={t.appName} className="h-full w-full object-contain rounded-full" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm md:text-2xl lg:text-3xl font-black tracking-tight text-[#1e3a8a] dark:text-sky-300 truncate">{t.appName}</h1>
              <p className="text-[10px] md:text-sm font-semibold text-sky-700 dark:text-sky-400 truncate">{t.appDesc}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 md:gap-4 flex-none">
            <div className="hidden lg:flex items-center gap-2 text-sky-900 dark:text-sky-200 bg-white/85 dark:bg-slate-800/90 px-3.5 py-2 rounded-full border border-sky-200/80 dark:border-slate-700 text-xs md:text-sm font-bold shadow-xs">
              <Phone className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>{t.phoneLabel} : 02-581-2085</span>
            </div>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <span>←</span>
              <span>{t.homeNav || (th ? "หน้าหลัก" : "Home")}</span>
            </button>
            <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2.5">
              <LanguageSwitcher variant="floating" />
              <div className="hidden sm:block">
                <ThemeToggle variant="inline" />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ─── Main Hero Area ─── */}
      <div className="relative flex-1 flex items-center justify-center p-3 sm:p-4 md:p-8 pb-16 sm:pb-12 min-h-[calc(100vh-80px)] overflow-hidden">
        {/* Slideshow Background */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          {backgrounds.map((bg, idx) => (
            <div
              key={bg.src}
              className={`absolute inset-0 bg-no-repeat transition-opacity duration-1000 ease-in-out ${idx === bgIndex ? "opacity-100" : "opacity-0"}`}
              style={bg.style}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/30 to-slate-900/20" />
        </div>

        {/* Arrow Navigation */}
        <button type="button" onClick={() => setBgIndex((prev) => (prev - 1 + backgrounds.length) % backgrounds.length)} className="absolute left-4 z-20 hidden md:flex h-11 w-11 items-center justify-center rounded-full bg-black/35 hover:bg-black/65 text-white/80 hover:text-white backdrop-blur-md border border-white/10 transition-all cursor-pointer shadow-lg active:scale-95">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" onClick={() => setBgIndex((prev) => (prev + 1) % backgrounds.length)} className="absolute right-4 z-20 hidden md:flex h-11 w-11 items-center justify-center rounded-full bg-black/35 hover:bg-black/65 text-white/80 hover:text-white backdrop-blur-md border border-white/10 transition-all cursor-pointer shadow-lg active:scale-95">
          <ChevronRight className="h-6 w-6" />
        </button>

        {/* Pagination Dots */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/35 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10">
          {backgrounds.map((_, idx) => (
            <button key={idx} type="button" onClick={() => setBgIndex(idx)} className={`h-2.5 rounded-full transition-all cursor-pointer ${idx === bgIndex ? "w-6 bg-white shadow-sm" : "w-2.5 bg-white/40 hover:bg-white/70"}`} />
          ))}
        </div>

        <VideoWidget />
        <DoctorWaiAvatar />

        {/* ─── Card ─── */}
        <div className="relative z-20 w-full max-w-md rounded-3xl bg-white/95 dark:bg-slate-900/90 p-5 sm:p-8 shadow-2xl backdrop-blur-xl border border-white/20 dark:border-slate-800/80 animate-in fade-in zoom-in-95 duration-300 my-auto">
          {/* Logo */}
          <div className="text-center mb-5">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 p-1 shadow-lg shadow-blue-600/25">
              <img src="/logo.png" alt="Hospital Logo" className="h-full w-full object-contain rounded-xl bg-white p-1" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.appName}</p>
          </div>

          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white text-center mb-5 flex items-center justify-center gap-2">
            <LogIn className="h-5 w-5 text-blue-600" />
            {step === 1
              ? t.loginTitle
              : th
                ? "ยืนยันรหัส OTP 6 หลัก"
                : "6-Digit OTP Verification"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            {step === 1 && (
              <>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    id="login-email"
                    name="email"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={th ? "อีเมล" : "Email address"}
                    required
                    className={inputClass}
                  />
                </div>

                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    id="login-password"
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    required
                    className={`${inputClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div className="flex justify-between items-center -mt-1">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600/50 cursor-pointer"
                    />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                      {th ? "จดจำอุปกรณ์นี้ไว้" : "Remember this device"}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(username)
                      setForgotError("")
                      setForgotMessage("")
                      setShowForgotModal(true)
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {t.forgotPassword}
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <div className="text-center space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {th
                    ? "กรุณากรอกรหัส 6 หลักที่ส่งไปยังอีเมล"
                    : "Enter the 6-digit verification code sent to"}
                  <br />
                  <strong className="text-slate-700 dark:text-slate-200">{tempUserEmail}</strong>
                </p>
                <div className="relative">
                  <ShieldAlert className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").substring(0, 6))}
                    placeholder={th ? "รหัส OTP 6 หลัก" : "6-digit OTP"}
                    required
                    className={`${inputClass} text-center tracking-widest font-bold text-lg`}
                  />
                </div>

                {otpInfo && (
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {otpInfo}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1)
                      setError("")
                      setOtpInfo("")
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    ← {th ? "กลับไปหน้าเข้าสู่ระบบ" : "Back to login"}
                  </button>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resendingOtp}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${resendingOtp ? "animate-spin" : ""}`} />
                    <span>
                      {resendCooldown > 0
                        ? th
                          ? `ส่งรหัสใหม่ใน ${resendCooldown} วิ`
                          : `Resend in ${resendCooldown}s`
                        : th
                          ? "ส่งรหัส OTP อีกครั้ง"
                          : "Resend OTP"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-3 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 flex-none" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (step === 2 && otp.length < 6)}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/30 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {loading
                  ? th
                    ? "กำลังดำเนินการ..."
                    : "Processing..."
                  : step === 1
                    ? t.loginBtn
                    : th
                      ? "ยืนยันรหัส OTP"
                      : "Verify OTP"}
              </span>
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-4">
            {th ? "ยังไม่มีบัญชี?" : "Don't have an account?"}{" "}
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {th ? "สมัครสมาชิก" : "Register"}
            </button>
          </p>
        </div>
      </div>

      {/* ─── Self-Service Forgot Password Modal ─── */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {th ? "ลืมรหัสผ่าน" : "Forgot Password"}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {th
                      ? "รับลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล"
                      : "Receive a password reset link by email"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {forgotMessage ? (
              <div className="space-y-4 text-center py-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                  {forgotMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  {th ? "ปิดหน้าต่าง" : "Close"}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {th
                    ? "กรอกอีเมลที่ใช้ลงทะเบียน ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ (ใช้งานได้ 1 ชั่วโมง) ไปยังอีเมลของคุณ"
                    : "Enter your registered email address and we'll send you a 1-hour password reset link."}
                </p>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder={th ? "อีเมลของคุณ" : "Your email address"}
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {forgotError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {forgotError}
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-700 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {forgotLoading
                      ? th
                        ? "กำลังส่ง..."
                        : "Sending..."
                      : th
                        ? "ส่งลิงก์รีเซ็ต"
                        : "Send Reset Link"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacy && <PrivacyPolicyModal onClose={() => setShowPrivacy(false)} />}
    </div>
  )
}
export default LoginView
