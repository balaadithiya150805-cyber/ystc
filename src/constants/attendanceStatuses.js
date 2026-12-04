export const ATTENDANCE_STATUSES = [
  {
    code: 'P',
    label: 'Present',
    activeClassName: 'border-emerald-500 bg-emerald-500 text-white',
    softClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    cellClassName: 'border-emerald-200 bg-emerald-100 text-emerald-700 hover:bg-emerald-200',
  },
  {
    code: 'A',
    label: 'Absent',
    activeClassName: 'border-rose-500 bg-rose-500 text-white',
    softClassName: 'border-rose-200 bg-rose-50 text-rose-700',
    cellClassName: 'border-rose-200 bg-rose-100 text-rose-700 hover:bg-rose-200',
  },
  {
    code: 'L',
    label: 'Latecomer',
    activeClassName: 'border-amber-500 bg-amber-500 text-white',
    softClassName: 'border-amber-200 bg-amber-50 text-amber-700',
    cellClassName: 'border-amber-200 bg-amber-100 text-amber-700 hover:bg-amber-200',
  },
  {
    code: 'S',
    label: 'Sunday',
    activeClassName: 'border-sky-500 bg-sky-500 text-white',
    softClassName: 'border-sky-200 bg-sky-50 text-sky-700',
    cellClassName: 'border-sky-200 bg-sky-100 text-sky-700 hover:bg-sky-200',
  },
  {
    code: 'H',
    label: 'Holiday',
    activeClassName: 'border-violet-500 bg-violet-500 text-white',
    softClassName: 'border-violet-200 bg-violet-50 text-violet-700',
    cellClassName: 'border-violet-200 bg-violet-100 text-violet-700 hover:bg-violet-200',
  },
]

export const ATTENDANCE_STATUS_BY_CODE = Object.fromEntries(
  ATTENDANCE_STATUSES.map((status) => [status.code, status]),
)

const ATTENDANCE_CYCLE = ['', ...ATTENDANCE_STATUSES.map((status) => status.code)]

export function getNextAttendanceStatus(currentStatus) {
  const currentIndex = ATTENDANCE_CYCLE.indexOf(currentStatus ?? '')
  if (currentIndex < 0) return 'P'
  return ATTENDANCE_CYCLE[(currentIndex + 1) % ATTENDANCE_CYCLE.length]
}

export function calculateAttendanceCounts(statuses = []) {
  const counts = {
    totalP: 0,
    totalA: 0,
    totalL: 0,
    totalS: 0,
    totalH: 0,
  }
  const fields = {
    P: 'totalP',
    A: 'totalA',
    L: 'totalL',
    S: 'totalS',
    H: 'totalH',
  }

  for (const status of statuses) {
    const field = Object.hasOwn(fields, status) ? fields[status] : null
    if (field) counts[field] += 1
  }

  const workingDays = counts.totalP + counts.totalA + counts.totalL
  return {
    ...counts,
    attendancePercentage: workingDays
      ? ((counts.totalP + counts.totalL) / workingDays) * 100
      : 0,
  }
}
