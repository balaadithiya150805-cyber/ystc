import { useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext.js'
import { supabase } from '../lib/supabase.js'

const configurationError =
  'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [authError, setAuthError] = useState(supabase ? '' : configurationError)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!supabase) {
      return undefined
    }

    let isMounted = true
    let authEventVersion = 0
    let profileRequestVersion = 0

    const loadProfile = async (authUser, requestVersion) => {
      setUser(authUser)
      setProfile(null)
      setProfileError('')
      setAuthError('')

      if (!authUser) {
        setLoading(false)
        return
      }

      setLoading(true)

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, email, full_name, role, can_edit, can_view_fees')
          .eq('id', authUser.id)
          .maybeSingle()

        if (!isMounted || requestVersion !== profileRequestVersion) return

        if (error) {
          console.error('Unable to load the signed-in user profile:', error)
          setProfileError('We could not load your profile. Please sign out and try again.')
        } else if (!data) {
          setProfileError(
            'Your account profile was not found. Please contact an administrator.',
          )
        } else {
          setProfile(data)
        }
      } catch (error) {
        if (!isMounted || requestVersion !== profileRequestVersion) return
        console.error('Unable to load the signed-in user profile:', error)
        setProfileError(getErrorMessage(error))
      } finally {
        if (isMounted && requestVersion === profileRequestVersion) {
          setLoading(false)
        }
      }
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const eventVersion = ++authEventVersion
      const requestVersion = ++profileRequestVersion

      window.setTimeout(() => {
        if (isMounted && eventVersion === authEventVersion) {
          void loadProfile(session?.user ?? null, requestVersion)
        }
      }, 0)
    })

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted || authEventVersion > 0) return
        if (error) {
          setAuthError(error.message)
          setLoading(false)
          return
        }

        const requestVersion = ++profileRequestVersion
        void loadProfile(data.session?.user ?? null, requestVersion)
      })
      .catch((error) => {
        if (!isMounted || authEventVersion > 0) return
        setAuthError(getErrorMessage(error))
        setLoading(false)
      })

    return () => {
      isMounted = false
      profileRequestVersion += 1
      authListener.subscription.unsubscribe()
    }
  }, [])

  const requireSupabase = () => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
      )
    }

    return supabase
  }

  const signIn = async (email, password) => {
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email,
      password,
    })
    if (error) throw error
    return data
  }

  const signUp = async (fullName, email, password) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    if (error) throw error
    return data
  }

  const signOut = async () => {
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
  }

  const isAdmin = profile?.role === 'admin'
  const canEdit = isAdmin || profile?.can_edit === true
  const canViewFees = profile?.role === 'admin' || profile?.can_view_fees === true

  const value = useMemo(
    () => ({
      user,
      profile,
      loading,
      isAdmin,
      canEdit,
      canViewFees,
      authError,
      profileError,
      signIn,
      signUp,
      signOut,
    }),
    [user, profile, loading, isAdmin, canEdit, canViewFees, authError, profileError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

