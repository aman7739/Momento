import { supabase } from './supabase'
import type {
  BookingLeadRecord,
  BookingLeadStatus,
  SubmitBookingLeadParams,
  SubmitBookingLeadResult
} from '../types/database'

export const EVENT_TYPE_OPTIONS = [
  'Wedding / Reception',
  'Engagement / Pre-Wedding',
  'Birthday / Anniversary',
  'Graduation / Convocation',
  'Corporate / Offsite',
  'Festival / Cultural',
  'Sports / Marathon',
  'Other'
] as const

export const PRICE_RANGE_OPTIONS = [
  'Under ₹25,000',
  '₹25,000 – ₹50,000',
  '₹50,000 – ₹1,00,000',
  '₹1,00,000 – ₹2,50,000',
  '₹2,50,000+',
  "Flexible / Let's discuss"
] as const

export const LEAD_COUNTRY_CODES = [
  { code: 'IN', dial: '+91', label: 'India (+91)' },
  { code: 'US', dial: '+1', label: 'United States (+1)' },
  { code: 'UK', dial: '+44', label: 'United Kingdom (+44)' },
  { code: 'SG', dial: '+65', label: 'Singapore (+65)' },
  { code: 'AE', dial: '+971', label: 'UAE (+971)' }
] as const

export function normalizeDigits(value: string): string {
  return value.replace(/[^0-9]/g, '')
}

export function validatePhoneDigits(
  value: string,
  label = 'mobile number'
): { valid: boolean; digits: string; error?: string } {
  const digits = normalizeDigits(value)
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      digits,
      error: `Please enter a valid ${label} (7 to 15 digits).`
    }
  }
  return { valid: true, digits }
}

export async function submitBookingLead(
  params: SubmitBookingLeadParams
): Promise<{ data: SubmitBookingLeadResult | null; error: Error | null }> {
  try {
    const cleanName = params.fullName.trim()
    const cleanEmail = params.email?.trim() || ''
    const phoneCheck = validatePhoneDigits(params.phoneNumber, 'phone number')
    const phoneDigits = phoneCheck.digits
    const waDigits = params.sameAsPhone
      ? phoneDigits
      : normalizeDigits(params.whatsappNumber || '')

    if (cleanName.length < 2) {
      throw new Error('Please enter your name (at least 2 characters).')
    }
    if (cleanEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address or leave email blank.')
    }
    if (!phoneCheck.valid) {
      throw new Error(phoneCheck.error || 'Please enter a valid phone number (7 to 15 digits).')
    }
    if (!params.sameAsPhone && waDigits && (waDigits.length < 7 || waDigits.length > 15)) {
      throw new Error('Please enter a valid WhatsApp number (7 to 15 digits).')
    }
    if (!params.eventLocation.trim()) {
      throw new Error('Please enter the event city or venue.')
    }
    if (!params.eventDateText.trim()) {
      throw new Error('Please enter the event date or month.')
    }
    if (!params.eventType.trim()) {
      throw new Error('Please select the type of event.')
    }
    if (!params.priceRange.trim()) {
      throw new Error('Please select your budget / price range.')
    }

    const { data, error } = await supabase.rpc('submit_booking_lead', {
      p_full_name: cleanName,
      p_phone_country_code: params.phoneCountryCode,
      p_phone_number: phoneDigits,
      p_same_as_phone: params.sameAsPhone,
      p_whatsapp_country_code: params.sameAsPhone
        ? params.phoneCountryCode
        : params.whatsappCountryCode || params.phoneCountryCode,
      p_whatsapp_number: params.sameAsPhone ? phoneDigits : waDigits || phoneDigits,
      p_email: cleanEmail || null,
      p_event_location: params.eventLocation.trim(),
      p_event_date_text: params.eventDateText.trim(),
      p_event_type: params.eventType.trim(),
      p_price_range: params.priceRange.trim()
    })

    if (error) throw error

    return {
      data: data as SubmitBookingLeadResult,
      error: null
    }
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Failed to submit booking inquiry.'
    return { data: null, error: new Error(message) }
  }
}

export async function checkIsLeadAdmin(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('studio_lead_admins')
      .select('user_id')
      .limit(1)
    if (error || !Array.isArray(data)) return false
    return data.length > 0
  } catch {
    return false
  }
}

export async function fetchBookingLeads(): Promise<{
  leads: BookingLeadRecord[]
  error: Error | null
}> {
  try {
    const { data, error } = await supabase
      .from('booking_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) throw error
    return {
      leads: (data as BookingLeadRecord[]) || [],
      error: null
    }
  } catch (err: unknown) {
    return {
      leads: [],
      error: err instanceof Error ? err : new Error('Failed to load inquiries.')
    }
  }
}

export async function updateBookingLeadStatus(
  leadId: string,
  status: BookingLeadStatus
): Promise<{ success: boolean; error: Error | null }> {
  try {
    const { error } = await supabase
      .from('booking_leads')
      .update({ status })
      .eq('id', leadId)

    if (error) throw error
    return { success: true, error: null }
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err : new Error('Failed to update status.')
    }
  }
}

export function buildWhatsAppLeadUrl(lead: {
  full_name: string
  whatsapp_country_code?: string | null
  whatsapp_number?: string | null
  phone_country_code: string
  phone_number: string
  event_type: string
  event_date_text: string
  event_location: string
  price_range: string
}): string {
  const cc = normalizeDigits(lead.whatsapp_country_code || lead.phone_country_code || '+91')
  const num = normalizeDigits(lead.whatsapp_number || lead.phone_number)
  const text = `Hi ${lead.full_name}, thank you for contacting Momento about your ${lead.event_type} in ${lead.event_location} (${lead.event_date_text}, budget ${lead.price_range}). How can we help with your shoot details?`
  return `https://wa.me/${cc}${num}?text=${encodeURIComponent(text)}`
}
