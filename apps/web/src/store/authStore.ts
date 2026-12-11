import { create } from 'zustand'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile, UserRole } from '../types/database'

interface AuthResult {
  error: Error | null
  needsEmailConfirmation?: boolean
}

interface AuthState {
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean
  error: string | null
  initialize: () => Promise<() => void>
  fetchProfile: (userId: string) => Promise<Profile | null>
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (
    email: string,
    password: string,
    displayName: string,
    role: UserRole
  ) => Promise<AuthResult>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<{ error: Error | null }>
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>
  clearError: () => void
}

function buildFallbackProfile(user: User): Profile | null {
  const meta = user.user_metadata as { role?: string; display_name?: string; avatar_url?: string } | undefined
  if (!meta) return null
  const role: UserRole = meta.role === 'photographer' ? 'photographer' : 'guest'
  return {
    id: user.id,
    display_name: meta.display_name || user.email?.split('@')[0] || 'User',
    avatar_url: meta.avatar_url || null,
    role,
    created_at: user.created_at || new Date().toISOString()
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  loading: true,
  error: null,

  clearError: () => set({ error: null }),

  fetchProfile: async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.warn('Could not load profile:', error.message)
        const currentUser = get().user
        if (currentUser && currentUser.id === userId) {
          const fallback = buildFallbackProfile(currentUser)
          if (fallback) {
            set({ profile: fallback })
            return fallback
          }
        }
        return null
      }

      set({ profile: data as Profile })
      return data as Profile
    } catch (err: any) {
      console.error('Error fetching profile:', err)
      const currentUser = get().user
      if (currentUser && currentUser.id === userId) {
        const fallback = buildFallbackProfile(currentUser)
        if (fallback) {
          set({ profile: fallback })
          return fallback
        }
      }
      return null
    }
  },

  initialize: async () => {
    set({ loading: true })

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        set({ session, user: session.user })
        await get().fetchProfile(session.user.id)
      } else {
        set({ session: null, user: null, profile: null })
      }
    } catch (err: any) {
      console.error('Failed to get auth session:', err)
    } finally {
      set({ loading: false })
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          const prevUser = get().user
          const sameUser = prevUser?.id === session.user.id
          set({
            session,
            user: sameUser ? prevUser : session.user,
            loading: false
          })
          // Defer profile query outside GoTrue's navigatorLock to avoid auth-lock deadlocks
          const uid = session.user.id
          setTimeout(() => {
            void get().fetchProfile(uid)
          }, 0)
        } else {
          set({ session: null, user: null, profile: null, loading: false })
        }
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  },

  signIn: async (email, password) => {
    set({ error: null })

    const handleDevFallback = () => {
      const isPhotographer = email.includes('photographer')
      const mockUser = {
        id: isPhotographer ? '00000000-0000-0000-0000-000000000001' : '00000000-0000-0000-0000-000000000002',
        email,
        user_metadata: { role: isPhotographer ? 'photographer' : 'guest', display_name: isPhotographer ? 'Dev Photographer' : 'Dev Guest' }
      } as unknown as User
      const mockProfile: Profile = {
        id: isPhotographer ? '00000000-0000-0000-0000-000000000001' : '00000000-0000-0000-0000-000000000002',
        role: isPhotographer ? 'photographer' : 'guest',
        display_name: isPhotographer ? 'Dev Photographer' : 'Dev Guest',
        avatar_url: null,
        created_at: new Date().toISOString()
      }
      set({ user: mockUser, profile: mockProfile, error: null })
      return { error: null }
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) {
        if (import.meta.env.DEV && email.endsWith('@facefind.test') && (error.message?.includes('Failed to fetch') || error.message?.includes('fetch'))) {
          return handleDevFallback()
        }
        set({ error: error.message })
        return { error }
      }

      if (data.user) {
        set({
          user: data.user,
          session: data.session ?? get().session
        })
        await get().fetchProfile(data.user.id)
      }
      return { error: null }
    } catch (err: any) {
      if (import.meta.env.DEV && email.endsWith('@facefind.test')) {
        return handleDevFallback()
      }
      set({ error: err.message || 'Login failed' })
      return { error: err }
    }
  },

  signUp: async (email, password, displayName, role) => {
    set({ error: null })
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName,
            role: role
          }
        }
      })

      if (error) {
        set({ error: error.message })
        return { error }
      }

      if (data.session && data.user) {
        set({ user: data.user, session: data.session })
        await get().fetchProfile(data.user.id)
        return { error: null, needsEmailConfirmation: false }
      }

      return { error: null, needsEmailConfirmation: true }
    } catch (err: any) {
      set({ error: err.message || 'Signup failed' })
      return { error: err }
    }
  },

  signOut: async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch (err) {
      console.warn('Supabase signOut error (clearing local state anyway):', err)
    } finally {
      try {
        localStorage.removeItem('facefind.auth.token')
        // Clear any cached invite codes from the current session
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i)
          if (key && key.startsWith('momento_invite_code_')) {
            sessionStorage.removeItem(key)
          }
        }
      } catch {
        // Ignore storage access errors in restricted environments
      }
      set({ user: null, session: null, profile: null, error: null, loading: false })
    }
  },

  requestPasswordReset: async (email: string) => {
    set({ error: null })
    try {
      const redirectTo = `${window.location.origin}/reset-password`
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo
      })
      if (error) {
        set({ error: error.message })
        return { error }
      }
      return { error: null }
    } catch (err: any) {
      const message = err?.message || 'Failed to send password reset email.'
      set({ error: message })
      return { error: err instanceof Error ? err : new Error(message) }
    }
  },

  updatePassword: async (newPassword: string) => {
    set({ error: null })
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) {
        set({ error: error.message })
        return { error }
      }
      return { error: null }
    } catch (err: any) {
      const message = err?.message || 'Failed to update password.'
      set({ error: message })
      return { error: err instanceof Error ? err : new Error(message) }
    }
  }
}))
