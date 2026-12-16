import { GameModeId } from '@open-dart/game/types/gameMode'
import { buildPracticeGamePath } from '../../lib/game/gameRoute'
import { PracticeStartDialog } from './PracticeStartDialog'

export interface OneTwentyOneSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const OneTwentyOneSetupDialog = ({ open, onOpenChange }: OneTwentyOneSetupDialogProps) => (
  <PracticeStartDialog
    open={open}
    onOpenChange={onOpenChange}
    title="121"
    description="A lives ladder of checkouts starting from 121."
    details={[
      'Begin on 121 with a fixed number of lives. Checkout the current total to advance to the next rung; fail and lose a life.',
      'Climb as far as you can before your lives run out. Enter darts on the board or use visit checkout when you finish.',
    ]}
    gamePath={buildPracticeGamePath(GameModeId.OneTwentyOne)}
  />
)
