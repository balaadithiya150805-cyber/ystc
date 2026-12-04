import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  CalendarDays,
  Download,
  LayoutGrid,
  LoaderCircle,
  MessageCircle,
  Search,
  Smartphone,
  X,
} from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal.jsx'
import Skeleton from '../components/Skeleton.jsx'
import { STANDARDS } from '../constants/standards.js'
import { useToast } from '../context/ToastContext.jsx'
import { useAuth } from '../context/useAuth.js'
import {
  notifyGoogleSheetsSyncFailure,
  syncRecordsToGoogleSheets,
} from '../lib/googleSheetsSync.js'
import { supabase } from '../lib/supabase.js'
import { downloadCsv, sanitizeFilenamePart } from '../utils/exportCsv.js'

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const WHATSAPP_STORAGE_KEY = 'ystc_whatsapp_number'

function getToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function getCurrentMonth() {
  return getToday().slice(0, 7)
}

function getDaysInMonth(monthYear) {
  const [year, month] = monthYear.split('-').map(Number)
  return new Date(year, month, 0).getDate()
}

function getMonthDate(monthYear, day) {
  return `${monthYear}-${String(day).padStart(2, '0')}`
}

function formatReportDate(date) {
  if (!date) return ''
  const [year, month, day] = date.split('-')
  return `${day}-${month}-${year}`
}

function createAttendanceKey(studentId, date) {
  return `${studentId}:${date}`
}

function readWhatsappNumber() {
  try {
    return window.localStorage.getItem(WHATSAPP_STORAGE_KEY) ?? ''
  } catch (error) {
    console.error('Unable to read the saved WhatsApp number:', error)
    return ''
  }
}

function AttendancePage() {
  const { user, canEdit } = useAuth()
  const { toast } = useToast()
  const [monthYear, setMonthYear] = useState(getCurrentMonth)
  const [selectedDate, setSelectedDate] = useState(getToday)
  const [standardFilter, setStandardFilter] = useState('All')
  const [searchText, setSearchText] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState(readWhatsappNumber)
  const [viewMode, setViewMode] = useState(() =>
    window.matchMedia('(min-width: 768px)').matches ? 'monthly' : 'daily',
  )
  const [students, setStudents] = useState([])
  const [attendance, setAttendance] = useState({})
  const [loading, setLoading] = useState(true)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [pendingCells, setPendingCells] = useState(() => new Set())
  const [errorMessage, setErrorMessage] = useState('')
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false)
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false)
  const pendingCellsRef = useRef(new Set())
  const bulkSavingRef = useRef(false)
  const attendanceScrollRef = useRef(null)
  const todayColumnRef = useRef(null)
  const followsCurrentPeriodRef = useRef(true)
  const lastObservedDateRef = useRef(getToday())

  const daysInMonth = useMemo(() => getDaysInMonth(monthYear), [monthYear])
  const monthStart = `${monthYear}-01`
  const monthEnd = getMonthDate(monthYear, daysInMonth)
  const today = getToday()

  useEffect(() => {
    const syncCurrentDate = () => {
      const currentDate = getToday()
      if (currentDate === lastObservedDateRef.current) return
      if (
        followsCurrentPeriodRef.current &&
        (pendingCellsRef.current.size > 0 || bulkSavingRef.current)
      ) {
        return
      }

      lastObservedDateRef.current = currentDate
      if (!followsCurrentPeriodRef.current) return

      setMonthYear(currentDate.slice(0, 7))
      setSelectedDate(currentDate)
    }

    const intervalId = window.setInterval(syncCurrentDate, 60_000)
    window.addEventListener('focus', syncCurrentDate)
    document.addEventListener('visibilitychange', syncCurrentDate)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', syncCurrentDate)
      document.removeEventListener('visibilitychange', syncCurrentDate)
    }
  }, [])

  useEffect(() => {
    let isCurrent = true
    const timerId = window.setTimeout(async () => {
      setLoading(true)
      setErrorMessage('')

      if (!supabase) {
        setStudents([])
        setAttendance({})
        setErrorMessage('Supabase is not configured. Check your .env file.')
        setLoading(false)
        return
      }

      try {
        const [studentResult, attendanceResult] = await Promise.all([
          supabase
            .from('students')
            .select('id, name, standard, is_active')
            .eq('is_active', true)
            .order('name', { ascending: true }),
          supabase
            .from('attendance')
            .select('student_id, attendance_date, status')
            .gte('attendance_date', monthStart)
            .lte('attendance_date', monthEnd),
        ])

        if (!isCurrent) return
        if (studentResult.error) throw studentResult.error
        if (attendanceResult.error) throw attendanceResult.error

        const nextAttendance = {}
        for (const record of attendanceResult.data ?? []) {
          nextAttendance[createAttendanceKey(record.student_id, record.attendance_date)] =
            record.status
        }

        setStudents(studentResult.data ?? [])
        setAttendance(nextAttendance)
      } catch (error) {
        if (!isCurrent) return
        setStudents([])
        setAttendance({})
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load monthly attendance.',
        )
      } finally {
        if (isCurrent) setLoading(false)
      }
    }, 0)

    return () => {
      isCurrent = false
      window.clearTimeout(timerId)
    }
  }, [monthStart, monthEnd])

  const filteredStudents = useMemo(() => {
    const normalizedSearch = searchText.trim().toLocaleLowerCase()
    return students.filter((student) => {
      const matchesStandard =
        standardFilter === 'All' || student.standard === standardFilter
      const matchesName =
        !normalizedSearch || student.name.toLocaleLowerCase().includes(normalizedSearch)
      return matchesStandard && matchesName
    })
  }, [students, standardFilter, searchText])

  const reportStudents = useMemo(
    () =>
      students.filter(
        (student) =>
          standardFilter === 'All' || student.standard === standardFilter,
      ),
    [students, standardFilter],
  )

  const reportSummary = useMemo(() => {
    const present = []
    const absent = []
    const unmarked = []

    for (const student of reportStudents) {
      const status = attendance[createAttendanceKey(student.id, selectedDate)]
      if (status === 'P') present.push(student)
      else if (status === 'A') absent.push(student)
      else unmarked.push(student)
    }

    return { present, absent, unmarked }
  }, [reportStudents, attendance, selectedDate])

  const quickMarkSummary = useMemo(() => {
    let marked = 0
    for (const student of filteredStudents) {
      if (attendance[createAttendanceKey(student.id, selectedDate)]) marked += 1
    }
    return { marked, total: filteredStudents.length }
  }, [attendance, filteredStudents, selectedDate])

  const todaySummary = useMemo(() => {
    let present = 0
    let absent = 0
    for (const student of reportStudents) {
      const status = attendance[createAttendanceKey(student.id, today)]
      if (status === 'P') present += 1
      if (status === 'A') absent += 1
    }
    return { present, absent }
  }, [attendance, reportStudents, today])

  const dailyPresentCounts = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, dayIndex) => {
        const date = getMonthDate(monthYear, dayIndex + 1)
        return filteredStudents.reduce(
          (count, student) =>
            count + (attendance[createAttendanceKey(student.id, date)] === 'P' ? 1 : 0),
          0,
        )
      }),
    [attendance, daysInMonth, filteredStudents, monthYear],
  )

  const monthCountsByStudent = useMemo(() => {
    const counts = {}
    for (const student of filteredStudents) {
      counts[student.id] = { present: 0, absent: 0 }
      for (let day = 1; day <= daysInMonth; day += 1) {
        const status = attendance[createAttendanceKey(student.id, getMonthDate(monthYear, day))]
        if (status === 'P') counts[student.id].present += 1
        if (status === 'A') counts[student.id].absent += 1
      }
    }
    return counts
  }, [attendance, daysInMonth, filteredStudents, monthYear])

  const whatsappMessage = useMemo(() => {
    const className =
      standardFilter === 'All' ? 'All Standards' : standardFilter
    const absentList = reportSummary.absent.length
      ? reportSummary.absent
          .map((student, index) => `${index + 1}. ${student.name} (${student.standard})`)
          .join('\n')
      : 'None - 100% Present!'
    const presentList = reportSummary.present.length
      ? reportSummary.present
          .map((student, index) => `${index + 1}. ${student.name} (${student.standard})`)
          .join('\n')
      : 'None'

    return [
      '*Young Scholars Tuition Center*',
      'Daily Attendance Report',
      `Date: ${formatReportDate(selectedDate)}`,
      `Class: ${className}`,
      `Total Students: ${reportStudents.length}`,
      `Present: ${reportSummary.present.length} | Absent: ${reportSummary.absent.length} | Unmarked: ${reportSummary.unmarked.length}`,
      '',
      'Absent Students:',
      absentList,
      '',
      'Present Students:',
      presentList,
    ].join('\n')
  }, [reportStudents.length, reportSummary, selectedDate, standardFilter])

  const handleMonthChange = (nextMonth) => {
    if (!nextMonth) return
    followsCurrentPeriodRef.current = nextMonth === getCurrentMonth()
    setMonthYear(nextMonth)
    const [, month] = nextMonth.split('-').map(Number)
    const [year] = nextMonth.split('-').map(Number)
    const day = Math.min(new Date().getDate(), new Date(year, month, 0).getDate())
    setSelectedDate(getMonthDate(nextMonth, day))
  }

  const updateWhatsappNumber = (value) => {
    const digits = value.replace(/\D/g, '')
    setWhatsappNumber(digits)
    setErrorMessage('')
    try {
      window.localStorage.setItem(WHATSAPP_STORAGE_KEY, digits)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to save the WhatsApp number in this browser.'
      setErrorMessage(message)
      toast.error(message)
    }
  }

  const showExactError = (error, fallbackMessage) => {
    const message = error instanceof Error ? error.message : fallbackMessage
    setErrorMessage(message)
    toast.error(message)
  }

  const syncSavedAttendance = (records) => {
    void syncRecordsToGoogleSheets(records).catch((error) =>
      notifyGoogleSheetsSyncFailure(toast, 'Attendance', error),
    )
  }

  const updatePendingCellSet = () => {
    setPendingCells(new Set(pendingCellsRef.current))
  }

  const saveCellStatus = async (studentId, date, nextStatus) => {
    if (!canEdit || bulkSavingRef.current) return
    if (!supabase) {
      setErrorMessage('Supabase is not configured. Check your .env file.')
      return
    }
    if (!user?.id) {
      setErrorMessage('Your session has expired. Please sign in again.')
      return
    }

    const key = createAttendanceKey(studentId, date)
    if (pendingCellsRef.current.has(key)) return

    const previousStatus = attendance[key] ?? ''
    if (previousStatus === nextStatus) return

    pendingCellsRef.current.add(key)
    updatePendingCellSet()
    setErrorMessage('')
    setAttendance((currentAttendance) => {
      const nextAttendance = { ...currentAttendance }
      if (nextStatus) nextAttendance[key] = nextStatus
      else delete nextAttendance[key]
      return nextAttendance
    })

    try {
      if (nextStatus) {
        const { error } = await supabase
          .from('attendance')
          .upsert(
            {
              student_id: studentId,
              attendance_date: date,
              status: nextStatus,
              marked_by: user.id,
            },
            { onConflict: 'student_id,attendance_date' },
          )
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('attendance')
          .delete()
          .eq('student_id', studentId)
          .eq('attendance_date', date)
        if (error) throw error
      }
      syncSavedAttendance([
        { recordType: 'attendance', studentId, attendanceDate: date },
      ])
    } catch (error) {
      setAttendance((currentAttendance) => {
        const revertedAttendance = { ...currentAttendance }
        if (previousStatus) revertedAttendance[key] = previousStatus
        else delete revertedAttendance[key]
        return revertedAttendance
      })
      showExactError(error, 'Unable to save this attendance mark.')
    } finally {
      pendingCellsRef.current.delete(key)
      updatePendingCellSet()
    }
  }

  const cycleCell = (studentId, date) => {
    const currentStatus = attendance[createAttendanceKey(studentId, date)] ?? ''
    const nextStatus = currentStatus === '' ? 'P' : currentStatus === 'P' ? 'A' : ''
    return saveCellStatus(studentId, date, nextStatus)
  }

  const selectCellStatus = (studentId, date, status) => {
    const currentStatus = attendance[createAttendanceKey(studentId, date)] ?? ''
    return saveCellStatus(studentId, date, currentStatus === status ? '' : status)
  }

  const shiftSelectedDate = (offset) => {
    const [year, month, day] = selectedDate.split('-').map(Number)
    const nextDate = new Date(year, month - 1, day + offset)
    if (nextDate.getFullYear() !== year || nextDate.getMonth() !== month - 1) return
    const date = getMonthDate(monthYear, nextDate.getDate())
    setSelectedDate(date)
    followsCurrentPeriodRef.current =
      monthYear === getCurrentMonth() && date === getToday()
  }

  const selectToday = () => {
    const currentMonth = getCurrentMonth()
    followsCurrentPeriodRef.current = true
    if (monthYear !== currentMonth) handleMonthChange(currentMonth)
    else setSelectedDate(getToday())
  }

  const jumpToToday = () => {
    const container = attendanceScrollRef.current
    const todayColumn = todayColumnRef.current
    if (!container || !todayColumn) return
    const left =
      todayColumn.offsetLeft - container.clientWidth / 2 + todayColumn.clientWidth / 2
    container.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  }

  const markAllPresent = () => {
    if (!canEdit || !supabase || bulkSavingRef.current) return
    if (!user?.id) {
      setErrorMessage('Your session has expired. Please sign in again.')
      return
    }
    if (filteredStudents.length === 0) return
    if (pendingCellsRef.current.size > 0) {
      setErrorMessage('Wait for the current attendance save to finish, then try again.')
      return
    }

    setErrorMessage('')
    setIsBulkConfirmOpen(true)
  }

  const confirmMarkAllPresent = async () => {
    if (!canEdit || !supabase || bulkSavingRef.current) return
    if (!user?.id || filteredStudents.length === 0) {
      setIsBulkConfirmOpen(false)
      return
    }

    const dateLabel = formatReportDate(selectedDate)
    bulkSavingRef.current = true
    setErrorMessage('')
    const previousStatuses = {}
    const rows = filteredStudents.map((student) => {
      const key = createAttendanceKey(student.id, selectedDate)
      previousStatuses[key] = attendance[key] ?? ''
      pendingCellsRef.current.add(key)
      return {
        student_id: student.id,
        attendance_date: selectedDate,
        status: 'P',
        marked_by: user.id,
      }
    })
    updatePendingCellSet()
    setBulkSaving(true)
    setAttendance((currentAttendance) => {
      const nextAttendance = { ...currentAttendance }
      for (const row of rows) {
        nextAttendance[createAttendanceKey(row.student_id, row.attendance_date)] = 'P'
      }
      return nextAttendance
    })

    try {
      const { error } = await supabase
        .from('attendance')
        .upsert(rows, { onConflict: 'student_id,attendance_date' })
      if (error) throw error
      syncSavedAttendance(
        rows.map((row) => ({
          recordType: 'attendance',
          studentId: row.student_id,
          attendanceDate: row.attendance_date,
        })),
      )
      toast.success(
        `Marked ${filteredStudents.length} students Present for ${dateLabel}.`,
      )
    } catch (error) {
      setAttendance((currentAttendance) => {
        const revertedAttendance = { ...currentAttendance }
        for (const [key, status] of Object.entries(previousStatuses)) {
          if (status) revertedAttendance[key] = status
          else delete revertedAttendance[key]
        }
        return revertedAttendance
      })
      showExactError(error, 'Unable to mark all students present.')
    } finally {
      for (const row of rows) {
        pendingCellsRef.current.delete(
          createAttendanceKey(row.student_id, row.attendance_date),
        )
      }
      bulkSavingRef.current = false
      updatePendingCellSet()
      setBulkSaving(false)
      setIsBulkConfirmOpen(false)
    }
  }

  const openWhatsApp = () => {
    const number = whatsappNumber.replace(/\D/g, '')
    const destination = number ? `https://wa.me/${number}` : 'https://wa.me/'
    const url = `${destination}?text=${encodeURIComponent(whatsappMessage)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setIsWhatsAppModalOpen(false)
  }

  const exportAttendance = () => {
    if (loading || filteredStudents.length === 0) return

    const [year, month] = monthYear.split('-').map(Number)
    const dayHeaders = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1
      const weekday = new Date(year, month - 1, day).toLocaleDateString('en-US', {
        weekday: 'short',
      })
      return `${String(day).padStart(2, '0')} (${weekday})`
    })
    const rows = filteredStudents.map((student, index) => {
      const counts = monthCountsByStudent[student.id] ?? { present: 0, absent: 0 }
      const markedDays = counts.present + counts.absent
      const percentage = markedDays
        ? `${((counts.present / markedDays) * 100).toFixed(1)}%`
        : '0%'
      const dailyStatuses = Array.from({ length: daysInMonth }, (_, dayIndex) => {
        const date = getMonthDate(monthYear, dayIndex + 1)
        return attendance[createAttendanceKey(student.id, date)] ?? '-'
      })

      return [
        index + 1,
        student.name,
        student.standard,
        ...dailyStatuses,
        counts.present,
        counts.absent,
        percentage,
      ]
    })
    const totalPresent = filteredStudents.reduce(
      (total, student) => total + (monthCountsByStudent[student.id]?.present ?? 0),
      0,
    )
    const totalAbsent = filteredStudents.reduce(
      (total, student) => total + (monthCountsByStudent[student.id]?.absent ?? 0),
      0,
    )
    const standardLabel = standardFilter === 'All' ? 'All Standards' : standardFilter

    downloadCsv({
      filename: `Young_Scholars_Attendance_${monthYear}_${sanitizeFilenamePart(standardLabel)}.csv`,
      headers: [
        'S.No',
        'Student Name',
        'Standard',
        ...dayHeaders,
        'Total Present',
        'Total Absent',
        'Attendance %',
      ],
      rows,
      footerRows: [
        ['', 'Daily Present Total', '', ...dailyPresentCounts, totalPresent, totalAbsent, ''],
      ],
    })
    toast.success(`Attendance report downloaded for ${monthLabel} (${standardLabel})`)
  }

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage)
      toast.success('Report copied to clipboard')
    } catch (error) {
      showExactError(error, 'Unable to copy the report. Check your browser clipboard permissions.')
    }
  }

  useEffect(() => {
    if (!isWhatsAppModalOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsWhatsAppModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isWhatsAppModalOpen])

  const monthLabel = new Date(`${monthYear}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="space-y-5 pb-4">
      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">View Only Mode:</span> Contact Admin to enable editing.
        </div>
      )}

      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Monthly Attendance
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Track daily attendance for {monthLabel}.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <div
            role="group"
            aria-label="Attendance view"
            className="flex rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'monthly'}
              onClick={() => setViewMode('monthly')}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition sm:flex-none ${
                viewMode === 'monthly'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid aria-hidden="true" size={16} />
              Monthly Sheet
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'daily'}
              onClick={() => setViewMode('daily')}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition sm:flex-none ${
                viewMode === 'daily'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays aria-hidden="true" size={16} />
              Daily Quick-Mark
            </button>
          </div>
          <button
            type="button"
            onClick={() => setIsWhatsAppModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <MessageCircle aria-hidden="true" size={17} />
            WhatsApp Report
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
              Today · {todaySummary.present}P / {todaySummary.absent}A
            </span>
          </button>
          <button
            type="button"
            onClick={exportAttendance}
            disabled={loading || filteredStudents.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <Download aria-hidden="true" size={16} />
            Export Excel / CSV
          </button>
        </div>
      </header>

      <section
        aria-label="Attendance filters and controls"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-4 lg:grid-cols-[190px_minmax(0,1fr)_minmax(220px,280px)] lg:items-end">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Month &amp; year
            </span>
            <input
              type="month"
              required
              value={monthYear}
              onChange={(event) => handleMonthChange(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Standard
            </span>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {['All', ...STANDARDS].map((standard) => (
                <button
                  key={standard}
                  type="button"
                  aria-pressed={standardFilter === standard}
                  onClick={() => setStandardFilter(standard)}
                  className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                    standardFilter === standard
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {standard}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Student name
            </span>
            <span className="relative block">
              <Search
                aria-hidden="true"
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search students"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-10 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  aria-label="Clear student search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X aria-hidden="true" size={15} />
                </button>
              )}
            </span>
          </label>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <label className="block w-full sm:max-w-xs">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Report date
            </span>
            <input
              type="date"
              min={monthStart}
              max={monthEnd}
              value={selectedDate}
              onChange={(event) => {
                const nextDate = event.target.value
                setSelectedDate(nextDate)
                followsCurrentPeriodRef.current =
                  monthYear === getCurrentMonth() && nextDate === getToday()
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {viewMode === 'daily' && (
              <div className="flex items-center justify-between gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={selectedDate <= monthStart}
                  onClick={() => shiftSelectedDate(-1)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft aria-hidden="true" size={15} />
                  Previous Day
                </button>
                <button
                  type="button"
                  onClick={selectToday}
                  className="rounded-lg px-2.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-white"
                >
                  Today
                </button>
                <button
                  type="button"
                  disabled={selectedDate >= monthEnd}
                  onClick={() => shiftSelectedDate(1)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next Day
                  <ChevronRight aria-hidden="true" size={15} />
                </button>
              </div>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => void markAllPresent()}
                disabled={bulkSaving || filteredStudents.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bulkSaving && (
                  <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
                )}
                Mark All Present
              </button>
            )}
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1 break-words">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="shrink-0 rounded p-0.5 text-rose-700 hover:bg-rose-100"
          >
            <X aria-hidden="true" size={17} />
          </button>
        </div>
      )}

      {viewMode === 'daily' ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">Daily Quick-Mark</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {formatReportDate(selectedDate)} · {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'}
                </p>
              </div>
              <p className="text-sm font-semibold text-slate-700">
                Marked <span className="text-indigo-700">{quickMarkSummary.marked}</span> of {quickMarkSummary.total} students
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="Attendance marked"
              aria-valuenow={quickMarkSummary.marked}
              aria-valuemin={0}
              aria-valuemax={quickMarkSummary.total}
              className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{
                  width: `${quickMarkSummary.total ? (quickMarkSummary.marked / quickMarkSummary.total) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
          {loading ? (
            <Skeleton variant="cards" rows={5} className="p-4 sm:grid-cols-2 lg:grid-cols-2" />
          ) : !errorMessage && filteredStudents.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <h4 className="font-semibold text-slate-900">No students found</h4>
              <p className="mt-1 text-sm text-slate-500">
                {searchText || standardFilter !== 'All'
                  ? 'Try changing your search or standard filter.'
                  : 'Add active students in Students & Fees to start taking attendance.'}
              </p>
            </div>
          ) : !errorMessage ? (
            <div className="divide-y divide-slate-100">
              {filteredStudents.map((student) => {
                const key = createAttendanceKey(student.id, selectedDate)
                const status = attendance[key] ?? ''
                const isPending = pendingCells.has(key)
                return (
                  <article
                    key={student.id}
                    className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">
                        {student.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h4 className="truncate font-semibold text-slate-900">{student.name}</h4>
                        <span className="mt-1 inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {student.standard}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:w-56">
                      {['P', 'A'].map((value) => {
                        const selected = status === value
                        const isPresent = value === 'P'
                        return (
                          <button
                            key={value}
                            type="button"
                            disabled={!canEdit || isPending || bulkSaving}
                            aria-pressed={selected}
                            aria-label={`${isPresent ? 'Present' : 'Absent'}: ${student.name}`}
                            onClick={() => void selectCellStatus(student.id, selectedDate, value)}
                            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-60 ${
                              selected
                                ? isPresent
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-rose-600 bg-rose-600 text-white'
                                : isPresent
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {isPending && selected ? (
                              <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
                            ) : null}
                            {isPresent ? 'Present (P)' : 'Absent (A)'}
                          </button>
                        )
                      })}
                    </div>
                  </article>
                )
              })}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
            <div>
              <h3 className="font-semibold text-slate-900">Monthly attendance sheet</h3>
              <p className="mt-1 text-xs text-slate-500">
                {monthLabel} · {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-sm bg-emerald-500" /> Present
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-sm bg-rose-500" /> Absent
                </span>
              </div>
              {monthYear === getCurrentMonth() && (
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                >
                  Jump to Today
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <Skeleton variant="table" rows={7} columns={Math.min(daysInMonth, 14) + 3} />
          ) : !errorMessage && filteredStudents.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              <h4 className="font-semibold text-slate-900">No students found</h4>
              <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
                {searchText || standardFilter !== 'All'
                  ? 'Try changing your search or standard filter.'
                  : 'Add active students in Students & Fees to start taking attendance.'}
              </p>
            </div>
          ) : !errorMessage ? (
            <div ref={attendanceScrollRef} className="max-h-[70vh] overflow-auto">
              <table className="w-max min-w-full border-separate border-spacing-0 text-center text-xs">
                <thead className="sticky top-0 z-30">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-40 min-w-52 border-b border-r border-slate-200 bg-slate-50 px-4 py-3 text-left font-semibold uppercase tracking-wide text-slate-500 shadow-[4px_0_8px_-6px_rgba(15,23,42,0.3)]"
                    >
                      Student
                    </th>
                    {Array.from({ length: daysInMonth }, (_, index) => {
                      const date = getMonthDate(monthYear, index + 1)
                      const weekday = new Date(
                        Number(monthYear.slice(0, 4)),
                        Number(monthYear.slice(5, 7)) - 1,
                        index + 1,
                      ).getDay()
                      const isToday = date === today
                      const isWeekend = weekday === 0 || weekday === 6
                      return (
                        <th
                          key={date}
                          ref={isToday ? todayColumnRef : null}
                          scope="col"
                          className={`w-12 min-w-12 border-b border-slate-200 px-1 py-2 ${
                            isToday
                              ? 'border-x-2 border-indigo-400 bg-indigo-50 text-indigo-700'
                              : isWeekend
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-slate-50 text-slate-500'
                          }`}
                        >
                          <span className="block text-sm font-bold text-slate-800">{index + 1}</span>
                          <span className="mt-0.5 block text-[10px] font-medium">
                            {WEEKDAY_INITIALS[weekday]}
                          </span>
                        </th>
                      )
                    })}
                    <th
                      scope="col"
                      className="sticky right-20 z-40 w-20 min-w-20 border-b border-l border-slate-200 bg-slate-50 px-2 py-3 font-semibold text-emerald-700 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.3)]"
                    >
                      Total P
                    </th>
                    <th
                      scope="col"
                      className="sticky right-0 z-40 w-20 min-w-20 border-b border-l border-slate-200 bg-slate-50 px-2 py-3 font-semibold text-rose-700 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.3)]"
                    >
                      Total A
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => {
                    const counts = monthCountsByStudent[student.id] ?? { present: 0, absent: 0 }
                    return (
                      <tr key={student.id} className="group">
                        <th
                          scope="row"
                          className="sticky left-0 z-20 min-w-52 border-b border-r border-slate-100 bg-white px-4 py-2.5 text-left shadow-[4px_0_8px_-6px_rgba(15,23,42,0.25)] group-hover:bg-slate-50"
                        >
                          <span className="block max-w-48 truncate font-semibold text-slate-800">
                            {student.name}
                          </span>
                          <span className="mt-1 inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {student.standard}
                          </span>
                        </th>
                        {Array.from({ length: daysInMonth }, (_, index) => {
                          const date = getMonthDate(monthYear, index + 1)
                          const key = createAttendanceKey(student.id, date)
                          const status = attendance[key] ?? ''
                          const weekday = new Date(
                            Number(monthYear.slice(0, 4)),
                            Number(monthYear.slice(5, 7)) - 1,
                            index + 1,
                          ).getDay()
                          const isToday = date === today
                          const isWeekend = weekday === 0 || weekday === 6
                          const isPending = pendingCells.has(key)
                          const statusStyle =
                            status === 'P'
                              ? 'border-emerald-200 bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                              : status === 'A'
                                ? 'border-rose-200 bg-rose-100 text-rose-700 hover:bg-rose-200'
                                : 'border-dashed border-slate-200 bg-white text-slate-300 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-500'
                          return (
                            <td
                              key={date}
                              className={`border-b border-slate-100 px-1 py-1.5 ${
                                isToday
                                  ? 'border-x border-indigo-100 bg-indigo-50/50'
                                  : isWeekend
                                    ? 'bg-slate-50/70'
                                    : ''
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!canEdit || isPending || bulkSaving}
                                onClick={() => void cycleCell(student.id, date)}
                                aria-label={`${student.name}, ${date}: ${status || 'unmarked'}`}
                                className={`mx-auto flex size-8 items-center justify-center rounded-lg border text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 disabled:cursor-default ${statusStyle} ${
                                  isPending ? 'animate-pulse' : ''
                                } ${!canEdit && !status ? 'opacity-60' : ''}`}
                              >
                                {status}
                              </button>
                            </td>
                          )
                        })}
                        <td className="sticky right-20 z-10 border-b border-l border-slate-100 bg-white px-2 py-2 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.22)] group-hover:bg-slate-50">
                          <span className="inline-flex min-w-8 justify-center rounded-full bg-emerald-100 px-2 py-1 font-bold text-emerald-700">
                            {counts.present}
                          </span>
                        </td>
                        <td className="sticky right-0 z-10 border-b border-l border-slate-100 bg-white px-2 py-2 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.22)] group-hover:bg-slate-50">
                          <span className="inline-flex min-w-8 justify-center rounded-full bg-rose-100 px-2 py-1 font-bold text-rose-700">
                            {counts.absent}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th
                      scope="row"
                      className="sticky bottom-0 left-0 z-20 border-t border-r border-slate-200 bg-slate-50 px-4 py-3 text-left font-semibold text-slate-700 shadow-[4px_0_8px_-6px_rgba(15,23,42,0.3)]"
                    >
                      Present count
                    </th>
                    {dailyPresentCounts.map((count, index) => {
                      const date = getMonthDate(monthYear, index + 1)
                      const weekday = new Date(
                        Number(monthYear.slice(0, 4)),
                        Number(monthYear.slice(5, 7)) - 1,
                        index + 1,
                      ).getDay()
                      const isToday = date === today
                      const isWeekend = weekday === 0 || weekday === 6
                      return (
                        <td
                          key={date}
                          className={`sticky bottom-0 z-10 border-t border-slate-200 px-1 py-3 font-bold text-emerald-700 ${
                            isToday
                              ? 'border-x border-indigo-200 bg-indigo-50'
                              : isWeekend
                                ? 'bg-slate-100'
                                : 'bg-slate-50'
                          }`}
                        >
                          {count}
                        </td>
                      )
                    })}
                    <td className="sticky bottom-0 right-20 z-20 border-t border-l border-slate-200 bg-slate-50 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.3)]" />
                    <td className="sticky bottom-0 right-0 z-20 border-t border-l border-slate-200 bg-slate-50 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.3)]" />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : null}
        </section>
      )}

      {isWhatsAppModalOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsWhatsAppModalOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="whatsapp-report-title"
            className="modal-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/70 bg-white p-5 shadow-2xl shadow-slate-950/20 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <MessageCircle aria-hidden="true" size={21} />
                </span>
                <div>
                  <h2 id="whatsapp-report-title" className="text-lg font-bold text-slate-900">
                    WhatsApp Daily Report
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Preview for {formatReportDate(selectedDate)} · {standardFilter === 'All' ? 'All Standards' : standardFilter}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWhatsAppModalOpen(false)}
                aria-label="Close WhatsApp report"
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X aria-hidden="true" size={19} />
              </button>
            </div>
            <label className="mt-5 block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                WhatsApp number <span className="font-normal text-slate-500">(optional)</span>
              </span>
              <span className="relative block">
                <Smartphone
                  aria-hidden="true"
                  size={17}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={whatsappNumber}
                  onChange={(event) => updateWhatsappNumber(event.target.value)}
                  placeholder="919876543210"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                />
              </span>
              <span className="mt-1.5 block text-xs text-slate-500">
                Include country code and number. Leave blank to choose a contact or group in WhatsApp.
              </span>
            </label>
            <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Message preview
              </p>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm bg-white p-4 font-sans text-sm leading-6 text-slate-700 shadow-sm">
                {whatsappMessage}
              </pre>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => void copyReport()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Clipboard aria-hidden="true" size={16} />
                Copy Message
              </button>
              <button
                type="button"
                onClick={openWhatsApp}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <MessageCircle aria-hidden="true" size={17} />
                Send via WhatsApp
              </button>
            </div>
          </section>
        </div>
      )}

      <ConfirmModal
        isOpen={isBulkConfirmOpen}
        title="Mark all filtered students present?"
        message={`This will mark ${filteredStudents.length} student${filteredStudents.length === 1 ? '' : 's'} as present for ${formatReportDate(selectedDate)}. Any existing marks for these students on that date will be replaced.`}
        confirmText="Mark All Present"
        cancelText="Cancel"
        variant="primary"
        loading={bulkSaving}
        onConfirm={() => void confirmMarkAllPresent()}
        onCancel={() => setIsBulkConfirmOpen(false)}
      />
    </div>
  )
}

export default AttendancePage
