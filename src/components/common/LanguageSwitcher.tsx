import React, { useState, useRef, useEffect } from "react"
import { ChevronDown } from "lucide-react"
import { Language } from "../../types"
import { useApp } from "../../context/AppContext"

interface LanguageSwitcherProps {
  variant?: "floating" | "header" | "minimal"
}

const FlagSvg: React.FC<{ code: "th" | "us"; size?: number }> = ({
  code,
  size = 20,
}) => {
  const height = Math.round(size * 0.72)
  if (code === "th") {
    return (
      <svg
        width={size}
        height={height}
        viewBox="0 0 24 18"
        className="rounded-[2px] flex-none ring-1 ring-black/10"
        aria-hidden="true"
      >
        <rect width="24" height="3" y="0" fill="#A51931" />
        <rect width="24" height="3" y="3" fill="#F4F5F8" />
        <rect width="24" height="6" y="6" fill="#2D2A4A" />
        <rect width="24" height="3" y="12" fill="#F4F5F8" />
        <rect width="24" height="3" y="15" fill="#A51931" />
      </svg>
    )
  }
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 24 18"
      className="rounded-[2px] flex-none ring-1 ring-black/10"
      aria-hidden="true"
    >
      <rect width="24" height="18" fill="#FFFFFF" />
      <rect width="24" height="2" y="0" fill="#B22234" />
      <rect width="24" height="2" y="4" fill="#B22234" />
      <rect width="24" height="2" y="8" fill="#B22234" />
      <rect width="24" height="2" y="12" fill="#B22234" />
      <rect width="24" height="2" y="16" fill="#B22234" />
      <rect width="11" height="10" x="0" y="0" fill="#3C3B6E" />
      <circle cx="2.5" cy="2.5" r="0.7" fill="#FFFFFF" />
      <circle cx="5.5" cy="2.5" r="0.7" fill="#FFFFFF" />
      <circle cx="8.5" cy="2.5" r="0.7" fill="#FFFFFF" />
      <circle cx="4" cy="5" r="0.7" fill="#FFFFFF" />
      <circle cx="7" cy="5" r="0.7" fill="#FFFFFF" />
      <circle cx="2.5" cy="7.5" r="0.7" fill="#FFFFFF" />
      <circle cx="5.5" cy="7.5" r="0.7" fill="#FFFFFF" />
      <circle cx="8.5" cy="7.5" r="0.7" fill="#FFFFFF" />
    </svg>
  )
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = "floating",
}) => {
  const { language, setLanguage } = useApp()
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const options: {
    value: Language
    label: string
    flagCode: "th" | "us"
    countryCode: string
  }[] = [
    { value: "th", label: "ไทย (Thai)", flagCode: "th", countryCode: "TH" },
    { value: "en", label: "English (US)", flagCode: "us", countryCode: "EN" },
  ]

  const current = options.find((o) => o.value === language) || options[0]

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 md:gap-2 rounded-xl transition-all duration-200 cursor-pointer ${
          variant === "floating"
            ? "bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-2.5 md:px-3.5 py-1.5 md:py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 shadow-md hover:bg-white dark:hover:bg-slate-800"
            : "px-2.5 md:px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700"
        }`}
      >
        <FlagSvg code={current.flagCode} size={20} />
        <span className="font-semibold text-[11px] md:text-sm">{current.countryCode}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-48 origin-top-right rounded-2xl bg-white dark:bg-slate-900 p-1.5 shadow-xl ring-1 ring-black/5 dark:ring-white/10 border border-slate-200/80 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-150">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setLanguage(opt.value)
                setOpen(false)
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                language === opt.value
                  ? "bg-blue-600 text-white font-semibold shadow-xs"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <FlagSvg code={opt.flagCode} size={22} />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export default LanguageSwitcher
