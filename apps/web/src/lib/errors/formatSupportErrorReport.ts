import { SUPPORT_EMAIL } from './supportContact'
import { toError } from './toError'

export interface SupportErrorReportInput {
  error: unknown
  pathname?: string
  href?: string
  now?: Date
}

export const formatSupportErrorReport = (input: SupportErrorReportInput): string => {
  const error = toError(input.error)
  const now = input.now ?? new Date()
  const pathname =
    input.pathname ?? (typeof window !== 'undefined' ? window.location.pathname : undefined)
  const href = input.href ?? (typeof window !== 'undefined' ? window.location.href : undefined)

  const lines = [
    'Open Dart error report',
    `Time: ${now.toISOString()}`,
    pathname !== undefined ? `Path: ${pathname}` : null,
    href !== undefined ? `URL: ${href}` : null,
    `Name: ${error.name}`,
    `Message: ${error.message}`,
    error.stack !== undefined && error.stack.length > 0 ? `Stack:\n${error.stack}` : null,
    '',
    `Please email this report to ${SUPPORT_EMAIL}.`,
  ]

  return lines.filter((line): line is string => line !== null).join('\n')
}

export const buildSupportMailtoHref = (report: string): string => {
  const subject = encodeURIComponent('Open Dart error report')
  const body = encodeURIComponent(report.slice(0, 1800))
  return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`
}
