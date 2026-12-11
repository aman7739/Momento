import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { Navbar } from './components/Navbar'
import { AuthGuard } from './components/AuthGuard'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { Signup } from './pages/Signup'
import { ResetPassword } from './pages/ResetPassword'
import { EventList } from './pages/EventList'
import { CreateEvent } from './pages/CreateEvent'
import { EventDetail } from './pages/EventDetail'
import { Upload } from './pages/Upload'
import { ReviewQueue } from './pages/ReviewQueue'
import { JoinEvent } from './pages/JoinEvent'
import { Enroll } from './pages/Enroll'
import { MyPhotos } from './pages/MyPhotos'

export default function App() {
  const initializeAuth = useAuthStore((s) => s.initialize)

  useEffect(() => {
    let cleanup: (() => void) | undefined
    initializeAuth().then((unsub) => {
      cleanup = unsub
    })
    return () => {
      if (cleanup) cleanup()
    }
  }, [initializeAuth])

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-bg text-text-primary">
        <Navbar />
        <main className="flex-1">
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Photographer Protected Routes */}
            <Route
              path="/events"
              element={
                <AuthGuard requiredRole="photographer">
                  <EventList />
                </AuthGuard>
              }
            />
            <Route
              path="/events/create"
              element={
                <AuthGuard requiredRole="photographer">
                  <CreateEvent />
                </AuthGuard>
              }
            />
            <Route
              path="/events/:id"
              element={
                <AuthGuard requiredRole="photographer">
                  <EventDetail />
                </AuthGuard>
              }
            />
            <Route
              path="/events/:id/upload"
              element={
                <AuthGuard requiredRole="photographer">
                  <Upload />
                </AuthGuard>
              }
            />
            <Route
              path="/events/:id/review"
              element={
                <AuthGuard requiredRole="photographer">
                  <ReviewQueue />
                </AuthGuard>
              }
            />

            {/* Guest Protected Routes */}
            <Route
              path="/join"
              element={
                <AuthGuard requiredRole="guest">
                  <JoinEvent />
                </AuthGuard>
              }
            />
            <Route
              path="/enroll"
              element={
                <AuthGuard requiredRole="guest">
                  <Enroll />
                </AuthGuard>
              }
            />
            <Route
              path="/my-photos"
              element={
                <AuthGuard requiredRole="guest">
                  <MyPhotos />
                </AuthGuard>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
