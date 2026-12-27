import { Button } from '@chakra-ui/react'
import { usePadClickGuard } from '../../../hooks/usePadClickGuard'
import { scoringDisplayFont } from '../../../scoringType'

export interface ScoringFolderTabProps {
  label: string
  active: boolean
  disabled?: boolean
  onClick: () => void
}

export const ScoringFolderTab = ({
  label,
  active,
  disabled = false,
  onClick,
}: ScoringFolderTabProps) => {
  const clickGuard = usePadClickGuard()
  let labelColor = 'whiteAlpha.500'
  if (disabled) {
    labelColor = 'whiteAlpha.400'
  } else if (active) {
    labelColor = 'white'
  }

  return (
    <Button
      type="button"
      variant="plain"
      size="sm"
      h="8"
      minW={0}
      px={3}
      {...scoringDisplayFont}
      fontSize="sm"
      color={labelColor}
      bg={active ? 'whiteAlpha.100' : 'transparent'}
      borderWidth="1px"
      borderColor={active ? 'whiteAlpha.300' : 'whiteAlpha.200'}
      borderRadius="md"
      opacity={active ? 1 : 0.65}
      cursor={disabled ? 'not-allowed' : 'pointer'}
      userSelect="none"
      touchAction="manipulation"
      _hover={{
        bg: disabled ? undefined : 'whiteAlpha.100',
        color: disabled ? 'whiteAlpha.400' : 'white',
        opacity: disabled ? undefined : 1,
      }}
      disabled={disabled}
      onPointerDown={(event) => {
        clickGuard.markPointerDown(event.button)
      }}
      onPointerUp={() => {
        clickGuard.finishPointer()
      }}
      onPointerCancel={() => {
        clickGuard.cancelPointer()
      }}
      onClick={(event) => {
        if (!clickGuard.acceptClick(event.detail)) {
          return
        }

        onClick()
      }}
    >
      {label}
    </Button>
  )
}
