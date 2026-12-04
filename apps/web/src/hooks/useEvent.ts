import { useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { getEventPhotoStats } from '../lib/upload'
import {
  closeEvent as apiCloseEvent,
  reopenEvent as apiReopenEvent,
  archiveEvent as apiArchiveEvent
} from '../lib/events'
import { useAuth } from './useAuth'
import type { Event, CreateEventResult, PhotoStats } from '../types/database'

const DEV_SAMPLE_EVENTS: Event[] = [
  {
    id: '018f4a21-7291-7f89-8d5a-001a4e112233',
    name: 'Aarav & Maya Wedding Gala',
    owner_id: '00000000-0000-0000-0000-000000000001',
    event_date: '2026-11-15T18:00:00Z',
    status: 'active',
    code_expires_at: '2026-12-15T18:00:00Z',
    expires_at: '2027-01-15T18:00:00Z',
    created_at: '2026-10-25T10:00:00Z'
  },
  {
    id: '018f4a22-8392-7f89-9e6b-002b5f223344',
    name: 'Vertex AI Developer Summit 2026',
    owner_id: '00000000-0000-0000-0000-000000000001',
    event_date: '2026-10-20T09:00:00Z',
    status: 'active',
    code_expires_at: '2026-11-20T09:00:00Z',
    expires_at: '2026-12-20T09:00:00Z',
    created_at: '2026-10-18T08:30:00Z'
  },
  {
    id: '018f4a23-94a3-7f89-af7c-003c6a334455',
    name: 'Autumn Chamber Music Soirée',
    owner_id: '00000000-0000-0000-0000-000000000001',
    event_date: '2026-09-30T19:30:00Z',
    status: 'closed',
    code_expires_at: '2026-10-30T19:30:00Z',
    expires_at: '2026-11-30T19:30:00Z',
    created_at: '2026-09-28T14:00:00Z'
  }
]

export function useEvent() {
  const { user } = useAuth()
  const userId = user?.id
  const [events, setEvents] = useState<Event[]>([])
  const [currentEvent, setCurrentEvent] = useState<Event | null>(null)
  const [photoStats, setPhotoStats] = useState<PhotoStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchMyEvents = useCallback(async () => {
    if (!userId) return []
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchErr } = await supabase
        .from('events')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false })

      if (fetchErr) throw fetchErr
      setEvents((data as Event[]) || [])
      return (data as Event[]) || []
    } catch (err: any) {
      if (import.meta.env.DEV) {
        setEvents(DEV_SAMPLE_EVENTS)
        return DEV_SAMPLE_EVENTS
      }
      setError(err.message || 'Failed to fetch events')
      return []
    } finally {
      setLoading(false)
    }
  }, [userId])

  const fetchEvent = useCallback(async (eventId: string) => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchErr } = await supabase
        .from('events')
        .select('*')
        .eq('id', eventId)
        .single()

      if (fetchErr) throw fetchErr
      setCurrentEvent(data as Event)
      return data as Event
    } catch (err: any) {
      setError(err.message || 'Failed to fetch event')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  const createEvent = useCallback(
    async (name: string, eventDate?: string): Promise<{ event: CreateEventResult | null; error: Error | null }> => {
      setLoading(true)
      setError(null)
      try {
        const { data, error: rpcErr } = await supabase.rpc('create_event', {
          p_name: name,
          p_event_date: eventDate || null
        })

        if (rpcErr) throw rpcErr

        // create_event returns an array with one row
        const created = Array.isArray(data) ? data[0] : data
        if (!created) {
          throw new Error('No event returned from create_event RPC')
        }

        return { event: created as CreateEventResult, error: null }
      } catch (err: any) {
        setError(err.message || 'Failed to create event')
        return { event: null, error: err }
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const fetchPhotoStats = useCallback(async (eventId: string) => {
    const { stats, error: statsErr } = await getEventPhotoStats(eventId)
    if (!statsErr && stats) {
      setPhotoStats(stats)
      return stats
    }
    return null
  }, [])

  const closeEvent = useCallback(async (eventId: string): Promise<boolean> => {
    setLoading(true)
    setError(null)
    const { data, error: closeErr } = await apiCloseEvent(eventId)
    setLoading(false)
    if (closeErr || !data?.success) {
      setError(closeErr?.message || 'Failed to close event')
      return false
    }
    setCurrentEvent(prev => (prev && prev.id === eventId ? { ...prev, status: 'closed' } : prev))
    setEvents(prev => prev.map(ev => (ev.id === eventId ? { ...ev, status: 'closed' } : ev)))
    return true
  }, [])

  const reopenEvent = useCallback(async (eventId: string): Promise<boolean> => {
    setLoading(true)
    setError(null)
    const { data, error: reopenErr } = await apiReopenEvent(eventId)
    setLoading(false)
    if (reopenErr || !data?.success) {
      setError(reopenErr?.message || 'Failed to reopen event')
      return false
    }
    setCurrentEvent(prev => (prev && prev.id === eventId ? { ...prev, status: 'active' } : prev))
    setEvents(prev => prev.map(ev => (ev.id === eventId ? { ...ev, status: 'active' } : ev)))
    return true
  }, [])

  const archiveEvent = useCallback(async (eventId: string): Promise<boolean> => {
    setLoading(true)
    setError(null)
    const { data, error: archiveErr } = await apiArchiveEvent(eventId)
    setLoading(false)
    if (archiveErr || !data?.success) {
      setError(archiveErr?.message || 'Failed to archive event')
      return false
    }
    setCurrentEvent(prev => (prev && prev.id === eventId ? { ...prev, status: 'archived' } : prev))
    setEvents(prev => prev.map(ev => (ev.id === eventId ? { ...ev, status: 'archived' } : ev)))
    return true
  }, [])

  return {
    events,
    currentEvent,
    photoStats,
    loading,
    error,
    fetchMyEvents,
    fetchEvent,
    createEvent,
    fetchPhotoStats,
    closeEvent,
    reopenEvent,
    archiveEvent
  }
}

