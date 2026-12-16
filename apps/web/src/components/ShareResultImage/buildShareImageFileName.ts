const pad2 = (value: number): string => String(value).padStart(2, '0')

/** Local `yyyyMMdd-HHmmss` stamp for download names. */
export const formatShareImageTimestamp = (at: Date = new Date()): string => {
  const year = at.getFullYear()
  const month = pad2(at.getMonth() + 1)
  const day = pad2(at.getDate())
  const hours = pad2(at.getHours())
  const minutes = pad2(at.getMinutes())
  const seconds = pad2(at.getSeconds())

  return `${year}${month}${day}-${hours}${minutes}${seconds}`
}

/** Lowercase slug safe for download filenames. */
export const slugifyShareImagePart = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/['’]/gu, '')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')

/**
 * Build `opendart-{content}-{yyyyMMdd-HHmmss}.png` from human labels
 * (mode, metric, scope, …). Empty parts fall back to `result`.
 */
export const buildShareImageFileName = (
  parts: (string | null | undefined)[],
  at: Date = new Date(),
): string => {
  const slug =
    parts
      .map((part) => (part === null || part === undefined ? '' : slugifyShareImagePart(part)))
      .filter((part) => part.length > 0)
      .join('-') || 'result'

  return `opendart-${slug}-${formatShareImageTimestamp(at)}.png`
}
