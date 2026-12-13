import React, { useEffect } from "react"
import { FileText, X, ShieldCheck } from "lucide-react"
import { useApp } from "../../context/AppContext"

interface PrivacyPolicyModalProps {
  onClose: () => void
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ onClose }) => {
  const { language } = useApp()
  const th = language === "th"

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex-none">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                {th
                  ? "นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)"
                  : "Privacy Policy (PDPA B.E. 2562)"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {th
                  ? "ระบบจองห้องประชุมออนไลน์ โรงพยาบาลสามโคก"
                  : "Samkhok Hospital Online Meeting Room Booking System"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={th ? "ปิดหน้าต่าง" : "Close"}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 px-6 py-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-5">
          {th ? (
            <>
              <p>
                <strong>โรงพยาบาลสามโคก</strong> ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของบุคลากรและผู้ใช้งานระบบจองห้องประชุมออนไลน์ (eBooking) โดยปฏิบัติตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) อย่างเคร่งครัด
              </p>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  1. ข้อมูลส่วนบุคคลที่ระบบจัดเก็บ
                </h3>
                <p className="mb-2">
                  ระบบจัดเก็บเฉพาะข้อมูลที่จำเป็นต่อการระบุตัวตนบุคลากร การอนุมัติสิทธิ์ และการบริหารจัดการห้องประชุมเท่านั้น โดยรับข้อมูลผ่านการสมัครสมาชิกและการใช้งานระบบโดยตรง ได้แก่:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>ข้อมูลบัญชีและตัวตน: ชื่อ-นามสกุล อีเมล รหัสสมาชิก กลุ่มงาน/แผนก ตำแหน่งงาน เพศ และรูปโปรไฟล์ (ตามความสมัครใจ)</li>
                  <li>ข้อมูลการติดต่อประสานงาน: หมายเลขโทรศัพท์ภายในหรือเบอร์ติดต่อ และผู้ประสานงานการประชุม</li>
                  <li>ข้อมูลการจองและเอกสารแนบ: รายละเอียดการประชุม วัน-เวลา ห้องประชุม ลิงก์และเอกสารประกอบการประชุม</li>
                  <li>ข้อมูลด้านความปลอดภัยและการใช้งาน: รหัสผ่านที่เข้ารหัสทางเดียว (bcrypt) ข้อมูลการยืนยันตัวตนสองชั้น (2FA) และค่าการตั้งค่าเบราว์เซอร์ (Local Storage / คุกกี้ที่จำเป็น)</li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  2. วัตถุประสงค์ในการเก็บรวบรวมและใช้ข้อมูล
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>ตรวจสอบสิทธิ์บุคลากรและอนุมัติบัญชีผู้ใช้งานภายในโรงพยาบาลสามโคก</li>
                  <li>ดำเนินการจอง อนุมัติ ปฏิเสธ ยกเลิก และแจ้งเตือนสถานะการใช้ห้องประชุม</li>
                  <li>ส่งอีเมลยืนยันตัวตน รหัส OTP สำหรับการยืนยันตัวตนสองชั้น และลิงก์รีเซ็ตรหัสผ่าน</li>
                  <li>วิเคราะห์ผลประเมินความพึงพอใจเพื่อพัฒนาคุณภาพการให้บริการห้องประชุมของโรงพยาบาล</li>
                  <li>รักษาความปลอดภัยของระบบสารสนเทศและปฏิบัติตามกฎหมายที่เกี่ยวข้อง</li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  3. การเปิดเผยข้อมูลและมาตรการรักษาความปลอดภัย
                </h3>
                <p>
                  ตารางการจองสาธารณะจะแสดงเฉพาะข้อมูลที่จำเป็นต่อการตรวจสอบห้องว่าง (ชื่อเรื่องการประชุม วัน-เวลา ห้องประชุม และหน่วยงาน) โดยสงวนข้อมูลเบอร์ติดต่อและเอกสารแนบไว้เฉพาะผู้ใช้งานที่ได้รับอนุมัติสิทธิ์แล้วเท่านั้น โรงพยาบาลจะไม่จำหน่ายหรือเปิดเผยข้อมูลส่วนบุคคลแก่บุคคลภายนอก เว้นแต่เป็นไปตามหน้าที่ตามกฎหมาย
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  4. คุกกี้และการจัดเก็บข้อมูลในอุปกรณ์ (Cookies & Local Storage)
                </h3>
                <p>
                  ระบบใช้การจัดเก็บข้อมูลที่จำเป็นในเบราว์เซอร์เพื่อรักษาสถานะการเข้าสู่ระบบ ภาษาที่เลือก โหมดการแสดงผล (Light/Dark) และความยินยอมด้านคุกกี้ โดยไม่มีการติดตั้งคุกกี้โฆษณาหรือติดตามพฤติกรรมข้ามเว็บไซต์
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  5. สิทธิของเจ้าของข้อมูลส่วนบุคคลและช่องทางติดต่อ
                </h3>
                <p className="mb-2">
                  ผู้ใช้งานมีสิทธิขอเข้าถึง แก้ไข ปรับปรุง หรือขอลบข้อมูลส่วนบุคคลของตนได้ตามที่กฎหมายกำหนด โดยสามารถแก้ไขข้อมูลส่วนตัวได้ในเมนู &ldquo;ข้อมูลส่วนตัว&rdquo; หรือติดต่อผู้ควบคุมข้อมูลส่วนบุคคล:
                </p>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-1">
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    งานเทคโนโลยีสารสนเทศ / กลุ่มงานบริหารทั่วไป โรงพยาบาลสามโคก
                  </p>
                  <p>20 หมู่ 3 ตำบลบ้านปทุม อำเภอสามโคก จังหวัดปทุมธานี 12160</p>
                  <p>โทรศัพท์: 02-593-2244 | เว็บไซต์: samkhokhospital.moph.go.th</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ปรับปรุงล่าสุดตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 • โรงพยาบาลสามโคก
                </p>
              </div>
            </>
          ) : (
            <>
              <p>
                <strong>Samkhok Hospital</strong> is committed to protecting the personal data of hospital staff and users of the Online Meeting Room Booking System (eBooking) in compliance with Thailand&apos;s Personal Data Protection Act B.E. 2562 (PDPA).
              </p>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  1. Personal Data Collected
                </h3>
                <p className="mb-2">
                  We collect only the information necessary for staff identity verification, access approval, and meeting room administration directly through account registration and system usage:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Account &amp; Identity: Full name, email address, member ID, department, job title, gender, and optional profile photo.</li>
                  <li>Contact Details: Internal/contact phone number and meeting coordinator information.</li>
                  <li>Booking Records: Meeting subject, date/time, room selection, related links, and meeting attachments.</li>
                  <li>Security &amp; Preferences: One-way hashed passwords (bcrypt), two-factor authentication (2FA) records, and strictly necessary browser storage (theme, language, session).</li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  2. Purpose of Data Processing
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Verify hospital personnel accounts and assign department permissions.</li>
                  <li>Process meeting room reservations, approvals, rejections, and real-time schedule updates.</li>
                  <li>Deliver transactional security emails (email verification, 2FA OTP codes, and password resets).</li>
                  <li>Analyze service satisfaction evaluations to improve hospital meeting facilities.</li>
                  <li>Maintain information security and comply with applicable legal obligations.</li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  3. Data Disclosure &amp; Security Measures
                </h3>
                <p>
                  Public schedules display only the details required to check room availability. Contact phone numbers and meeting attachments are restricted to approved authenticated staff. Samkhok Hospital does not sell or disclose personal data to external parties except as required by law.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  4. Necessary Cookies &amp; Local Storage
                </h3>
                <p>
                  We use strictly necessary browser storage to maintain your login session, language preference, display theme (Light/Dark), and cookie preference. No third-party advertising or cross-site tracking cookies are used.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  5. Data Subject Rights &amp; Contact
                </h3>
                <p className="mb-2">
                  You may access, update, or request deletion of your personal data via the &ldquo;Profile&rdquo; menu or by contacting the Data Controller:
                </p>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-1">
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    Information Technology Unit, Samkhok Hospital
                  </p>
                  <p>20 Moo 3, Ban Pathum, Sam Khok, Pathum Thani 12160, Thailand</p>
                  <p>Tel: 02-593-2244 | Website: samkhokhospital.moph.go.th</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Updated in accordance with Thailand PDPA B.E. 2562 • Samkhok Hospital
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex-none">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white py-2.5 text-sm font-bold transition-colors cursor-pointer shadow-md shadow-emerald-700/20"
          >
            {th ? "รับทราบและปิด" : "Acknowledge & Close"}
          </button>
        </div>
      </div>
    </div>
  )
}
export default PrivacyPolicyModal
