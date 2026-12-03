import { describe, expect, it } from 'vitest'
import { buildRoundedRectOutlinePath } from './turnTimerOutlinePath'

describe('buildRoundedRectOutlinePath', () => {
  it('returns an empty string when dimensions cannot accommodate the inset', () => {
    expect(buildRoundedRectOutlinePath(0, 100, 16, 1)).toBe('')
    expect(buildRoundedRectOutlinePath(2, 100, 16, 1)).toBe('')
    expect(buildRoundedRectOutlinePath(100, 2, 16, 1)).toBe('')
  })

  it('starts at top-center and traces clockwise with concentric corner radius', () => {
    const path = buildRoundedRectOutlinePath(200, 100, 16, 1)

    expect(path.startsWith('M 100 1 ')).toBe(true)
    expect(path).toContain('L 184 1')
    expect(path).toContain('A 15 15 0 0 1 199 16')
    expect(path).toContain('A 15 15 0 0 1 184 99')
    expect(path).toContain('A 15 15 0 0 1 1 84')
    expect(path).toContain('A 15 15 0 0 1 16 1')
    expect(path.endsWith(' Z')).toBe(true)
  })

  it('clamps the corner radius for narrow panels', () => {
    const path = buildRoundedRectOutlinePath(20, 100, 16, 1)

    expect(path).toContain('A 9 9 0 0 1')
  })
})
