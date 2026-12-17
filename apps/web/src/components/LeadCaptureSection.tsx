import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, ChevronDown, Loader2, MessageSquare } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  EVENT_TYPE_OPTIONS,
  LEAD_COUNTRY_CODES,
  PRICE_RANGE_OPTIONS,
  submitBookingLead
} from '../lib/leads'

export const LeadCaptureSection: React.FC = () => {
  const { user, isPhotographer } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [countryCode, setCountryCode] = useState<string>('+91')
  const [phone, setPhone] = useState('')
  const [sameAsPhone, setSameAsPhone] = useState(true)
  const [whatsappCountryCode, setWhatsappCountryCode] = useState<string>('+91')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [eventDateText, setEventDateText] = useState('')
  const [eventType, setEventType] = useState<string>(EVENT_TYPE_OPTIONS[0])
  const [priceRange, setPriceRange] = useState<string>(PRICE_RANGE_OPTIONS[1])

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedRecord, setSubmittedRecord] = useState<{
    name: string
    whatsappDisplay: string
    eventType: string
    eventDateText: string
    eventLocation: string
    priceRange: string
  } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    setSubmitting(true)

    const { error } = await submitBookingLead({
      fullName: name,
      email: email.trim() || undefined,
      phoneCountryCode: countryCode,
      phoneNumber: phone,
      sameAsPhone,
      whatsappCountryCode: sameAsPhone ? countryCode : whatsappCountryCode,
      whatsappNumber: sameAsPhone ? phone : whatsappNumber,
      eventLocation,
      eventDateText,
      eventType,
      priceRange
    })

    setSubmitting(false)

    if (error) {
      setSubmitError(error.message)
      return
    }

    const displayCc = sameAsPhone ? countryCode : whatsappCountryCode
    const displayNum = (sameAsPhone ? phone : whatsappNumber || phone).trim()
    setSubmittedRecord({
      name: name.trim(),
      whatsappDisplay: `${displayCc} ${displayNum}`,
      eventType,
      eventDateText: eventDateText.trim(),
      eventLocation: eventLocation.trim(),
      priceRange
    })
  }

  const handleReset = () => {
    setName('')
    setEmail('')
    setPhone('')
    setSameAsPhone(true)
    setWhatsappNumber('')
    setEventLocation('')
    setEventDateText('')
    setEventType(EVENT_TYPE_OPTIONS[0])
    setPriceRange(PRICE_RANGE_OPTIONS[1])
    setSubmitError(null)
    setSubmittedRecord(null)
  }

  return (
    <section
      className="px-4 sm:px-6 py-20 border-b border-border bg-bg"
      aria-labelledby="lead-capture-heading"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        {/* Left Visual: Nested Elevated Active Inquiry Card */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl bg-surface-2 border border-border p-5 sm:p-8">
            <div className="rounded-2xl bg-surface border border-border p-6 sm:p-8 shadow-sm">
              {submittedRecord ? (
                <div className="py-10 text-center space-y-5">
                  <div className="w-11 h-11 rounded-full bg-success/15 border border-success/30 text-success flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-lg font-medium text-text-primary">
                      Inquiry submitted
                    </h3>
                    <p className="text-sm text-text-secondary max-w-sm mx-auto leading-relaxed">
                      Thank you, <span className="text-text-primary font-medium">{submittedRecord.name}</span>. Our team has received your {submittedRecord.eventType} inquiry and will share packages on WhatsApp (<span className="font-mono text-text-primary">{submittedRecord.whatsappDisplay}</span>).
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-2 border border-border p-4 text-left text-xs space-y-1.5 max-w-sm mx-auto">
                    <div className="flex justify-between gap-2">
                      <span className="text-text-muted">Event</span>
                      <span className="text-text-primary font-medium text-right">{submittedRecord.eventType}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-text-muted">Date</span>
                      <span className="text-text-primary font-mono text-right">{submittedRecord.eventDateText}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-text-muted">Location</span>
                      <span className="text-text-primary text-right">{submittedRecord.eventLocation}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-text-muted">Price range</span>
                      <span className="text-accent font-mono text-right">{submittedRecord.priceRange}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-accent hover:text-accent-hover transition-colors cursor-pointer"
                  >
                    Submit another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                  <div className="text-center space-y-1.5 pb-1">
                    <h3 className="text-lg font-medium text-text-primary">
                      Looking for a photographer?
                    </h3>
                    <p className="text-xs sm:text-[13px] text-text-secondary">
                      Share your event details below and receive pricing on WhatsApp
                    </p>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="inquiry-name"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Your name <span className="text-danger">*</span>
                      </label>
                      <input
                        id="inquiry-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={submitting}
                        placeholder="Full name"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="inquiry-email"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Email <span className="text-xs text-text-muted">(optional)</span>
                      </label>
                      <input
                        id="inquiry-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={submitting}
                        placeholder="Leave blank if unused"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-phone"
                      className="block text-[13px] text-text-primary mb-1.5"
                    >
                      Contact phone number <span className="text-danger">*</span>
                    </label>
                    <div className="flex items-center gap-2 border-b border-border focus-within:border-accent pb-2 transition-colors duration-150">
                      <div className="relative flex items-center shrink-0">
                        <select
                          aria-label="Phone country code"
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          disabled={submitting}
                          className="appearance-none bg-surface-2 border border-border rounded-md pl-2 pr-6 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent cursor-pointer tabular-figures"
                        >
                          {LEAD_COUNTRY_CODES.map((c) => (
                            <option key={c.code} value={c.dial}>
                              {c.code} {c.dial}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-3 h-3 text-text-muted pointer-events-none absolute right-1.5"
                          strokeWidth={1.5}
                        />
                      </div>
                      <input
                        id="inquiry-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        disabled={submitting}
                        placeholder="10-digit mobile number"
                        className="w-full bg-transparent border-0 text-sm text-text-primary placeholder:text-text-muted focus:outline-none tabular-figures"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label
                      htmlFor="inquiry-same-whatsapp"
                      className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none"
                    >
                      <input
                        id="inquiry-same-whatsapp"
                        type="checkbox"
                        checked={sameAsPhone}
                        onChange={(e) => setSameAsPhone(e.target.checked)}
                        disabled={submitting}
                        className="w-4 h-4 rounded border-border accent-accent"
                      />
                      <MessageSquare className="w-3.5 h-3.5 text-success shrink-0" strokeWidth={1.5} />
                      <span>WhatsApp number for event details is the same as phone</span>
                    </label>

                    {!sameAsPhone && (
                      <div>
                        <label
                          htmlFor="inquiry-whatsapp"
                          className="block text-[13px] text-text-primary mb-1.5"
                        >
                          WhatsApp number (for details) <span className="text-danger">*</span>
                        </label>
                        <div className="flex items-center gap-2 border-b border-border focus-within:border-accent pb-2 transition-colors duration-150">
                          <div className="relative flex items-center shrink-0">
                            <select
                              aria-label="WhatsApp country code"
                              value={whatsappCountryCode}
                              onChange={(e) => setWhatsappCountryCode(e.target.value)}
                              disabled={submitting}
                              className="appearance-none bg-surface-2 border border-border rounded-md pl-2 pr-6 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent cursor-pointer tabular-figures"
                            >
                              {LEAD_COUNTRY_CODES.map((c) => (
                                <option key={c.code} value={c.dial}>
                                  {c.code} {c.dial}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className="w-3 h-3 text-text-muted pointer-events-none absolute right-1.5"
                              strokeWidth={1.5}
                            />
                          </div>
                          <input
                            id="inquiry-whatsapp"
                            type="tel"
                            required={!sameAsPhone}
                            value={whatsappNumber}
                            onChange={(e) => setWhatsappNumber(e.target.value)}
                            disabled={submitting}
                            placeholder="WhatsApp number"
                            className="w-full bg-transparent border-0 text-sm text-text-primary placeholder:text-text-muted focus:outline-none tabular-figures"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="inquiry-location"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Event location <span className="text-danger">*</span>
                      </label>
                      <input
                        id="inquiry-location"
                        type="text"
                        required
                        value={eventLocation}
                        onChange={(e) => setEventLocation(e.target.value)}
                        disabled={submitting}
                        placeholder="City or venue"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="inquiry-date"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Date of event <span className="text-danger">*</span>
                      </label>
                      <input
                        id="inquiry-date"
                        type="text"
                        required
                        value={eventDateText}
                        onChange={(e) => setEventDateText(e.target.value)}
                        disabled={submitting}
                        placeholder="e.g. 18 Feb 2027"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="inquiry-type"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Type of event <span className="text-danger">*</span>
                      </label>
                      <div className="relative">
                        <select
                          id="inquiry-type"
                          value={eventType}
                          onChange={(e) => setEventType(e.target.value)}
                          disabled={submitting}
                          className="w-full appearance-none bg-transparent border-0 border-b border-border pb-2 pr-6 text-sm text-text-primary focus:outline-none focus:border-accent cursor-pointer transition-colors duration-150"
                        >
                          {EVENT_TYPE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} className="bg-surface text-text-primary">
                              {opt}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-0 top-1"
                          strokeWidth={1.5}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="inquiry-budget"
                        className="block text-[13px] text-text-primary mb-1.5"
                      >
                        Price range <span className="text-danger">*</span>
                      </label>
                      <div className="relative">
                        <select
                          id="inquiry-budget"
                          value={priceRange}
                          onChange={(e) => setPriceRange(e.target.value)}
                          disabled={submitting}
                          className="w-full appearance-none bg-transparent border-0 border-b border-border pb-2 pr-6 text-sm text-text-primary focus:outline-none focus:border-accent cursor-pointer transition-colors duration-150"
                        >
                          {PRICE_RANGE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} className="bg-surface text-text-primary">
                              {opt}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-0 top-1"
                          strokeWidth={1.5}
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-text-muted leading-relaxed">
                    Your inquiry is shared with registered photographers on Momento so they can reach out with packages on WhatsApp.
                  </p>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium transition-colors duration-150 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                        Sending inquiry...
                      </>
                    ) : (
                      <>
                        Send booking inquiry
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Right Editorial Copy */}
        <div className="lg:col-span-6 lg:pl-4">
          <p className="text-xs font-mono text-text-muted mb-3">
            Client inquiries
          </p>
          <h2
            id="lead-capture-heading"
            className="font-serif font-normal text-3xl sm:text-4xl tracking-[-0.02em] text-text-primary text-balance mb-4"
          >
            Capture interest with forms
          </h2>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-md text-pretty mb-6">
            Let anyone planning a wedding, convocation, or local celebration share their phone, WhatsApp number, location, date, and budget directly—with email completely optional—so registered photographers on Momento can send packages fast.
          </p>
          <Link
            to={user ? (isPhotographer ? '/events' : '/join') : '/signup?role=photographer'}
            className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:text-accent-hover transition-colors duration-150"
          >
            {user ? 'Open studio workspace' : 'Start hosting private galleries'}
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </section>
  )
}
