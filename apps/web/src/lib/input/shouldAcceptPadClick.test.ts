import { describe, expect, it } from 'vitest'
import { shouldAcceptPadClick } from './shouldAcceptPadClick'

describe('shouldAcceptPadClick', () => {
  it('accepts keyboard and assistive clicks', () => {
    expect(shouldAcceptPadClick(0, false)).toBe(true)
    expect(shouldAcceptPadClick(0, true)).toBe(true)
  })

  it('accepts a click that started with pointer down on the control', () => {
    expect(shouldAcceptPadClick(1, true)).toBe(true)
  })

  it('rejects a leftover click with no pointer down on the control', () => {
    expect(shouldAcceptPadClick(1, false)).toBe(false)
  })
})
