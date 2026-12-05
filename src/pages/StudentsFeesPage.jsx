import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CloudUpload,
  Download,
  IndianRupee,
  LoaderCircle,
  Plus,
  Search,
  UsersRound,
  X,
} from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal.jsx'
import Skeleton from '../components/Skeleton.jsx'
import { STANDARDS } from '../constants/standards.js'
import { useToast } from '../context/ToastContext.jsx'
import { useAuth } from '../context/useAuth.js'
import { saveCsvToGoogleDrive } from '../lib/saveCsvToGoogleDrive.js'
import { supabase } from '../lib/supabase.js'
import {
  createCsvContent,
  downloadCsvContent,
  sanitizeFilenamePart,
} from '../utils/exportCsv.js'

function getCurrentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function getToday() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getFeeValues(fee) {
  return {
    status: fee?.status ?? 'Not Paid',
    amount_paid: String(fee?.amount_paid ?? 0),
    paid_date: fee?.paid_date ?? '',
  }
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

function formatDate(date) {
  if (!date) return '—'
  const parsedDate = new Date(`${date}T00:00:00`)
  return Number.isNaN(parsedDate.getTime())
    ? date
    : parsedDate.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
}

function FeeStatusBadge({ status }) {
  const isPaid = status === 'Paid'
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        isPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
      }`}
    >
      {status}
    </span>
  )
}

function FeeEditor({ values, onChange, disabled }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3 md:min-w-[26rem] md:gap-2">
      <div role="group" aria-label="Fee status" className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
        {['Paid', 'Not Paid'].map((status) => {
          const isSelected = values.status === status
          const isPaid = status === 'Paid'
          return (
            <button
              key={status}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => {
                if (!isSelected) onChange('status', status)
              }}
              className={`flex-1 rounded-lg px-2.5 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                isSelected
                  ? isPaid
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {status}
            </button>
          )
        })}
      </div>

      <label className="relative block">
        <span className="sr-only">Amount paid in rupees</span>
        <IndianRupee
          aria-hidden="true"
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          type="number"
          min="0"
          step="0.01"
          value={values.amount_paid}
          onChange={(event) => onChange('amount_paid', event.target.value)}
          disabled={disabled}
          className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-50"
        />
      </label>

      <label className="block">
        <span className="sr-only">Paid date</span>
        <input
          type="date"
          value={values.paid_date}
          onChange={(event) => onChange('paid_date', event.target.value)}
          disabled={disabled}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-50"
        />
      </label>
    </div>
  )
}

function FeeReadOnly({ values }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <FeeStatusBadge status={values.status} />
      <span className="font-medium text-slate-700">{formatCurrency(values.amount_paid)}</span>
      <span className="text-slate-500">{formatDate(values.paid_date)}</span>
    </div>
  )
}

function SummaryCard({ label, value, tone = 'slate', icon: Icon }) {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-700',
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex size-9 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon aria-hidden="true" size={18} />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
    </article>
  )
}

function StudentsFeesPage() {
  const { user, canEdit, canViewFees } = useAuth()
  const { toast } = useToast()
  const [monthYear, setMonthYear] = useState(getCurrentMonth)
  const [standardFilter, setStandardFilter] = useState('All')
  const [searchText, setSearchText] = useState('')
  const [showRemoved, setShowRemoved] = useState(false)
  const [students, setStudents] = useState([])
  const [fees, setFees] = useState([])
  const [draftFees, setDraftFees] = useState({})
  const draftFeesRef = useRef(draftFees)
  const monthYearRef = useRef(monthYear)
  const followsCurrentPeriodRef = useRef(true)
  const lastObservedDateRef = useRef(getToday())
  const [loading, setLoading] = useState(true)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')
  const [busyStudentIds, setBusyStudentIds] = useState(() => new Set())
  const [savingStudentIds, setSavingStudentIds] = useState(() => new Set())
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [pendingRemoveStudent, setPendingRemoveStudent] = useState(null)
  const [pendingRestoreStudent, setPendingRestoreStudent] = useState(null)
  const [newStudentName, setNewStudentName] = useState('')
  const [newStudentStandard, setNewStudentStandard] = useState(STANDARDS[0])
  const [isAddingStudent, setIsAddingStudent] = useState(false)
  const [isSavingToDrive, setIsSavingToDrive] = useState(false)
  const addStudentInputRef = useRef(null)

  useEffect(() => {
    draftFeesRef.current = draftFees
  }, [draftFees])

  useEffect(() => {
    monthYearRef.current = monthYear
  }, [monthYear])

  useEffect(() => {
    const syncCurrentMonth = () => {
      const currentDate = getToday()
      if (currentDate === lastObservedDateRef.current) return

      const currentMonth = currentDate.slice(0, 7)
      const needsMonthChange = currentMonth !== monthYearRef.current
      if (
        followsCurrentPeriodRef.current &&
        needsMonthChange &&
        Object.keys(draftFeesRef.current).length > 0
      ) {
        return
      }

      lastObservedDateRef.current = currentDate
      if (!followsCurrentPeriodRef.current || !needsMonthChange) return

      monthYearRef.current = currentMonth
      setMonthYear(currentMonth)
    }

    const intervalId = window.setInterval(syncCurrentMonth, 60_000)
    window.addEventListener('focus', syncCurrentMonth)
    document.addEventListener('visibilitychange', syncCurrentMonth)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', syncCurrentMonth)
      document.removeEventListener('visibilitychange', syncCurrentMonth)
    }
  }, [])

  useEffect(() => {
    let isCurrent = true
    const timerId = window.setTimeout(async () => {
      setLoading(true)
      setErrorMessage('')

      if (!canViewFees) {
        setStudents([])
        setFees([])
        setDraftFees({})
        setLoading(false)
        return
      }

      if (!supabase) {
        setStudents([])
        setFees([])
        setErrorMessage('Supabase is not configured. Check your .env file.')
        setLoading(false)
        return
      }

      try {
        let studentsQuery = supabase
          .from('students')
          .select('id, name, standard, is_active, created_at')
          .order('name', { ascending: true })

        if (!showRemoved) {
          studentsQuery = studentsQuery.eq('is_active', true)
        }

        const [studentResult, feeResult] = await Promise.all([
          studentsQuery,
          supabase
            .from('fees')
            .select('id, student_id, month_year, status, amount_paid, paid_date, updated_by')
            .eq('month_year', monthYear),
        ])

        if (!isCurrent) return
        if (studentResult.error) throw studentResult.error
        if (feeResult.error) throw feeResult.error

        setStudents(studentResult.data ?? [])
        setFees(feeResult.data ?? [])
        setDraftFees({})
      } catch (error) {
        if (!isCurrent) return
        setStudents([])
        setFees([])
        setDraftFees({})
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load students and fees.',
        )
      } finally {
        if (isCurrent) setLoading(false)
      }
    }, 0)

    return () => {
      isCurrent = false
      window.clearTimeout(timerId)
    }
  }, [monthYear, showRemoved, refreshVersion, canViewFees])

  useEffect(() => {
    if (!isAddModalOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isAddingStudent) setIsAddModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    addStudentInputRef.current?.focus()
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isAddModalOpen, isAddingStudent])

  const feeByStudent = useMemo(
    () => new Map(fees.map((fee) => [fee.student_id, fee])),
    [fees],
  )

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

  const summary = useMemo(() => {
    return filteredStudents.reduce(
      (totals, student) => {
        const fee = feeByStudent.get(student.id)
        const status = fee?.status ?? 'Not Paid'
        totals.total += 1
        if (status === 'Paid') totals.paid += 1
        else totals.notPaid += 1
        totals.amount += Number(fee?.amount_paid) || 0
        return totals
      },
      { total: 0, paid: 0, notPaid: 0, amount: 0 },
    )
  }, [filteredStudents, feeByStudent])
  const paidPercentage = summary.total
    ? Math.round((summary.paid / summary.total) * 100)
    : 0

  const getValuesForStudent = (studentId) =>
    draftFees[studentId] ?? getFeeValues(feeByStudent.get(studentId))

  const isDirty = (studentId) => {
    const draft = draftFees[studentId]
    if (!draft) return false

    const original = getFeeValues(feeByStudent.get(studentId))
    return (
      draft.status !== original.status ||
      (Number(draft.amount_paid) || 0) !== (Number(original.amount_paid) || 0) ||
      draft.paid_date !== original.paid_date
    )
  }

  const updateFeeDraft = (studentId, field, value) => {
    const currentValues = getValuesForStudent(studentId)
    let nextValues = { ...currentValues, [field]: value }

    if (field === 'status' && value === 'Paid' && !currentValues.paid_date) {
      nextValues = { ...nextValues, paid_date: getToday() }
    } else if (field === 'status' && value === 'Not Paid') {
      nextValues = { ...nextValues, amount_paid: '0', paid_date: '' }
    }

    setDraftFees((currentDrafts) => ({
      ...currentDrafts,
      [studentId]: nextValues,
    }))
  }

  const setStudentBusy = (studentId, isBusy) => {
    setBusyStudentIds((currentIds) => {
      const nextIds = new Set(currentIds)
      if (isBusy) nextIds.add(studentId)
      else nextIds.delete(studentId)
      return nextIds
    })
  }

  const setStudentSaving = (studentId, isSaving) => {
    setSavingStudentIds((currentIds) => {
      const nextIds = new Set(currentIds)
      if (isSaving) nextIds.add(studentId)
      else nextIds.delete(studentId)
      return nextIds
    })
  }

  const saveFee = async (student) => {
    if (!canEdit || !supabase || busyStudentIds.has(student.id)) return
    if (!user?.id) {
      setErrorMessage('Your session has expired. Please sign in again.')
      return
    }

    const values = getValuesForStudent(student.id)
    const amountPaid = values.amount_paid === '' ? 0 : Number(values.amount_paid)
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      setErrorMessage('Amount paid must be a valid number greater than or equal to zero.')
      return
    }

    setStudentBusy(student.id, true)
    setStudentSaving(student.id, true)
    setErrorMessage('')

    try {
      const { data, error } = await supabase
        .from('fees')
        .upsert(
          {
            student_id: student.id,
            month_year: monthYear,
            status: values.status,
            amount_paid: amountPaid,
            paid_date: values.paid_date || null,
            updated_by: user.id,
          },
          { onConflict: 'student_id,month_year' },
        )
        .select('id, student_id, month_year, status, amount_paid, paid_date, updated_by')
        .single()

      if (error) throw error

      setFees((currentFees) => [
        ...currentFees.filter((fee) => fee.student_id !== student.id),
        data,
      ])
      setDraftFees((currentDrafts) => {
        const nextDrafts = { ...currentDrafts }
        delete nextDrafts[student.id]
        return nextDrafts
      })
      toast.success(`${student.name}'s fee record saved.`)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to save this fee record.'
      setErrorMessage(message)
      toast.error(message)
    } finally {
      setStudentBusy(student.id, false)
      setStudentSaving(student.id, false)
    }
  }

  const addStudent = async (event) => {
    event.preventDefault()
    if (!canEdit || !supabase) return

    const name = newStudentName.trim()
    if (!name) {
      setErrorMessage('Enter the student’s full name.')
      return
    }

    setIsAddingStudent(true)
    setErrorMessage('')

    try {
      const { error } = await supabase
        .from('students')
        .insert({ name, standard: newStudentStandard, is_active: true })

      if (error) throw error

      setIsAddModalOpen(false)
      setNewStudentName('')
      setNewStudentStandard(STANDARDS[0])
      setRefreshVersion((version) => version + 1)
      toast.success(`${name} has been added.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to add this student.'
      setErrorMessage(message)
      toast.error(message)
    } finally {
      setIsAddingStudent(false)
    }
  }

  const setStudentActive = (student, isActive) => {
    if (!canEdit || !supabase || busyStudentIds.has(student.id)) return

    if (!isActive) {
      setPendingRemoveStudent(student)
      return
    }

    setPendingRestoreStudent(student)
  }

  const updateStudentActive = async (student, isActive) => {
    if (!canEdit || !supabase || busyStudentIds.has(student.id)) return

    setStudentBusy(student.id, true)
    setErrorMessage('')

    try {
      const { data, error } = await supabase
        .from('students')
        .update({ is_active: isActive })
        .eq('id', student.id)
        .select('id, is_active')
        .maybeSingle()

      if (error) throw error
      if (!data) throw new Error('No student was updated. Refresh the list and try again.')

      if (showRemoved) {
        setStudents((currentStudents) =>
          currentStudents.map((currentStudent) =>
            currentStudent.id === student.id
              ? { ...currentStudent, is_active: isActive }
              : currentStudent,
          ),
        )
      } else {
        setStudents((currentStudents) =>
          currentStudents.filter((currentStudent) => currentStudent.id !== student.id),
        )
      }
      toast.success(
        isActive
          ? `${student.name} has been restored.`
          : `${student.name} has been removed from active students.`,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update this student.'
      setErrorMessage(message)
      toast.error(message)
    } finally {
      setStudentBusy(student.id, false)
      if (!isActive) setPendingRemoveStudent(null)
      else setPendingRestoreStudent(null)
    }
  }

  const selectedMonthLabel = monthYear
    ? new Date(`${monthYear}-01T00:00:00`).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      })
    : ''

  const handleMonthChange = (nextMonth) => {
    if (!nextMonth) return
    followsCurrentPeriodRef.current = nextMonth === getCurrentMonth()
    monthYearRef.current = nextMonth
    setMonthYear(nextMonth)
  }

  const buildFeeCsv = () => {
    if (loading || filteredStudents.length === 0) return

    const standardLabel = standardFilter === 'All' ? 'All Standards' : standardFilter
    const includeStudentStatus = showRemoved
    const headers = [
      'S.No',
      'Student Name',
      'Standard',
      'Month',
      'Fee Status',
      'Amount Paid (INR)',
      'Paid Date',
      ...(includeStudentStatus ? ['Student Status'] : []),
    ]
    const rows = filteredStudents.map((student, index) => {
      const fee = feeByStudent.get(student.id)
      return [
        index + 1,
        student.name,
        student.standard,
        monthYear,
        fee?.status ?? 'Not Paid',
        Number(fee?.amount_paid) || 0,
        fee?.paid_date || '-',
        ...(includeStudentStatus ? [student.is_active ? 'Active' : 'Removed'] : []),
      ]
    })
    const hasUnsavedEdits = filteredStudents.some((student) => isDirty(student.id))
    const summaryRow = [
      'Summary',
      `Total Students: ${summary.total}`,
      `Paid Count: ${summary.paid}`,
      `Not Paid Count: ${summary.notPaid}`,
      'Total Collected (INR)',
      summary.amount,
      '',
      ...(includeStudentStatus ? [''] : []),
    ]

    const filename =
      `Young_Scholars_Fees_${monthYear}_${sanitizeFilenamePart(standardLabel)}.csv`
    const csvContent = createCsvContent({
      headers,
      rows,
      footerRows: [summaryRow],
    })

    return { filename, csvContent, hasUnsavedEdits, standardLabel }
  }

  const exportFeeRecords = () => {
    const report = buildFeeCsv()
    if (!report) return

    downloadCsvContent(report)

    if (report.hasUnsavedEdits) {
      toast.info('Exported saved fee records. Save pending edits to include them.')
    } else {
      toast.success(
        `Fees report downloaded for ${selectedMonthLabel} (${report.standardLabel})`,
      )
    }
  }

  const saveFeeRecordsToDrive = async () => {
    if (isSavingToDrive) return
    const report = buildFeeCsv()
    if (!report) return

    setIsSavingToDrive(true)
    try {
      await saveCsvToGoogleDrive({ monthYear, ...report })
      toast.success(
        report.hasUnsavedEdits
          ? 'Fees report saved to Google Drive. Pending edits were not included.'
          : `Fees report saved to Google Drive for ${selectedMonthLabel} (${report.standardLabel}).`,
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Unable to save the fees report to Google Drive.',
      )
    } finally {
      setIsSavingToDrive(false)
    }
  }

  if (!canViewFees) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
        <h3 className="text-lg font-semibold text-slate-900">Access Restricted</h3>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          — Contact Admin to enable Fees access.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">View Only Mode:</span> Contact Admin to enable editing.
        </div>
      )}

      <section
        aria-label="Student filters and controls"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-4 lg:grid-cols-[190px_minmax(0,1fr)] lg:items-end">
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
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
          <label className="block">
            <span className="sr-only">Student name</span>
            <span className="relative block sm:min-w-64">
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

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600 sm:ml-auto">
            <input
              type="checkbox"
              checked={showRemoved}
              onChange={(event) => setShowRemoved(event.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`relative h-6 w-11 rounded-full transition peer-focus-visible:ring-4 peer-focus-visible:ring-indigo-100 ${
                showRemoved ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${
                  showRemoved ? 'translate-x-5' : ''
                }`}
              />
            </span>
            Show Removed
          </label>

          <button
            type="button"
            onClick={exportFeeRecords}
            disabled={loading || filteredStudents.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <Download aria-hidden="true" size={16} />
            Export Excel / CSV
          </button>
          <button
            type="button"
            onClick={saveFeeRecordsToDrive}
            disabled={loading || filteredStudents.length === 0 || isSavingToDrive}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {isSavingToDrive ? (
              <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
            ) : (
              <CloudUpload aria-hidden="true" size={16} />
            )}
            {isSavingToDrive ? 'Saving…' : 'Save to Google Drive'}
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage('')
                setIsAddModalOpen(true)
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Plus aria-hidden="true" size={17} />
              Add Student
            </button>
          )}
        </div>
      </section>

      {errorMessage && !isAddModalOpen && (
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

      <section aria-label={`Monthly summary for ${selectedMonthLabel}`}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold text-slate-900">Monthly summary</h3>
          <p className="text-xs font-medium text-slate-500">{selectedMonthLabel}</p>
        </div>
        {loading ? (
          <Skeleton variant="cards" rows={4} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryCard label="Total Students" value={summary.total} tone="indigo" icon={UsersRound} />
              <SummaryCard label="Paid Students" value={summary.paid} tone="emerald" icon={Check} />
              <SummaryCard label="Not Paid" value={summary.notPaid} tone="rose" icon={AlertCircle} />
              <SummaryCard
                label="Amount Collected"
                value={formatCurrency(summary.amount)}
                tone="amber"
                icon={IndianRupee}
              />
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-600">Fee collection progress</span>
                <span className="font-bold text-emerald-700">{paidPercentage}% paid</span>
              </div>
              <div
                role="progressbar"
                aria-label="Students paid"
                aria-valuenow={summary.paid}
                aria-valuemin={0}
                aria-valuemax={summary.total}
                className="h-2 overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${paidPercentage}%` }}
                />
              </div>
            </div>
          </>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-semibold text-slate-900">Students &amp; fees</h3>
            <p className="mt-1 text-xs text-slate-500">
              {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'} · {selectedMonthLabel}
            </p>
          </div>
          {showRemoved && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
              Removed students included
            </span>
          )}
        </div>

        {loading ? (
          <Skeleton variant="student-list" rows={5} />
        ) : !errorMessage && filteredStudents.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <UsersRound aria-hidden="true" size={21} />
            </div>
            <h4 className="font-semibold text-slate-900">No students found</h4>
            <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
              {searchText || standardFilter !== 'All'
                ? 'Try changing your search or standard filter.'
                : showRemoved
                  ? 'There are no students to show.'
                  : 'Add a student to start managing monthly fees.'}
            </p>
            {canEdit &&
              students.length === 0 &&
              !showRemoved &&
              standardFilter === 'All' &&
              !searchText.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('')
                    setIsAddModalOpen(true)
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Plus aria-hidden="true" size={17} />
                  Add Student
                </button>
              )}
          </div>
        ) : !errorMessage ? (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredStudents.map((student) => {
                const values = getValuesForStudent(student.id)
                const dirty = isDirty(student.id)
                const isBusy = busyStudentIds.has(student.id)

                return (
                  <article key={student.id} className={`space-y-4 p-4 ${dirty ? 'bg-amber-50/60' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="break-words font-semibold text-slate-900">{student.name}</h4>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                            {student.standard}
                          </span>
                          {dirty && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-800">
                              <span className="size-1.5 rounded-full bg-amber-500" />
                              Unsaved
                            </span>
                          )}
                          {!student.is_active && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                              Removed
                            </span>
                          )}
                        </div>
                      </div>
                      {canEdit ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void setStudentActive(student, !student.is_active)}
                          className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : student.is_active ? 'Remove' : 'Restore'}
                        </button>
                      ) : null}
                    </div>

                    {canEdit ? (
                      <FeeEditor
                        values={values}
                        onChange={(field, value) => updateFeeDraft(student.id, field, value)}
                        disabled={isBusy}
                      />
                    ) : (
                      <FeeReadOnly values={values} />
                    )}

                    {canEdit && (
                      <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          disabled={!dirty || isBusy}
                          onClick={() => void saveFee(student)}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <span className="inline-flex items-center gap-2">
                            {savingStudentIds.has(student.id) && (
                              <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />
                            )}
                            {savingStudentIds.has(student.id) ? 'Saving…' : 'Save'}
                          </span>
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">Student</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Fee status, amount &amp; date</th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((student) => {
                    const values = getValuesForStudent(student.id)
                    const dirty = isDirty(student.id)
                    const isBusy = busyStudentIds.has(student.id)

                    return (
                      <tr key={student.id} className={dirty ? 'bg-amber-50/60' : ''}>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">{student.name}</p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              {student.standard}
                            </span>
                            {dirty && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-800">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                Unsaved
                              </span>
                            )}
                            {!student.is_active && (
                              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                Removed
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          {canEdit ? (
                            <FeeEditor
                              values={values}
                              onChange={(field, value) => updateFeeDraft(student.id, field, value)}
                              disabled={isBusy}
                            />
                          ) : (
                            <FeeReadOnly values={values} />
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            {canEdit && (
                              <button
                                type="button"
                                disabled={!dirty || isBusy}
                                onClick={() => void saveFee(student)}
                                className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  {savingStudentIds.has(student.id) && (
                                    <LoaderCircle aria-hidden="true" size={14} className="animate-spin" />
                                  )}
                                  {savingStudentIds.has(student.id) ? 'Saving…' : 'Save'}
                                </span>
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void setStudentActive(student, !student.is_active)}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                {isBusy ? 'Saving…' : student.is_active ? 'Remove' : 'Restore'}
                              </button>
                            )}
                            {!canEdit && (
                              <span className="text-xs text-slate-400">View only</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      {isAddModalOpen && canEdit && (
        <div
          className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 px-4 py-8 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isAddingStudent) {
              setIsAddModalOpen(false)
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-student-title"
            className="modal-panel w-full max-w-md rounded-3xl border border-white/70 bg-white p-5 shadow-2xl shadow-slate-950/20 sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h3 id="add-student-title" className="text-lg font-bold text-slate-900">
                  Add Student
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Add a student to the active student list.
                </p>
              </div>
              <button
                type="button"
                disabled={isAddingStudent}
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close add student form"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
              >
                <X aria-hidden="true" size={19} />
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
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

            <form onSubmit={addStudent} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Student Full Name
                </span>
                <input
                  type="text"
                  required
                  ref={addStudentInputRef}
                  value={newStudentName}
                  onChange={(event) => setNewStudentName(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                  placeholder="Enter full name"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Standard
                </span>
                <select
                  value={newStudentStandard}
                  onChange={(event) => setNewStudentStandard(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                >
                  {STANDARDS.map((standard) => (
                    <option key={standard} value={standard}>
                      {standard}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isAddingStudent}
                  onClick={() => setIsAddModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingStudent}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isAddingStudent && (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                  )}
                  Add Student
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingRemoveStudent)}
        title="Remove this student?"
        message={
          pendingRemoveStudent
            ? `Remove ${pendingRemoveStudent.name} from active students? Past attendance and fee records will be kept.`
            : ''
        }
        confirmText="Remove Student"
        cancelText="Keep Student"
        variant="danger"
        loading={pendingRemoveStudent ? busyStudentIds.has(pendingRemoveStudent.id) : false}
        onConfirm={() => {
          if (pendingRemoveStudent) {
            void updateStudentActive(pendingRemoveStudent, false)
          }
        }}
        onCancel={() => setPendingRemoveStudent(null)}
      />
      <ConfirmModal
        isOpen={Boolean(pendingRestoreStudent)}
        title="Restore this student?"
        message={
          pendingRestoreStudent
            ? `Restore ${pendingRestoreStudent.name} to the active student list? Past attendance and fee records will remain available.`
            : ''
        }
        confirmText="Restore Student"
        cancelText="Cancel"
        variant="primary"
        loading={pendingRestoreStudent ? busyStudentIds.has(pendingRestoreStudent.id) : false}
        onConfirm={() => {
          if (pendingRestoreStudent) {
            void updateStudentActive(pendingRestoreStudent, true)
          }
        }}
        onCancel={() => setPendingRestoreStudent(null)}
      />
    </div>
  )
}

export default StudentsFeesPage
