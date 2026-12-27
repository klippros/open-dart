import { describe, expect, it } from 'vitest'
import { formatDoubleCheckout, formatMatchCheckout } from './formatAnalytics'

describe('formatDoubleCheckout', () => {
  it('shows the attempt fraction when there are no checkout attempts', () => {
    expect(formatDoubleCheckout({ successes: 0, attempts: 0 })).toBe('— (0/0)')
  })

  it('treats zero successes with attempts as 0%', () => {
    expect(formatDoubleCheckout({ successes: 0, attempts: 1 })).toBe('0% (0/1)')
  })

  it('rounds checkout percentage to the nearest whole percent', () => {
    expect(formatDoubleCheckout({ successes: 1, attempts: 3 })).toBe('33% (1/3)')
    expect(formatDoubleCheckout({ successes: 2, attempts: 3 })).toBe('67% (2/3)')
  })
})

describe('formatMatchCheckout', () => {
  it('keeps a dash when double checkout tracking is unavailable', () => {
    expect(
      formatMatchCheckout({
        doubleCheckout: { successes: 0, attempts: 0 },
        doubleCheckoutUnavailable: true,
      }),
    ).toBe('—')
  })

  it('shows attempt counts when tracking is available', () => {
    expect(
      formatMatchCheckout({
        doubleCheckout: { successes: 0, attempts: 0 },
        doubleCheckoutUnavailable: false,
      }),
    ).toBe('— (0/0)')
  })
})
