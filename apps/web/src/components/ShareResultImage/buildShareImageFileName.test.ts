import { describe, expect, it } from 'vitest'
import {
  buildShareImageFileName,
  formatShareImageTimestamp,
  slugifyShareImagePart,
} from './buildShareImageFileName'

describe('slugifyShareImagePart', () => {
  it('lowercases and hyphenates labels', () => {
    expect(slugifyShareImagePart("Bob's 27")).toBe('bobs-27')
    expect(slugifyShareImagePart('3-dart average')).toBe('3-dart-average')
    expect(slugifyShareImagePart('Around the Clock · Singles')).toBe('around-the-clock-singles')
  })

  it('strips diacritics', () => {
    expect(slugifyShareImagePart('Café')).toBe('cafe')
  })
})

describe('formatShareImageTimestamp', () => {
  it('formats local yyyyMMdd-HHmmss', () => {
    const at = new Date(2026, 2, 16, 19, 25, 34)

    expect(formatShareImageTimestamp(at)).toBe('20260316-192534')
  })
})

describe('buildShareImageFileName', () => {
  const at = new Date(2026, 2, 16, 19, 25, 34)

  it('builds opendart content timestamp names', () => {
    expect(buildShareImageFileName(['501'], at)).toBe('opendart-501-20260316-192534.png')
    expect(buildShareImageFileName(['3-dart average', '501'], at)).toBe(
      'opendart-3-dart-average-501-20260316-192534.png',
    )
  })

  it('falls back to result when parts are empty', () => {
    expect(buildShareImageFileName([], at)).toBe('opendart-result-20260316-192534.png')
    expect(buildShareImageFileName([null, '  '], at)).toBe('opendart-result-20260316-192534.png')
  })
})
