import { lazy, Suspense, useState } from 'react'
import { BookOpenCheck, CalendarCheck2, LoaderCircle, UsersRound, Settings2 } from 'lucide-react'
import Navbar from './components/Navbar.jsx'
import LoginPage from './pages/LoginPage.jsx'
import { useAuth } from './context/useAuth.js'

const AttendancePage = lazy(() => import('./pages/AttendancePage.jsx'))
const StudentsFeesPage = lazy(() => import('./pages/StudentsFeesPage.jsx'))
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'))

const pages = {
  attendance: {
    title: 'Attendance',
    description: 'A clear view of your students’ daily attendance.',
    component: AttendancePage,
    icon: CalendarCheck2,
  },
  students: {
    title: 'Students & Fees',
    description: 'Keep student details and fee records organized.',
    component: StudentsFeesPage,
    icon: UsersRound,
  },
  admin: {
    title: 'Admin Panel',
    description: 'Manage your center settings and team access.',
    component: AdminPage,
    icon: Settings2,
  },
}

function App() {
  const [activePage, setActivePage] = useState('attendance')
  const [signOutError, setSignOutError] = useState('')
  const { user, profile, loading, isAdmin, canEdit, profileError, signOut } = useAuth()
  const safeActivePage = activePage === 'admin' && !isAdmin ? 'attendance' : activePage
  const page = pages[safeActivePage]
  const PageComponent = page.component
  const PageIcon = page.icon

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-600 shadow-sm">
          <LoaderCircle aria-hidden="true" className="animate-spin text-indigo-600" size={20} />
          Loading your workspace…
        </div>
      </main>
    )
  }

  if (!user) return <LoginPage />

  if (profileError || !profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
        <section className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-lg font-bold text-slate-900">Unable to open your workspace</h1>
          <p className="mt-2 text-sm leading-6 text-rose-700">
            {profileError || 'Your account profile could not be found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              void signOut().catch((error) => {
                setSignOutError(
                  error instanceof Error ? error.message : 'Unable to sign out. Please try again.',
                )
              })
            }}
            className="mt-5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Sign Out
          </button>
          {signOutError && (
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {signOutError}
            </p>
          )}
        </section>
      </main>
    )
  }

  const handleNavigate = (pageId) => {
    if (pageId === 'admin' && !isAdmin) return
    setActivePage(pageId)
  }

  const handleSignOut = async () => {
    try {
      setSignOutError('')
      await signOut()
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Unable to sign out. Please try again.')
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <BookOpenCheck aria-hidden="true" size={22} strokeWidth={2.2} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
              Learning center
            </p>
            <h1 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              Young Scholars Tuition Center
            </h1>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Navbar
          activePage={safeActivePage}
          onNavigate={handleNavigate}
          isAdmin={isAdmin}
          canEdit={canEdit}
          profile={profile}
          user={user}
          onSignOut={handleSignOut}
        />
        {signOutError && (
          <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {signOutError}
          </p>
        )}

        <main className="pb-12 pt-8 sm:pt-10">
          <div className="mb-7 flex items-start gap-3">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <PageIcon aria-hidden="true" size={20} />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {page.title}
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                {page.description}
              </p>
            </div>
          </div>
          <Suspense
            fallback={
              <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-slate-500">
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin text-indigo-600"
                  size={20}
                />
                Loading this section…
              </div>
            }
          >
            <PageComponent />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

export default App
