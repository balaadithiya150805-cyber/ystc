import { useCallback, useEffect, useState } from 'react'
import {
  FileSpreadsheet,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { syncAllRecordsToGoogleSheets } from '../lib/googleSheetsSync.js'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/ToastContext.jsx'

function getInitials(name, email) {
  const words = (name?.trim() || email?.split('@')[0] || 'YS')
    .split(/\s+/)
    .filter(Boolean)

  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
    : words[0].slice(0, 2).toUpperCase()
}

function PermissionSwitch({ enabled, disabled, loading, label, onChange }) {
  return (
    <div className="inline-flex items-center gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className={`group relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed ${
          enabled ? 'bg-emerald-500' : 'bg-slate-300'
        } ${loading ? 'opacity-75' : ''}`}
      >
        <span
          className={`flex size-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
            enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        >
          {loading && (
            <LoaderCircle
              aria-hidden="true"
              size={13}
              className="animate-spin text-slate-500"
            />
          )}
        </span>
      </button>
      <span className={`text-xs font-semibold ${enabled ? 'text-emerald-700' : 'text-slate-500'}`}>
        {loading ? 'Saving…' : enabled ? 'Can Edit' : 'View Only'}
      </span>
    </div>
  )
}

function SummaryMetric({ label, value, tone }) {
  const toneStyles = {
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  }

  return (
    <div className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ring-1 ring-inset ${toneStyles[tone]}`}>
      <span className="text-xs font-semibold leading-5 sm:text-sm">{label}</span>
      <span className="text-xl font-bold tracking-tight">{value}</span>
    </div>
  )
}

function MemberAvatar({ member }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-100">
      {getInitials(member.full_name, member.email)}
    </span>
  )
}

function AdminPage() {
  const { user, isAdmin } = useAuth()
  const { toast } = useToast()
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const [staffToRemove, setStaffToRemove] = useState(null)
  const [isSheetSyncConfirmOpen, setIsSheetSyncConfirmOpen] = useState(false)
  const [isSheetSyncing, setIsSheetSyncing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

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
    if (!supabase || updatingId || removingId) return
    if (member.id === user?.id && member.role === 'admin') {
      setErrorMessage('You cannot remove your own admin access.')
      return
    }

    setUpdatingId(member.id)
    setErrorMessage('')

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
        toast.success(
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

  const removeStaff = async () => {
    const member = staffToRemove
    if (!member || !isAdmin || updatingId || removingId) return
    if (member.id === user?.id || member.role !== 'staff') {
      setErrorMessage('Only staff accounts can be removed.')
      return
    }
    if (!supabase) {
      setErrorMessage('Supabase is not configured. Check your .env file.')
      return
    }

    setRemovingId(member.id)
    setErrorMessage('')

    try {
      const { error } = await supabase.functions.invoke('remove-staff', {
        body: { targetUserId: member.id },
      })

      if (error) {
        let message = error.message
        if (error.context instanceof Response) {
          const responseBody = await error.context.json().catch(() => null)
          if (typeof responseBody?.error === 'string') {
            message = responseBody.error
          }
        }
        throw new Error(message)
      }

      setProfiles((currentProfiles) =>
        currentProfiles.filter((profile) => profile.id !== member.id),
      )
      setStaffToRemove(null)
      toast.success(
        `${member.full_name || member.email || 'Staff member'} was removed. Sign-in is disabled; attendance and fee history are preserved.`,
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to remove this staff account.'
      setErrorMessage(`Unable to remove staff account: ${message}`)
      toast.error(message)
    } finally {
      setRemovingId(null)
    }
  }

  const syncExistingRecords = async () => {
    if (!isAdmin || isSheetSyncing) return

    setIsSheetSyncing(true)
    try {
      const result = await syncAllRecordsToGoogleSheets()
      setIsSheetSyncConfirmOpen(false)
      toast.success(
        `Google Sheets history sync complete. ${result.recordsSynced ?? 0} records synced.`,
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to sync historical records.'
      toast.error(message)
    } finally {
      setIsSheetSyncing(false)
    }
  }

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-700 shadow-sm">
        Admin access is required to manage staff permissions.
      </section>
    )
  }

  const staffProfiles = profiles.filter((member) => member.role === 'staff')
  const editorCount = staffProfiles.filter((member) => member.can_edit).length
  const viewOnlyCount = staffProfiles.length - editorCount

  return (
    <div className="space-y-6">
      <section aria-label="Staff permission summary" className="grid gap-3 sm:grid-cols-3">
        <SummaryMetric label="Total Staff Accounts" value={staffProfiles.length} tone="indigo" />
        <SummaryMetric label="Editors Enabled" value={editorCount} tone="emerald" />
        <SummaryMetric label="View Only" value={viewOnlyCount} tone="slate" />
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span className="min-w-0 flex-1">{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-rose-700 hover:bg-rose-100"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <h3 className="font-semibold text-slate-900">Team access</h3>
          <p className="mt-1 text-sm text-slate-500">
            Choose which staff members can edit students, fees, and attendance.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-500">
            <LoaderCircle aria-hidden="true" className="animate-spin text-indigo-600" size={18} />
            Loading staff accounts…
          </div>
        ) : profiles.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-slate-500">
            No staff accounts found yet.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {profiles.map((member) => {
                const isCurrentAdmin = member.id === user?.id && member.role === 'admin'
                const isStaff = member.role === 'staff'

                return (
                  <article key={member.id} className="space-y-3 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <MemberAvatar member={member} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {member.full_name || 'Name not provided'}
                        </p>
                        <p className="truncate text-xs text-slate-500">{member.email || 'No email'}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            member.role === 'admin'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {member.role === 'admin' ? 'Admin' : 'Staff'}
                          </span>
                          {isCurrentAdmin && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                              You (Protected)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {isStaff && (
                      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <PermissionSwitch
                          enabled={member.can_edit}
                          disabled={Boolean(updatingId || removingId)}
                          loading={updatingId === member.id}
                          label={`${member.can_edit ? 'Disable' : 'Enable'} editing for ${member.full_name || member.email || 'staff member'}`}
                          onChange={() => void togglePermission(member)}
                        />
                        <button
                          type="button"
                          disabled={Boolean(updatingId || removingId)}
                          onClick={() => setStaffToRemove(member)}
                          aria-label={`Remove ${member.full_name || member.email || 'staff member'} account`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 aria-hidden="true" size={14} />
                          Remove
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-6 py-3 font-semibold">Staff member</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Role</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Permission</th>
                    <th scope="col" className="px-6 py-3 text-right font-semibold">Edit access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((member) => {
                    const isCurrentAdmin = member.id === user?.id && member.role === 'admin'
                    const isStaff = member.role === 'staff'

                    return (
                      <tr key={member.id} className="text-slate-700">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <MemberAvatar member={member} />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">
                                {member.full_name || 'Name not provided'}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {member.email || 'No email'}
                              </p>
                            </div>
                            {isCurrentAdmin && (
                              <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                                You (Protected)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            member.role === 'admin'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {member.role === 'admin' ? 'Admin' : 'Staff'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {member.role === 'admin' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                              <ShieldCheck aria-hidden="true" size={15} />
                              Admin access
                            </span>
                          ) : (
                            <span className={`text-xs font-semibold ${member.can_edit ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {member.can_edit ? 'Can Edit' : 'View Only'}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {isStaff ? (
                            <span className="inline-flex items-center justify-end gap-3">
                              <PermissionSwitch
                                enabled={member.can_edit}
                                disabled={Boolean(updatingId || removingId)}
                                loading={updatingId === member.id}
                                label={`${member.can_edit ? 'Disable' : 'Enable'} editing for ${member.full_name || member.email || 'staff member'}`}
                                onChange={() => void togglePermission(member)}
                              />
                              <button
                                type="button"
                                disabled={Boolean(updatingId || removingId)}
                                onClick={() => setStaffToRemove(member)}
                                aria-label={`Remove ${member.full_name || member.email || 'staff member'} account`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Trash2 aria-hidden="true" size={14} />
                                Remove
                              </button>
                            </span>
                          ) : isCurrentAdmin ? (
                            <span className="text-xs font-medium text-slate-400">Protected</span>
                          ) : (
                            <span className="text-xs text-slate-400">Admin managed</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <aside className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 sm:p-5">
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
            <Info aria-hidden="true" size={18} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-indigo-950">Adding a teacher</h3>
            <p className="mt-1 text-sm leading-6 text-indigo-900/75">
              New teachers can create an account from the login screen. Their account appears here; turn on edit access when they should be able to update student, fee, and attendance records.
            </p>
          </div>
        </div>
      </aside>

      <section className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <FileSpreadsheet aria-hidden="true" size={19} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Google Sheets history</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
              New student, attendance, and fee changes sync automatically. Run this once to copy existing history from Supabase into the Records tab.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isSheetSyncing}
          onClick={() => setIsSheetSyncConfirmOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSheetSyncing ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
          ) : (
            <RefreshCw aria-hidden="true" size={16} />
          )}
          Sync Existing History
        </button>
      </section>

      <ConfirmModal
        isOpen={Boolean(staffToRemove)}
        title="Remove this staff account?"
        message={
          staffToRemove
            ? `Remove ${staffToRemove.full_name || staffToRemove.email || 'this staff member'}? Their sign-in will be disabled, and attendance and fee history will be preserved.`
            : ''
        }
        confirmText="Remove Staff"
        cancelText="Cancel"
        variant="danger"
        loading={staffToRemove ? removingId === staffToRemove.id : false}
        onConfirm={() => void removeStaff()}
        onCancel={() => setStaffToRemove(null)}
      />
      <ConfirmModal
        isOpen={isSheetSyncConfirmOpen}
        title="Sync existing history to Google Sheets?"
        message="This replaces the contents of the Records tab with the current students, attendance, and fees from Supabase. Use a dedicated Records tab; Supabase data will not be changed."
        confirmText="Sync History"
        cancelText="Cancel"
        variant="primary"
        loading={isSheetSyncing}
        onConfirm={() => void syncExistingRecords()}
        onCancel={() => setIsSheetSyncConfirmOpen(false)}
      />
    </div>
  )
}

export default AdminPage
