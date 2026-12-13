import React, { useState, useEffect } from "react"
import {
  UserPlus,
  Lock,
  Eye,
  EyeOff,
  ShieldAlert,
  Phone,
  ChevronLeft,
  ChevronRight,
  Mail,
  User as UserIcon,
  FileText,
} from "lucide-react"
import { useNavigate } from "react-router-dom"
import { PrivacyPolicyModal } from "../components/modals/PrivacyPolicyModal"
import { useApp } from "../context/AppContext"
import { LanguageSwitcher } from "../components/common/LanguageSwitcher"
import { ThemeToggle } from "../components/common/ThemeToggle"
import { VideoWidget } from "../components/common/VideoWidget"
import { DoctorWaiAvatar } from "../components/common/DoctorWaiAvatar"

export const RegisterView: React.FC = () => {
  const { t, language, handleRegisterUser } = useApp()
  const th = language === "th"
  const navigate = useNavigate()

  // ── Register state ──
  const [regEmail, setRegEmail] = useState("")
  const [regPassword, setRegPassword] = useState("")
  const [regConfirm, setRegConfirm] = useState("")
  const [regFullName, setRegFullName] = useState("")
  const [showRegPass, setShowRegPass] = useState(false)
  const [showRegConfirm, setShowRegConfirm] = useState(false)
  const [acceptPolicy, setAcceptPolicy] = useState(false)
  const [regError, setRegError] = useState("")
  const [regSuccess, setRegSuccess] = useState("")
  const [regLoading, setRegLoading] = useState(false)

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

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setRegError("")
    setRegSuccess("")

    const emailClean = regEmail.trim().toLowerCase()
    const emailRegex = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/
    if (!emailRegex.test(emailClean)) {
      setRegError(
        th
          ? "รูปแบบอีเมลไม่ถูกต้อง กรุณาระบุอีเมลที่มีอยู่จริง เช่น name@hospital.go.th"
          : "Invalid email format. Please provide a valid email address.",
      )
      return
    }

    const domain = emailClean.split("@")[1] || ""
    const fakeDomains = [
      "test.com",
      "fake.com",
      "example.com",
      "dummy.com",
      "temp.com",
      "mailinator.com",
      "guerrillamail.com",
      "throwam.com",
      "yopmail.com",
      "trashmail.com",
    ]
    if (fakeDomains.includes(domain)) {
      setRegError(
        th
          ? "กรุณาใช้อีเมลที่มีอยู่จริง ไม่อนุญาตให้ใช้อีเมลชั่วคราวหรืออีเมลทดสอบ"
          : "Disposable or test email domains are not permitted.",
      )
      return
    }

    if (!regFullName.trim()) {
      setRegError(th ? "กรุณาระบุชื่อ-นามสกุล" : "Please enter your full name")
      return
    }
    if (regPassword.length < 6) {
      setRegError(
        th
          ? "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร"
          : "Password must be at least 6 characters",
      )
      return
    }
    if (regPassword !== regConfirm) {
      setRegError(
        th
          ? "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน"
          : "Password and confirmation do not match",
      )
      return
    }
    if (!acceptPolicy) {
      setRegError(
        th
          ? "กรุณายอมรับนโยบายความเป็นส่วนตัวก่อนสมัครสมาชิก"
          : "Please accept the Privacy Policy before registering",
      )
      return
    }

    setRegLoading(true)
    try {
      // Let backend assign full normalized email as username to avoid prefix collisions
      await handleRegisterUser({
        email: emailClean,
        password: regPassword,
        name: regFullName.trim(),
      })
      setRegSuccess(
        th
          ? "สมัครสมาชิกสำเร็จ! คุณสามารถเข้าสู่ระบบได้ทันที และรอผู้ดูแลระบบอนุมัติสิทธิ์ก่อนทำการจองห้องประชุม"
          : "Registration successful! You can sign in now while awaiting admin approval to book rooms.",
      )
      setTimeout(() => {
        navigate("/login", { state: { prefillEmail: emailClean } })
      }, 2000)
    } catch (err: any) {
      const msg = err?.message || ""
      if (msg.includes("already exists") || msg.includes("มีอยู่ในระบบแล้ว")) {
        setRegError(
          th
            ? "อีเมลนี้มีผู้ใช้งานลงทะเบียนแล้ว กรุณาใช้อีเมลอื่นหรือเข้าสู่ระบบ"
            : "This email is already registered. Please sign in or use another email.",
        )
      } else {
        setRegError(
          msg ||
            (th
              ? "ไม่สามารถสมัครสมาชิกได้ในขณะนี้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
              : "Unable to register right now. Please check your connection and try again."),
        )
      }
    } finally {
      setRegLoading(false)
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
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-green-600 to-teal-500 p-1 shadow-lg shadow-green-600/25">
              <img src="/logo.png" alt="Hospital Logo" className="h-full w-full object-contain rounded-xl bg-white p-1" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.appName}</p>
          </div>

          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white text-center mb-5 flex items-center justify-center gap-2">
            <UserPlus className="h-5 w-5 text-green-600" />
            {th ? "สมัครสมาชิก" : "Create Account"}
          </h2>

          <form onSubmit={handleRegister} className="space-y-3">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder={th ? "อีเมล" : "Email address"}
                required
                className={inputClass}
              />
            </div>

            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type={showRegPass ? "text" : "password"}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder={th ? "รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)" : "Password (min 6 characters)"}
                required
                className={`${inputClass} pr-12`}
              />
              <button type="button" onClick={() => setShowRegPass((v) => !v)} className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
                {showRegPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type={showRegConfirm ? "text" : "password"}
                value={regConfirm}
                onChange={(e) => setRegConfirm(e.target.value)}
                placeholder={th ? "ยืนยันรหัสผ่าน" : "Confirm password"}
                required
                className={`${inputClass} pr-12`}
              />
              <button type="button" onClick={() => setShowRegConfirm((v) => !v)} className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
                {showRegConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder={th ? "ชื่อ - นามสกุล" : "Full Name"}
                required
                className={inputClass}
              />
            </div>

            {/* Accept Policy */}
            <label className="flex items-start gap-2.5 cursor-pointer mt-1">
              <input
                type="checkbox"
                checked={acceptPolicy}
                onChange={(e) => setAcceptPolicy(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500 cursor-pointer flex-none"
              />
              <span className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {th ? "ยอมรับข้อตกลง" : "I accept the"}{" "}
                <button
                  type="button"
                  onClick={() => setShowPrivacy(true)}
                  className="font-bold text-green-700 dark:text-green-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <FileText className="h-3 w-3" />
                  {th ? "นโยบายความเป็นส่วนตัว (PDPA)" : "Privacy Policy (PDPA)"}
                </button>
              </span>
            </label>

            {regError && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-3 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 flex-none" />
                <span>{regError}</span>
              </div>
            )}
            {regSuccess && (
              <div className="rounded-2xl bg-green-50 dark:bg-green-950/50 border border-green-200 dark:border-green-900/60 p-3 text-xs font-semibold text-green-700 dark:text-green-300 text-center">
                {regSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={regLoading}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-green-600 to-teal-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-green-600/30 hover:from-green-700 hover:to-teal-700 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {regLoading
                  ? th
                    ? "กำลังสมัคร..."
                    : "Registering..."
                  : th
                    ? "สมัครสมาชิก"
                    : "Register"}
              </span>
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-4">
            {th ? "มีบัญชีแล้ว?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {th ? "เข้าสู่ระบบ" : "Sign In"}
            </button>
          </p>
        </div>
      </div>

      {/* Privacy Policy Modal */}
      {showPrivacy && <PrivacyPolicyModal onClose={() => setShowPrivacy(false)} />}
    </div>
  )
}

export default RegisterView
