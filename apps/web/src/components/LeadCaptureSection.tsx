import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

const COUNTRY_CODES = [
  { code: 'IN', dial: '+91', label: 'India (+91)' },
  { code: 'US', dial: '+1', label: 'United States (+1)' },
  { code: 'UK', dial: '+44', label: 'United Kingdom (+44)' },
  { code: 'SG', dial: '+65', label: 'Singapore (+65)' },
  { code: 'AE', dial: '+971', label: 'UAE (+971)' }
] as const

export const LeadCaptureSection: React.FC = () => {
  const { user, isPhotographer } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [countryCode, setCountryCode] = useState<string>('IN')
  const [phone, setPhone] = useState('')
  const [shootDate, setShootDate] = useState('')
  const [submittedName, setSubmittedName] = useState<string | null>(null)

  const selectedCountry =
    COUNTRY_CODES.find((c) => c.code === countryCode) ?? COUNTRY_CODES[0]

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !phone.trim()) return
    setSubmittedName(name.trim())
  }

  const handleReset = () => {
    setName('')
    setEmail('')
    setPhone('')
    setShootDate('')
    setSubmittedName(null)
  }

  return (
    <section
      className="px-4 sm:px-6 py-20 border-b border-border bg-bg"
      aria-labelledby="lead-capture-heading"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
        {/* Left Visual: Nested Elevated Inquiry Sheet inside Quiet Backdrop */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl bg-surface-2 border border-border pt-8 sm:pt-10 px-6 sm:px-12 pb-0 overflow-hidden">
            <div className="rounded-t-2xl bg-surface border border-b-0 border-border px-6 sm:px-8 pt-8 pb-6 shadow-sm">
              {submittedName ? (
                <div className="py-12 text-center space-y-4">
                  <div className="w-10 h-10 rounded-full bg-success/15 border border-success/30 text-success flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-medium text-text-primary">
                      Inquiry preview received
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary max-w-xs mx-auto leading-relaxed">
                      Thanks, {submittedName}. A client submission like this arrives ready with {selectedCountry.dial} contact details and event date.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-accent hover:text-accent-hover transition-colors cursor-pointer"
                  >
                    Reset form preview
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="text-center space-y-1.5">
                    <h3 className="text-lg font-medium text-text-primary">
                      Looking for a photographer?
                    </h3>
                    <p className="text-xs sm:text-[13px] text-text-secondary">
                      Fill out the details below and we will get in touch
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label
                        htmlFor="preview-inquiry-name"
                        className="block text-[13px] text-text-primary mb-2"
                      >
                        What is your name? <span className="text-danger">*</span>
                      </label>
                      <input
                        id="preview-inquiry-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your answer"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="preview-inquiry-email"
                        className="block text-[13px] text-text-primary mb-2"
                      >
                        And your email? <span className="text-danger">*</span>
                      </label>
                      <input
                        id="preview-inquiry-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Your answer"
                        className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="preview-inquiry-phone"
                        className="block text-[13px] text-text-primary mb-2"
                      >
                        Can we have your contact number?{' '}
                        <span className="text-danger">*</span>
                      </label>
                      <div className="flex items-center gap-2 border-b border-border focus-within:border-accent pb-2 transition-colors duration-150">
                        <div className="relative flex items-center shrink-0">
                          <select
                            aria-label="Country dialing code"
                            value={countryCode}
                            onChange={(e) => setCountryCode(e.target.value)}
                            className="appearance-none bg-surface-2 border border-border rounded-md pl-2 pr-6 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent cursor-pointer tabular-figures"
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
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
                          id="preview-inquiry-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Your answer"
                          className="w-full bg-transparent border-0 text-sm text-text-primary placeholder:text-text-muted focus:outline-none tabular-figures"
                        />
                      </div>
                    </div>

                    <div className="pt-1">
                      <label
                        htmlFor="preview-inquiry-date"
                        className="block text-[13px] text-text-primary mb-2"
                      >
                        When is your shoot happening?
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          id="preview-inquiry-date"
                          type="text"
                          value={shootDate}
                          onChange={(e) => setShootDate(e.target.value)}
                          placeholder="Month or event date"
                          className="w-full bg-transparent border-0 border-b border-border pb-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors duration-150"
                        />
                        {(name.trim() || email.trim() || phone.trim()) && (
                          <button
                            type="submit"
                            className="shrink-0 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-medium transition-colors duration-150 cursor-pointer"
                          >
                            Preview
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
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
            Turn guest galleries into your next booking. Invite guests discovering their matched photos to share their event date, email, and phone number in seconds.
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
