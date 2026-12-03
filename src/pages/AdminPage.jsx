import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle, ShieldCheck, UserRound, UserRoundPen } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/useAuth.js'

function AdminPage() {
  const { user, isAdmin } = useAuth()
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const loadProfiles = useCallback(async () => {
    await Promise.resolve()

    if (!supabase) {
      setErrorMessage('Supabase is not configured. Check your .env file.')
      setLoading(false)
      return
    }

    setErrorMessage('')

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, can_edit')
        .order('full_name', { ascending: true })

      if (error) {
        setErrorMessage(`Unable to load staff accounts: ${error.message}`)
      } else {
        setProfiles(data ?? [])
      }
    } catch (error) {
      setErrorMessage(
        `Unable to load staff accounts: ${error instanceof Error ? error.message : 'Please try again.'}`,
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadProfiles()
    }, 0)

    return () => window.clearTimeout(timerId)
  }, [loadProfiles])

  const togglePermission = async (member) => {
    if (!supabase || updatingId) return
    if (member.id === user?.id && member.role === 'admin') {
      setErrorMessage('You cannot remove your own admin access.')
      return
    }

    setUpdatingId(member.id)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const nextPermission = !member.can_edit
      const { data, error } = await supabase
        .from('profiles')
        .update({ can_edit: nextPermission })
        .eq('id', member.id)
        .eq('role', 'staff')
        .select('id, can_edit')
        .maybeSingle()

      if (error) {
        setErrorMessage(`Unable to update permissions: ${error.message}`)
      } else if (!data) {
        setErrorMessage('No staff profile was updated. Refresh the list and try again.')
      } else {
        setProfiles((currentProfiles) =>
          currentProfiles.map((profile) =>
            profile.id === data.id ? { ...profile, can_edit: data.can_edit } : profile,
          ),
        )
        setSuccessMessage(
          `${member.full_name || member.email || 'Staff member'} is now ${data.can_edit ? 'an editor' : 'view only'}.`,
        )
      }
    } catch (error) {
      setErrorMessage(
        `Unable to update permissions: ${error instanceof Error ? error.message : 'Please try again.'}`,
      )
    } finally {
      setUpdatingId(null)
    }
  }

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-700 shadow-sm">
        Admin access is required to manage staff permissions.
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 sm:p-5">
        <div className="flex gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600">
            <ShieldCheck aria-hidden="true" size={19} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-indigo-950">Manage staff access</h3>
            <p className="mt-1 text-sm leading-6 text-indigo-900/75">
              New teachers can create an account on the login screen. They will appear here, where you can enable or remove their editing permission.
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <h3 className="font-semibold text-slate-900">Staff accounts</h3>
          <p className="mt-1 text-sm text-slate-500">Manage who can make changes in the center.</p>
        </div>

        {errorMessage && (
          <p role="alert" className="mx-5 mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:mx-6">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p role="status" className="mx-5 mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 sm:mx-6">
            {successMessage}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 px-5 py-12 text-sm text-slate-500">
            <LoaderCircle aria-hidden="true" className="animate-spin text-indigo-600" size={18} />
            Loading staff accounts…
          </div>
        ) : profiles.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-slate-500">
            No staff accounts found yet.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {profiles.map((member) => (
                <div key={member.id} className="space-y-3 px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                      <UserRound aria-hidden="true" size={17} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {member.full_name || 'Name not provided'}
                      </p>
                      <p className="truncate text-sm text-slate-500">{member.email || 'No email'}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 pl-12">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {member.role === 'admin' ? 'Admin' : 'Staff'}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${member.role === 'admin' ? 'bg-purple-100 text-purple-700' : member.can_edit ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {member.role === 'admin' ? 'Admin' : member.can_edit ? 'Can Edit' : 'View Only'}
                      </span>
                    </div>
                    {member.role === 'staff' && (
                      <button
                        type="button"
                        disabled={Boolean(updatingId)}
                        onClick={() => void togglePermission(member)}
                        className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {updatingId === member.id ? 'Saving…' : member.can_edit ? 'Set View Only' : 'Allow Editing'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-6 py-3 font-semibold">Full Name</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Email</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Role</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Permission</th>
                    <th scope="col" className="px-6 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((member) => (
                    <tr key={member.id} className="text-slate-700">
                      <td className="px-6 py-4 font-medium text-slate-900">
                        <span className="inline-flex items-center gap-2">
                          {member.role === 'admin' ? (
                            <ShieldCheck aria-hidden="true" size={16} className="text-purple-600" />
                          ) : (
                            <UserRoundPen aria-hidden="true" size={16} className="text-slate-400" />
                          )}
                          {member.full_name || 'Name not provided'}
                        </span>
                      </td>
                      <td className="px-6 py-4">{member.email || '—'}</td>
                      <td className="px-6 py-4">{member.role === 'admin' ? 'Admin' : 'Staff'}</td>
                      <td className="px-6 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${member.role === 'admin' ? 'bg-purple-100 text-purple-700' : member.can_edit ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                          {member.role === 'admin' ? 'Admin' : member.can_edit ? 'Can Edit' : 'View Only'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {member.role === 'staff' ? (
                          <button
                            type="button"
                            disabled={Boolean(updatingId)}
                            onClick={() => void togglePermission(member)}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {updatingId === member.id ? 'Saving…' : member.can_edit ? 'Set View Only' : 'Allow Editing'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {member.id === user?.id ? 'Your account' : 'Admin managed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

export default AdminPage
