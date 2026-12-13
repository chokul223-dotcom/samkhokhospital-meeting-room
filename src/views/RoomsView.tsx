import React, { useState, useEffect } from "react"
import {
  Calendar,
  Building2,
  Search,
  ShoppingBag,
  Info,
  Edit2,
  Trash2,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { Room } from "../types"
import { useApp } from "../context/AppContext"
import { RoomDetailModal } from "../components/modals/RoomDetailModal"
import { getRoomColor, getRoomImage } from "../constants/roomColors"
import {
  formatRoomName,
  formatRoomLocation,
} from "../constants/translations"

interface RoomsViewProps {
  onOpenRoomModal: (room?: Room) => void
  onOpenBookingModal: (roomId?: string) => void
  onOpenConfirmModal: (config: {
    title: string
    message: string
    onConfirm: () => void
  }) => void
}

export const RoomsView: React.FC<RoomsViewProps> = ({
  onOpenRoomModal,
  onOpenBookingModal,
  onOpenConfirmModal,
}) => {
  const { t, language, rooms, currentUser, handleDeleteRoom } = useApp()
  const isAdmin = currentUser?.role === "admin"
  const th = language === "th"

  const [entriesPerPage, setEntriesPerPage] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)
  const [detailRoom, setDetailRoom] = useState<Room | null>(null)
  const [searchQuery, setSearchQuery] = useState("")

  const filteredRooms = rooms.filter((r) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const name = formatRoomName(r, language).toLowerCase()
    const loc = formatRoomLocation(r.location, language).toLowerCase()
    return name.includes(q) || loc.includes(q)
  })

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / entriesPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * entriesPerPage
  const displayedRooms = filteredRooms.slice(startIndex, startIndex + entriesPerPage)
  const showingFrom = filteredRooms.length === 0 ? 0 : startIndex + 1
  const showingTo = Math.min(startIndex + entriesPerPage, filteredRooms.length)

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, entriesPerPage])

  const handleBookClick = (roomId: string) => {
    onOpenBookingModal(roomId)
  }

  // Room custom description helper
  const getRoomDescription = (room: Room) => {
    if (room.description) {
      return room.description
    }
    if (th) {
      if (room.id === "r1") {
        return "ห้องประชุมขนาดใหญ่ รองรับการประชุม สัมมนา และระบบเสียงครบครัน"
      }
      if (room.id === "r2") {
        return "ห้องประชุมขนาดเล็ก พร้อมอุปกรณ์นำเสนอและไวท์บอร์ด"
      }
      return room.status === "available"
        ? "ห้องประชุมพร้อมสิ่งอำนวยความสะดวกครบครัน"
        : "ห้องอยู่ระหว่างปิดปรับปรุง/ซ่อมบำรุง"
    } else {
      if (room.id === "r1") {
        return "Large conference room equipped for meetings, seminars, and full audio-visual systems"
      }
      if (room.id === "r2") {
        return "Small meeting room with presentation equipment and whiteboard"
      }
      return room.status === "available"
        ? "Fully equipped meeting room"
        : "Currently under maintenance"
    }
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ─── 1. Breadcrumb ─── */}
      <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-xs">
        <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span className="text-slate-800 dark:text-slate-200">
          {t.roomBreadcrumb || (th ? "ห้องประชุม / รายการ" : "Rooms / Directory")}
        </span>
      </div>

      {/* ─── 2. Heading Title ─── */}
      <div className="flex items-center gap-2.5 pt-1">
        <Building2 className="h-5 w-5 text-purple-600 dark:text-purple-400" />
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
          {t.roomCatalogTitle || (th ? "รายการ ห้องประชุม" : "Meeting Rooms")}
        </h2>
      </div>

      {/* ─── 3. Entries Selector & Search Toolbar ─── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>{t.showEntries || (th ? "แสดง" : "Show")}</span>
          <select
            value={entriesPerPage}
            onChange={(e) => setEntriesPerPage(Number(e.target.value))}
            className="rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/40 cursor-pointer shadow-xs"
          >
            {[10, 20, 30, 50].map((n) => (
              <option
                key={n}
                value={n}
                className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                {th ? `${n} รายการ` : `${n} items`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {/* Search Input */}
          <div className="relative flex-1 sm:flex-initial">
            <input
              type="text"
              placeholder={th ? "ค้นหาห้องประชุม..." : "Search rooms..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-56 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          </div>

          {/* Admin Add Room */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onOpenRoomModal()}
              className="flex-none flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addRoom}</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── 4. Summary Info Bar & Pagination ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-4 py-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
        <span>
          {th
            ? `ทั้งหมด ${filteredRooms.length} รายการ, แสดง ${showingFrom} ถึง ${showingTo}, หน้าที่ ${safePage} จากทั้งหมด ${totalPages} หน้า`
            : `Total ${filteredRooms.length} items, showing ${showingFrom} to ${showingTo}, page ${safePage} of ${totalPages}`}
        </span>

        {totalPages > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{th ? "ก่อนหน้า" : "Prev"}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <span>{th ? "ถัดไป" : "Next"}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ─── 5. Room List Table ─── */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Table Column Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/90 px-5 py-2.5 text-center text-xs font-bold text-slate-600 dark:text-slate-300">
          {th ? "รายละเอียด" : "Details"}
        </div>

        {/* Rows */}
        {displayedRooms.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400 dark:text-slate-500">
            {th ? "ไม่พบห้องประชุมที่ตรงกับคำค้นหา" : "No meeting rooms match your search"}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {displayedRooms.map((room) => {
              const globalIdx = rooms.findIndex((r) => r.id === room.id)
              const roomColor = getRoomColor(room.id, globalIdx >= 0 ? globalIdx : 0)
              const isAvailable = room.status === "available"

              return (
                <div
                  key={room.id}
                  className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3.5 sm:gap-4 p-3.5 sm:p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {/* Left: Thumbnail & Info */}
                  <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1 w-full">
                    {/* Photo */}
                    <div className="w-24 h-20 sm:w-32 sm:h-20 flex-none rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs">
                      <img
                        src={room.imageUrl || getRoomImage(room.id, globalIdx)}
                        alt={formatRoomName(room, language)}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = "/logo.png"
                          e.currentTarget.className =
                            "w-full h-full object-contain p-2 bg-slate-100 dark:bg-slate-800"
                        }}
                      />
                    </div>

                    {/* Badges & Description */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-block px-2.5 sm:px-3 py-1 rounded-md text-xs font-bold ${roomColor.bgClass} ${roomColor.textClass} shadow-xs`}
                        >
                          {formatRoomName(room, language)} [{room.id.toUpperCase()}]
                        </span>
                        {!isAvailable && (
                          <span className="inline-block rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            {t.maintenance}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                        {getRoomDescription(room)}
                      </p>

                      <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-1">
                        {formatRoomLocation(room.location, language)} •{" "}
                        {room.capacity} {t.people || (th ? "ที่นั่ง" : "seats")}
                      </p>
                    </div>
                  </div>

                  {/* Right: Blue 'จองห้องประชุม' & Orange 'รายละเอียด' Buttons */}
                  <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800/60">
                    <button
                      type="button"
                      onClick={() => handleBookClick(room.id)}
                      className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-lg px-3.5 sm:px-4 py-2 text-xs font-bold shadow-xs transition-all ${
                        isAvailable
                          ? "bg-[#0070e0] hover:bg-[#005fb8] text-white cursor-pointer"
                          : "bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                      }`}
                      disabled={!isAvailable}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>{t.bookRoomsNav || (th ? "จองห้องประชุม" : "Book Room")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailRoom(room)}
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-lg bg-[#f26522] hover:bg-[#d9531e] text-white px-3.5 sm:px-4 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      <Info className="h-3.5 w-3.5" />
                      <span>{t.roomDetails || (th ? "รายละเอียด" : "Details")}</span>
                    </button>

                    {/* Admin Edit/Delete */}
                    {isAdmin && (
                      <div className="flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenRoomModal(room)}
                          title={t.edit}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 transition-colors cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenConfirmModal({
                              title: t.delete,
                              message: t.confirmDeleteRoom,
                              onConfirm: () => handleDeleteRoom(room.id),
                            })
                          }
                          title={t.delete}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ─── 6. Room Detail Modal (Photo + Table) ─── */}
      {detailRoom && (
        <RoomDetailModal
          room={detailRoom}
          onClose={() => setDetailRoom(null)}
          onOpenBookingModal={(roomId) => handleBookClick(roomId)}
        />
      )}
    </div>
  )
}
export default RoomsView
