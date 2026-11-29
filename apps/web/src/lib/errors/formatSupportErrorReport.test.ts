import { describe, expect, it } from 'vitest'
import { buildSupportMailtoHref, formatSupportErrorReport } from './formatSupportErrorReport'
import { SUPPORT_EMAIL } from './supportContact'

describe('formatSupportErrorReport', () => {
  it('includes contact email and error details', () => {
    const error = new Error('stats parse failed')
    error.name = 'ProfileApiError'
    error.stack = 'ProfileApiError: stats parse failed\n    at fetch'

    const report = formatSupportErrorReport({
      error,
      pathname: '/players/abc',
      href: 'https://opendart.app/players/abc',
      now: new Date('2026-11-29T12:00:00.000Z'),
    })

    expect(report).toContain('Open Dart error report')
    expect(report).toContain('Path: /players/abc')
    expect(report).toContain('Name: ProfileApiError')
    expect(report).toContain('Message: stats parse failed')
    expect(report).toContain(SUPPORT_EMAIL)
  })
})

describe('buildSupportMailtoHref', () => {
  it('points at the support inbox', () => {
    const href = buildSupportMailtoHref('details')
    expect(href.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true)
    expect(href).toContain('subject=')
    expect(href).toContain('body=')
  })
})
