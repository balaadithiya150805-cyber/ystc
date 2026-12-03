import { CalendarCheck2, LogOut, Settings2, UsersRound } from 'lucide-react'

const tabs = [
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
  { id: 'students', label: 'Students & Fees', icon: UsersRound },
  { id: 'admin', label: 'Admin Panel', icon: Settings2 },
]

function Navbar({ activePage, onNavigate, isAdmin, canEdit, profile, user, onSignOut }) {
  const visibleTabs = tabs.filter((tab) => tab.id !== 'admin' || isAdmin)
  const displayName = profile?.full_name?.trim() || user?.email || 'Staff member'
  const permission = isAdmin
    ? { label: 'Admin', className: 'bg-purple-100 text-purple-700' }
    : canEdit
      ? { label: 'Editor', className: 'bg-emerald-100 text-emerald-700' }
      : { label: 'View Only', className: 'bg-slate-100 text-slate-600' }

  return (
    <div className="border-b border-slate-200">
      <nav aria-label="Main navigation" className="overflow-x-auto">
        <div className="flex min-w-max gap-1">
          {visibleTabs.map(({ id, label, icon: Icon }) => {
            const isActive = activePage === id

            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  isActive
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <Icon aria-hidden="true" size={17} />
                {label}
              </button>
            )
          })}
        </div>
      </nav>

      <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span className="max-w-[65vw] truncate text-sm font-medium text-slate-700 sm:max-w-sm">
            {displayName}
          </span>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${permission.className}`}>
            {permission.label}
          </span>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <LogOut aria-hidden="true" size={16} />
          Sign Out
        </button>
      </div>
    </div>
  )
}

export default Navbar
