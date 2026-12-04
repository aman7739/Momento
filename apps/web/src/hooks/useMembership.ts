import { useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { EventMemberWithProfile, JoinEventResult } from '../types/database'

export function useMembership() {
  const { user } = useAuth()
  const userId = user?.id
  const [members, setMembers] = useState<EventMemberWithProfile[]>([])
  const [myMemberships, setMyMemberships] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const joinEvent = useCallback(
    async (code: string): Promise<{ result: JoinEventResult | null; error: Error | null }> => {
      setJoining(true)
      setError(null)
      try {
        const { data, error: rpcErr } = await supabase.rpc('join_event', {
          p_code: code
        })

        if (rpcErr) throw rpcErr

        return { result: data as JoinEventResult, error: null }
      } catch (err: any) {
        const message = err.message || 'Failed to join event'
        setError(message)
        return { result: null, error: err }
      } finally {
        setJoining(false)
      }
    },
    []
  )

  const fetchEventMembers = useCallback(async (eventId: string) => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchErr } = await supabase
        .from('event_members')
        .select(`
          *,
          profiles:user_id (
            id,
            display_name,
            avatar_url,
            role,
            created_at
          )
        `)
        .eq('event_id', eventId)
        .order('joined_at', { ascending: false })

      if (fetchErr) throw fetchErr
      setMembers((data as EventMemberWithProfile[]) || [])
      return (data as EventMemberWithProfile[]) || []
    } catch (err: any) {
      setError(err.message || 'Failed to fetch event members')
      return []
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchMyMemberships = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return []
    }
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchErr } = await supabase
        .from('event_members')
        .select(`
          *,
          events:event_id (
            id,
            name,
            event_date,
            status,
            created_at
          )
        `)
        .eq('user_id', userId)
        .order('joined_at', { ascending: false })

      if (fetchErr) throw fetchErr
      setMyMemberships(data || [])
      return data || []
    } catch (err: any) {
      setError(err.message || 'Failed to fetch memberships')
      return []
    } finally {
      setLoading(false)
    }
  }, [userId])

  const approveMember = useCallback(async (memberId: string) => {
    try {
      const { error: rpcErr } = await supabase.rpc('approve_member', {
        p_member_id: memberId
      })
      if (rpcErr) throw rpcErr

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, status: 'active' } : m))
      )
      return { error: null }
    } catch (err: any) {
      return { error: err }
    }
  }, [])

  const rejectMember = useCallback(async (memberId: string) => {
    try {
      const { error: rpcErr } = await supabase.rpc('reject_member', {
        p_member_id: memberId
      })
      if (rpcErr) throw rpcErr

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, status: 'revoked' } : m))
      )
      return { error: null }
    } catch (err: any) {
      return { error: err }
    }
  }, [])

  return {
    members,
    myMemberships,
    loading,
    joining,
    error,
    joinEvent,
    fetchEventMembers,
    fetchMyMemberships,
    approveMember,
    rejectMember
  }
}
