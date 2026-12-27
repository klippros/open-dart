import { useCallback, useEffect, useRef, useState } from 'react'
import { Grid, Input, Stack } from '@chakra-ui/react'
import { usePadClickGuard } from '../../../hooks/usePadClickGuard'
import { undoButtonHeight } from '../../../layout'
import { scorePadTypeProps, scoringActionTypeProps } from '../../../scoringType'
import { PressScaleButton } from '../../PressScaleButton/PressScaleButton'
import {
  appendVisitScoreDigit,
  backspaceVisitScoreInput,
  parseVisitScoreInput,
} from './visitScoreInput'

export interface VisitScorePickerProps {
  onSubmit: (score: number) => void
  onUndo: () => void
  inputDisabled?: boolean
  undoDisabled?: boolean
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'enter'] as const

type PadKey = (typeof PAD_KEYS)[number]

const padKeyLabel = (key: PadKey): string => {
  if (key === 'clear') {
    return 'Clear'
  }

  if (key === 'enter') {
    return 'Enter'
  }

  return key
}

const outlinePadKeyProps = (color: 'red' | 'green') => ({
  borderColor: `${color}.400`,
  color: `${color}.200`,
  _hover: {
    borderColor: `${color}.300`,
    bg: 'transparent',
    _disabled: { borderColor: `${color}.400`, bg: 'transparent', transform: 'scale(1)' },
  },
  _active: { bg: 'transparent' },
})

const padKeyProps = (key: PadKey) => {
  if (key === 'clear') {
    return outlinePadKeyProps('red')
  }

  if (key === 'enter') {
    return outlinePadKeyProps('green')
  }

  return {}
}

export const VisitScorePicker = ({
  onSubmit,
  onUndo,
  inputDisabled = false,
  undoDisabled = inputDisabled,
}: VisitScorePickerProps) => {
  const [value, setValue] = useState('')
  const valueRef = useRef(value)
  valueRef.current = value
  const { markPointerDown, acceptClick } = usePadClickGuard()

  const submitCurrentValue = useCallback(() => {
    if (inputDisabled) {
      return
    }

    const score = parseVisitScoreInput(valueRef.current)

    if (score === null) {
      return
    }

    setValue('')
    onSubmit(score)
  }, [inputDisabled, onSubmit])

  useEffect(() => {
    if (inputDisabled) {
      return undefined
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault()
        setValue((current) => appendVisitScoreDigit(current, event.key))
        return
      }

      if (event.key === 'Backspace') {
        event.preventDefault()
        setValue((current) => backspaceVisitScoreInput(current))
        return
      }

      if (event.key === 'Enter') {
        event.preventDefault()
        submitCurrentValue()
        return
      }

      if (event.key === 'Escape') {
        event.preventDefault()
        setValue('')
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [inputDisabled, submitCurrentValue])

  const canSubmit = parseVisitScoreInput(value) !== null && !inputDisabled

  const onPadKey = (key: PadKey) => {
    if (key === 'clear') {
      setValue('')
      return
    }

    if (key === 'enter') {
      submitCurrentValue()
      return
    }

    setValue((current) => appendVisitScoreDigit(current, key))
  }

  return (
    <Stack gap={3} h="100%" minH={0} w="full">
      <Input
        flexShrink={0}
        value={value}
        placeholder="Visit score"
        textAlign="center"
        {...scorePadTypeProps}
        fontSize="4xl"
        _placeholder={{ fontSize: '4xl' }}
        h="20"
        readOnly
        inputMode="numeric"
        aria-label="Visit score"
        disabled={inputDisabled}
        userSelect="none"
      />

      <Grid
        flex="1"
        minH={0}
        templateColumns="repeat(3, 1fr)"
        templateRows="repeat(4, minmax(0, 1fr))"
        gap={2}
      >
        {PAD_KEYS.map((key) => (
          <PressScaleButton
            key={key}
            variant="cta"
            h="100%"
            minH={0}
            {...scorePadTypeProps}
            disabled={key === 'enter' ? !canSubmit : inputDisabled}
            onPointerDown={() => {
              markPointerDown(key)
            }}
            onClick={(event) => {
              if (!acceptClick(key, event.detail)) {
                return
              }

              onPadKey(key)
            }}
            {...padKeyProps(key)}
          >
            {padKeyLabel(key)}
          </PressScaleButton>
        ))}
      </Grid>

      <PressScaleButton
        flexShrink={0}
        variant="cta"
        h={undoButtonHeight}
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onPointerDown={() => {
          markPointerDown('undo')
        }}
        onClick={(event) => {
          if (!acceptClick('undo', event.detail)) {
            return
          }

          onUndo()
        }}
      >
        Undo
      </PressScaleButton>
    </Stack>
  )
}
