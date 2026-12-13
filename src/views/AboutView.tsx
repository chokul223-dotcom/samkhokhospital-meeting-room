import React from "react"
import { Building2, History, Target, HeartHandshake, Flag } from "lucide-react"
import { useApp } from "../context/AppContext"

export const AboutView: React.FC = () => {
  const { language } = useApp()
  const th = language === "th"

  const missionsTh = [
    "พัฒนาคุณภาพการสร้างสุขภาพ ที่สอดคล้องกับวิถีชีวิตแห่งความเป็นเมืองพื้นที่อุตสาหกรรม และเกษตรกรรม",
    "พัฒนาคุณภาพการดูแลและสุขภาพองค์รวมที่เชื่อมโยงสู่ชุมชน ครัวเรือน และบุคคลตามความหลากหลายวัฒนธรรม",
    "พัฒนาคุณภาพการบริหารจัดการเครือข่ายบริการสุขภาพ และแบบบูรณาการ",
    "พัฒนาความเป็นเลิศด้านบริการการแพทย์ฉุกเฉินและการส่งต่อ",
  ]

  const missionsEn = [
    "Develop health promotion services aligned with urban, industrial, and agricultural community lifestyles.",
    "Enhance holistic healthcare quality connecting communities, households, and individuals across diverse cultures.",
    "Strengthen integrated healthcare network governance and service management.",
    "Advance excellence in emergency medical services and patient referral systems.",
  ]

  return (
    <div className="max-w-4xl mx-auto pb-10 animate-in fade-in duration-300">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#1b0738] via-[#3b1170] to-[#6d28d9] p-5 sm:p-8 text-white shadow-xl shadow-purple-900/20">
          <div className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-fuchsia-400/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-indigo-400/25 blur-3xl" />
          <div className="relative z-10 flex items-center gap-4 sm:gap-5">
            <div className="flex h-12 w-12 sm:h-16 sm:w-16 flex-none items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur shadow-inner">
              <Building2 className="h-6 w-6 sm:h-8 sm:w-8 text-white" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold uppercase tracking-widest text-purple-200/90 mb-0.5 sm:mb-1">
                {th ? "เกี่ยวกับโรงพยาบาล" : "About Hospital"}
              </p>
              <h1 className="text-xl sm:text-3xl font-bold leading-tight">
                {th ? "โรงพยาบาลสามโคก" : "Samkhok Hospital"}
              </h1>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-10 space-y-8 sm:space-y-10 text-slate-700 dark:text-slate-300 leading-relaxed text-sm sm:text-base">
          {/* History */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-purple-700 dark:text-purple-400 font-bold text-lg border-b border-purple-100 dark:border-purple-900/50 pb-2">
              <History className="h-6 w-6" />
              <h2>{th ? "ประวัติโรงพยาบาล" : "Hospital History"}</h2>
            </div>
            <div className="space-y-4 pt-2">
              {th ? (
                <>
                  <p>
                    โรงพยาบาลสามโคก เริ่มต้นเมื่อปีงบประมาณ พ.ศ. 2531 ได้ยกฐานะจากสถานีอนามัยอำเภอสามโคก ตำบลบางเตย อำเภอสามโคก เป็นโรงพยาบาลสามโคก สาขาโรงพยาบาลปทุมธานี
                  </p>
                  <p>
                    ปี พ.ศ. 2537 ได้รับเงินงบประมาณจากกระทรวงสาธารณสุข เพื่อก่อสร้างอาคารถาวรตามแบบแปลน เลขที่ 661 บนเนื้อที่ 32 ไร่ 40 ตารางวา ซึ่งได้รับบริจาคจาก นายเบี้ยว พยัคฆาจ ปัจจุบันได้ชื่อว่า <span className="font-bold">&ldquo;โรงพยาบาลสามโคก&rdquo;</span> และได้รับการยกฐานะเป็นโรงพยาบาลขนาด 10 เตียง เมื่อวันที่ 1 มิถุนายน 2539
                  </p>
                  <p>ปีงบประมาณ 2537 ได้รับอนุมัติจากกระทรวงสาธารณสุข เพื่อทำการก่อสร้างอาคารต่างๆ ดังนี้:</p>
                  <ul className="list-disc pl-6 space-y-2 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 ml-2">
                    <li>อาคารผู้ป่วยนอก ผู้ป่วยในขนาด 30 เตียง (จำนวน 1 หลัง)</li>
                    <li>โรงซักฟอกและโรงเก็บรถ (จำนวน 1 หลัง)</li>
                    <li>อาคารบ้านพักข้าราชการระดับ 3-4 (จำนวน 1 หลัง)</li>
                    <li>อาคารบ้านพักข้าราชการระดับ 5-6 (จำนวน 1 หลัง)</li>
                    <li>อาคารบ้านพักข้าราชการระดับ 1-2 (จำนวน 1 หลัง)</li>
                  </ul>
                  <p>
                    เมื่อวันที่ 1 มิถุนายน 2539 ภายหลังก่อสร้างแล้วเสร็จจึงได้ย้ายที่ทำการมาเปิดให้บริการแก่ประชาชนที่ อาคารผู้ป่วยนอกและผู้ป่วยในโดยให้บริการเต็มรูปแบบของโรงพยาบาลชุมชนขนาด 10 เตียงเป็นต้นมา ทำให้การบริการต่างๆ มีความสะดวกรวดเร็วขึ้น
                  </p>
                  <p>
                    ต่อมาเมื่อปีงบประมาณ 2550 ได้รับงบประมาณงบลงทุนจากกระทรวงสาธารณสุขจำนวนเงิน 7,249,500 บาท เพื่อสร้างตึกผู้ป่วยในขนาด 30 เตียงตามแบบเลขที่ 2371/2530 กองแบบแผนสำนักงานกระทรวงสาธารณสุข ก่อสร้างแล้วเสร็จ พ.ศ. 2551
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Samkhok Hospital began in fiscal year 1988 (B.E. 2531), when the Samkhok District Health Station in Bang Toei Subdistrict was upgraded to Samkhok Hospital, a branch of Pathum Thani Hospital.
                  </p>
                  <p>
                    In 1994 (B.E. 2537), the Ministry of Public Health allocated funding to construct permanent hospital facilities (Blueprint No. 661) on 32 rai and 40 square wah of donated land. Officially named <span className="font-bold">&ldquo;Samkhok Hospital&rdquo;</span>, it was established as a 10-bed community hospital on June 1, 1996 (B.E. 2539).
                  </p>
                  <p>Buildings approved by the Ministry of Public Health in 1994 included:</p>
                  <ul className="list-disc pl-6 space-y-2 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 ml-2">
                    <li>Outpatient and 30-bed Inpatient Building (1 building)</li>
                    <li>Laundry Facility and Garage (1 building)</li>
                    <li>Staff Residences for Civil Servants Levels 3–4 (1 building)</li>
                    <li>Staff Residences for Civil Servants Levels 5–6 (1 building)</li>
                    <li>Staff Residences for Civil Servants Levels 1–2 (1 building)</li>
                  </ul>
                  <p>
                    On June 1, 1996, following completion of construction, operations relocated to the new Outpatient and Inpatient building, providing comprehensive community hospital services to local residents.
                  </p>
                  <p>
                    In fiscal year 2007 (B.E. 2550), the hospital received a capital budget of 7,249,500 THB from the Ministry of Public Health to construct a dedicated 30-bed inpatient building (Design No. 2371/2530), which was completed in 2008 (B.E. 2551).
                  </p>
                </>
              )}
            </div>
          </section>

          {/* Vision & Core Values Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
            <section className="bg-purple-50 dark:bg-purple-950/20 p-6 rounded-3xl border border-purple-100 dark:border-purple-900/50 space-y-4">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-400 font-bold text-lg">
                <Target className="h-6 w-6" />
                <h2>{th ? "วิสัยทัศน์" : "Vision"}</h2>
              </div>
              <p className="font-semibold text-purple-900 dark:text-purple-100 text-base">
                {th ? (
                  <>
                    เครือข่ายบริการสุขภาพในการสร้างสุขภาพแบบองค์รวม
                    <br />
                    มุ่งสู่ความเป็นเลิศด้านการแพทย์ฉุกเฉินและการส่งต่อ
                  </>
                ) : (
                  "A holistic healthcare service network striving for excellence in emergency medicine and patient referral."
                )}
              </p>
            </section>

            <section className="bg-purple-50 dark:bg-purple-950/20 p-6 rounded-3xl border border-purple-100 dark:border-purple-900/50 space-y-4">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-400 font-bold text-lg">
                <HeartHandshake className="h-6 w-6" />
                <h2>{th ? "ค่านิยม" : "Core Values"}</h2>
              </div>
              <p className="font-semibold text-purple-900 dark:text-purple-100 text-base">
                {th
                  ? "เครือข่ายมุ่งมั่น บริการเป็นมิตร พร้อมช่วยชีวิต ใกล้ชิดประชาชน"
                  : "Dedicated Network, Friendly Care, Ready to Save Lives, Close to the Community."}
              </p>
            </section>
          </div>

          {/* Mission */}
          <section className="space-y-4 pt-4">
            <div className="flex items-center gap-2 text-purple-700 dark:text-purple-400 font-bold text-lg border-b border-purple-100 dark:border-purple-900/50 pb-2">
              <Flag className="h-6 w-6" />
              <h2>{th ? "พันธกิจ" : "Mission"}</h2>
            </div>
            <ul className="space-y-4 pt-2">
              {(th ? missionsTh : missionsEn).map((item, idx) => (
                <li
                  key={idx}
                  className="flex gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm transition-transform hover:-translate-y-1"
                >
                  <div className="flex-none flex items-center justify-center w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-400 font-bold mt-0.5">
                    {idx + 1}
                  </div>
                  <span className="font-medium text-base">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
export default AboutView
