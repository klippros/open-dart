import { Stack, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { explicitGameLaunchState, navigateToGame } from '../../lib/routing/gameNavigation'
import { SetupDialogShell } from './SetupDialogShell'

export interface PracticeStartDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Opening summary under the title. */
  description: string
  /** Extra how-to paragraphs that continue the description. */
  details: readonly string[]
  gamePath: string
}

/** Info + Start dialog for practice modes with no setup options. */
export const PracticeStartDialog = ({
  open,
  onOpenChange,
  title,
  description,
  details,
  gamePath,
}: PracticeStartDialogProps) => {
  const navigate = useNavigate()

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        <Stack gap={3}>
          <Text color="whiteAlpha.700" fontSize="md" lineHeight="1.65">
            {description}
          </Text>
          {details.map((paragraph) => (
            <Text key={paragraph} color="whiteAlpha.700" fontSize="md" lineHeight="1.65">
              {paragraph}
            </Text>
          ))}
        </Stack>
      }
      primaryLabel="Start game"
      onBack={() => {
        onOpenChange(false)
      }}
      onPrimary={() => {
        navigateToGame(navigate, gamePath, { state: explicitGameLaunchState() })
      }}
    />
  )
}
