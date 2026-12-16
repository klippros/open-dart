import { Button, SimpleGrid, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BigNumbersRequiredHits } from '@open-dart/game/types/bigNumbers'
import type { BigNumbersConfig } from '@open-dart/game/types/bigNumbers'
import {
  buildBigNumbersGamePath,
  getBigNumbersRequiredHitsDescription,
  getBigNumbersRequiredHitsLabel,
} from '@open-dart/game/bigNumbers/bigNumbersConfig'
import { navigateToGame } from '../../lib/routing/gameNavigation'
import { SetupSection } from '../SetupPageLayout/SetupSection'
import { SetupDialogShell } from './SetupDialogShell'

const REQUIRED_HITS_OPTIONS = [
  BigNumbersRequiredHits.Zero,
  BigNumbersRequiredHits.One,
  BigNumbersRequiredHits.Two,
  BigNumbersRequiredHits.Three,
] as const

const HitsButton = ({
  label,
  selected,
  onSelect,
}: {
  label: string
  selected: boolean
  onSelect: () => void
}) => (
  <Button
    type="button"
    variant="ghost"
    onClick={onSelect}
    h="auto"
    py={4}
    borderWidth="2px"
    borderColor={selected ? 'orange.300' : 'whiteAlpha.200'}
    borderRadius="lg"
    bg={selected ? 'rgba(246, 173, 85, 0.14)' : 'whiteAlpha.50'}
    color="white"
    fontWeight="semibold"
    _hover={{
      borderColor: selected ? 'orange.200' : 'whiteAlpha.400',
      bg: selected ? 'rgba(246, 173, 85, 0.2)' : 'whiteAlpha.100',
    }}
  >
    {label}
  </Button>
)

export interface BigNumbersSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const BigNumbersSetupDialog = ({ open, onOpenChange }: BigNumbersSetupDialogProps) => {
  const navigate = useNavigate()
  const [requiredHits, setRequiredHits] = useState<BigNumbersRequiredHits>(
    BigNumbersRequiredHits.One,
  )

  const handleStart = () => {
    const config: BigNumbersConfig = { requiredHits }
    navigateToGame(navigate, buildBigNumbersGamePath(config))
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Big Numbers"
      description="Climb from 1 to 20. Only the large single field of each number counts — not the double, treble, or small single."
      primaryLabel="Start game"
      onBack={() => {
        onOpenChange(false)
      }}
      onPrimary={handleStart}
    >
      <SetupSection title="Hits to advance">
        <SimpleGrid columns={{ base: 2, sm: 4 }} gap={2}>
          {REQUIRED_HITS_OPTIONS.map((option) => (
            <HitsButton
              key={option}
              label={getBigNumbersRequiredHitsLabel(option)}
              selected={requiredHits === option}
              onSelect={() => {
                setRequiredHits(option)
              }}
            />
          ))}
        </SimpleGrid>
        <Text fontSize="sm" color="whiteAlpha.700" mt={2}>
          {getBigNumbersRequiredHitsDescription(requiredHits)}. Doubles, trebles, and the small
          single do not count.
        </Text>
      </SetupSection>
    </SetupDialogShell>
  )
}
