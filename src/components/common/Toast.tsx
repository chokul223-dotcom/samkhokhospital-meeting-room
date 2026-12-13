import React from "react"
import { CheckCircle2, AlertCircle, AlertTriangle } from "lucide-react"
import { useApp } from "../../context/AppContext"

export const Toast: React.FC = () => {
  const { toast, toastType } = useApp()

  if (!toast) return null

  const icon =
    toastType === "error" ? (
      <AlertCircle className="h-5 w-5 text-rose-400 dark:text-rose-600 flex-none" />
    ) : toastType === "warning" ? (
      <AlertTriangle className="h-5 w-5 text-amber-400 dark:text-amber-600 flex-none" />
    ) : (
      <CheckCircle2 className="h-5 w-5 text-emerald-400 dark:text-emerald-600 flex-none" />
    )

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 flex items-center gap-3 rounded-2xl bg-slate-900/95 dark:bg-white/95 backdrop-blur-md px-4 sm:px-5 py-3.5 text-white dark:text-slate-900 shadow-2xl border border-slate-700/50 dark:border-slate-200/50 animate-in fade-in slide-in-from-bottom-5 duration-200"
    >
      {icon}
      <p className="text-xs sm:text-sm font-semibold break-words">{toast}</p>
    </div>
  )
}
export default Toast
