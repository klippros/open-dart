import { GameModeId } from '@open-dart/game/types/gameMode'
import { buildPracticeGamePath } from '../../lib/game/gameRoute'
import { PracticeStartDialog } from './PracticeStartDialog'

export interface Bob27SetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const Bob27SetupDialog = ({ open, onOpenChange }: Bob27SetupDialogProps) => (
  <PracticeStartDialog
    open={open}
    onOpenChange={onOpenChange}
    title="Bob's 27"
    description="Doubles practice around the board, starting from 27."
    details={[
      'Work through doubles 1–20, then the bull. Each hit adds the double face value (50 for bull); a miss subtracts that amount from your score.',
      'Stay above zero and finish as high as you can. Record how many darts hit the current double each visit.',
    ]}
    gamePath={buildPracticeGamePath(GameModeId.Bob27)}
  />
)
