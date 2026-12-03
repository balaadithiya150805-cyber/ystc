import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Clipboard,
  LoaderCircle,
  MessageCircle,
  Search,
  X,
} from 'lucide-react'
import { STANDARDS } from '../constants/standards.js'
import { useAuth } from '../context/useAuth.js'
import { supabase } from '../lib/supabase.js'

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
  const [monthYear, setMonthYear] = useState(getCurrentMonth)
  const [selectedDate, setSelectedDate] = useState(getToday)
  const [standardFilter, setStandardFilter] = useState('All')
  const [searchText, setSearchText] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState(readWhatsappNumber)
  const [students, setStudents] = useState([])
  const [attendance, setAttendance] = useState({})
  const [loading, setLoading] = useState(true)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [pendingCells, setPendingCells] = useState(() => new Set())
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const pendingCellsRef = useRef(new Set())
  const bulkSavingRef = useRef(false)

  const daysInMonth = useMemo(() => getDaysInMonth(monthYear), [monthYear])
  const monthStart = `${monthYear}-01`
  const monthEnd = getMonthDate(monthYear, daysInMonth)
  const today = getToday()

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
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save the WhatsApp number in this browser.',
      )
    }
  }

  const showExactError = (error, fallbackMessage) => {
    setErrorMessage(
      error instanceof Error ? error.message : fallbackMessage,
    )
    setSuccessMessage('')
    setCopyMessage('')
  }

  const updatePendingCellSet = () => {
    setPendingCells(new Set(pendingCellsRef.current))
  }

  const cycleCell = async (studentId, date) => {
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
    const nextStatus =
      previousStatus === '' ? 'P' : previousStatus === 'P' ? 'A' : ''

    pendingCellsRef.current.add(key)
    updatePendingCellSet()
    setErrorMessage('')
    setSuccessMessage('')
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

  const markAllPresent = async () => {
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

    const dateLabel = formatReportDate(selectedDate)
    const confirmed = window.confirm(
      `Mark all ${filteredStudents.length} filtered students Present for ${dateLabel}? Existing marks for these students on this date will be replaced.`,
    )
    if (!confirmed) return

    bulkSavingRef.current = true
    setErrorMessage('')
    setSuccessMessage('')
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
      setSuccessMessage(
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
    }
  }

  const openWhatsApp = () => {
    const number = whatsappNumber.replace(/\D/g, '')
    const destination = number ? `https://wa.me/${number}` : 'https://wa.me/'
    const url = `${destination}?text=${encodeURIComponent(whatsappMessage)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage)
      setCopyMessage('Attendance report copied.')
      setErrorMessage('')
    } catch (error) {
      showExactError(error, 'Unable to copy the report. Check your browser clipboard permissions.')
    }
  }

  const monthLabel = new Date(`${monthYear}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">View Only Mode:</span> Contact Admin to enable editing.
        </div>
      )}

      <section
        aria-label="Attendance filters and controls"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.3fr]">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Month &amp; year
            </span>
            <input
              type="month"
              required
              value={monthYear}
              onChange={(event) => handleMonthChange(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Standard
            </span>
            <select
              value={standardFilter}
              onChange={(event) => setStandardFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            >
              <option value="All">All standards</option>
              {STANDARDS.map((standard) => (
                <option key={standard} value={standard}>
                  {standard}
                </option>
              ))}
            </select>
          </label>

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
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              />
            </span>
          </label>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <label className="block w-full sm:max-w-xs">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Daily report date
            </span>
            <input
              type="date"
              min={monthStart}
              max={monthEnd}
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </label>

          {canEdit && (
            <button
              type="button"
              onClick={() => void markAllPresent()}
              disabled={bulkSaving || filteredStudents.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {bulkSaving && (
                <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
              )}
              Mark All Present for {formatReportDate(selectedDate)}
            </button>
          )}
        </div>
      </section>

      {(errorMessage || successMessage || copyMessage) && (
        <div className="space-y-2">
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
          {successMessage && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {successMessage}
            </p>
          )}
          {copyMessage && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {copyMessage}
            </p>
          )}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-semibold text-slate-900">Monthly attendance sheet</h3>
            <p className="mt-1 text-xs text-slate-500">
              {monthLabel} · {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-emerald-500" /> Present
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-rose-500" /> Absent
            </span>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-slate-500">
            <LoaderCircle aria-hidden="true" className="animate-spin text-indigo-600" size={20} />
            Loading monthly attendance…
          </div>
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
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-max min-w-full border-separate border-spacing-0 text-center text-xs">
              <thead className="sticky top-0 z-30">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-40 min-w-52 border-b border-r border-slate-200 bg-slate-50 px-4 py-3 text-left font-semibold uppercase tracking-wide text-slate-500"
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

                    return (
                      <th
                        key={date}
                        scope="col"
                        className={`w-12 min-w-12 border-b border-slate-200 px-1 py-2 ${
                          isToday
                            ? 'border-x border-indigo-300 bg-indigo-50 text-indigo-700'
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
                    className="sticky right-20 z-40 w-20 min-w-20 border-b border-l border-slate-200 bg-slate-50 px-2 py-3 font-semibold text-emerald-700"
                  >
                    Total P
                  </th>
                  <th
                    scope="col"
                    className="sticky right-0 z-40 w-20 min-w-20 border-b border-l border-slate-200 bg-slate-50 px-2 py-3 font-semibold text-rose-700"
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
                        className="sticky left-0 z-20 min-w-52 border-b border-r border-slate-100 bg-white px-4 py-2.5 text-left group-hover:bg-slate-50"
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
                        const isToday = date === today
                        const isPending = pendingCells.has(key)
                        const statusStyle =
                          status === 'P'
                            ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : status === 'A'
                              ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                              : 'bg-transparent text-slate-300 hover:bg-slate-100 hover:text-slate-500'

                        return (
                          <td
                            key={date}
                            className={`border-b border-slate-100 px-1 py-1.5 ${
                              isToday ? 'border-x border-indigo-100 bg-indigo-50/40' : ''
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!canEdit || isPending || bulkSaving}
                              onClick={() => void cycleCell(student.id, date)}
                              aria-label={`${student.name}, ${date}: ${status || 'unmarked'}`}
                              className={`mx-auto flex size-8 items-center justify-center rounded-lg text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 disabled:cursor-default ${
                                statusStyle
                              } ${isPending ? 'animate-pulse' : ''} ${
                                !canEdit && !status ? 'opacity-60' : ''
                              }`}
                            >
                              {status}
                            </button>
                          </td>
                        )
                      })}
                      <td className="sticky right-20 z-10 border-b border-l border-slate-100 bg-white px-2 py-2 group-hover:bg-slate-50">
                        <span className="inline-flex min-w-8 justify-center rounded-full bg-emerald-100 px-2 py-1 font-bold text-emerald-700">
                          {counts.present}
                        </span>
                      </td>
                      <td className="sticky right-0 z-10 border-b border-l border-slate-100 bg-white px-2 py-2 group-hover:bg-slate-50">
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
                    className="sticky bottom-0 left-0 z-20 border-t border-r border-slate-200 bg-slate-50 px-4 py-3 text-left font-semibold text-slate-700"
                  >
                    Present count
                  </th>
                  {dailyPresentCounts.map((count, index) => {
                    const date = getMonthDate(monthYear, index + 1)
                    const isToday = date === today
                    return (
                      <td
                        key={date}
                        className={`sticky bottom-0 z-10 border-t border-slate-200 px-1 py-3 font-bold text-emerald-700 ${
                          isToday ? 'border-x border-indigo-200 bg-indigo-50' : 'bg-slate-50'
                        }`}
                      >
                        {count}
                      </td>
                    )
                  })}
                  <td className="sticky bottom-0 right-20 z-20 border-t border-l border-slate-200 bg-slate-50" />
                  <td className="sticky bottom-0 right-0 z-20 border-t border-l border-slate-200 bg-slate-50" />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <MessageCircle aria-hidden="true" size={20} />
          </span>
          <div>
            <h3 className="font-semibold text-slate-900">WhatsApp Daily Report</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Preview attendance for {formatReportDate(selectedDate)} and share it using WhatsApp.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              WhatsApp number <span className="font-normal normal-case">(optional, include country code)</span>
            </span>
            <input
              type="tel"
              inputMode="numeric"
              value={whatsappNumber}
              onChange={(event) => updateWhatsappNumber(event.target.value)}
              placeholder="919876543210"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
          <button
            type="button"
            onClick={openWhatsApp}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <MessageCircle aria-hidden="true" size={17} />
            Preview &amp; Send to WhatsApp
          </button>
          <button
            type="button"
            onClick={() => void copyReport()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Clipboard aria-hidden="true" size={16} />
            Copy Message
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Message preview
            </p>
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Check aria-hidden="true" size={13} />
              Updates with date and class
            </span>
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-slate-700">
            {whatsappMessage}
          </pre>
        </div>
      </section>
    </div>
  )
}

export default AttendancePage
