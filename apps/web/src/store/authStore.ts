import { create } from 'zustand'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile, UserRole } from '../types/database'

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
  ) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  clearError: () => void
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
        return null
      }

      set({ profile: data as Profile })
      return data as Profile
    } catch (err: any) {
      console.error('Error fetching profile:', err)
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
      async (_event, session) => {
        if (session?.user) {
          set({ session, user: session.user })
          await get().fetchProfile(session.user.id)
        } else {
          set({ session: null, user: null, profile: null })
        }
        set({ loading: false })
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

      if (data.user) {
        await get().fetchProfile(data.user.id)
      }
      return { error: null }
    } catch (err: any) {
      set({ error: err.message || 'Signup failed' })
      return { error: err }
    }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({ user: null, session: null, profile: null, error: null })
  }
}))
