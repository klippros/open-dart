import { Switch } from '@chakra-ui/react'
import { useProfileTrailingEdge } from '../ProfileStatCards/profileTrailingEdge'

export interface FinishedFilterSwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

/** Checkout filter; the switch control sits on the outer screen edge. */
export const FinishedFilterSwitch = ({ checked, onCheckedChange }: FinishedFilterSwitchProps) => {
  const trailingEdge = useProfileTrailingEdge()
  // Right edge: Finished [switch]. Left edge: [switch] Finished.
  const flexDirection = trailingEdge === 'start' ? 'row-reverse' : 'row'

  return (
    <Switch.Root
      size="sm"
      checked={checked}
      colorPalette="orange"
      display="flex"
      alignItems="center"
      flexShrink={0}
      flexDirection={flexDirection}
      gap={3}
      onCheckedChange={(details) => {
        onCheckedChange(details.checked)
      }}
    >
      <Switch.Label fontSize="sm" color="whiteAlpha.800" fontWeight="normal">
        Finished
      </Switch.Label>
      <Switch.HiddenInput />
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
    </Switch.Root>
  )
}
