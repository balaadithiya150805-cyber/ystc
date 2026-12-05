import {
  CalendarCheck2,
  LogOut,
  Settings2,
  UsersRound,
} from 'lucide-react'
import ThemeToggle from './ThemeToggle.jsx'

const tabs = [
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
  { id: 'students', label: 'Students & Fees', icon: UsersRound },
  { id: 'admin', label: 'Admin Panel', icon: Settings2 },
]

const tabPalette = {
  attendance: {
    inactive: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
    active: 'border-emerald-400 bg-emerald-100 text-emerald-800 shadow-sm',
  },
  students: {
    inactive: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
    active: 'border-amber-400 bg-amber-100 text-amber-800 shadow-sm',
  },
  admin: {
    inactive: 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100',
    active: 'border-sky-400 bg-sky-100 text-sky-800 shadow-sm',
  },
}

function getInitials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
    : (words[0]?.slice(0, 2) || 'YS').toUpperCase()
}

function Navbar({ activePage, onNavigate, isAdmin, canEdit, canViewFees, profile, user, onSignOut }) {
  const visibleTabs = tabs.filter(
    (tab) =>
      (tab.id !== 'admin' || isAdmin) &&
      (tab.id !== 'students' || canViewFees),
  )
  const displayName = profile?.full_name?.trim() || user?.email || 'Staff member'
  const initials = getInitials(profile?.full_name?.trim() || user?.email?.split('@')[0] || '')
  const permission = isAdmin
    ? { label: 'Admin', className: 'bg-indigo-100 text-indigo-700 ring-indigo-200' }
    : canEdit
      ? { label: 'Editor', className: 'bg-emerald-100 text-emerald-700 ring-emerald-200' }
      : { label: 'View Only', className: 'bg-slate-100 text-slate-600 ring-slate-200' }

  const renderTabs = (mobile = false) =>
    visibleTabs.map(({ id, label, icon: Icon }) => {
      const isActive = activePage === id
      const palette = tabPalette[id]

      return (
        <button
          key={id}
          type="button"
          onClick={() => onNavigate(id)}
          aria-current={isActive ? 'page' : undefined}
          className={
            mobile
              ? `relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full border px-2 py-2 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 ${
                  isActive ? palette.active : palette.inactive
                }`
              : `inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 ${
                  isActive ? palette.active : palette.inactive
                }`
          }
        >
          <Icon aria-hidden="true" size={mobile ? 21 : 17} strokeWidth={isActive ? 2.2 : 1.9} />
          <span className={mobile ? 'truncate' : ''}>{label}</span>
        </button>
      )
    })

  return (
    <>
      <header className="w-full max-w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[4.5rem] min-w-0 items-center justify-between gap-3 md:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="ystc-logo-frame flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 p-0.5 shadow-sm">
                <img src="/ystc-logo.png" alt="" aria-hidden="true" className="size-full object-contain" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-slate-900">
                  Young Scholars
                </p>
                <p className="text-[11px] font-medium text-slate-500">Tuition Center</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${permission.className}`}>
                {permission.label}
              </span>
              <ThemeToggle />
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex size-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <LogOut aria-hidden="true" size={18} />
              </button>
            </div>
          </div>

          <div className="hidden min-h-[5rem] items-center justify-between gap-5 md:flex">
            <div className="flex min-w-[12rem] items-center gap-3">
              <span className="ystc-logo-frame flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 p-0.5 shadow-sm">
                <img src="/ystc-logo.png" alt="" aria-hidden="true" className="size-full object-contain" />
              </span>
              <div>
                <p className="text-base font-bold tracking-tight text-slate-900">Young Scholars</p>
                <p className="text-xs font-medium text-slate-500">Tuition Center</p>
              </div>
            </div>

            <nav
              aria-label="Main navigation"
              className="flex items-center gap-1.5"
            >
              {renderTabs()}
            </nav>

            <div className="flex min-w-[12rem] items-center justify-end gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200/80">
                {initials}
              </span>
              <div className="min-w-0 max-w-40">
                <p className="truncate text-sm font-semibold text-slate-800">{displayName}</p>
                <span className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${permission.className}`}>
                  {permission.label}
                </span>
              </div>
              <ThemeToggle />
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="ml-1 flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <LogOut aria-hidden="true" size={18} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <nav
        aria-label="Main navigation"
        className="sticky top-0 z-40 w-full min-w-0 max-w-full border-b border-slate-200/90 bg-white/95 px-3 py-2 shadow-[0_6px_18px_rgba(15,23,42,0.06)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex w-full min-w-0 max-w-lg items-stretch gap-1">{renderTabs(true)}</div>
      </nav>
    </>
  )
}

export default Navbar
