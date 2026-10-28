import { useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { Event, CreateEventResult } from '../types/database'

export function useEvent() {
  const { user } = useAuth()
  const [events, setEvents] = useState<Event[]>([])
  const [currentEvent, setCurrentEvent] = useState<Event | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchMyEvents = useCallback(async () => {
    if (!user) return []
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchErr } = await supabase
        .from('events')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })

      if (fetchErr) throw fetchErr
      setEvents((data as Event[]) || [])
      return (data as Event[]) || []
    } catch (err: any) {
      setError(err.message || 'Failed to fetch events')
      return []
    } finally {
      setLoading(false)
    }
  }, [user])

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

  return {
    events,
    currentEvent,
    loading,
    error,
    fetchMyEvents,
    fetchEvent,
    createEvent
  }
}
