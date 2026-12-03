import { Grid } from '@chakra-ui/react'
import { formatDart } from '@open-dart/game/formatDart'
import { getVisitDartSlots } from '@open-dart/game/checkout/checkoutSuggestions'
import type { VisitDartSlotView } from '@open-dart/game/checkout/checkoutSuggestions'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { CheckoutRules } from '@open-dart/game/types/checkout'
import { VisitDartSlotCard } from './VisitDartSlotCard'

export interface VisitDartSlotsProps {
  pendingDarts: DartThrow[]
  config?: CheckoutRules | null
  scoreBeforeVisit?: number
  /** Compact chrome for in-score-card layout. */
  compact?: boolean
  /** When false, empty slots stay blank (no checkout suggestions). */
  suggestCheckout?: boolean
}

const SLOT_KEYS = ['first', 'second', 'third'] as const

const getSimpleVisitDartSlots = (pendingDarts: DartThrow[]): VisitDartSlotView[] =>
  SLOT_KEYS.map((_, index) => {
    const thrown = pendingDarts[index]

    if (thrown !== undefined) {
      return {
        kind: 'thrown',
        label: formatDart(thrown),
      }
    }

    return { kind: 'empty', label: null }
  })

const toSlotVariant = (kind: VisitDartSlotView['kind']) => {
  if (kind === 'thrown') {
    return 'thrown' as const
  }

  if (kind === 'suggested') {
    return 'empty' as const
  }

  return 'empty' as const
}

export const VisitDartSlots = ({
  pendingDarts,
  config = null,
  scoreBeforeVisit = 0,
  compact = false,
  suggestCheckout = true,
}: VisitDartSlotsProps) => {
  const slots =
    config === null || !suggestCheckout
      ? getSimpleVisitDartSlots(pendingDarts)
      : getVisitDartSlots(scoreBeforeVisit, pendingDarts, config)

  return (
    <Grid templateColumns="repeat(3, 1fr)" gap={compact ? 1.5 : 3}>
      {slots.map((slot, index) => (
        <VisitDartSlotCard
          key={SLOT_KEYS[index]}
          label={slot.label}
          variant={toSlotVariant(slot.kind)}
          size={compact ? 'compact' : 'default'}
          showArrow={!compact}
        />
      ))}
    </Grid>
  )
}
