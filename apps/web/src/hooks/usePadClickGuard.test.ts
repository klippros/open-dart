/** @vitest-environment happy-dom */
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { usePadClickGuard } from './usePadClickGuard'

const GuardedPad = ({ onScore }: { onScore: () => void }) => {
  const clickGuard = usePadClickGuard()
  const [presses, setPresses] = useState(0)

  return createElement(
    'button',
    {
      type: 'button',
      onPointerDown: (event: PointerEvent) => {
        clickGuard.markPointerDown(event.button)
      },
      onPointerUp: () => {
        clickGuard.finishPointer()
      },
      onPointerCancel: () => {
        clickGuard.cancelPointer()
      },
      onClick: (event: MouseEvent) => {
        if (!clickGuard.acceptClick(event.detail)) {
          return
        }

        setPresses((count) => count + 1)
        onScore()
      },
    },
    String(presses),
  )
}

const renderPad = () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let scores = 0

  act(() => {
    root.render(
      createElement(GuardedPad, {
        onScore: () => {
          scores += 1
        },
      }),
    )
  })

  const button = container.querySelector('button')
  if (button === null) {
    throw new Error('Expected guarded pad button')
  }

  return {
    button,
    scores: () => scores,
    unmount: () => {
      act(() => {
        root.unmount()
      })
      container.remove()
    },
  }
}

const pointer = (type: string, button = 0) =>
  new PointerEvent(type, { bubbles: true, button, pointerId: 1 })

describe('usePadClickGuard', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('accepts a click that started with pointer down on the control', () => {
    const pad = renderPad()

    act(() => {
      pad.button.dispatchEvent(pointer('pointerdown'))
      pad.button.dispatchEvent(pointer('pointerup'))
      pad.button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    expect(pad.scores()).toBe(1)
    pad.unmount()
  })

  it('accepts a click that arrives after pointer up', async () => {
    const pad = renderPad()

    act(() => {
      pad.button.dispatchEvent(pointer('pointerdown'))
      pad.button.dispatchEvent(pointer('pointerup'))
    })

    await act(async () => {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 0)
      })
    })

    act(() => {
      pad.button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    expect(pad.scores()).toBe(1)
    pad.unmount()
  })

  it('ignores a leftover click with no pointer down on the control', () => {
    const pad = renderPad()

    act(() => {
      pad.button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    expect(pad.scores()).toBe(0)
    pad.unmount()
  })

  it('accepts keyboard and assistive clicks', () => {
    const pad = renderPad()

    act(() => {
      pad.button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    })

    expect(pad.scores()).toBe(1)
    pad.unmount()
  })

  it('does not keep a finished gesture armed after a new pointer down', () => {
    const pad = renderPad()

    act(() => {
      pad.button.dispatchEvent(pointer('pointerdown'))
      window.dispatchEvent(pointer('pointerup'))
      window.dispatchEvent(pointer('pointerdown'))
      pad.button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    expect(pad.scores()).toBe(0)
    pad.unmount()
  })
})
