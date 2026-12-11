import { useAuthStore } from '../store/authStore'

export function useAuth() {
  const user = useAuthStore((s) => s.user)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const loading = useAuthStore((s) => s.loading)
  const error = useAuthStore((s) => s.error)
  const signIn = useAuthStore((s) => s.signIn)
  const signUp = useAuthStore((s) => s.signUp)
  const signOut = useAuthStore((s) => s.signOut)
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset)
  const updatePassword = useAuthStore((s) => s.updatePassword)
  const clearError = useAuthStore((s) => s.clearError)

  return {
    user,
    session,
    profile,
    loading,
    error,
    isAuthenticated: !!user,
    isPhotographer: profile?.role === 'photographer',
    isGuest: profile?.role === 'guest',
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    clearError
  }
}
